#!/usr/bin/env bash
# Nightly crawl: fetch the next batch of pages, classify the next batch of images, then commit and
# push data/ as backup.
# Meant to run from a dedicated clone checked out on main (see docs/crawling.md),
# so it never interferes with work in progress.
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
# launchd starts jobs with a minimal PATH; add the usual Node/pnpm install locations.
export PNPM_HOME="${PNPM_HOME:-$HOME/Library/pnpm}"
export PATH="$PNPM_HOME/bin:$PNPM_HOME:$HOME/.local/share/pnpm:/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v pnpm >/dev/null; then
  echo "pnpm not found on PATH ($PATH)" >&2
  exit 1
fi

branch="$(git rev-parse --abbrev-ref HEAD)"
if [[ "$branch" != "main" ]]; then
  echo "Refusing to run on branch '$branch' (expected main)." >&2
  exit 1
fi
if [[ -n "$(git status --porcelain -- . ':!data')" ]]; then
  echo "Working tree has changes outside data/; aborting." >&2
  exit 1
fi

git pull --rebase --autostash --quiet
pnpm install --frozen-lockfile --silent
# The crawl and images:classify take the machine-wide site-fetch lock (#285, docs/crawling.md), so
# they never fetch while an /images-describe run (nightly, by hand or an agent) does. Each waits up
# to SITE_LOCK_WAIT_S (default 3600) for it, then exits 75 and the night skips that step.
export SITE_LOCK_WAIT_S="${SITE_LOCK_WAIT_S:-3600}"
crawl_status=0
pnpm --filter @tuttemuj/crawler crawl || crawl_status=$?
if (( crawl_status == 75 )); then
  echo "Another site fetcher held the lock for ${SITE_LOCK_WAIT_S}s; skipped the crawl." >&2
elif (( crawl_status != 0 )); then
  exit "$crawl_status"
fi
# After the crawl, never at the same time, so the site gets one request at a time. Needs JEV_API_KEY
# in .env (otherwise it does nothing). A failure here must not lose the crawl's data.
images="$(pnpm --silent --filter @tuttemuj/crawler images:classify 2>&1 | { grep -v CGColor || true; } | tail -n 1)" ||
  images="Image classification failed: $images"
echo "$images"

# The crawl changes data/frontier.jsonl, which some derived files read: rebuild them (offline) so
# main never gets stale ones. CI's `check` job fails when `pnpm data:rebuild` would change data/ (#306).
pnpm data:rebuild >/dev/null
git add data
if git diff --cached --quiet; then
  echo "No data changes."
  exit 0
fi
summary="$(tail -n 1 data/runs.jsonl)"
git commit --quiet -m "data: nightly crawl $(date -u +%Y-%m-%d)" -m "$summary" -m "$images"
git push --quiet
echo "Pushed data."
