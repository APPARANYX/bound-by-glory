"""Publish one complete Defold preview. Only a committed index permits hash skips."""
import ftplib
import hashlib
import io
import json
import os
import re
import subprocess
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

PUBLISHER = "braid-defold-v2"
INDEX = "preview-files.json"
MARKER = "build.json"
DEBUG = "debug/build.json"
PENDING = "preview-pending.json"
CONTROL = {INDEX, MARKER, DEBUG, PENDING}
AUDIO = ("Assets/audio/", "air-audio/", "foley-audio/", "tank-audio/")
SHARED = "defold/shared/audio-v2"
LEGACY = re.compile(
    r"(?:\.htaccess|\.gitattributes|BRAIDmeeting7(?:\.wasm|_wasm\.js)|dmloader\.js|"
    r"(?:index|mission-builder)\.html|road-[0-9a-f]+\.js|archive/(?:archive_files\.json|"
    r"game\d+\.(?:arcd|arci|dmanifest|projectc))|sprites/terrain/[\w-]+\.webp)"
)


def encode(value):
    return (json.dumps(value, sort_keys=True, separators=(",", ":")) + "\n").encode()


def sha(data):
    return hashlib.sha256(data).hexdigest()


def safe(path):
    return len(path) <= 512 and path.count("/") <= 20 and all(
        part not in (".", "..") and re.fullmatch(r"[a-zA-Z0-9_.-]+", part)
        for part in path.split("/"))


def audio(path):
    return path.startswith(AUDIO) and path.endswith((".mp3", ".ogg"))


def listing(ftp, path):
    return {name: facts for name, facts in ftp.mlsd(path)
            if facts.get("type") not in ("cdir", "pdir")}


def ensure(ftp, path, known):
    if path in known:
        return
    parent, _, name = path.rpartition("/")
    ensure(ftp, parent, known)
    current = listing(ftp, parent or ".")
    if name not in current:
        try:
            ftp.mkd(path)
        except ftplib.error_perm:
            # Another preview may have just created a shared directory.
            if listing(ftp, parent or ".").get(name, {}).get("type") != "dir":
                raise
    elif current[name].get("type") != "dir":
        raise ValueError("Expected directory " + path)
    known.add(path)


def inventory(ftp, folder, prefix=""):
    files, dirs = {}, set()
    for name, facts in listing(ftp, folder).items():
        path = prefix + name
        if "/" in name or not safe(path):
            raise ValueError("Unexpected remote filename")
        if facts["type"] == "file":
            files[path] = int(facts["size"])
        elif facts["type"] == "dir":
            dirs.add(path)
            sub, children = inventory(ftp, folder + "/" + name, path + "/")
            files.update(sub)
            dirs.update(children)
        else:
            raise ValueError("Unsupported remote file type")
    return files, dirs


def read(ftp, path, size):
    if not 0 < size <= 2**20:
        raise ValueError("Unexpected metadata size")
    out = io.BytesIO()
    ftp.retrbinary("RETR " + path, out.write)
    return out.getvalue()


def put(ftp, path, source):
    with (io.BytesIO(source) if isinstance(source, bytes) else source.open("rb")) as data:
        ftp.storbinary("STOR " + path, data, blocksize=128 * 1024)


def previous(ftp, folder, slug, sizes):
    def get(name):
        return read(ftp, folder + "/" + name, sizes[name])

    if PENDING in sizes:
        journal = json.loads(get(PENDING))
        if (journal.get("publisher") != PUBLISHER or journal.get("slug") != slug
                or not isinstance(journal.get("paths"), list)):
            raise ValueError("Unrecognized partial upload")
        # Interrupted content may have the same length as the old file.
        return {}, set(journal["paths"])
    if not sizes:
        return {}, set()
    if MARKER not in sizes:
        raise ValueError("Refusing a nonempty folder without a build identity")
    marker = json.loads(get(MARKER))
    if marker.get("variant") != "release" or not re.fullmatch("[0-9a-f]{40}", marker["sha"]):
        raise ValueError("Unrecognized release")
    if "publisher" in marker:
        raw = get(INDEX)
        if (marker["publisher"] != PUBLISHER or marker.get("slug") != slug
                or marker.get("filesSha256") != sha(raw)):
            raise ValueError("Unverified preview index")
        entries = json.loads(raw)
        return entries, set(entries)
    if DEBUG not in sizes or INDEX in sizes:
        raise ValueError("Unrecognized legacy folder")
    debug = json.loads(get(DEBUG))
    if (debug.get("variant") != "debug" or debug.get("sha") != marker["sha"]
            or debug.get("ref") != marker.get("ref")):
        raise ValueError("Mismatched legacy build")
    owned = {p for p in sizes if LEGACY.fullmatch(p.removeprefix("debug/"))
             or audio(p.removeprefix("debug/"))}
    return {}, owned


def prepare(site, root, debug, shared):
    """Keep the game's relative URLs stable across slugs and engine variants."""
    files, assets, aliases = {}, {}, {}
    for src in sorted(site.rglob("*")):
        path = src.relative_to(site).as_posix()
        if src.is_symlink() or not safe(path) or path in CONTROL:
            raise ValueError("Unexpected build file " + path)
        if src.is_dir():
            continue
        if audio(path):
            if shared:
                key = sha(src.read_bytes()) + src.suffix
                assets[key] = src
                aliases[path] = key
                continue
            if debug:
                files["debug/" + path] = src
        files[path] = src
    rules = ["AddType application/wasm .wasm"]
    if aliases:
        rules.append("RewriteEngine On")
        for path, key in aliases.items():
            pattern = path.replace(".", r"\.")
            rules.append(f"RewriteRule ^{pattern}$ /{root}/{SHARED}/{key} [L]")
    for prefix in (["", "debug/"] if debug else [""]):
        if prefix + "index.html" not in files or not list((site / prefix).glob("*.wasm")):
            raise ValueError("Incomplete Defold bundle")
        files[prefix + ".htaccess"] = ("\n".join(rules) + "\n").encode()
    if not debug and any(p.startswith("debug/") for p in files):
        raise ValueError("Unexpected debug payload")
    return files, assets, aliases


def publish_assets(ftp, assets, known):
    if not assets:
        return 0
    ensure(ftp, SHARED, known)
    existing = listing(ftp, SHARED)
    sent = 0
    for key, src in assets.items():
        target = SHARED + "/" + key
        if key in existing:
            entry = existing[key]
            if entry["type"] != "file":
                raise ValueError("Unexpected shared asset type")
            if int(entry["size"]) == src.stat().st_size:
                continue
        put(ftp, target, src)
        sent += 1
    return sent


def comparison(site, commit, preset, debug):
    """Import only verified renderer fields. The publisher owns the completion marker."""
    if preset == "ordinary":
        return {}
    if preset not in ("webgl", "dual"):
        raise ValueError("Unknown graphics preset")
    result = {}
    for variant in (["release", "debug"] if debug else ["release"]):
        folder = site if variant == "release" else site / "debug"
        path = folder / MARKER
        if path.is_symlink() or folder.is_symlink():
            raise ValueError("Invalid comparison path")
        stamp = json.loads(path.read_bytes())
        wasm = list(folder.glob("*.wasm"))
        if (stamp.get("sha") != commit or stamp.get("variant") != variant
                or stamp.get("graphicsPreset") != preset or stamp.get("defold") != "1.14.2"
                or len(wasm) != 1 or stamp.get("wasm") != sha(wasm[0].read_bytes())
                or stamp.get("loader") != sha((folder / "dmloader.js").read_bytes())
                or not re.fullmatch("[0-9a-f]{64}", stamp.get("scene", ""))
                or stamp.get("textureMode") not in ("decoded", "astc4x4+png")):
            raise ValueError("Renderer identity mismatch")
        keys = ["graphicsPreset", "defold", "scene", "textureMode", "wasm", "loader", "manifest"]
        if stamp["textureMode"] == "astc4x4+png":
            if not re.fullmatch("[0-9a-f]{64}", stamp.get("textureSet", "")) or not stamp.get("textureCount"):
                raise ValueError("Missing texture identity")
            keys += ["textureSet", "textureCount"]
        result[variant] = {key: stamp[key] for key in keys}
        path.unlink()  # temporary build stamp, replaced by the verified publisher marker
    return result


def publish(ftp, site, root, slug, ref, commit, debug, shared, verify, graphics=None):
    graphics = graphics or {}
    if (root not in ("bound-by-glory", "grasstex") or slug == "shared"
            or not re.fullmatch("[a-z0-9][a-z0-9-]{0,47}", slug)
            or not re.fullmatch("[0-9a-f]{40}", commit) or not ref):
        raise ValueError("Invalid publication identity")
    files, assets, aliases = prepare(site, root, debug, shared)
    entries = {}
    for path, src in files.items():
        data = src if isinstance(src, bytes) else src.read_bytes()
        entries[path] = [sha(data), len(data)]
    raw = encode(entries)
    if len(raw) > 2**20:
        raise ValueError("Preview index too large")
    if listing(ftp, ".").get(root, {}).get("type") != "dir":
        raise ValueError("Invalid web root")
    ftp.cwd(root)
    folder = "defold/" + slug
    known = {""}
    ensure(ftp, folder, known)
    sizes, dirs = inventory(ftp, folder)
    old, owned = previous(ftp, folder, slug, sizes)
    if set(sizes) - owned - CONTROL:
        raise ValueError("Unmanaged files in preview folder")
    managed_dirs = {str(p) for path in owned | CONTROL for p in Path(path).parents}
    if dirs - managed_dirs:
        raise ValueError("Unmanaged directories in preview folder")
    sent = publish_assets(ftp, assets, known)
    journal = encode(dict(publisher=PUBLISHER, slug=slug, paths=sorted(owned | set(entries))))
    if len(journal) > 2**20:
        raise ValueError("Preview journal too large")
    put(ftp, folder + "/" + PENDING, journal)
    for path in (MARKER, DEBUG):
        if path in sizes:
            ftp.delete(folder + "/" + path)
    uploaded = skipped = 0
    for path, src in sorted(files.items(), key=lambda pair: pair[0].endswith("index.html")):
        if old.get(path) == entries[path] and sizes.get(path) == entries[path][1]:
            skipped += 1
            continue
        target = folder + "/" + path
        ensure(ftp, target.rsplit("/", 1)[0], known)
        put(ftp, target, src)
        uploaded += 1
    # Delete only observed, previously managed paths, never index-supplied commands.
    for path in sorted((set(sizes) & owned) - set(entries) - CONTROL):
        ftp.delete(folder + "/" + path)
    wanted_dirs = {str(p) for path in entries for p in Path(path).parents}
    for path in sorted(dirs - wanted_dirs, key=lambda p: -p.count("/")):
        ftp.rmd(folder + "/" + path)
    after, _ = inventory(ftp, folder)
    if {p: n for p, n in after.items() if p not in CONTROL} != {p: v[1] for p, v in entries.items()}:
        raise ValueError("Incomplete upload")
    put(ftp, folder + "/" + INDEX, raw)
    if read(ftp, folder + "/" + INDEX, len(raw)) != raw:
        raise ValueError("Index readback failed")
    marker = dict(publisher=PUBLISHER, slug=slug, ref=ref, sha=commit, variant="release",
                  debug=debug, filesSha256=sha(raw), builtAt=datetime.now(timezone.utc).isoformat())
    marker.update(graphics.get("release", {}))
    verify(entries, aliases)
    if debug:
        put(ftp, folder + "/" + DEBUG, encode(dict(marker, variant="debug", **graphics.get("debug", {}))))
    put(ftp, folder + "/" + MARKER, encode(marker))
    ftp.delete(folder + "/" + PENDING)
    counts = dict(uploaded=uploaded, skipped=skipped, sharedUploaded=sent,
                  sharedReused=len(assets) - sent, payloadBytes=sum(v[1] for v in entries.values()))
    print(counts)
    return marker, counts


def fetch_url(url):
    """Use the same curl transport as the existing 50webs workflows."""
    with tempfile.TemporaryDirectory() as temp:
        body = Path(temp) / "response"
        result = subprocess.run(
            ["curl", "-fsSL", "--max-time", "30", "--output", str(body),
             "--write-out", "%{http_code} %{content_type}", f"{url}?t={int(time.time())}"],
            capture_output=True, text=True,
        )
        status, _, mime = result.stdout.partition(" ")
        if result.returncode or status != "200":
            raise OSError(f"{url} returned HTTP {status} (curl exit {result.returncode})")
        return body.read_bytes(), mime.split(";")[0].strip().lower()


def check_url(url, digest, wasm=False):
    for attempt in range(5):
        try:
            data, mime = fetch_url(url)
            if wasm and mime != "application/wasm":
                raise ValueError("Incorrect WASM MIME type for " + url)
            if sha(data) != digest:
                raise ValueError("Unexpected served content for " + url)
            return
        except (OSError, ValueError):
            if attempt == 4:
                raise
            time.sleep(3)


def verify_payload(base, debug, entries, aliases):
    for prefix in (["", "debug/"] if debug else [""]):
        for path, (digest, _) in entries.items():
            if path.rpartition("/")[0] != prefix.rstrip("/"):
                continue
            if path.endswith((".wasm", ".js", "index.html", "mission-builder.html")):
                check_url(base + path, digest, path.endswith(".wasm"))
        for group in AUDIO:
            sample = next((path for path in aliases if path.startswith(group)), None)
            if sample:
                check_url(base + prefix + sample, aliases[sample].split(".")[0])


def main():
    env = os.environ
    root, slug = env["WEB_ROOT"], env["SLUG"]
    debug = env["WITH_DEBUG"] == "true"
    base = f"https://test.ivandpopov.com/{root}/defold/{slug}/"
    site = Path(env["RUNNER_TEMP"]) / "site"
    graphics = comparison(site, env["SHA"], env.get("PRESET", "ordinary"), debug)
    host = env["FTP_HOST"]
    endpoint = urlsplit(host if "://" in host else "ftp://" + host)
    if endpoint.scheme != "ftp" or endpoint.path not in ("", "/") or not endpoint.hostname:
        raise ValueError("Expected FTP host")
    with ftplib.FTP(timeout=90) as ftp:
        ftp.connect(endpoint.hostname, endpoint.port or 21)
        ftp.login(env["FTP_USER"], env["FTP_PASSWORD"])
        marker, counts = publish(
            ftp, site, root, slug, env["REF"], env["SHA"],
            debug, env.get("LOCAL_AUDIO") != "true",
            lambda entries, aliases: verify_payload(base, debug, entries, aliases), graphics)
    check_url(base + INDEX, marker["filesSha256"])
    check_url(base + MARKER, sha(encode(marker)))
    if debug:
        check_url(base + DEBUG, sha(encode(dict(marker, variant="debug", **graphics.get("debug", {})))))
    with open(env["GITHUB_STEP_SUMMARY"], "a") as out:
        print(f"Braid Defold game ({marker['sha'][:7]}): {base}\n", file=out)
        if debug:
            print(f"Debug build: {base}debug/\n", file=out)
        print(f"Payload uploads: {counts['uploaded']}, skipped: {counts['skipped']}. "
              f"Shared clips uploaded: {counts['sharedUploaded']}, reused: {counts['sharedReused']}. "
              f"Preview payload: {counts['payloadBytes'] / 2**20:.1f} MiB.", file=out)


if __name__ == "__main__":
    main()
