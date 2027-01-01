"""Offline regression tests with an MLSD-style host backed by a temporary directory."""
import json
import os
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest.mock import patch

import publish_defold as job

ROOT = "bound-by-glory"
SHA = "a" * 40
CLIP = "foley-audio/footsteps/step-01.ogg"


class Host:
    def __init__(self, base):
        self.base = base
        self.uploads = []
        self.directory = base

    def cwd(self, path):
        self.directory = self.base / path

    def mlsd(self, path):
        for p in (self.directory / path).iterdir():
            kind = "link" if p.is_symlink() else "dir" if p.is_dir() else "file"
            yield p.name, {"type": kind, "size": str(p.lstat().st_size)}

    def mkd(self, path):
        (self.directory / path).mkdir()

    def rmd(self, path):
        (self.directory / path).rmdir()

    def delete(self, path):
        (self.directory / path).unlink()

    def retrbinary(self, cmd, callback):
        callback((self.directory / cmd.removeprefix("RETR ")).read_bytes())

    def storbinary(self, cmd, source, blocksize):
        path = cmd.removeprefix("STOR ")
        self.uploads.append(path)
        (self.directory / path).write_bytes(source.read())


class Publisher(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.site = Path(temp.name) / "site"
        self.server = Path(temp.name) / "remote"
        self.root = self.server / ROOT
        self.root.mkdir(parents=True)
        self.target = self.root / "defold/pr-42"
        self.bundle(self.site)
        (self.site / CLIP).parent.mkdir(parents=True)
        (self.site / CLIP).write_bytes(b"fixture")

    def bundle(self, dest):
        (dest / "archive").mkdir(parents=True)
        (dest / "archive/game0.arcd").write_bytes(b"data")
        (dest / "index.html").write_bytes(b"<canvas>")
        (dest / "test.wasm").write_bytes(b"wasm")

    def deploy(self, slug="pr-42", debug=False, shared=True, verify=None):
        self.ftp = Host(self.server)
        return job.publish(self.ftp, self.site, ROOT, slug, "work/test", SHA, debug,
                           shared, verify or (lambda *args: None))

    def test_release_default_hash_skip_and_repair(self):
        marker, first = self.deploy()
        self.assertEqual(first["uploaded"], 4)
        self.assertFalse(marker["debug"])
        self.assertFalse((self.target / "debug").exists())
        self.assertEqual(self.ftp.uploads[-1], "defold/pr-42/build.json")
        self.assertEqual(job.sha((self.target / job.INDEX).read_bytes()), marker["filesSha256"])
        os.utime(self.site / "index.html", (1, 1))
        _, warm = self.deploy()
        self.assertEqual((warm["uploaded"], warm["sharedUploaded"]), (0, 0))
        (self.site / "index.html").write_bytes(b"<CANVAS>")
        (self.target / "archive/game0.arcd").unlink()
        (self.target / "test.wasm").write_bytes(b"w")
        self.assertEqual(self.deploy()[1]["uploaded"], 3)

    def test_debug_opt_in_and_retirement(self):
        self.bundle(self.site / "debug")
        marker, _ = self.deploy(debug=True)
        self.assertEqual(json.loads((self.target / job.DEBUG).read_bytes()), dict(marker, variant="debug"))
        self.assertEqual((self.target / ".htaccess").read_bytes(),
                         (self.target / "debug/.htaccess").read_bytes())
        self.assertFalse((self.target / "debug" / CLIP).exists())
        shutil.rmtree(self.site / "debug")
        self.deploy()
        self.assertFalse((self.target / "debug").exists())

    def test_shared_across_slugs_and_changed_clip(self):
        self.deploy()
        old = (self.target / ".htaccess").read_text()
        key = job.sha(b"fixture") + ".ogg"
        self.assertIn(f"/{ROOT}/{job.SHARED}/{key} [L]", old)
        self.assertEqual(self.deploy("second")[1]["sharedUploaded"], 0)
        (self.site / CLIP).write_bytes(b"updated")
        self.assertEqual(self.deploy("second")[1]["sharedUploaded"], 1)
        self.assertEqual((self.root / job.SHARED / key).read_bytes(), b"fixture")
        self.assertEqual((self.target / ".htaccess").read_text(), old)

    def test_local_audio_rollback(self):
        self.bundle(self.site / "debug")
        self.deploy(debug=True, shared=False)
        for path in (self.target, self.target / "debug"):
            self.assertEqual((path / CLIP).read_bytes(), b"fixture")
            self.assertNotIn("Rewrite", (path / ".htaccess").read_text())
        self.deploy(debug=True)
        self.assertFalse((self.target / CLIP).exists())

    def test_partial_upload_retries_without_stale_cache(self):
        self.deploy()
        (self.site / "test.wasm").write_bytes(b"oops")

        def fail(*args):
            raise RuntimeError("HTTP mismatch")

        with self.assertRaises(RuntimeError):
            self.deploy(verify=fail)
        self.assertFalse((self.target / job.MARKER).exists())
        self.assertTrue((self.target / job.PENDING).exists())
        (self.site / "test.wasm").write_bytes(b"wasm")
        self.assertEqual(self.deploy()[1]["skipped"], 0)
        self.assertEqual((self.target / "test.wasm").read_bytes(), b"wasm")
        self.assertFalse((self.target / job.PENDING).exists())

    def test_unknown_paths_links_and_reserved_slug(self):
        for name in ("shared", "../other", "a/b", ""):
            with self.assertRaises(ValueError):
                self.deploy(name)
        self.deploy()
        foreign = self.target / "foreign"
        foreign.symlink_to(self.root)
        with self.assertRaises(ValueError):
            self.deploy()
        foreign.unlink()
        foreign.write_bytes(b"keep")
        with self.assertRaises(ValueError):
            self.deploy()
        self.assertEqual(foreign.read_bytes(), b"keep")
        self.assertFalse(self.ftp.uploads)

    def test_legacy_upgrade(self):
        for variant, dest in (("release", self.target), ("debug", self.target / "debug")):
            self.bundle(dest)
            (dest / "test.wasm").rename(dest / "BRAIDmeeting7.wasm")
            (dest / job.MARKER).write_bytes(job.encode(dict(variant=variant, ref="work/test", sha=SHA)))
        self.deploy()
        self.assertFalse((self.target / "debug").exists())
        self.assertFalse((self.target / "BRAIDmeeting7.wasm").exists())

    def test_corrupt_index_blocks_writes(self):
        self.deploy()
        (self.target / job.INDEX).write_bytes(b"{}")
        with self.assertRaises(ValueError):
            self.deploy()
        self.assertFalse(self.ftp.uploads)

    @patch.object(job.time, "sleep")
    def test_verification_retries_and_fails_closed(self, sleep):
        expected = job.sha(b"module")
        good = (b"module", "application/wasm")
        with patch.object(job, "fetch_url", side_effect=[OSError("HTTP 412"), good]):
            job.check_url("test.wasm", expected, True)
        sleep.assert_called_once_with(3)
        for result in [(b"module", "text/html"), (b"other", "application/wasm")]:
            with patch.object(job, "fetch_url", return_value=result), self.assertRaises(ValueError):
                job.check_url("test.wasm", expected, True)
        with patch.object(job, "fetch_url", side_effect=OSError("HTTP 412")), self.assertRaises(OSError):
            job.check_url("test.wasm", expected, True)

    def test_http_checks_both_variants(self):
        self.bundle(self.site / "debug")
        with patch.object(job, "check_url") as check:
            self.deploy(debug=True, verify=lambda *args: job.verify_payload("base/", True, *args))
        self.assertEqual({x.args[0] for x in check.call_args_list},
                         {"base/" + prefix + path for prefix in ("", "debug/")
                          for path in (CLIP, "test.wasm", "index.html")})


if __name__ == "__main__":
    unittest.main()
