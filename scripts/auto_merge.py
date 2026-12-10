#!/usr/bin/env python3
"""Label-triggered auto-merge sweep for issue #893 (auto-merge.yml).

Runs only from main's own workflow definition (workflow_run, schedule, dispatch),
never from PR code. Each run re-reads every open PR and decides:

- arm: the PR carries `auto-merge`, the latest `auto-merge` label came from the
  owner account and every guard passes. Native GitHub auto-merge (squash) is turned
  on, pinned to the current head; if GitHub already reports the PR clean it is merged
  directly with the head SHA pinned.
- disarm: native auto-merge is on but a guard now fails (hold label, red check, guarded
  path, size, draft...), or the `auto-merge` label was removed.
- leave: everything else, including native auto-merge someone armed by hand on a PR
  that never had the label.

Required checks on main (Syntax, Sim regressions, native-skills-lab) are enforced by
GitHub itself, so red required CI never merges. The owner's rule still binds agents:
they ask Ivan before adding the label, and only for quick PRs.
"""
import os
import re
import subprocess
import sys
from pathlib import PurePosixPath

import merge_eligibility as gate
from classify_ci_risk import CI_CONFIG_FILES

# Paths that steer CI, merging or credentials. A PR touching any of them never
# auto-merges; Ivan merges it by hand on his word.
GUARDED_FILES = set(CI_CONFIG_FILES) | {
    "scripts/auto_merge.py", "scripts/test_auto_merge.py", ".gitmodules",
}
GUARDED_PREFIXES = (".github/",)
SECRET_NAME = re.compile(r"(^|[/._-])(\.env|secrets?|credentials?|tokens?|private[-_]?key)([/._-]|$)"
                         r"|\.(pem|key|p12|pfx)$", re.IGNORECASE)
TITLE_HOLDS = re.compile(r"^\s*\[(parked|draft|wip)\]|do\s*not\s*merge|\bwip\b", re.IGNORECASE)
# Size guard: large deletions or sprawling diffs are never "quick" PRs.
MAX_DELETIONS = 500
MAX_REMOVED_FILES = 5
MAX_CHANGED_FILES = 60
BAD_CHECKS = {"failure", "cancelled", "timed_out", "action_required", "startup_failure", "stale"}


class Hold(Exception):
    """A guard failed: never merge, disarm if armed."""


def need(condition, reason):
    if not condition:
        raise Hold(reason)


def guarded_path(path):
    return (path in GUARDED_FILES or path.startswith(GUARDED_PREFIXES)
            or bool(SECRET_NAME.search(path)))


def check_pr(pr):
    """Guards readable from the PR object alone."""
    need(pr.get("state") == "open", "closed")
    need(pr.get("draft") is False, "draft")
    need(pr.get("base", {}).get("ref") == "main"
         and pr["base"].get("repo", {}).get("id") == gate.REPO_ID, "not targeting main")
    need(pr.get("head", {}).get("repo", {}).get("id") == gate.REPO_ID
         and bool(gate.SHA.fullmatch(pr["head"].get("sha", ""))), "fork or unknown head")
    need(not TITLE_HOLDS.search(pr.get("title", "")), "title marks it parked, draft or do-not-merge")
    names = gate.labels(pr)
    need(gate.LABEL in names, "auto-merge label absent")
    held = sorted(names & gate.HOLD_LABELS)
    need(not held, "hold label: " + ", ".join(held))
    need(pr.get("mergeable") is not False, "merge conflict")
    need(isinstance(pr.get("deletions"), int) and pr["deletions"] <= MAX_DELETIONS,
         f"size guard: more than {MAX_DELETIONS} deleted lines")
    need(isinstance(pr.get("changed_files"), int) and pr["changed_files"] <= MAX_CHANGED_FILES,
         f"size guard: more than {MAX_CHANGED_FILES} changed files")


def check_files(pr, files):
    try:
        paths = gate.scope_paths(pr, files)
    except gate.EvidenceError as exc:
        raise Hold(str(exc)) from None
    removed = sum(f.get("status") == "removed" for f in files)
    need(removed <= MAX_REMOVED_FILES, f"size guard: more than {MAX_REMOVED_FILES} files deleted")
    names = paths + [f["previous_filename"] for f in files if f.get("previous_filename")]
    touched = sorted(p for p in names if guarded_path(p))
    need(not touched, "touches guarded path: " + ", ".join(touched[:3]))


def check_label(events):
    try:
        gate.current_label_event(events)
    except gate.EvidenceError as exc:
        raise Hold(str(exc)) from None


def check_checks(runs):
    bad = sorted({r.get("name", "?") for r in runs
                  if r.get("status") == "completed" and r.get("conclusion") in BAD_CHECKS})
    need(not bad, "red check: " + ", ".join(bad[:3]))


def check_reviews(reviews):
    try:
        gate.require_reviews(reviews)
    except gate.EvidenceError as exc:
        raise Hold(str(exc)) from None


def label_removed(events):
    """True when the latest auto-merge label transition is a removal."""
    relevant = [e for e in events if e.get("event") in ("labeled", "unlabeled")
                and e.get("label", {}).get("name") == gate.LABEL and isinstance(e.get("id"), int)]
    return bool(relevant) and max(relevant, key=lambda e: e["id"])["event"] == "unlabeled"


def decide(pr, api):
    """Return (action, reason): action is arm, disarm or leave."""
    armed = pr.get("auto_merge") is not None
    number = pr["number"]
    if gate.LABEL not in gate.labels(pr):
        if armed and label_removed(api.events(number)):
            return "disarm", "auto-merge label removed"
        return "leave", "no auto-merge label"
    try:
        check_pr(pr)
        check_files(pr, api.pages(f"pulls/{number}/files"))
        check_label(api.events(number))
        check_reviews(api.pages(f"pulls/{number}/reviews"))
        check_checks(api.pages(f"commits/{pr['head']['sha']}/check-runs", "check_runs"))
    except Hold as exc:
        return ("disarm" if armed else "leave"), str(exc)
    return ("leave", "already armed") if armed else ("arm", "all guards pass")


def gh(args):
    result = subprocess.run(["gh", "api", *args], capture_output=True, text=True, timeout=60)
    return result.returncode == 0, (result.stdout + result.stderr)[-400:]


def graphql(query, **variables):
    args = ["graphql", "-f", f"query={query}"]
    for key, value in variables.items():
        args += ["-f", f"{key}={value}"]
    return gh(args)


ENABLE = """mutation($id: ID!, $oid: GitObjectID!) {
  enablePullRequestAutoMerge(input: {pullRequestId: $id, mergeMethod: SQUASH, expectedHeadOid: $oid}) {
    pullRequest { number } } }"""
DISABLE = """mutation($id: ID!) {
  disablePullRequestAutoMerge(input: {pullRequestId: $id}) { pullRequest { number } } }"""


def merge_now(pr):
    return gh(["--method", "PUT", f"repos/{gate.REPO}/pulls/{pr['number']}/merge",
               "-f", "merge_method=squash", "-f", f"sha={pr['head']['sha']}"])


def act(pr, action):
    if action == "disarm":
        ok, out = graphql(DISABLE, id=pr["node_id"])
        return "disarmed" if ok else "disarm failed"
    if pr.get("mergeable_state") == "clean":
        ok, out = merge_now(pr)
        return "merged" if ok else "merge refused"
    ok, out = graphql(ENABLE, id=pr["node_id"], oid=pr["head"]["sha"])
    if ok:
        return "native auto-merge armed"
    if "clean status" in out.lower():  # every required check already passed
        ok, out = merge_now(pr)
        return "merged" if ok else "merge refused"
    return "arm refused"


def main():
    if os.environ.get("GITHUB_REPOSITORY") != gate.REPO:
        print("wrong repository; no action", file=sys.stderr)
        return 1
    live = os.environ.get("AUTO_MERGE_LIVE") == "1"
    api = gate.GitHub()
    lines = ["## Auto-merge sweep" + ("" if live else " (DRY RUN: no token or dry_run set)"), ""]
    for row in api.pages("pulls?state=open"):
        try:
            pr = api.pr(row["number"])
            action, reason = decide(pr, api)
        except (gate.EvidenceError, KeyError, TypeError, ValueError):
            action, reason = "leave", "cannot read PR; no action"
            pr = row
        if action == "leave" and reason == "no auto-merge label":
            continue
        result = act(pr, action) if live and action != "leave" else ("would " + action if action != "leave" else "no change")
        # Only PR numbers and fixed reason strings (plus repo paths) reach the log.
        lines.append(f"- PR #{pr['number']}: **{result}** ({reason})")
    if len(lines) == 2:
        lines.append("No open PR carries the auto-merge label.")
    summary = "\n".join(lines) + "\n"
    print(summary)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as out:
            out.write(summary)
    return 0


if __name__ == "__main__":
    sys.exit(main())
