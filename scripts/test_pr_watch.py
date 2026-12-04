#!/usr/bin/env python3
"""Unit tests for pr_watch.py's pure review logic (no GitHub, no browser)."""
import importlib.util
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

spec = importlib.util.spec_from_file_location("pr_watch", Path(__file__).with_name("pr_watch.py"))
pr_watch = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pr_watch)


class BodySpanTests(unittest.TestCase):
    def test_function_declaration(self):
        src = "function f(a, b) { return a + b; }"
        span = pr_watch.body_span(src)
        self.assertEqual(src[span[0]:span[1]], "{ return a + b; }")

    def test_method_and_assignment(self):
        src = "obj.m = function (a) { if (a) { return 1; } return 0; };"
        span = pr_watch.body_span(src)
        self.assertEqual(src[span[0]:span[1]], "{ if (a) { return 1; } return 0; }")

    def test_arrow_block_and_expression(self):
        src = "const f = (x) => { return x * 2; };"
        span = pr_watch.body_span(src)
        self.assertEqual(src[span[0]:span[1]], "{ return x * 2; }")
        src = "const f = (x) => x * 2"
        span = pr_watch.body_span(src)
        self.assertEqual(src[span[0]:span[1]], "x * 2")

    def test_braces_inside_strings_and_comments(self):
        src = 'function f(a) { const s = "}"; /* } */ return a; }'
        span = pr_watch.body_span(src)
        self.assertEqual(src[span[0]:span[1]], '{ const s = "}"; /* } */ return a; }')

    def test_trivial_body(self):
        self.assertTrue(pr_watch.trivial_body("{ return undefined; }"))
        self.assertTrue(pr_watch.trivial_body("{}"))
        self.assertFalse(pr_watch.trivial_body("{ return a + 1; }"))


class DiffTests(unittest.TestCase):
    def test_name_status(self):
        self.assertEqual(
            pr_watch.parse_name_status("A\tnew.js\nM\told.js\nD\tgone.js\nR100\ta.js\tb.js"),
            [{"status": "A", "path": "new.js"}, {"status": "M", "path": "old.js"},
             {"status": "D", "path": "gone.js"}, {"status": "R", "path": "b.js"}],
        )

    def test_added_removed_and_ranges(self):
        diff = (
            "diff --git a/x.js b/x.js\n"
            "--- a/x.js\n"
            "+++ b/x.js\n"
            "@@ -1,2 +1,3 @@\n"
            " keep\n"
            "-old line\n"
            "+<<<<<<< HEAD\n"
            "+Math.random()\n"
            " tail\n"
        )
        self.assertEqual(pr_watch.parse_added_lines(diff),
                         {"x.js": [(2, "<<<<<<< HEAD"), (3, "Math.random()")]})
        self.assertEqual(pr_watch.parse_removed_lines(diff), {"x.js": ["old line"]})
        self.assertEqual(pr_watch.parse_changed_ranges(diff), {"x.js": [(1, 3)]})

    def test_normalize_code_ignores_comments_and_space(self):
        self.assertEqual(
            pr_watch.normalize_code("  assert.ok(x);  // note"),
            "assert.ok(x);",
        )
        self.assertEqual(
            pr_watch.normalize_code("assert.ok( x,  'm' );"),
            "assert.ok( x, 'm' );",
        )


class GapTests(unittest.TestCase):
    def test_gap_output_formats(self):
        out = (
            "  GAP   alert-hold loses the target (state=advance)\n"
            "  PASS  x (gap capture-phase not shown on this seed)\n"
            "GAP blocked-report foo :: assertion msg\n"
            "CLOSED screen-on-post: done\n"
            "controller gap nearby-cover is closed: passes\n"
        )
        self.assertEqual(pr_watch.gap_output_ids(out), {"alert-hold", "blocked-report"})
        self.assertEqual(pr_watch.gap_pass_ids(out), {"capture-phase"})
        self.assertEqual(pr_watch.closed_gap_ids(out), {"screen-on-post", "nearby-cover"})

    def test_gap_ids_in_source(self):
        src = "H.controllerGap('a-b', 'n', fn); gapCheck('c-d', 'n', ok, d);"
        self.assertEqual(pr_watch.gap_ids_in(src), {"a-b", "c-d"})

    def test_setup_error_is_broken(self):
        src = "H.controllerGap('g1', 'n', () => { assert.ok(false, 'intended'); });"
        out = "GAP g1 n :: Cannot read properties of undefined (reading 'x')"
        findings = pr_watch.gap_failure_findings("t.js", src, out)
        self.assertEqual([f["key"] for f in findings], ["gap-setup-error:t.js:g1"])

    def test_assertion_failure_is_not_a_setup_error(self):
        src = "H.controllerGap('g1', 'n', () => { assert.ok(false, 'intended message'); });"
        out = "GAP g1 n :: intended message"
        self.assertEqual(pr_watch.gap_failure_findings("t.js", src, out), [])

    def test_default_node_assertion_message_is_not_wrong_assertion(self):
        src = "H.controllerGap('g1', 'n', () => { assert.equal(a, b); });"
        out = "GAP g1 n :: Expected values to be strictly equal:\n+ actual - expected"
        self.assertEqual(pr_watch.gap_failure_findings("t.js", src, out), [])

    def test_declared_gap_that_never_ran(self):
        src = "H.controllerGap('g1', 'n', fn);"
        findings = pr_watch.gap_failure_findings("t.js", src, "nothing here")
        self.assertEqual([f["key"] for f in findings], ["gap-not-run:t.js:g1"])

    def test_closed_gap_is_reported(self):
        src = "H.controllerGap('g1', 'n', fn);"
        findings = pr_watch.gap_failure_findings("t.js", src, "controller gap g1 is closed: passes")
        self.assertEqual([f["key"] for f in findings], ["gap-closed:t.js:g1"])

    def test_python_fixture_strings_are_not_gap_declarations(self):
        src = "src = \"H.controllerGap('a-b', 'n', fn);\""
        self.assertEqual(pr_watch.gap_failure_findings("test_x.py", src, "Ran 3 tests\nOK"), [])


class AssertionParseTests(unittest.TestCase):
    def test_multiline_assertion_names_and_message(self):
        src = """
assert.equal(
  root.BattleEngagement.stateOf(man).state,
  'alert',
  'he holds the sector (state=' + state + ')'
);
assert.ok(controlled(root, battle, us) && controlled(root, battle, ge), 'both squads are controlled');
"""
        self.assertEqual(pr_watch.assertion_called_names(src), {"stateOf", "controlled"})
        self.assertEqual(
            pr_watch.assertion_messages(src),
            ["he holds the sector (state=", "both squads are controlled"],
        )

    def test_strings_are_not_calls(self):
        src = "assert.ok(x, 'the squad (post) is on');"
        self.assertEqual(pr_watch.assertion_called_names(src), set())


class StaticFindingTests(unittest.TestCase):
    def test_conflict_rng_console_and_missing_test(self):
        files = [{"status": "A", "path": "battle/x.js"}]
        added = {"battle/x.js": [(1, "<<<<<<< HEAD"), (2, "Math.random()"), (3, "console.log('x')")]}
        keys = {f["key"] for f in pr_watch.static_findings(files, added, {"battle/x.js"})}
        self.assertIn("conflict-marker:battle/x.js:1", keys)
        self.assertIn("rng:battle/x.js:2", keys)
        self.assertIn("console:battle/x.js:3", keys)
        self.assertIn("no-test-for-code", keys)

    def test_only_in_test_is_broken(self):
        files = [{"status": "M", "path": "tools/ai-sim-harness/x-check.js"}]
        added = {"tools/ai-sim-harness/x-check.js": [(4, "test.only('x', fn);")]}
        keys = {f["key"] for f in pr_watch.static_findings(files, added, set())}
        self.assertIn("only-test:tools/ai-sim-harness/x-check.js:4", keys)

    def test_code_patterns_inside_strings_are_ignored(self):
        files = [{"status": "M", "path": "scripts/test_pr_watch.py"}]
        added = {"scripts/test_pr_watch.py": [
            (4, 'added = {"x": [(1, "test.only(\'x\', fn);")]}'),
            (5, 'added = {"battle/x.js": [(2, "Math.random()")]}'),
        ]}
        keys = {f["key"] for f in pr_watch.static_findings(files, added, set())}
        self.assertNotIn("only-test:scripts/test_pr_watch.py:4", keys)
        self.assertNotIn("rng:battle/x.js:2", keys)


class MutationSelectionTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "battle").mkdir()
        (self.root / "tools/ai-sim-harness").mkdir(parents=True)
        self.feature = self.root / "battle" / "feature.js"
        self.feature.write_text(
            "function used(a) { const delta = 1; const result = a + delta; return result; }\n"
            "function unused(a) { const factor = 2; const result = a * factor; return result; }\n"
            "function helper(a) { const left = used(a); const right = unused(a); return left + right; }\n"
            "module.exports = { helper };\n"
        )
        self.test_rel = "tools/ai-sim-harness/feature-check.js"
        (self.root / self.test_rel).write_text("// test\n")

    def tearDown(self):
        self.tmp.cleanup()

    def funcs(self):
        src = self.feature.read_text()
        out = []
        for name in ("used", "unused", "helper"):
            start = src.index("function " + name)
            end = src.index("\n", start)
            out.append({"file": str(self.feature), "name": name, "start": start, "end": end})
        return out

    def test_only_changed_ranges_are_mutated(self):
        test_src = "const result = feature.helper(1);\nassert.equal(result, 3);\n"
        mutants = pr_watch.select_mutants(
            test_src, self.test_rel, self.funcs(), {"battle/feature.js"},
            {"battle/feature.js": [(1, 1)]}, self.root, 10,
        )
        self.assertEqual([m["short"] for m in mutants], ["used"])

    def test_assertion_called_function_is_mutated(self):
        test_src = "assert.equal(feature.helper(1), 3, 'helper result');\n"
        mutants = pr_watch.select_mutants(
            test_src, self.test_rel, self.funcs(), set(), {}, self.root, 10,
        )
        self.assertEqual([m["short"] for m in mutants], ["helper"])

    def test_alias_target_is_mutated(self):
        eng = self.root / "battle" / "eng.js"
        eng.write_text(
            "function state(s) { const current = s.state; return { state: current }; }\n"
            "const api = { stateOf: state };\n"
        )
        src = eng.read_text()
        start = src.index("function state")
        funcs = [{"file": str(eng), "name": "state", "start": start,
                  "end": src.index("\n", start)}]
        test_src = "assert.equal(root.BattleEngagement.stateOf(man).state, 'alert', 'holds');\n"
        mutants = pr_watch.select_mutants(
            test_src, self.test_rel, funcs, set(), {}, self.root, 10,
        )
        self.assertEqual([m["short"] for m in mutants], ["state"])

    def test_mutate_file_replaces_body(self):
        src = self.feature.read_text()
        start = src.index("function used")
        end = src.index("\n", start)
        original, mutated = pr_watch.mutate_file(str(self.feature), start, end)
        self.assertEqual(original, src)
        self.assertIn("function used(a) { return undefined; }", mutated)
        self.assertNotIn("return a + 1", mutated)


class EnvironmentTests(unittest.TestCase):
    def test_clean_env_drops_tokens_and_preloads(self):
        host = {
            "PATH": "/usr/bin",
            "HOME": "/home/test",
            "LANG": "en_US.UTF-8",
            "GH_TOKEN": "secret",
            "GITHUB_TOKEN": "secret",
            "NODE_OPTIONS": "--require /host/preload.js",
            "NODE_PATH": "/host/modules",
            "AWS_SECRET_ACCESS_KEY": "secret",
        }
        with mock.patch.dict(os.environ, host, clear=True):
            env = pr_watch.clean_env()
        self.assertEqual(env["PATH"], "/usr/bin")
        self.assertEqual(env["HOME"], "/home/test")
        self.assertEqual(env["LANG"], "en_US.UTF-8")
        for key in ("GH_TOKEN", "GITHUB_TOKEN", "NODE_OPTIONS", "NODE_PATH", "AWS_SECRET_ACCESS_KEY"):
            self.assertNotIn(key, env)

    def test_host_paths_are_redacted(self):
        text = str(pr_watch.REPO) + "/x " + str(Path.home()) + "/y"
        red = pr_watch.redact(text)
        self.assertNotIn(str(pr_watch.REPO), red)
        self.assertNotIn(str(Path.home()), red)
        self.assertIn("<repo>", red)
        self.assertIn("<home>", red)


class MovementTests(unittest.TestCase):
    def test_new_pr_is_a_review_reason(self):
        reasons, notes = pr_watch.movement({"headRefOid": "a"}, None, "me")
        self.assertEqual(reasons, ["new PR"])
        self.assertEqual(notes, [])

    def test_new_head_is_a_review_reason(self):
        pr = {"headRefOid": "b", "state": "OPEN", "isDraft": False, "comments": []}
        prev = {"head": "a", "state": "OPEN", "isDraft": False, "comment_ids": []}
        reasons, notes = pr_watch.movement(pr, prev, "me")
        self.assertEqual(reasons, ["new commits a..b"])
        self.assertEqual(notes, [])

    def test_foreign_comment_is_a_note_not_a_review(self):
        pr = {"headRefOid": "b", "state": "OPEN", "isDraft": False,
              "comments": [{"id": "c2", "author": {"login": "cursor"}, "body": "review"}]}
        prev = {"head": "b", "state": "OPEN", "isDraft": False, "comment_ids": ["c1"]}
        reasons, notes = pr_watch.movement(pr, prev, "me")
        self.assertEqual(reasons, [])
        self.assertIn("cursor", notes[0])

    def test_own_marker_comment_is_not_movement(self):
        pr = {"headRefOid": "b", "state": "OPEN", "isDraft": False,
              "comments": [{"id": "c2", "author": {"login": "cursor"},
                            "body": "<!-- pr-watch --> findings"}]}
        prev = {"head": "b", "state": "OPEN", "isDraft": False, "comment_ids": ["c1"]}
        reasons, notes = pr_watch.movement(pr, prev, "me")
        self.assertEqual(reasons, [])
        self.assertEqual(notes, [])


class CommentTests(unittest.TestCase):
    HEAD = "a" * 40

    def test_clean_comment_is_good_to_test_and_signed(self):
        body = pr_watch.compose_comment({}, self.HEAD, "b" * 40, [], ["- `x` → 0"], "")
        self.assertIn("Good to test", body)
        self.assertIn("– Ergo", body)

    def test_broken_finding_is_not_good_to_test(self):
        f = pr_watch.finding("k", "BROKEN", "Something broke", "evidence", "fix it")
        body = pr_watch.compose_comment({}, self.HEAD, "b" * 40, [f], [], "")
        self.assertIn("### BROKEN: Something broke", body)
        self.assertNotIn("Good to test", body)
        self.assertIn("– Ergo", body)

    def test_note_only_is_good_to_test(self):
        f = pr_watch.finding("n", "NOTE", "A note", "evidence", "consider it")
        body = pr_watch.compose_comment({}, self.HEAD, "b" * 40, [f], [], "")
        self.assertIn("Good to test", body)
        self.assertIn("### NOTE: A note", body)
        self.assertIn("– Ergo", body)

    def test_comment_decision(self):
        head = self.HEAD
        self.assertEqual(pr_watch.comment_decision([], "", head), "post")
        self.assertEqual(
            pr_watch.comment_decision([], f"<!-- pr-watch:head={head} -->", head),
            "already-commented",
        )
        broken = pr_watch.finding("k", "BROKEN", "t", "e", "fix")
        self.assertEqual(pr_watch.comment_decision([broken], "", head), "post")
        self.assertEqual(
            pr_watch.comment_decision([broken], "<!-- pr-watch:finding:k -->", head),
            "covered",
        )
        note = pr_watch.finding("n", "NOTE", "t", "e", "fix")
        self.assertEqual(
            pr_watch.comment_decision([note], "<!-- pr-watch:finding:n -->", head),
            "post",
        )


class DedupeTests(unittest.TestCase):
    def test_marker_and_keyword_groups(self):
        f = pr_watch.finding("k", "GAP", "t", "e", "fix", keywords=[["gap-id"], ["already", "duplicate"]])
        self.assertTrue(pr_watch.already_covered(f, "<!-- pr-watch:finding:k -->"))
        self.assertTrue(pr_watch.already_covered(f, "gap-id is already pinned"))
        self.assertFalse(pr_watch.already_covered(f, "gap-id is discussed"))
        self.assertFalse(pr_watch.already_covered(f, ""))


if __name__ == "__main__":
    unittest.main()
