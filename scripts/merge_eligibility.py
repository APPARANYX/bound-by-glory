#!/usr/bin/env python3
"""Read-only, fail-closed merge eligibility reporter for issue #893.

No merge, status, comment, label, or settings API calls. The only persisted
evidence is an artifact from the trusted owner label webhook on main.
"""
import argparse
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys
import zipfile

REPO = "APPARANYX/bound-by-glory"
REPO_ID = 1349912699
OWNER_ID = 80078290
OWNER = "Teethree89"
LABEL = "auto-merge"
REPORTER = ".github/workflows/merge-eligibility-report.yml"
REPORTER_SCRIPT = "scripts/merge_eligibility.py"
SHA = re.compile(r"[0-9a-f]{40}\Z")
HOLD_LABELS = {
    "needs-kit-testing", "test-failed", "test-mixed", "blocked", "hold",
    "do-not-merge", "do not merge", "wip", "ci-full",
}
CI_JOBS = {
    ".github/workflows/ci.yml": (
        {"Detect audio and deploy-plan changes"},
        {"Syntax", "Sim regressions", "Audio library", "Deploy plan"},
    ),
    ".github/workflows/tactical-skills-lab-qa.yml": (
        {"route / Classify PR risk"}, {"native-skills-lab", "preview"},
    ),
}
DEPLOY = ".github/workflows/deploy-50webs-php.yml"
DEPLOY_JOBS = {"Verify tested merge before deploy", "Upload Battle Sim AI lab"}


class EvidenceError(Exception):
    """Missing or ambiguous evidence; never equivalent to approval."""


class PendingEvidence(EvidenceError):
    """Evidence is still pending; not a failure and never permission to merge."""


def require(condition, reason):
    if not condition:
        raise EvidenceError(reason)


def labels(pr):
    return {item.get("name", "").lower() for item in pr.get("labels", [])}


def scope_paths(pr, files):
    """A complete, nonempty diff of plainly named paths (Ivan 2026-12-10: any PR, not docs only).

    Scope is no longer an allowlist: the owner is asked before the label goes on, and only for
    quick PRs that can merge without review or Kit testing (a needs-kit-testing label holds)."""
    require(isinstance(pr.get("changed_files"), int) and 0 < pr["changed_files"] <= 3000
            and len(files) == pr["changed_files"], "diff missing, truncated or empty")
    paths = []
    for file in files:
        names = [file.get("filename", "")]
        if file.get("status") == "renamed":
            names.append(file.get("previous_filename", ""))
        else:
            require(not file.get("previous_filename"), "unexpected previous path")
        for path in names:
            require(bool(path) and ".." not in PurePosixPath(path).parts
                    and not any(part in ("", ".", "..") for part in path.split("/")),
                    "malformed path in diff")
        require(file.get("status") in ("added", "modified", "removed", "renamed"),
                "unsupported file status in diff")
        paths.append(names[0])
    require(len(set(paths)) == len(paths), "duplicate diff entries")
    return paths


def basic_pr(pr, main_sha):
    require(pr.get("state") == "open" and pr.get("draft") is False, "closed or draft")
    require(pr.get("base", {}).get("ref") == "main", "not targeting main")
    require(pr["base"].get("sha") == main_sha and bool(SHA.fullmatch(main_sha)),
            "base changed or unavailable")
    require(pr.get("head", {}).get("repo", {}).get("id") == REPO_ID
            and pr["base"].get("repo", {}).get("id") == REPO_ID
            and bool(SHA.fullmatch(pr["head"].get("sha", ""))), "not a same-repository exact head")
    require(not pr.get("title", "").upper().lstrip().startswith("[PARKED]"), "parked PR")
    require(LABEL in labels(pr), "owner approval label absent")
    require(not labels(pr) & HOLD_LABELS, "blocking label or full-validation request")
    # An unstable state can mean checks are pending/failed. Inspect the exact
    # CI evidence first rather than treating unstable as permission to merge.
    require(pr.get("mergeable") is True and pr.get("mergeable_state") in ("clean", "unstable"),
            "conflict, blocked or unknown mergeability")


def current_label_event(events):
    """Only the latest label transition can authorize; unknown ordering blocks."""
    relevant = [e for e in events if e.get("event") in ("labeled", "unlabeled")
                and e.get("label", {}).get("name") == LABEL]
    require(relevant and all(isinstance(e.get("id"), int) and e.get("created_at")
                             for e in relevant), "label history missing")
    latest = max(relevant, key=lambda e: e["id"])
    # A webhook has a timestamp but no issue-event ID. A same-second add/remove
    # is ambiguous; require a new, unambiguous owner relabel rather than guess.
    require(sum(e["created_at"] == latest["created_at"] for e in relevant) == 1,
            "ambiguous label transition timestamp")
    require(latest["event"] == "labeled" and latest.get("actor", {}).get("id") == OWNER_ID
            and latest["actor"].get("login") == OWNER, "latest label was not applied by owner")
    for event in events:
        if event.get("event") in ("head_ref_force_pushed", "base_ref_changed"):
            require(isinstance(event.get("id"), int) and isinstance(event.get("created_at"), str),
                    "ambiguous force-push or base retarget history")
            require(event["id"] < latest["id"] and event["created_at"] < latest["created_at"],
                    "force-push or base retarget after authorization")
    return latest


def approval_from_event(event, pr, events, workflow_sha, run_id, attempt):
    """Capture the webhook's exact head; never infer it from the live PR alone."""
    hook = event.get("pull_request", {})
    sender = event.get("sender", {})
    require(event.get("action") == "labeled" and event.get("label", {}).get("name") == LABEL
            and sender.get("id") == OWNER_ID and sender.get("login") == OWNER
            and event.get("repository", {}).get("id") == REPO_ID
            and attempt == 1, "not an original owner label event")
    require(bool(SHA.fullmatch(workflow_sha)) and bool(SHA.fullmatch(hook.get("head", {}).get("sha", "")))
            and isinstance(run_id, int) and isinstance(pr.get("number"), int), "invalid capture identity")
    last = current_label_event(events)
    require(hook.get("updated_at") == last["created_at"], "webhook cannot be bound to label event")
    require(hook.get("number") == pr.get("number") and LABEL in labels(hook) and LABEL in labels(pr)
            and hook.get("head", {}).get("sha") == pr.get("head", {}).get("sha")
            and hook.get("head", {}).get("ref") == pr.get("head", {}).get("ref")
            and hook.get("base", {}).get("ref") == pr.get("base", {}).get("ref") == "main"
            and hook.get("base", {}).get("sha") == pr.get("base", {}).get("sha") == workflow_sha
            and hook.get("head", {}).get("repo", {}).get("id") == REPO_ID,
            "head/base changed before authorization was captured")
    return {"repository_id": REPO_ID, "owner_id": OWNER_ID, "pr": pr["number"],
            "head": hook["head"]["sha"], "head_ref": hook["head"]["ref"], "base": workflow_sha, "label_event_id": last["id"],
            "label_at": last["created_at"], "run_id": run_id}


def approval_name(pr, last):
    return f"merge-approval-p{pr['number']}-{pr['head']['sha']}-{last['id']}"


def verify_approval(pr, last, approval):
    expected = {"repository_id": REPO_ID, "owner_id": OWNER_ID, "pr": pr["number"],
                "head": pr["head"]["sha"], "head_ref": pr["head"]["ref"], "base": pr["base"]["sha"],
                "label_event_id": last["id"], "label_at": last["created_at"]}
    require(isinstance(approval, dict) and all(approval.get(k) == v for k, v in expected.items())
            and isinstance(approval.get("run_id"), int), "missing or stale exact-head owner evidence")


def trusted_capture(run, approval, artifact):
    # GitHub REST reports the PR head/branch for PR events, not the checked-out
    # base. Bind both sides to the actual PR association. The caller separately
    # checks exact workflow/script blob identity against current main.
    require(run.get("path") == REPORTER and run.get("event") == "pull_request"
            and run.get("status") == "completed" and run.get("conclusion") == "success"
            and run.get("run_attempt") == 1 and run.get("actor", {}).get("id") == OWNER_ID
            and run.get("head_sha") == approval["head"]
            and run.get("head_branch") == approval["head_ref"]
            and run.get("repository", {}).get("id") == REPO_ID
            and run.get("head_repository", {}).get("id") == REPO_ID
            and run.get("id") == approval["run_id"] == artifact.get("workflow_run", {}).get("id")
            and any(p.get("number") == approval["pr"]
                    and p.get("head", {}).get("sha") == approval["head"]
                    and p.get("head", {}).get("ref") == approval["head_ref"]
                    and p.get("head", {}).get("repo", {}).get("id") == REPO_ID
                    and p.get("base", {}).get("ref") == "main"
                    and p.get("base", {}).get("sha") == approval["base"]
                    and p.get("base", {}).get("repo", {}).get("id") == REPO_ID
                    for p in run.get("pull_requests", [])),
            "artifact does not come from the exact PR/account capture")


def require_reviews(reviews):
    # Latest decisive review per reviewer; ordinary comments cannot clear
    # a changes-requested decision. GitHub's dismissed state clears it.
    last = {}
    for review in sorted(reviews, key=lambda x: x.get("id", 0)):
        if review.get("state") in ("APPROVED", "CHANGES_REQUESTED", "DISMISSED"):
            require(review.get("user", {}).get("id") is not None, "ambiguous review")
            last[review["user"]["id"]] = review["state"]
    require("CHANGES_REQUESTED" not in last.values(), "outstanding changes-requested review")


def newest_runs(runs):
    result = {}
    for run in runs:
        path = run.get("path")
        require(isinstance(path, str) and isinstance(run.get("id"), int), "ambiguous workflow run")
        if path not in result or run["id"] > result[path]["id"]:
            result[path] = run
    return result


def require_success(run, reason):
    if run is None or run.get("status") != "completed":
        raise PendingEvidence(reason + " (waiting for completion)")
    require(run.get("conclusion") == "success", reason)


def require_jobs(jobs, must_pass, may_skip=()):
    names = {job.get("name") for job in jobs}
    require(len(names) == len(jobs) and (set(must_pass) | set(may_skip)) <= names,
            "expected jobs missing or ambiguous")
    for job in jobs:
        allowed = ("success", "skipped") if job["name"] in may_skip else ("success",)
        require(job.get("status") == "completed" and job.get("conclusion") in allowed,
                "required job pending, failed, cancelled or unexpectedly skipped")


def associated_run(run, pr):
    """Tie a workflow to this PR, not merely another PR sharing its SHA."""
    return any(p.get("number") == pr["number"] for p in run.get("pull_requests", []))


def require_ci(pr, runs, jobs_for):
    relevant = [r for r in runs if r.get("event") == "pull_request" and r.get("path") != REPORTER
                and r.get("head_sha") == pr["head"]["sha"] and associated_run(r, pr)]
    selected = newest_runs(relevant)
    for path, (must, optional) in CI_JOBS.items():
        require_success(selected.get(path), "required exact-head PR workflow missing or not green")
        run = selected[path]
        require(any(p.get("number") == pr["number"]
                    and p.get("head", {}).get("sha") == pr["head"]["sha"]
                    and p.get("base", {}).get("ref") == "main"
                    and p.get("base", {}).get("sha") == pr["base"]["sha"]
                    for p in run["pull_requests"]), "CI belongs to a stale base or head")
        require_jobs(jobs_for(run["id"]), must, optional)
    for run in selected.values():
        require_success(run, "another exact-head PR workflow is not green")
        require(any(p.get("number") == pr["number"]
                    and p.get("head", {}).get("sha") == pr["head"]["sha"]
                    and p.get("base", {}).get("ref") == "main"
                    and p.get("base", {}).get("sha") == pr["base"]["sha"]
                    for p in run["pull_requests"]), "another CI run belongs to a stale base or head")
    return [run["id"] for run in selected.values()]


def require_deploy(main_sha, runs, jobs_for):
    relevant = [r for r in runs if r.get("path") == DEPLOY and r.get("head_branch") == "main"]
    if any(r.get("status") != "completed" for r in relevant):
        raise PendingEvidence("a main deploy is still running")
    exact = newest_runs([r for r in relevant if r.get("head_sha") == main_sha and r.get("event") == "push"])
    run = exact.get(DEPLOY)
    require_success(run, "current main production deploy missing or not green")
    require_jobs(jobs_for(run["id"]), DEPLOY_JOBS)
    return run["id"]


def snapshot(pr):
    return (pr.get("state"), pr.get("draft"), pr.get("head", {}).get("sha"),
            pr.get("base", {}).get("sha"), pr.get("base", {}).get("ref"),
            pr.get("title"), pr.get("mergeable"), pr.get("mergeable_state"),
            tuple(sorted(labels(pr))), pr.get("updated_at"))


def require_stable(before, after, main_before, main_after):
    require(snapshot(before) == snapshot(after) and main_before == main_after,
            "PR or main changed while collecting evidence; re-evaluate")


def queue_reports(reports):
    """Report one hypothetical next candidate; never execute any merge."""
    eligible = sorted(r["pr"] for r in reports if r["decision"] == "eligible")
    for r in reports:
        if r["decision"] == "eligible" and r["pr"] != eligible[0]:
            r.update(decision="wait", reason="queued behind an earlier eligible PR")
    return reports


class GitHub:
    """All REST calls explicitly GET; no token is ever logged."""
    def raw(self, path, paginate=False, limit=8_000_000):
        cmd = ["gh", "api", "--method", "GET", f"repos/{REPO}/{path}"]
        if paginate:
            cmd += ["--paginate", "--slurp"]
        try:
            result = subprocess.run(cmd, capture_output=True, check=True, timeout=60)
        except (subprocess.SubprocessError, OSError):
            raise EvidenceError("GitHub evidence fetch failed") from None
        require(len(result.stdout) <= limit, "GitHub response exceeded evidence limit")
        return result.stdout

    def get(self, path):
        return json.loads(self.raw(path))

    def pages(self, path, key=None):
        joiner = "&" if "?" in path else "?"
        pages = json.loads(self.raw(f"{path}{joiner}per_page=100", paginate=True))
        require(isinstance(pages, list), "invalid pagination response")
        if key:
            rows = [row for page in pages for row in page[key]]
            require(not pages or len(rows) == pages[0].get("total_count", len(rows)),
                    "paginated evidence incomplete")
            return rows
        return [row for page in pages for row in page]

    def main(self):
        return self.get("branches/main")["commit"]["sha"]

    def pr(self, number):
        return self.get(f"pulls/{number}")

    def events(self, number):
        return self.pages(f"issues/{number}/timeline")

    def jobs(self, run_id):
        return self.pages(f"actions/runs/{run_id}/jobs?filter=latest", "jobs")

    def blob_sha(self, sha, file, cache):
        root = self.get(f"git/commits/{sha}")["tree"]["sha"]
        parts = file.split("/")
        tree = root
        for index, part in enumerate(parts):
            if tree not in cache:
                result = self.get(f"git/trees/{tree}")
                require(not result.get("truncated"), "tree evidence truncated")
                cache[tree] = {p["path"]: p for p in result["tree"]}
            entry = cache[tree].get(part, {})
            if index == len(parts) - 1:
                return entry.get("sha") if entry.get("mode") in ("100644", "100755") and entry.get("type") == "blob" else None
            require(entry.get("type") == "tree", "path is not a real directory")
            tree = entry["sha"]
        return None

    def regular_blob(self, sha, file, cache):
        return bool(self.blob_sha(sha, file, cache))

    def deploy_runs(self, sha):
        prefix = "actions/workflows/deploy-50webs-php.yml/runs?branch=main"
        runs = self.pages(f"{prefix}&event=push&head_sha={sha}", "workflow_runs")
        # Avoid enumerating the entire history; still hold for any live main deploy.
        for status in ("queued", "in_progress", "requested", "waiting", "pending"):
            runs.extend(self.pages(f"{prefix}&status={status}", "workflow_runs"))
        return runs

    def approval(self, pr, last):
        name = approval_name(pr, last)
        artifacts = self.pages(f"actions/artifacts?name={name}", "artifacts")
        for artifact in artifacts:
            if artifact.get("name") != name or artifact.get("expired") or not isinstance(artifact.get("id"), int):
                continue
            run_id = artifact.get("workflow_run", {}).get("id")
            if not isinstance(run_id, int):
                continue
            try:
                # Verify workflow/actor before even downloading untrusted bytes.
                run = self.get(f"actions/runs/{run_id}")
                trusted_capture(run, {"pr": pr["number"], "base": pr["base"]["sha"],
                                      "head": pr["head"]["sha"], "head_ref": pr["head"]["ref"],
                                      "run_id": run_id}, artifact)
                require(0 < artifact.get("size_in_bytes", 0) <= 16384, "approval artifact too large")
                raw = self.raw(f"actions/artifacts/{artifact['id']}/zip", limit=16384)
                if artifact.get("digest"):
                    import hashlib
                    require(artifact["digest"] == "sha256:" + hashlib.sha256(raw).hexdigest(),
                            "approval artifact digest mismatch")
                with zipfile.ZipFile(io.BytesIO(raw)) as archive:
                    require(archive.namelist() == ["approval.json"] and
                            archive.getinfo("approval.json").file_size <= 2048,
                            "unexpected approval artifact contents")
                    approval = json.loads(archive.read("approval.json"))
                verify_approval(pr, last, approval)
                trusted_capture(run, approval, artifact)
                return approval
            except (EvidenceError, ValueError, KeyError, TypeError, zipfile.BadZipFile):
                continue
        raise EvidenceError("no trusted exact-head owner capture; remove/reapply label")


def require_reporter_identity(api, pr, cache):
    # A PR workflow definition comes from a PR merge ref. It is not a trusted
    # approval source merely because it has the right filename. Only an
    # PR whose workflow and script bytes match current main can
    # produce a report-only capture. No secret or write token is used.
    for path in (REPORTER, REPORTER_SCRIPT):
        base_blob = api.blob_sha(pr["base"]["sha"], path, cache)
        head_blob = api.blob_sha(pr["head"]["sha"], path, cache)
        require(bool(base_blob) and base_blob == head_blob,
                "PR reporter workflow or script differs from trusted main")


def evaluate(api, pr, main_sha, open_prs, captured=None, routing_off=False):
    number = pr["number"]
    report = {"pr": number, "head": pr.get("head", {}).get("sha"), "decision": "hold",
              "kit": "not evaluated (out of scope)"}
    try:
        basic_pr(pr, main_sha)
        require(not routing_off, "full CI routing override enabled")
        files = api.pages(f"pulls/{number}/files")
        scope_paths(pr, files)
        cache = {}
        for file in files:
            path = file["filename"]
            if file["status"] != "removed":
                require(api.regular_blob(pr["head"]["sha"], path, cache), "not a regular file blob")
            if file["status"] in ("modified", "removed"):
                require(api.regular_blob(pr["base"]["sha"], path, cache), "base path mode is not regular")
        require_reporter_identity(api, pr, cache)
        report["kit"] = "not gated (owner asked first; needs-kit-testing holds)"
        last = current_label_event(api.events(number))
        approval = captured if captured and captured.get("pr") == number else api.approval(pr, last)
        verify_approval(pr, last, approval)
        report["approval_event"] = last["id"]
        require_reviews(api.pages(f"pulls/{number}/reviews"))
        runs = api.pages(f"actions/runs?head_sha={pr['head']['sha']}&event=pull_request", "workflow_runs")
        report["ci_runs"] = require_ci(pr, runs, api.jobs)
        deploy = api.deploy_runs(main_sha)
        report["deploy_run"] = require_deploy(main_sha, deploy, api.jobs)
        for other in open_prs:
            if other["number"] == number:
                continue
            other_sha = other.get("head", {}).get("sha", "")
            require(bool(SHA.fullmatch(other_sha)), "cannot establish open-PR dependency")
            compare = api.get(f"compare/{other_sha}...{pr['head']['sha']}?per_page=1")
            require(compare.get("status") in ("behind", "diverged"),
                    "another open PR head is included (stacked or duplicate)")
        require(pr.get("mergeable_state") == "clean", "GitHub still reports non-clean mergeability")
        require_stable(pr, api.pr(number), main_sha, api.main())
        require(current_label_event(api.events(number))["id"] == last["id"], "label changed during report")
        report.update(decision="eligible", reason="all report-only gates satisfied")
    except (EvidenceError, KeyError, TypeError, ValueError, AttributeError) as exc:
        if isinstance(exc, PendingEvidence):
            report["decision"] = "wait"
        report["reason"] = str(exc) if isinstance(exc, EvidenceError) else "malformed or incomplete evidence"
    return report


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["capture", "report"])
    parser.add_argument("--pr", default="")
    args = parser.parse_args()
    require(os.environ.get("GITHUB_REPOSITORY") == REPO, "wrong repository")
    event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
    source = os.environ.get("GITHUB_EVENT_NAME")
    if source == "pull_request":
        hook = event["pull_request"]
        require(os.environ.get("GITHUB_REF") == f"refs/pull/{hook['number']}/merge"
                and hook["base"]["ref"] == "main" and hook["base"]["repo"]["id"] == REPO_ID
                and hook["head"]["repo"]["id"] == REPO_ID, "not a same-repo PR to main")
        checkout_sha = hook["base"]["sha"]
    else:
        require(source in ("workflow_run", "workflow_dispatch")
                and os.environ.get("GITHUB_REF") == "refs/heads/main", "not a trusted main event")
        checkout_sha = os.environ["GITHUB_WORKFLOW_SHA"]
    require(bool(SHA.fullmatch(checkout_sha)) and
            subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip() == checkout_sha,
            "reporter checkout is not the expected base")
    directory = Path(os.environ["RUNNER_TEMP"]) / "merge-approval"
    approval_file = directory / "approval.json"
    api = GitHub()
    if args.mode == "capture":
        if source != "pull_request" or event.get("action") != "labeled" or event.get("label", {}).get("name") != LABEL:
            return
        try:
            number = event["pull_request"]["number"]
            pr = api.pr(number)
            scope_paths(pr, api.pages(f"pulls/{number}/files"))
            require_reporter_identity(api, pr, {})
            approval = approval_from_event(event, pr, api.events(number), checkout_sha,
                                           int(os.environ["GITHUB_RUN_ID"]), int(os.environ["GITHUB_RUN_ATTEMPT"]))
            directory.mkdir(exist_ok=True)
            approval_file.write_text(json.dumps(approval), encoding="utf-8")
            with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as out:
                print(f"approval_name={approval_name(pr, {'id': approval['label_event_id']})}", file=out)
        except (EvidenceError, KeyError, TypeError, ValueError, AttributeError) as exc:
            print("Approval not captured:", str(exc) if isinstance(exc, EvidenceError) else "invalid evidence")
        return

    target = args.pr or str(event.get("pull_request", {}).get("number", ""))
    require(not target or (target.isascii() and target.isdecimal() and 0 < int(target) < 10**10),
            "invalid PR number")
    captured = json.loads(approval_file.read_text()) if approval_file.exists() else None
    open_prs = api.pages("pulls?state=open")
    candidates = {p["number"] for p in open_prs if LABEL in labels(p)}
    if target:
        candidates.add(int(target))
    main_sha = api.main()
    reports = []
    for number in sorted(candidates):
        try:
            reports.append(evaluate(api, api.pr(number), main_sha, open_prs, captured,
                                    routing_off=os.environ.get("CI_RISK_ROUTING") == "off"))
        except (EvidenceError, KeyError, TypeError, ValueError, AttributeError):
            reports.append({"pr": number, "decision": "hold", "reason": "cannot read current PR"})
    queue_reports(reports)
    summary = "## Merge eligibility — REPORT ONLY\n\nNo merges or status changes are performed.\n\n"
    if not reports:
        summary += "No PRs currently have the auto-merge label.\n"
    for report in reports:
        # Only numeric IDs, validated hashes and fixed reason strings enter the summary.
        summary += f"- PR #{report['pr']}: **{report['decision']}** — {report['reason']}\n"
        summary += "  - " + json.dumps({k: v for k, v in report.items() if k not in ("pr", "decision", "reason")}) + "\n"
    print(summary)
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as out:
        out.write(summary)


if __name__ == "__main__":
    try:
        main()
    except (EvidenceError, KeyError, TypeError, ValueError, AttributeError, OSError, subprocess.SubprocessError):
        print("Report unavailable: missing or inconsistent evidence; no action taken.", file=sys.stderr)
        sys.exit(1)
