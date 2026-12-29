"""Retire only verified, inactive PR builds. No host writes by default."""
import ftplib
import json
import os
import re
import subprocess
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit

REPO = "APPARANYX/bound-by-glory"
GRACE = timedelta(hours=6)
PROTECTED = {"main", "production", "stable", "latest", "shared", "experiment-braid-solid-world",
             "preview-braid-grounded-motion", "braid-grounded-motion", "pr-905"}
SLUG = re.compile(r"[a-z0-9][a-z0-9-]{0,47}")


def api(path, query):
    # Only request PR/build metadata. Keep the token out of argv.
    rows = subprocess.check_output(
        ["gh", "api", "--paginate", f"repos/{REPO}/{path}", "--jq", query + " | @json"],
        text=True,
    )
    return [json.loads(row) for row in rows.splitlines()]


PR_FIELDS = ("{number,state,closed_at,head:.head.ref,sha:.head.sha,"
             "repo:.head.repo.full_name,base:.base.ref,base_sha:.base.sha}")


def pulls(state="all"):
    return api(f"pulls?state={state}&per_page=100", ".[] | " + PR_FIELDS)


def unchanged(pr):
    return api(f"pulls/{pr['number']}", PR_FIELDS) == [pr]


def deploying():
    # A publisher writes the identifying manifest last. Do not touch the
    # previous build while a deployment is queued, waiting or in progress.
    runs = []
    for status in ("queued", "in_progress", "waiting", "requested", "pending"):
        runs.extend(
            api(
                f"actions/runs?status={status}&per_page=100",
                ".workflow_runs[] | {path,name,status}",
            )
        )
    return any(
        r.get("status") != "completed"
        and re.search("deploy|preview|defold.web|tactical.skills.lab|tactical.observation",
                      r["path"] + " " + r["name"], re.I)
        for r in runs
        if r["path"].split("@")[0] != ".github/workflows/preview-retention.yml"
    )


def slug(branch, area):
    name = branch.lower()
    if area == "preview":
        name = re.sub(r"^(work|preview)/", "", name)
    return re.sub("[^a-z0-9]+", "-", name).strip("-")[:48]


def old(timestamp, cutoff):
    try:
        return datetime.fromisoformat(timestamp.replace("Z", "+00:00")) <= cutoff
    except (AttributeError, TypeError, ValueError):
        return False


def owner(area, name, marker, prs, cutoff):
    if (area not in ("preview", "defold") or not SLUG.fullmatch(name)
            or name in PROTECTED or name.startswith("ref-")):
        return None
    sha = marker.get("sha")
    if not isinstance(sha, str) or not re.fullmatch("[a-f0-9]{40}", sha):
        return None
    date = "builtAt" if area == "defold" else "deployedAt"
    if area == "defold" and not old(marker.get("debugBuiltAt"), cutoff):
        return None
    if not old(marker.get(date), cutoff):
        return None
    matches = []
    for pr in prs:
        same_name = name in (f"pr-{pr['number']}", slug(pr["head"], area))
        if pr["state"] == "open":
            if (same_name or sha in (pr["sha"], pr["base_sha"])
                    or slug(pr["base"], area) == name):
                return None
        elif (pr["state"] == "closed" and same_name and pr["repo"] == REPO
              and pr["sha"] == sha and pr["number"] != 905
              and pr["head"] not in ("main", "experiment/braid-solid-world", "preview/braid-grounded-motion")
              and marker.get("ref") in (sha, pr["head"], "refs/heads/" + pr["head"])
              and old(pr["closed_at"], cutoff)):
            matches.append(pr)
    if len(matches) == 1:
        match = matches[0]
        if not any(p["state"] == "open" and match["head"] in (p["head"], p["base"]) for p in prs):
            return match


def listing(ftp, path):
    # Require MLSD file types. Never interpret a symlink as a directory.
    return {name: facts for name, facts in ftp.mlsd(path)
            if facts.get("type") not in ("cdir", "pdir")}


def manifest(ftp, folder, files, filename):
    entry = files.get(filename, {})
    size = entry.get("size", "")
    if entry.get("type") != "file" or not size.isdecimal() or not 0 < int(size) <= 4096:
        return {}
    buf = bytearray()
    ftp.retrbinary(f"RETR {folder}/{filename}", buf.extend)
    try:
        data = json.loads(buf)
        return data if isinstance(data, dict) else {}
    except ValueError:
        return {}


def identity(ftp, area, name):
    path = f"{area}/{name}"
    contents = listing(ftp, path)
    if area == "preview":
        if contents.get("braid", {}).get("type") == "dir":
            return manifest(ftp, path, contents, "preview.json")
    elif contents.get("debug", {}).get("type") == "dir":
        release = manifest(ftp, path, contents, "build.json")
        debug = manifest(ftp, path + "/debug", listing(ftp, path + "/debug"), "build.json")
        if (release.get("variant") == "release" and debug.get("variant") == "debug"
                and release.get("sha") == debug.get("sha") and release.get("ref") == debug.get("ref")):
            return dict(release, debugBuiltAt=debug.get("builtAt"))
    return {}


def inventory(ftp, path, depth=0):
    """Validate the entire tree before deleting even one file."""
    if depth > 20:
        raise ValueError("unexpected depth")
    files, dirs = [], []
    for name, facts in listing(ftp, path).items():
        if name.strip() != name or name in (".", "..") or not re.fullmatch(r"[a-zA-Z0-9_. +@()-]+", name):
            raise ValueError("unsafe filename")
        child = path + "/" + name
        if facts.get("type") == "file":
            files.append((child, int(facts["size"])))
        elif facts.get("type") == "dir":
            subfiles, subdirs = inventory(ftp, child, depth + 1)
            files.extend(subfiles)
            dirs.extend(subdirs)
        else:
            raise ValueError("unknown entry type")
    return files, dirs + [path]


def report(line):
    print(line, flush=True)
    if "GITHUB_STEP_SUMMARY" in os.environ:
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as out:
            print(line, file=out)


def same_build(ftp, area, name, marker):
    return (listing(ftp, ".").get(area, {}).get("type") == "dir"
            and listing(ftp, area).get(name, {}).get("type") == "dir"
            and identity(ftp, area, name) == marker)


def sweep(ftp, root, cutoff, apply=False):
    if root not in ("bound-by-glory", "grasstex"):
        raise ValueError("Unsupported BATTLE_WEB_ROOT")
    prs = pulls()
    if not any(p["state"] == "closed" for p in prs):
        return
    if listing(ftp, ".").get(root, {}).get("type") != "dir":
        raise ValueError("Expected an ordinary web root directory")
    ftp.cwd(root)
    roots = listing(ftp, ".")
    total = 0
    report("### BRAID preview cleanup" + ("" if apply else " (dry run)"))
    for area in ("preview", "defold"):
        if roots.get(area, {}).get("type") != "dir":
            continue
        # Avoid walking unrelated directories and active QA builds.
        candidates, active = set(), set()
        for pr in prs:
            names = {f"pr-{pr['number']}", slug(pr["head"], area)}
            if pr["state"] == "open":
                active.update(names | {slug(pr["base"], area)})
            elif pr["repo"] == REPO and old(pr["closed_at"], cutoff):
                candidates.update(names)
        for name, entry in listing(ftp, area).items():
            if name not in candidates or name in active:
                continue
            if (entry.get("type") != "dir" or not SLUG.fullmatch(name)
                    or name in PROTECTED or name.startswith("ref-")):
                continue
            marker = identity(ftp, area, name)
            pr = owner(area, name, marker, prs, cutoff)
            if not pr:
                continue
            path = f"{area}/{name}" + ("/braid" if area == "preview" else "")
            try:
                files, dirs = inventory(ftp, path)
            except (KeyError, ValueError):
                report(f"- Kept `{path}` (unexpected directory contents)")
                continue
            size = sum(n for _, n in files)
            if apply:
                # Recheck closed state, shared branches, open tests and folder
                # identity after the potentially slow walk of a large build.
                current = pulls("open")
                if (not unchanged(pr) or owner(area, name, marker, [pr, *current], cutoff) != pr
                        or not same_build(ftp, area, name, marker)):
                    report(f"- Kept `{path}` (in use or changed)")
                    continue
                # Check deployments only after the slower rechecks, immediately
                # before removal, so a queued or just-started publisher is seen.
                if deploying():
                    report("- Deployment active. Deferring cleanup until the next run.")
                    return
                # A publisher can finish while the Actions queries are in flight.
                # Discard the old inventory if the folder or build changed.
                if not same_build(ftp, area, name, marker):
                    report(f"- Kept `{path}` (changed during deployment check)")
                    continue
                # Keep both identity markers until the payload is gone. A failed
                # transfer can then be checked and retried on a later run.
                for file, _ in sorted(files, key=lambda item: item[0].endswith("/build.json")):
                    ftp.delete(file)
                for directory in dirs:
                    ftp.rmd(directory)
            total += size
            verb = "Removed" if apply else "Would remove"
            report(f"- {verb} `{path}` for #{pr['number']} ({size / 2**20:.1f} MiB)")
    report(f"Total {'removed' if apply else 'eligible'}: {total / 2**30:.2f} GiB")


def main():
    env = os.environ
    if env["GITHUB_REPOSITORY"] != REPO or env["GITHUB_REF"] != "refs/heads/main":
        raise SystemExit("Only the main workflow may run preview cleanup")
    host = env["FTP_HOST"]
    endpoint = urlsplit(host if "://" in host else "ftp://" + host)
    if endpoint.scheme != "ftp" or endpoint.path not in ("", "/") or not endpoint.hostname:
        raise SystemExit("Expected an FTP host")
    with ftplib.FTP(timeout=30) as ftp:
        ftp.connect(endpoint.hostname, endpoint.port or 21)
        ftp.login(env["FTP_USER"], env["FTP_PASSWORD"])
        sweep(ftp, env["WEB_ROOT"], datetime.now(timezone.utc) - GRACE, env.get("APPLY") == "true")


if __name__ == "__main__":
    main()
