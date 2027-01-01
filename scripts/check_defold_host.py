"""Exercise real FTP and Apache on loopback with synthetic bytes. No host credentials."""
import ftplib
import logging
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import tempfile
import threading

from pyftpdlib.authorizers import DummyAuthorizer
from pyftpdlib.handlers import FTPHandler
from pyftpdlib.servers import FTPServer

import publish_defold as job


def main():
    logging.getLogger("pyftpdlib").setLevel(logging.WARNING)
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        web = root / "web"
        (web / "bound-by-glory").mkdir(parents=True)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        config = root / "httpd.conf"
        config.write_text(f"""
ServerRoot "{root}"
DefaultRuntimeDir "{root}"
ServerName localhost
Listen 127.0.0.1:{port}
PidFile "{root}/server.pid"
ErrorLog /dev/stderr
LoadModule mpm_event_module /usr/lib/apache2/modules/mod_mpm_event.so
LoadModule authz_core_module /usr/lib/apache2/modules/mod_authz_core.so
LoadModule mime_module /usr/lib/apache2/modules/mod_mime.so
LoadModule rewrite_module /usr/lib/apache2/modules/mod_rewrite.so
TypesConfig /etc/mime.types
DocumentRoot "{web}"
<Directory "{web}">
    Options FollowSymLinks
    AllowOverride FileInfo
    Require all granted
</Directory>
""")
        auth = DummyAuthorizer()
        password = secrets.token_hex(16)
        auth.add_user("fixture", password, str(web), perm="elradfmwMT")
        FTPHandler.authorizer = auth
        server = FTPServer(("127.0.0.1", 0), FTPHandler)
        address = server.socket.getsockname()
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        apache = subprocess.Popen(["/usr/sbin/apache2", "-X", "-f", str(config)])
        try:
            site = root / "build"
            for group in job.AUDIO:
                for n in range(3):
                    clip = site / group / "nested" / f"sound-{n}.ogg"
                    clip.parent.mkdir(parents=True, exist_ok=True)
                    clip.write_text(group + str(n))
            base = f"http://127.0.0.1:{port}/bound-by-glory/defold/pr-42/"
            for debug, expected in ((True, (8, 12)), (True, (0, 0)), (False, (0, 0))):
                for folder in ([site, site / "debug"] if debug else [site]):
                    folder.mkdir(exist_ok=True)
                    for name in ("index.html", "dmloader.js", "demo.wasm"):
                        (folder / name).write_text(folder.name + name)
                if not debug:
                    shutil.rmtree(site / "debug")
                with ftplib.FTP(timeout=15) as ftp:
                    ftp.connect(*address)
                    ftp.login("fixture", password)
                    marker, totals = job.publish(
                        ftp, site, "bound-by-glory", "pr-42", "example", "a"*40, debug, True,
                        lambda entries, aliases: job.verify_payload(base, debug, entries, aliases))
                assert (totals["uploaded"], totals["sharedUploaded"]) == expected
                job.check_url(base + job.MARKER, job.sha(job.encode(marker)))
                job.check_url(base + job.INDEX, marker["filesSha256"])
                assert (web / "bound-by-glory/defold/pr-42/debug").exists() == debug
            print("PASS FTP, Apache audio rewrites, WASM MIME, manifests, repeat, release-only")
        finally:
            apache.terminate()
            apache.wait(timeout=10)
            server.close_all()
            thread.join(timeout=5)


if __name__ == "__main__":
    main()
