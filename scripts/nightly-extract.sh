#!/usr/bin/env bash
# Nightly extract: run the data skills with Claude Code, commit and push data/, then publish to
# Supabase (sync) and Voyage (embed). Runs in the same dedicated clone as nightly.sh.
#
# Two passes, each with its own batch size (0 skips a pass):
#   /extract-pages  EXTRACT_COUNT (default 500): new pages, changed pages, and pages a lower-tier
#                   model did (REDO_MODEL_FAMILIES in packages/schema), redone in full. Since
#                   version 2 the skill writes the v1 fields too, so a page is done in one pass.
#                   Run as sessions of EXTRACT_BATCH pages (default 100) and at most
#                   EXTRACT_MAX_PARTS tasks (default 100; a long page is one task per part), so no
#                   session runs out of context and a night's work is capped. It stops at the
#                   first session that fails or saves nothing.
#   /enrich-pages   ENRICH_COUNT (default 50): adds the v1 fields to pages already extracted,
#                   until that backlog is done. Then it finds nothing and costs nothing.
#   /images-describe DESCRIBE_RUNS (default 3) runs of DESCRIBE_COUNT images (default and max 10,
#                   the skill's cap), committed on their own as "data: describe N images" (#132).
#                   Fetches images, so it waits up to DESCRIBE_WAIT seconds (default 3600) for the
#                   machine-wide site-fetch lock (site-lock, #285), held by the crawl, classify or
#                   another describe run (the owner, an agent), and skips if it stays taken. It stops at the first
#                   run that fails or saves nothing (an empty queue).
# Every session uses CLAUDE_MODEL (default claude-opus-5-5) and is stopped after CLAUDE_TIME_LIMIT
# seconds (default 5400). Whatever a pass saved is
# still committed, even if it was stopped or failed.
#
# Uses the Claude Code subscription (no Anthropic API key). The skills never publish; this script does.
set -euo pipefail

# Run from a temporary copy, so the `git pull` below can never change the script mid-run (#132).
# git already replaces a changed file with a new one (the running copy keeps its old bytes), but an
# in-place write would not; the copy makes it safe either way. NIGHTLY_REPO marks the copy.
if [[ -z "${NIGHTLY_REPO:-}" ]]; then
  copy_dir="$(mktemp -d "${TMPDIR:-/tmp}/tuttemuj-nightly.XXXXXX")"
  mkdir "$copy_dir/scripts"
  cp "$0" "$copy_dir/scripts/$(basename "$0")"
  NIGHTLY_REPO="$(cd "$(dirname "$0")/.." && pwd)" NIGHTLY_COPY_DIR="$copy_dir" \
    exec bash "$copy_dir/scripts/$(basename "$0")" "$@"
fi
trap 'rm -rf "${NIGHTLY_COPY_DIR:-}"' EXIT
cd "$NIGHTLY_REPO"
export PNPM_HOME="${PNPM_HOME:-$HOME/Library/pnpm}"
export PATH="$PNPM_HOME/bin:$PNPM_HOME:$HOME/.local/share/pnpm:$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
for cmd in pnpm claude perl; do
  command -v "$cmd" >/dev/null || { echo "$cmd not found on PATH ($PATH)" >&2; exit 1; }
done

EXTRACT_COUNT="${EXTRACT_COUNT:-500}"
EXTRACT_BATCH="${EXTRACT_BATCH:-100}"
EXTRACT_MAX_PARTS="${EXTRACT_MAX_PARTS:-100}"
ENRICH_COUNT="${ENRICH_COUNT:-50}"
DESCRIBE_RUNS="${DESCRIBE_RUNS:-3}"
DESCRIBE_COUNT="${DESCRIBE_COUNT:-10}"
DESCRIBE_WAIT="${DESCRIBE_WAIT:-3600}"
CLAUDE_TIME_LIMIT="${CLAUDE_TIME_LIMIT:-5400}"
CLAUDE_MODEL="${CLAUDE_MODEL:-claude-opus-5-5}"
for n in "$EXTRACT_COUNT" "$EXTRACT_BATCH" "$EXTRACT_MAX_PARTS" "$ENRICH_COUNT" "$CLAUDE_TIME_LIMIT" \
  "$DESCRIBE_RUNS" "$DESCRIBE_COUNT" "$DESCRIBE_WAIT"; do
  [[ "$n" =~ ^[0-9]+$ ]] || { echo "EXTRACT_*, ENRICH_COUNT, DESCRIBE_*, and CLAUDE_TIME_LIMIT must be numbers." >&2; exit 1; }
done
(( DESCRIBE_COUNT >= 1 && DESCRIBE_COUNT <= 10 )) || { echo "DESCRIBE_COUNT must be 1-10 (the skill's cap)." >&2; exit 1; }
(( EXTRACT_BATCH > 0 && EXTRACT_MAX_PARTS > 0 )) || { echo "EXTRACT_BATCH and EXTRACT_MAX_PARTS must be above 0." >&2; exit 1; }

[[ "$(git rev-parse --abbrev-ref HEAD)" == "main" ]] || { echo "Refusing to run: not on main." >&2; exit 1; }
if [[ -n "$(git status --porcelain -- . ':!data')" ]]; then
  echo "Working tree has changes outside data/; aborting." >&2
  exit 1
fi
[[ -f .env ]] || { echo ".env is missing (needs SUPABASE_URL, SUPABASE_SECRET_KEY, VOYAGE_API_KEY)." >&2; exit 1; }
# The crawl may still be running: it only touches frontier.jsonl, runs.jsonl and .cache/pages,
# so this job never commits those two files (the crawl commits them itself).

git pull --rebase --autostash --quiet
pnpm install --frozen-lockfile --silent

# Runs one data skill headless. Allowed: reading/writing files and pnpm shell commands.
# Never allowed: publishing, pushing or anything else that touches production.
# Returns non-zero when the skill failed or hit the time limit; the caller carries on.
run_skill() {
  local skill="$1" count="$2" options="${3:-}" note="${4:-}"
  echo "== $(date -u +%FT%TZ) /$skill $count $options ($CLAUDE_MODEL, limit ${CLAUDE_TIME_LIMIT}s)"
  # perl's alarm stops claude after the time limit (macOS has no timeout command).
  env -u ANTHROPIC_API_KEY perl -e 'alarm shift; exec @ARGV' "$CLAUDE_TIME_LIMIT" claude -p --model "$CLAUDE_MODEL" \
    "/$skill $count${options:+ $options}. This is an unattended run: do not ask questions, and do not run data:publish (the wrapper script does that).${note:+ $note}" \
    --permission-mode acceptEdits \
    --allowedTools "Read" "Write" "Edit" "Bash(pnpm:*)" \
    --disallowedTools "Bash(pnpm data:publish:*)" "Bash(pnpm * sync*)" "Bash(pnpm * embed*)" "Bash(git push:*)"
}

# Pages handled since the last commit: page files new, changed or redone in data/pages, plus redos
# set aside on the todo list (data/extract-review.jsonl, see the redo guard in apps/crawler).
changed_pages() {
  local files reviews=0
  files="$(git status --porcelain --untracked-files=all -- data/pages | wc -l | tr -d ' ')"
  [[ -f data/extract-review.jsonl ]] && reviews="$(wc -l < data/extract-review.jsonl | tr -d ' ')"
  echo $(( files + reviews ))
}

passes=()
if (( EXTRACT_COUNT > 0 )); then
  remaining="$EXTRACT_COUNT"
  status="extract"
  while (( remaining > 0 )); do
    n=$(( remaining < EXTRACT_BATCH ? remaining : EXTRACT_BATCH ))
    before="$(changed_pages)"
    if ! run_skill extract-pages "$n" "--max-parts $EXTRACT_MAX_PARTS"; then
      echo "/extract-pages stopped or failed (exit $?); committing what it saved." >&2
      status="extract (incomplete)"
      break
    fi
    # Nothing saved: the queue is empty (or the session did no work), so don't start another one.
    (( $(changed_pages) > before )) || break
    remaining=$(( remaining - n ))
  done
  passes+=("$status")
fi
if (( ENRICH_COUNT > 0 )); then
  if run_skill enrich-pages "$ENRICH_COUNT"; then passes+=("enrich"); else
    echo "/enrich-pages stopped or failed (exit $?); committing what it saved." >&2
    passes+=("enrich (incomplete)")
  fi
fi

# /images-describe (#132): one site fetcher at a time (#285), so never while the crawl, classify or
# another describe run (in any clone or worktree) holds the site-fetch lock.
described=0
if (( DESCRIBE_RUNS > 0 )); then
  # shellcheck source=scripts/nightly-describe.sh
  source scripts/nightly-describe.sh
  describe_pass
  passes+=("$describe_status")
fi

# Commit the results first, so a failed publish never loses them. Image scenes get their own commit.
if (( described > 0 )); then
  git add data/derived/image-scenes.jsonl
  git commit --quiet -m "data: describe $described images" \
    -m "Nightly /images-describe: $describe_status, up to $DESCRIBE_COUNT images per run."
fi
# Rebuild the derived files (offline) before the commit, so main never gets stale ones: CI's
# `check` job fails when `pnpm data:rebuild` would change data/ (#306).
pnpm data:rebuild >/dev/null
git add data ":!data/frontier.jsonl" ":!data/runs.jsonl"
pages=0
if ! git diff --cached --quiet; then
  pages="$(git diff --cached --name-only -- data/pages | wc -l | tr -d ' ')"
  summary="$(IFS=,; echo "${passes[*]:-none}")"
  git commit --quiet -m "data: nightly extract $(date -u +%Y-%m-%d)" \
    -m "$pages page files added or changed. Passes: ${summary//,/, }."
elif (( described == 0 )); then
  echo "No data changes; nothing to publish."
  exit 0
fi
git pull --rebase --autostash --quiet
git push --quiet
echo "Pushed data ($pages page files, $described image scenes)."

echo "== publish"
pnpm data:publish

# data:rebuild can change derived files; commit them too.
git add data ":!data/frontier.jsonl" ":!data/runs.jsonl"
if ! git diff --cached --quiet; then
  git commit --quiet -m "data: rebuild derived files $(date -u +%Y-%m-%d)"
  git pull --rebase --autostash --quiet
  git push --quiet
fi
echo "Done."
