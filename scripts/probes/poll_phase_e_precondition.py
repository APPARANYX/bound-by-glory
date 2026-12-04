#!/usr/bin/env python3
"""Poll the Phase E precondition for the post-Phase E review.

Every 15 minutes, checks against origin/main:
  1. PR #850 (E3c) is merged.
  2. A PR titled "E3b ..." exists and is merged.
  3. specs/002-phase-e-legacy-retirement/tasks.md has no unchecked tasks
     other than the owner-deferred T015/T016.

Prints a timestamped status line each poll. When the precondition is met,
prints a banner, plays a sound, and exits 0. Run:

  nohup python3 scripts/probes/poll_phase_e_precondition.py \
    > /tmp/phase_e_poll.log 2>&1 & echo $! > /tmp/phase_e_poll.pid
"""

import subprocess
import sys
import time
from datetime import datetime, timezone

REPO = "APPARANYX/bound-by-glory"
TASKS_PATH = "specs/002-phase-e-legacy-retirement/tasks.md"
DEFERRED_OK = {"T015", "T016"}  # owner-deferred 2026-11-30, not blockers
INTERVAL_S = 15 * 60


def run(cmd):
    return subprocess.run(cmd, capture_output=True, text=True)


def now():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def pr_state(number):
    r = run(["gh", "pr", "view", str(number), "--repo", REPO,
             "--json", "state,mergedAt", "--jq", ".state"])
    return r.stdout.strip() if r.returncode == 0 else f"error: {r.stderr.strip()}"


def e3b_merged():
    r = run(["gh", "pr", "list", "--repo", REPO, "--state", "all", "--limit", "50",
             "--json", "number,title,state",
             "--jq", r'.[] | select(.title | test("E3b")) | "#\(.number) \(.state)"'])
    if r.returncode != 0:
        return False, f"gh error: {r.stderr.strip()}"
    rows = [ln for ln in r.stdout.strip().splitlines() if ln]
    merged = [ln for ln in rows if ln.endswith("MERGED")]
    return bool(merged), ("; ".join(rows) if rows else "no E3b PR found")


def open_spec_tasks():
    run(["git", "fetch", "origin", "--quiet"])
    r = run(["git", "show", f"origin/main:{TASKS_PATH}"])
    if r.returncode != 0:
        return None, f"git show failed: {r.stderr.strip()}"
    unchecked = []
    for line in r.stdout.splitlines():
        if line.startswith("- [ ]"):
            parts = line.split()
            tid = parts[3] if len(parts) > 3 else "?"
            if tid not in DEFERRED_OK:
                unchecked.append(tid)
    return unchecked, ""


def check():
    e3c = pr_state(850)
    e3b_ok, e3b_detail = e3b_merged()
    tasks, terr = open_spec_tasks()
    met = (e3c == "MERGED") and e3b_ok and tasks == []
    detail = (f"E3c(#850)={e3c}; E3b: {e3b_detail}; "
              f"open spec tasks: {terr or (tasks if tasks else 'none')}")
    return met, detail


def main():
    print(f"{now()} polling Phase E precondition every {INTERVAL_S // 60} min "
          f"(repo {REPO})", flush=True)
    while True:
        met, detail = check()
        print(f"{now()} {'MET' if met else 'not met'} — {detail}", flush=True)
        if met:
            print(f"{now()} " + "=" * 60, flush=True)
            print(f"{now()} PRECONDITION MET — start the Phase 1 review.", flush=True)
            print(f"{now()} " + "=" * 60, flush=True)
            run(["afplay", "/System/Sounds/Glass.aiff"])
            sys.exit(0)
        time.sleep(INTERVAL_S)


if __name__ == "__main__":
    main()