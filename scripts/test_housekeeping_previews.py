"""Offline tests. The fake FTP server records every mutation."""
import json
import unittest
from datetime import datetime, timezone
from unittest.mock import patch

import housekeeping_previews as job

SHA = "a" * 40
OLD = "2026-01-01T01:00:00Z"
NEW = "2026-01-02T09:00:00Z"
CUTOFF = datetime(2026, 1, 2, tzinfo=timezone.utc)
PR = dict(number=1201, head="work/Braid-Check", state="closed", sha=SHA,
          closed_at=OLD, repo=job.REPO, base="experiment/braid-solid-world", base_sha="b" * 40)
SITE = "preview/pr-1201"
WEB = "defold/work-braid-check"
BUILD = dict(sha=SHA, ref=SHA, builtAt=OLD, variant="release")
PREVIEW = dict(sha=SHA, ref=SHA, deployedAt=OLD)


class Host:
    def __init__(self):
        self.root = "bound-by-glory"
        self.entries = {
            ".": {"preview": "dir", "defold": "dir", "Assets": "dir", "battle_sim.php": "file"},
            "preview": {"pr-1201": "dir", "pr-905": "dir", "ref-123": "dir"},
            SITE: {"braid": "dir", "preview.json": "file", "labs": "dir", "Assets": "dir"},
            SITE + "/braid": {"lab.js": "file", "sprites": "dir"},
            SITE + "/braid/sprites": {"atlas.webp": "file"},
            "defold": {"work-braid-check": "dir", "experiment-braid-solid-world": "dir"},
            WEB: {"build.json": "file", "debug": "dir", "game.wasm": "file", ".htaccess": "file"},
            WEB + "/debug": {"build.json": "file", "game.wasm": "file"},
        }
        self.data = {SITE + "/preview.json": PREVIEW.copy(), WEB + "/build.json": BUILD.copy(),
                     WEB + "/debug/build.json": dict(BUILD, variant="debug")}
        self.writes = []
        self.started = False

    def cwd(self, root):
        assert root == self.root
        self.started = True

    def mlsd(self, path):
        entries = self.entries[path] if self.started else {self.root: "dir"}
        return [(name, {"type": kind, "size": "300"}) for name, kind in entries.items()]

    def retrbinary(self, cmd, callback):
        callback(json.dumps(self.data[cmd.removeprefix("RETR ")]).encode())

    def delete(self, path):
        parent, name = path.rsplit("/", 1)
        assert self.entries[parent].pop(name) == "file"
        self.writes.append(path)

    def rmd(self, path):
        assert self.entries.pop(path) == {}
        parent, name = path.rsplit("/", 1)
        assert self.entries[parent].pop(name) == "dir"
        self.writes.append(path)


class Retention(unittest.TestCase):
    def setUp(self):
        self.ftp = Host()
        self.unmodified = patch.object(job, "unchanged", return_value=True)
        self.unmodified.start()
        self.addCleanup(self.unmodified.stop)

    def run_job(self, apply=True, opened=(), busy=False):
        with patch.object(job, "pulls", side_effect=lambda state="all": [PR] if state == "all" else opened), \
             patch.object(job, "deploying", return_value=busy), patch.object(job, "report") as log:
            job.sweep(self.ftp, self.ftp.root, CUTOFF, apply)
            return str(log.call_args_list)

    def managed(self, name="work-braid-check", debug=False, when=OLD):
        host = self.ftp = Host()
        host.entries["."].pop("preview")
        host.entries["defold"] = {name: "dir", "shared": "dir"}
        path = "defold/" + name
        entries = {"index.html": ["0"*64, 300]}
        host.entries[path] = {"index.html": "file", "build.json": "file", job.INDEX: "file"}
        if debug:
            host.entries[path]["debug"] = "dir"
            host.entries[path + "/debug"] = {"build.json": "file", "index.html": "file"}
            entries["debug/index.html"] = ["1"*64, 300]
        digest = job.hashlib.sha256(json.dumps(entries).encode()).hexdigest()
        marker = dict(BUILD, publisher=job.PUBLISHER, slug=name, debug=debug,
                      builtAt=when, filesSha256=digest)
        host.data[path + "/" + job.INDEX] = entries
        host.data[path + "/build.json"] = marker
        if debug:
            host.data[path + "/debug/build.json"] = dict(marker, variant="debug")
        return path

    def test_managed_release_and_debug(self):
        for debug in (False, True):
            path = self.managed(debug=debug)
            self.run_job()
            self.assertIn(path, self.ftp.writes)
            self.assertEqual(self.ftp.entries["defold"], {"shared": "dir"})

    def test_missing_or_unexpected_debug(self):
        for debug in (False, True):
            path = self.managed(debug=debug)
            self.ftp.data[path + "/build.json"]["debug"] = not debug
            self.run_job()
            self.assertFalse(self.ftp.writes)

    def test_expired_custom_slug_and_dry_run(self):
        path = self.managed("custom", when="2025-12-01T01:00:00Z")
        self.assertIn("(expired)", self.run_job(apply=False))
        self.assertFalse(self.ftp.writes)
        self.ftp.started = False
        self.run_job()
        self.assertIn(path, self.ftp.writes)

    def test_custom_protections(self):
        self.managed("custom")
        self.run_job()
        self.assertFalse(self.ftp.writes)
        for change in (dict(base_sha=SHA), dict(head="custom"), dict(base="custom")):
            self.managed("custom", when="2025-12-01T01:00:00Z")
            active = dict(PR, state="open", number=2000, head="other", sha="c"*40)
            active.update(change)
            with patch.object(job, "pulls", side_effect=[[PR], [PR, active]]):
                job.sweep(self.ftp, self.ftp.root, CUTOFF, True)
            self.assertFalse(self.ftp.writes)

    def test_bad_inventory_or_foreign_file(self):
        for case in ("extra", "digest", "slug", "legacy"):
            path = self.managed()
            if case == "extra":
                self.ftp.entries[path]["private.txt"] = "file"
            elif case == "legacy":
                self.ftp.data[path + "/build.json"] = BUILD.copy()
            else:
                self.ftp.data[path + "/build.json"]["filesSha256" if case == "digest" else "slug"] = "wrong"
            self.run_job()
            self.assertFalse(self.ftp.writes)

    def test_default_dry_run(self):
        with patch.object(job, "pulls", return_value=[PR]), patch.object(job, "report") as log:
            job.sweep(self.ftp, self.ftp.root, CUTOFF)
        self.assertIn("Would remove", str(log.call_args_list))
        self.assertFalse(self.ftp.writes)

    def test_exact_scope_and_repeat(self):
        self.run_job()
        self.assertIn(WEB + "/debug/game.wasm", self.ftp.writes)
        self.assertIn(WEB, self.ftp.writes)
        self.assertIn(SITE + "/braid/sprites/atlas.webp", self.ftp.writes)
        self.assertEqual(set(self.ftp.entries[SITE]), {"preview.json", "Assets", "labs"})
        self.assertTrue(all(x.startswith(SITE + "/braid") or x.startswith(WEB) for x in self.ftp.writes))
        self.ftp.started = False
        self.ftp.writes.clear()
        self.run_job()
        self.assertFalse(self.ftp.writes)

    def test_invalid_root(self):
        with patch.object(job, "pulls", return_value=[PR]), self.assertRaises(ValueError):
            job.sweep(self.ftp, "../", CUTOFF, True)
        self.assertFalse(self.ftp.started)

    def test_no_unverified_pr(self):
        for changes in (dict(state="open"), dict(closed_at=NEW), dict(closed_at=None),
                        dict(sha="e" * 40), dict(repo="fork/repo"), dict(number=905)):
            self.assertIsNone(job.owner("preview", "pr-1201", PREVIEW, [dict(PR, **changes)], CUTOFF))
        for changes in (dict(ref="other"), dict(sha="a"*12), dict(deployedAt=NEW), dict(deployedAt="?")):
            self.assertIsNone(job.owner("preview", "pr-1201", dict(PREVIEW, **changes), [PR], CUTOFF))
        for name in ("main", "pr-905", "ref-abc", "../pr-1201", "stable", "experiment-braid-solid-world"):
            self.assertIsNone(job.owner("defold", name, dict(BUILD, debugBuiltAt=OLD), [dict(PR, head=name)], CUTOFF))

    def test_open_stack_collision_and_reopen(self):
        for change in ({}, dict(number=1212, sha="d"*40, head="other", base=PR["head"]),
                       dict(number=1212, sha="d"*40, head="WORK/Braid_Check"),
                       dict(number=1212, head="new")):
            active = dict(PR, **change, state="open")
            if change.get("head") == "WORK/Braid_Check":
                self.assertIsNone(job.owner("defold", "work-braid-check", dict(BUILD, debugBuiltAt=OLD), [PR, active], CUTOFF))
            else:
                self.ftp = Host()
                self.run_job(opened=[active])
                self.assertFalse(self.ftp.writes)

    def test_symlink_and_mismatched_debug(self):
        self.ftp.entries[SITE + "/braid/sprites"]["link"] = "OS.unix=slink"
        self.ftp.data[WEB + "/debug/build.json"]["sha"] = "b"*40
        self.run_job()
        self.assertFalse(self.ftp.writes)

    def test_bad_marker_and_unsafe_child(self):
        self.ftp.data[SITE + "/preview.json"] = []
        self.ftp.entries[WEB]["../Assets"] = "dir"
        self.run_job()
        self.assertFalse(self.ftp.writes)

    def test_reclosed_pr(self):
        self.unmodified.stop()
        with patch.object(job, "api", return_value=[dict(PR, closed_at=NEW)]):
            self.run_job()
        self.assertFalse(self.ftp.writes)

    def test_recent_debug_build(self):
        self.ftp.data[WEB + "/debug/build.json"]["builtAt"] = NEW
        self.run_job()
        self.assertNotIn(WEB, self.ftp.writes)

    def test_deploy_check_ignores_cleanup_itself(self):
        rows = [dict(name="BRAID preview cleanup", path=".github/workflows/preview-retention.yml")]
        with patch.object(job, "api", return_value=rows):
            self.assertFalse(job.deploying())
            rows.append(dict(name="Braid Defold web build", path=".github/workflows/braid-defold-web.yml"))
            self.assertTrue(job.deploying())

    def test_deploy_check_waits_for_queued_publishers(self):
        queued = [dict(name="Braid Defold web build", path=".github/workflows/braid-defold-web.yml",
                       status="queued")]

        def active_runs(path, query):
            return [] if "status=in_progress" in path else queued

        with patch.object(job, "api", side_effect=active_runs):
            self.assertTrue(job.deploying())

    def test_busy(self):
        self.run_job(busy=True)
        self.assertFalse(self.ftp.writes)

    def test_changed_during_listing_or_deployment_check(self):
        for stage in ("inventory", "deploying"):
            for area, path in (("preview", SITE), ("defold", WEB)):
                with self.subTest(stage=stage, area=area):
                    host = Host()
                    other = "preview" if area == "defold" else "defold"
                    del host.entries["."][other]
                    original = job.inventory
                    changed = []

                    def moved(*args):
                        result = original(*args) if stage == "inventory" else False
                        for key, data in host.data.items():
                            if key.startswith(path + "/"):
                                data["sha"] = "f" * 40
                        changed.append(path)
                        return result

                    # The closed owner must not also appear in the open PR list.
                    # Duplicating it would skip cleanup before the guard is reached.
                    with patch.object(job, "pulls", side_effect=lambda state="all": [PR] if state == "all" else []), \
                         patch.object(job, "report"), patch.object(job, "deploying", return_value=False), \
                         patch.object(job, stage, side_effect=moved):
                        job.sweep(host, host.root, CUTOFF, True)
                    self.assertTrue(changed)
                    self.assertFalse(host.writes)

    def test_never_walk_unrelated_payload_or_inspect_stable(self):
        self.ftp.entries["defold"]["work-shingle-fixed-mission-roster"] = "dir"
        self.ftp.entries["defold"]["unrelated"] = "dir"
        for name in ("unrelated", "work-shingle-fixed-mission-roster"):
            self.ftp.entries["defold/" + name] = {"unmanaged": "dir"}
        self.run_job()
        self.assertEqual(set(self.ftp.entries["defold"]),
                         {"experiment-braid-solid-world", "work-shingle-fixed-mission-roster", "unrelated"})

    def test_branch_and_pinned_slugs(self):
        self.assertEqual(job.owner("preview", "braid-check", dict(PREVIEW, ref=PR["head"]), [PR], CUTOFF), PR)
        self.assertEqual(job.owner("defold", "pr-1201", dict(BUILD, debugBuiltAt=OLD), [PR], CUTOFF), PR)
        self.assertIsNone(job.owner("defold", "unrelated", dict(BUILD, debugBuiltAt=OLD), [PR], CUTOFF))


if __name__ == "__main__":
    unittest.main()
