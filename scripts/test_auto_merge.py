import unittest
from unittest.mock import Mock, patch

import auto_merge as am
import merge_eligibility as gate

HEAD = "b" * 40
DATE = "2026-12-10T17:00:00Z"


def pr(**updates):
    result = {
        "number": 911, "node_id": "PR_x", "state": "open", "draft": False, "title": "Fix typo",
        "base": {"ref": "main", "sha": "a" * 40, "repo": {"id": gate.REPO_ID}},
        "head": {"ref": "fix", "sha": HEAD, "repo": {"id": gate.REPO_ID}},
        "changed_files": 1, "deletions": 3, "labels": [{"name": gate.LABEL}],
        "mergeable": True, "mergeable_state": "blocked", "auto_merge": None,
    }
    result.update(updates)
    return result


def label_event(event="labeled", id_=10, login=gate.OWNER, uid=gate.OWNER_ID):
    return {"event": event, "label": {"name": gate.LABEL}, "id": id_, "created_at": f"2026-12-10T17:00:{id_:02d}Z",
            "actor": {"id": uid, "login": login}}


def api(files=None, events=None, reviews=None, checks=None):
    fake = Mock()
    fake.events.return_value = events if events is not None else [label_event()]

    def pages(path, key=None):
        if path.endswith("/files"):
            return files if files is not None else [{"filename": "docs/a.md", "status": "modified"}]
        if path.endswith("/reviews"):
            return reviews or []
        if "check-runs" in path:
            return checks or []
        raise AssertionError(path)
    fake.pages.side_effect = pages
    return fake


class DecideTest(unittest.TestCase):
    def test_arms_quick_labelled_pr(self):
        self.assertEqual(am.decide(pr(), api()), ("arm", "all guards pass"))

    def test_already_armed_is_left(self):
        self.assertEqual(am.decide(pr(auto_merge={"merge_method": "squash"}), api())[0], "leave")

    def test_unlabelled_hand_armed_pr_is_left_alone(self):
        p = pr(labels=[], auto_merge={"merge_method": "squash"})
        self.assertEqual(am.decide(p, api(events=[]))[0], "leave")

    def test_label_removed_disarms(self):
        p = pr(labels=[], auto_merge={"merge_method": "squash"})
        events = [label_event(), label_event("unlabeled", 11)]
        self.assertEqual(am.decide(p, api(events=events))[0], "disarm")

    def test_every_hold_label_holds_and_disarms(self):
        for hold in sorted(gate.HOLD_LABELS):
            p = pr(labels=[{"name": gate.LABEL}, {"name": hold}])
            self.assertEqual(am.decide(p, api())[0], "leave", hold)
            p["auto_merge"] = {"merge_method": "squash"}
            self.assertEqual(am.decide(p, api())[0], "disarm", hold)

    def test_kit_pass_rearms(self):
        held = pr(labels=[{"name": gate.LABEL}, {"name": "needs-kit-testing"}])
        self.assertEqual(am.decide(held, api())[0], "leave")
        passed = pr(labels=[{"name": gate.LABEL}, {"name": "test-passed"}])
        self.assertEqual(am.decide(passed, api())[0], "arm")

    def test_pr_guards(self):
        cases = {
            "draft": pr(draft=True),
            "fork": pr(head={"ref": "x", "sha": HEAD, "repo": {"id": 1}}),
            "parked": pr(title="[PARKED] thing"),
            "braid": pr(title="[DRAFT] BRAID: lab (do not merge)"),
            "base": pr(base={"ref": "dev", "sha": "a" * 40, "repo": {"id": gate.REPO_ID}}),
            "conflict": pr(mergeable=False),
            "deletions": pr(deletions=am.MAX_DELETIONS + 1),
            "sprawl": pr(changed_files=am.MAX_CHANGED_FILES + 1),
        }
        for name, case in cases.items():
            self.assertEqual(am.decide(case, api())[0], "leave", name)

    def test_guarded_paths_hold(self):
        for path in (".github/workflows/deploy-50webs-php.yml", ".github/CODEOWNERS",
                     "scripts/auto_merge.py", "scripts/merge_eligibility.py",
                     "scripts/classify_ci_risk.py", "tools/ai-sim-harness/sim-deps.json",
                     "battle/state/github-token.php", "config/.env", "keys/deploy.pem",
                     "battle/secrets.json"):
            files = [{"filename": path, "status": "modified"}]
            decision = am.decide(pr(), api(files=files))
            self.assertEqual(decision[0], "leave", path)
            self.assertIn("guarded path", decision[1])

    def test_rename_out_of_guarded_path_holds(self):
        files = [{"filename": "docs/x.yml", "previous_filename": ".github/workflows/ci.yml", "status": "renamed"}]
        self.assertEqual(am.decide(pr(), api(files=files))[0], "leave")

    def test_ordinary_paths_pass(self):
        for path in ("battle/js/17-soldier-mind.js", "docs/agents/ci/workflows.md", "specs/005/x.md"):
            files = [{"filename": path, "status": "modified"}]
            self.assertEqual(am.decide(pr(), api(files=files))[0], "arm", path)

    def test_many_deleted_files_hold(self):
        files = [{"filename": f"docs/{i}.md", "status": "removed"} for i in range(am.MAX_REMOVED_FILES + 1)]
        self.assertEqual(am.decide(pr(changed_files=len(files)), api(files=files))[0], "leave")

    def test_incomplete_diff_holds(self):
        self.assertEqual(am.decide(pr(changed_files=2), api())[0], "leave")

    def test_label_must_come_from_owner_account(self):
        events = [label_event(login="someone", uid=5)]
        self.assertEqual(am.decide(pr(), api(events=events))[0], "leave")

    def test_force_push_after_label_holds(self):
        events = [label_event(), {"event": "head_ref_force_pushed", "id": 20, "created_at": "2026-12-10T17:01:00Z"}]
        self.assertEqual(am.decide(pr(), api(events=events))[0], "leave")

    def test_changes_requested_holds(self):
        reviews = [{"id": 1, "state": "CHANGES_REQUESTED", "user": {"id": 7}}]
        self.assertEqual(am.decide(pr(), api(reviews=reviews))[0], "leave")

    def test_red_check_holds_pending_does_not(self):
        red = [{"name": "Syntax", "status": "completed", "conclusion": "failure"}]
        self.assertEqual(am.decide(pr(), api(checks=red))[0], "leave")
        pending = [{"name": "Syntax", "status": "in_progress", "conclusion": None},
                   {"name": "preview", "status": "completed", "conclusion": "skipped"}]
        self.assertEqual(am.decide(pr(), api(checks=pending))[0], "arm")


class ActTest(unittest.TestCase):
    def test_clean_pr_merges_with_pinned_head(self):
        with patch.object(am, "gh", return_value=(True, "")) as call:
            self.assertEqual(am.act(pr(mergeable_state="clean"), "arm"), "merged")
        args = call.call_args[0][0]
        self.assertIn("sha=" + HEAD, args)
        self.assertIn("merge_method=squash", args)

    def test_pending_pr_arms_native_auto_merge(self):
        with patch.object(am, "gh", return_value=(True, "")) as call:
            self.assertEqual(am.act(pr(), "arm"), "native auto-merge armed")
        args = call.call_args[0][0]
        self.assertEqual(args[0], "graphql")
        self.assertIn("oid=" + HEAD, args)

    def test_clean_status_refusal_falls_back_to_pinned_merge(self):
        replies = [(False, "Pull request is in clean status"), (True, "")]
        with patch.object(am, "gh", side_effect=replies) as call:
            self.assertEqual(am.act(pr(mergeable_state="unknown"), "arm"), "merged")
        self.assertIn("sha=" + HEAD, call.call_args[0][0])

    def test_disarm(self):
        with patch.object(am, "gh", return_value=(True, "")) as call:
            self.assertEqual(am.act(pr(), "disarm"), "disarmed")
        self.assertIn("disablePullRequestAutoMerge", " ".join(call.call_args[0][0]))


if __name__ == "__main__":
    unittest.main()
