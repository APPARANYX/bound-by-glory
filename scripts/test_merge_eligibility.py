import copy
import unittest
from pathlib import Path
from unittest.mock import Mock

import merge_eligibility as gate

MAIN = "a" * 40
HEAD = "b" * 40
OTHER = "c" * 40
DATE = "2026-12-09T22:00:00Z"
DOC = "specs/006-soldier-skill-tuning-lab/tasks.md"


def pr():
    return {
        "number": 892, "state": "open", "draft": False, "title": "Docs",
        "base": {"ref": "main", "sha": MAIN, "repo": {"id": gate.REPO_ID}},
        "head": {"ref": "docs-branch", "sha": HEAD, "repo": {"id": gate.REPO_ID}},
        "changed_files": 1, "labels": [{"name": gate.LABEL}],
        "mergeable": True, "mergeable_state": "clean", "updated_at": DATE,
    }


def label_event(**updates):
    result = {"event": "labeled", "label": {"name": gate.LABEL}, "id": 123,
              "created_at": DATE, "actor": {"id": gate.OWNER_ID, "login": gate.OWNER}}
    result.update(updates)
    return result


def hook():
    return {"action": "labeled", "label": {"name": gate.LABEL},
            "sender": {"id": gate.OWNER_ID, "login": gate.OWNER},
            "repository": {"id": gate.REPO_ID}, "pull_request": pr()}


def approval():
    return gate.approval_from_event(hook(), pr(), [label_event()], MAIN, 987, 1)


def run(path, number, **updates):
    result = {"path": path, "id": number, "event": "pull_request",
              "head_sha": HEAD, "status": "completed", "conclusion": "success",
              "pull_requests": [{"number": 892, "head": {"sha": HEAD},
                                 "base": {"ref": "main", "sha": MAIN}}]}
    result.update(updates)
    return result


def jobs(required, optional=()):
    return ([{"name": name, "status": "completed", "conclusion": "success"} for name in required]
            + [{"name": name, "status": "completed", "conclusion": "skipped"} for name in optional])


class MergeEligibilityTests(unittest.TestCase):
    def setUp(self):
        self.p = pr()
        self.files = [{"filename": DOC, "status": "modified"}]
        self.ci = [run(path, i) for i, path in enumerate(gate.CI_JOBS, 10)]
        self.job_map = {r["id"]: jobs(*gate.CI_JOBS[r["path"]]) for r in self.ci}
        self.deploy = [run(gate.DEPLOY, 100, event="push", head_branch="main", head_sha=MAIN)]
        self.job_map[100] = jobs(gate.DEPLOY_JOBS)
        self.api = Mock()
        self.api.events.return_value = [label_event()]
        self.api.approval.return_value = approval()
        self.api.regular_blob.return_value = True
        self.api.blob_sha.return_value = "d" * 40
        self.api.jobs.side_effect = lambda i: self.job_map[i]
        self.api.deploy_runs.return_value = self.deploy
        self.api.pr.return_value = copy.deepcopy(self.p)
        self.api.main.return_value = MAIN
        self.api.pages.side_effect = self.pages
        self.api.get.return_value = {"status": "diverged"}

    def pages(self, path, key=None):
        if path.endswith("/files"):
            return self.files
        if path.endswith("/reviews"):
            return []
        if path.startswith("actions/runs?"):
            return self.ci
        raise AssertionError(path)

    def report(self, **kwargs):
        return gate.evaluate(self.api, self.p, MAIN, [self.p], **kwargs)

    def hold(self, reason, decision="hold", **kwargs):
        report = self.report(**kwargs)
        self.assertEqual(report["decision"], decision, report)
        self.assertIn(reason, report["reason"], report)

    def test_eligible_docs_with_known_skips(self):
        result = self.report()
        self.assertEqual(result["decision"], "eligible", result)
        self.assertEqual(result["kit"], "not gated (owner asked first; needs-kit-testing holds)")
        self.assertEqual(set(result["ci_runs"]), {10, 11})
        self.assertEqual(result["deploy_run"], 100)

    def test_no_label(self):
        self.p["labels"] = []
        self.hold("label absent")

    def test_non_owner_or_bot_label(self):
        self.api.events.return_value = [label_event(actor={"id": 123, "login": "bot"})]
        self.hold("not applied by owner")

    def test_unlabel_then_relabel_invalidates_old_capture(self):
        self.api.events.return_value = [
            label_event(), label_event(event="unlabeled", id=124, created_at="2026-12-09T22:00:03Z"),
            label_event(id=125, created_at="2026-12-09T22:00:05Z"),
        ]
        self.hold("stale")

    def test_removed_label_event(self):
        self.api.events.return_value = [label_event(event="unlabeled")]
        self.hold("not applied by owner")

    def test_same_second_label_race(self):
        self.api.events.return_value = [label_event(event="unlabeled", id=122), label_event()]
        self.hold("ambiguous label transition")

    def test_force_push_back_to_old_head(self):
        self.api.events.return_value += [{"event": "head_ref_force_pushed", "id": 124,
                                          "created_at": "2026-12-09T22:00:01Z"}]
        self.hold("force-push")

    def test_base_retarget_away_and_back(self):
        self.api.events.return_value += [{"event": "base_ref_changed", "id": 124,
                                          "created_at": "2026-12-09T22:00:01Z"}]
        self.hold("base retarget")

    def test_head_update_requires_new_approval(self):
        self.p["head"]["sha"] = OTHER
        self.hold("stale exact-head")

    def test_base_update_requires_new_approval(self):
        self.p["base"]["sha"] = OTHER
        self.hold("base changed")

    def test_draft_closed_parked_conflicting_and_fork(self):
        for update in ({"draft": True}, {"state": "closed"}, {"title": "[PARKED] docs"},
                       {"mergeable": False}, {"mergeable_state": "unknown"},
                       {"head": {"sha": HEAD, "repo": {"id": 12}}}):
            with self.subTest(update=update):
                self.p = pr()
                self.p.update(update)
                self.assertEqual(self.report()["decision"], "hold")

    def test_hold_labels_and_override(self):
        for label in ("needs-kit-testing", "test-failed", "ci-full", "do-not-merge"):
            self.p["labels"] = [{"name": gate.LABEL}, {"name": label}]
            self.hold("blocking label")
        self.p = pr()
        self.hold("routing override", routing_off=True)

    def test_any_plain_path_is_in_scope(self):
        # Ivan 2026-12-10: every PR, not docs only; the owner is asked before the label goes on.
        for filename in ("battle/battle-sim.js", "scripts/test.md", "docs/agents/working-rules.md",
                         ".github/workflows/ci.yml", "AGENTS.md", "docs/reference/data.json"):
            with self.subTest(filename=filename):
                self.files = [{"filename": filename, "status": "modified"}]
                result = self.report()
                self.assertEqual(result["decision"], "eligible", result)

    def test_malformed_paths_hold(self):
        for filename in ("specs/006-lab/../tasks.md", "docs/reference//odd.md", "./x.js", ""):
            with self.subTest(filename=filename):
                self.files = [{"filename": filename, "status": "modified"}]
                self.hold("malformed path")

    def test_file_status_and_truncated_diff(self):
        for status in ("added", "removed"):
            self.files = [{"filename": DOC, "status": status}]
            self.assertEqual(self.report()["decision"], "eligible", status)
        self.files = [{"filename": DOC, "status": "renamed", "previous_filename": "docs/reference/old.md"}]
        self.assertEqual(self.report()["decision"], "eligible")
        self.files = [{"filename": DOC, "status": "renamed", "previous_filename": "../escape.md"}]
        self.hold("malformed path")
        self.files = [{"filename": DOC, "status": "copied"}]
        self.hold("unsupported file status")
        self.files = [{"filename": DOC, "status": "modified", "previous_filename": "x.md"}]
        self.hold("unexpected previous path")
        self.files = [{"filename": DOC, "status": "modified"}]
        self.p["changed_files"] = 2
        self.hold("truncated")
        self.p["changed_files"] = 0
        self.files = []
        self.hold("empty")

    def test_symlink_or_nonregular_files(self):
        self.api.regular_blob.return_value = False
        self.hold("regular file")

    def test_kit_requested_pr_holds_even_with_test_passed(self):
        self.files = [{"filename": "battle/battle-sim.js", "status": "modified"}]
        self.p["labels"].extend([{"name": "test-passed"}, {"name": "needs-kit-testing"}])
        self.hold("blocking label")

    def test_missing_workflow(self):
        self.ci.pop()
        self.hold("workflow missing", decision="wait")

    def test_other_pr_same_sha_does_not_count(self):
        self.ci[0]["pull_requests"][0]["number"] = 893
        self.hold("workflow missing", decision="wait")

    def test_old_base_workflow_does_not_count(self):
        self.ci[0]["pull_requests"][0]["base"]["sha"] = OTHER
        self.hold("stale base")

    def test_pending_cancelled_failed_and_latest_run_wins(self):
        for verdict in ("failure", "cancelled", "skipped", "timed_out"):
            self.ci[0]["conclusion"] = verdict
            self.hold("not green")
        self.ci[0]["conclusion"] = "success"
        self.ci.append(run(self.ci[0]["path"], 20, status="in_progress", conclusion=None))
        self.hold("not green", decision="wait")

    def test_required_job_cannot_be_skipped_and_missing_job_blocks(self):
        target = next(j for j in self.job_map[10] if j["name"] in gate.CI_JOBS[self.ci[0]["path"]][0])
        target["conclusion"] = "skipped"
        self.hold("unexpectedly skipped")
        self.job_map[10].remove(target)
        self.hold("jobs missing")

    def test_extra_workflow_failure_holds(self):
        self.ci.append(run(".github/workflows/extra.yml", 50, conclusion="failure"))
        self.hold("another exact-head")

    def test_deploy_queued_failed_or_upload_skipped(self):
        self.deploy[0]["status"] = "in_progress"
        self.hold("deploy is still running", decision="wait")
        self.deploy[0]["status"] = "completed"
        self.deploy[0]["conclusion"] = "failure"
        self.hold("deploy missing or not green")
        self.deploy[0]["conclusion"] = "success"
        next(j for j in self.job_map[100] if j["name"] == "Upload Battle Sim AI lab")["conclusion"] = "skipped"
        self.hold("unexpectedly skipped")

    def test_deploy_other_sha_and_concurrent_deploy(self):
        self.deploy[0]["head_sha"] = OTHER
        self.hold("deploy missing", decision="wait")
        self.deploy[0]["head_sha"] = MAIN
        self.deploy.append(run(gate.DEPLOY, 101, event="push", head_branch="main",
                               head_sha=OTHER, status="in_progress", conclusion=None))
        self.hold("deploy is still running", decision="wait")

    def test_blocking_reviews(self):
        gate.require_reviews([{"id": 1, "user": {"id": 7}, "state": "APPROVED"}])
        with self.assertRaisesRegex(gate.EvidenceError, "changes-requested"):
            gate.require_reviews([{"id": 1, "user": {"id": 7}, "state": "CHANGES_REQUESTED"},
                                  {"id": 2, "user": {"id": 7}, "state": "COMMENTED"}])
        gate.require_reviews([{"id": 1, "user": {"id": 7}, "state": "CHANGES_REQUESTED"},
                              {"id": 2, "user": {"id": 7}, "state": "APPROVED"}])

    def test_stacked_pr_holds(self):
        other = pr()
        other["number"] = 999
        other["head"]["sha"] = OTHER
        self.api.get.return_value = {"status": "ahead"}
        result = gate.evaluate(self.api, self.p, MAIN, [self.p, other])
        self.assertEqual(result["decision"], "hold")
        self.assertIn("stacked", result["reason"])

    def test_changed_during_report(self):
        self.api.pr.return_value["head"]["sha"] = OTHER
        self.hold("changed while")
        self.api.pr.return_value = copy.deepcopy(self.p)
        self.api.main.return_value = OTHER
        self.hold("changed while")

    def test_queue_is_deterministic(self):
        for order in ([4, 2, 8], [8, 2, 4], [2, 4, 8]):
            result = gate.queue_reports([{"pr": n, "decision": "eligible", "reason": "ok"} for n in order])
            self.assertEqual([x["pr"] for x in result if x["decision"] == "eligible"], [2])
            self.assertEqual(len([x for x in result if x["decision"] == "wait"]), 2)

    def test_capture_event_actor_timestamp_and_head(self):
        for update in ({"sender": {"id": 123}}, {"action": "synchronize"}, {"repository": {"id": 123}}):
            h = hook()
            h.update(update)
            with self.assertRaises(gate.EvidenceError):
                gate.approval_from_event(h, self.p, [label_event()], MAIN, 987, 1)
        h = hook()
        h["pull_request"]["head"]["sha"] = OTHER
        with self.assertRaisesRegex(gate.EvidenceError, "head/base changed"):
            gate.approval_from_event(h, self.p, [label_event()], MAIN, 987, 1)
        h = hook()
        h["pull_request"]["updated_at"] = "2026-12-09T21:59:00Z"
        with self.assertRaisesRegex(gate.EvidenceError, "bound to label event"):
            gate.approval_from_event(h, self.p, [label_event()], MAIN, 987, 1)

    def test_artifact_provenance(self):
        artifact = {"workflow_run": {"id": 987}}
        trusted = {"id": 987, "path": gate.REPORTER, "event": "pull_request",
                   "status": "completed", "conclusion": "success", "run_attempt": 1,
                   "actor": {"id": gate.OWNER_ID}, "head_sha": HEAD, "head_branch": "docs-branch",
                   "repository": {"id": gate.REPO_ID}, "head_repository": {"id": gate.REPO_ID},
                   "pull_requests": [{"number": 892, "head": self.p["head"], "base": self.p["base"]}]}
        gate.trusted_capture(trusted, approval(), artifact)
        for update in ({"event": "pull_request_target"}, {"pull_requests": []}, {"path": ".github/workflows/ci.yml"},
                       {"actor": {"id": 123}}, {"head_sha": OTHER},
                       {"head_branch": "untrusted"}, {"run_attempt": 2}, {"status": "in_progress"}):
            with self.subTest(update=update):
                with self.assertRaises(gate.EvidenceError):
                    gate.trusted_capture(dict(trusted, **update), approval(), artifact)

    def test_pr_must_have_unmodified_reporter_and_script(self):
        self.api.blob_sha.side_effect = lambda sha, path, cache: "e" * 40 if sha == HEAD else "d" * 40
        self.hold("differs from trusted main")

    def test_reporter_is_never_a_required_pr_check(self):
        self.ci.append(run(gate.REPORTER, 77, status="in_progress", conclusion=None))
        self.assertEqual(self.report()["decision"], "eligible")

    def test_report_workflow_has_only_read_permissions_and_trusted_checkout(self):
        path = Path(__file__).resolve().parents[1] / gate.REPORTER
        text = path.read_text()
        # Keep the fast always-run test stdlib-only.
        self.assertIn("permissions:\n  contents: read\n  pull-requests: read\n  issues: read\n  actions: read\n", text)
        self.assertNotIn(": write", text)
        self.assertIn("ref: ${{ github.event.pull_request.base.sha || github.workflow_sha }}", text)
        self.assertNotIn("pull_request_target:", text)
        self.assertIn("persist-credentials: false", text)
        self.assertNotIn("github.event.pull_request.head.sha", text)


if __name__ == "__main__":
    unittest.main()
