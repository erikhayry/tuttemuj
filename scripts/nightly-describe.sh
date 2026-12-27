#!/usr/bin/env bash
# The /images-describe pass of nightly-extract.sh (#132). Sourced, not run: it uses run_skill and
# the DESCRIBE_* settings from there, and sets `described` (rows added) and `describe_status`.
# Each run gets its own temporary folder under .cache for the images; the skill's save step deletes
# them, and this pass deletes the folder again in case a run stopped before saving.

describe_rows() {
  if [[ -f data/derived/image-scenes.jsonl ]]; then
    wc -l < data/derived/image-scenes.jsonl | tr -d ' '
  else
    echo 0
  fi
}

# The nightly crawl (scripts/nightly.sh, 03:15) fetches pages and classifies images: while it runs,
# a describe run would be a second fetcher. "nightly.sh" does not match "nightly-extract.sh".
crawl_running() { pgrep -f "scripts/nightly\.sh" >/dev/null; }

describe_lock() { pnpm --silent --filter @tuttemuj/crawler images:describe-lock "$1"; }

DESCRIBE_NOTE="TMPDIR is already set to a temporary folder for the images: run images:describe-next without a TMPDIR= prefix. Skip step 1 (the wrapper pulled main) and the commit in step 6 (the wrapper commits); never run git. If images:describe-next says another run holds the lock, stop at once."

describe_pass() {
  describe_status="describe"
  local run waited before after tmp
  for (( run = 1; run <= DESCRIBE_RUNS; run++ )); do
    waited=0
    while crawl_running && (( waited < DESCRIBE_WAIT )); do
      (( waited == 0 )) && echo "Waiting for the nightly crawl to finish before describing images."
      sleep 60
      waited=$(( waited + 60 ))
    done
    if crawl_running; then
      echo "The crawl is still running after ${DESCRIBE_WAIT}s; skipping /images-describe." >&2
      describe_status="describe (skipped: crawl running)"
      return 0
    fi
    local lock
    if ! lock="$(describe_lock status)"; then
      echo "Another /images-describe run holds the lock ($lock); skipping." >&2
      describe_status="describe (skipped: locked)"
      return 0
    fi
    before="$(describe_rows)"
    mkdir -p .cache
    tmp="$(mktemp -d "$PWD/.cache/describe-tmp.XXXXXX")"
    local ok=1
    TMPDIR="$tmp" run_skill images-describe "$DESCRIBE_COUNT" "--brief" "$DESCRIBE_NOTE" || ok=0
    # Safety net: the site's images are never kept, and a stopped run must not hold the lock.
    rm -rf "$tmp" .cache/images-describe/batch.json .cache/images-describe/drafts.json
    describe_lock release >/dev/null || true
    after="$(describe_rows)"
    described=$(( described + after - before ))
    if (( ok == 0 )); then
      echo "/images-describe stopped or failed; committing what it saved." >&2
      describe_status="describe (incomplete)"
      return 0
    fi
    # Nothing saved: the queue is empty (or the session did no work).
    (( after > before )) || return 0
  done
}
