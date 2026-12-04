#!/usr/bin/env python3
"""Watch this repository's pull requests and review new work.

Polls GitHub every 10 minutes (default) for PRs authored by the authenticated
user. On a new PR or a new head commit it checks the work and leaves a PR
comment saying what is broken and how to fix it:

  * branch freshness, merge conflicts and CI state;
  * syntax/lint of changed files (node --check, php -l, py_compile);
  * the offline Sim checks the change selects (scripts/run_sim_checks.py);
  * duplicate controller gap ids and re-implemented test helpers;
  * vacuous tests, two ways:
      - run the PR's test on the base with the production changes absent;
      - mutation testing: stub out a function the test asserts on (or a
        function in a changed production file) and check the test still fails.

Browser tests, Skills Lab and benchmarks are Muse/Kit's; this runtime never
launches them. It only reads PRs and posts comments. It never merges, labels,
marks ready, or pushes.

Usage:
  python3 scripts/pr_watch.py --once --review-existing   # one pass, review open PRs
  python3 scripts/pr_watch.py --loop                     # every 10 minutes
  python3 scripts/pr_watch.py --once --pr 846 --no-comment

State, logs, reports and disposable worktrees live under .runtime/pr-watch/
(gitignored). Set PR_WATCH_REPO to the checkout to operate on; the default is
the repository this script lives in.
"""
import argparse
import fnmatch
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import traceback
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import unquote, urlparse

SCRIPT_REPO = Path(__file__).resolve().parent.parent
REPO = Path(os.environ.get("PR_WATCH_REPO", SCRIPT_REPO)).resolve()
STATE_DIR = Path(os.environ.get("PR_WATCH_STATE_DIR", REPO / ".runtime" / "pr-watch")).resolve()
WORK_DIR = Path(os.environ.get("PR_WATCH_WORK_DIR",
                            Path(tempfile.gettempdir()) / "pr-watch-worktrees"))
REPORT_DIR = STATE_DIR / "reports"
STATE_PATH = STATE_DIR / "state.json"
LOG_PATH = STATE_DIR / "watch.log"
LOCK_PATH = STATE_DIR / "watch.lock"
MARKER = "<!-- pr-watch -->"
SIGNATURE = "– Ergo"
SELF_BRANCH_PREFIXES = ("work/pr-watch-",)
INCLUDE_SELF = os.environ.get("PR_WATCH_INCLUDE_SELF") == "1"
PARKED_RE = re.compile(r"^\s*\[PARKED\]", re.I)
TEST_PATTERNS = (
    "tools/ai-sim-harness/*-check.js",
    "tools/ai-sim-harness/run.js",
    "scripts/check-*.cjs",
    "scripts/check_*.cjs",
    "scripts/test_*.py",
    "scripts/run_command_lifecycle_audit.cjs",
)
SUPPORT_PREFIXES = ("tools/ai-sim-harness/", "scripts/lib/")
STOP_NAMES = {
    "get", "set", "run", "call", "apply", "bind", "init", "update", "render", "reset",
    "tick", "step", "main", "test", "describe", "before", "after", "assert", "ok",
    "equal", "deepEqual", "strictEqual", "throws", "match", "expect", "it",
}
ERROR_PATTERNS = (
    "Cannot read", "is not a function", "TypeError", "ReferenceError", "SyntaxError",
    "ENOENT", "undefined is not", "Cannot access", "is not defined", "null is not",
)
ASSERTION_FAILURE_PREFIXES = (
    "Expected values", "The expression evaluated", "Actual and expected", "Values have",
    "Missing expected", "Unexpected", "There is no", "Input A", "Input B",
)
SECRET_PATTERNS = (
    ("aws-key", re.compile(r"AKIA[0-9A-Z]{16}")),
    ("github-token", re.compile(r"\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}")),
    ("github-pat", re.compile(r"github_pat_[A-Za-z0-9_]{20,}")),
    ("slack-token", re.compile(r"xox[baprs]-[A-Za-z0-9-]{10,}")),
    ("private-key", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")),
    ("api-key", re.compile(r"(?i)api[_-]?key\s*[:=]\s*['\"][A-Za-z0-9_\-]{16,}['\"]")),
)


def now_iso():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def log(msg):
    line = f"[{now_iso()}] {msg}"
    print(line, flush=True)
    try:
        STATE_DIR.mkdir(parents=True, exist_ok=True)
        with open(LOG_PATH, "a", encoding="utf-8") as fh:
            fh.write(line + "\n")
    except OSError:
        pass


def run(cmd, cwd=None, timeout=120, env=None):
    try:
        proc = subprocess.run(
            cmd, cwd=str(cwd or REPO), env=env, stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT, text=True, timeout=timeout,
        )
        return proc.returncode, proc.stdout
    except subprocess.TimeoutExpired as exc:
        out = exc.stdout or ""
        if isinstance(out, bytes):
            out = out.decode("utf-8", "replace")
        return 124, out + f"\n[pr-watch] timed out after {timeout}s"
    except FileNotFoundError as exc:
        return 127, str(exc)


def git(*args, cwd=None, timeout=120):
    return run(["git", *args], cwd=cwd or REPO, timeout=timeout)


def gh_json(args, repo=None, timeout=120, attempts=3):
    cmd = ["gh", *args]
    if repo and "--repo" not in args:
        cmd += ["--repo", repo]
    last = ""
    for attempt in range(1, attempts + 1):
        rc, out = run(cmd, timeout=timeout)
        if rc == 0:
            return json.loads(out)
        last = out
        if attempt < attempts and any(code in out for code in ("502", "503", "504", "timeout", "ETIMEDOUT")):
            time.sleep(5 * attempt)
            continue
        break
    raise RuntimeError(f"gh {' '.join(args)} failed ({rc}): {last[:500]}")


def load_state():
    if STATE_PATH.exists():
        try:
            return json.loads(STATE_PATH.read_text())
        except (OSError, json.JSONDecodeError):
            pass
    return {"prs": {}}


def save_state(state):
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    tmp = STATE_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(state, indent=1, sort_keys=True) + "\n")
    tmp.replace(STATE_PATH)


def is_test_file(path):
    return any(fnmatch.fnmatch(path, pat) for pat in TEST_PATTERNS)


def is_support_file(path):
    return path.startswith(SUPPORT_PREFIXES)


def short(sha):
    return (sha or "")[:8]


# PR code runs with a minimal environment. It must never inherit GitHub tokens,
# host NODE_OPTIONS/NODE_PATH preloads, cloud credentials or other secrets.
ENV_ALLOW = {
    "PATH", "HOME", "TMPDIR", "TMP", "TEMP", "LANG", "LC_ALL", "LC_CTYPE",
    "SHELL", "USER", "LOGNAME", "TERM", "SystemRoot", "SYSTEMROOT", "WINDIR",
    "COMSPEC", "PATHEXT", "NUMBER_OF_PROCESSORS", "GRASSTEX_SOURCE_ROOT",
}


def clean_env():
    env = {k: v for k, v in os.environ.items() if k in ENV_ALLOW}
    env.setdefault("PATH", os.defpath)
    env.setdefault("HOME", str(Path.home()))
    return env


def redact_host_paths(text):
    replacements = (
        (str(REPO), "<repo>"),
        (str(WORK_DIR), "<worktrees>"),
        (str(Path.home()), "<home>"),
        (tempfile.gettempdir(), "<tmp>"),
    )
    for path, label in replacements:
        if path and path != "/":
            text = text.replace(path, label)
    return text


def redact(text):
    for _name, pattern in SECRET_PATTERNS:
        text = pattern.sub("[redacted]", text)
    return redact_host_paths(text)


def read_source(path):
    with open(path, "rb") as fh:
        return fh.read().decode("utf8", "replace")


# ---------------------------------------------------------------------------
# Diff parsing and static checks


def parse_name_status(text):
    files = []
    for line in text.splitlines():
        parts = line.split("\t")
        if len(parts) >= 2:
            files.append({"status": parts[0][0], "path": parts[-1]})
    return files


def parse_added_lines(diff_text):
    """{path: [(lineno, text)]} for added lines in a --unified=0 diff."""
    added = {}
    path = None
    new_line = 0
    for line in diff_text.splitlines():
        if line.startswith("+++ b/"):
            path = line[6:]
            added.setdefault(path, [])
        elif line.startswith("@@"):
            m = re.search(r"\+(\d+)(?:,(\d+))?", line)
            new_line = int(m.group(1)) if m else 0
        elif line.startswith("+") and not line.startswith("+++") and path is not None:
            added[path].append((new_line, line[1:]))
            new_line += 1
        elif line.startswith("-") and not line.startswith("---"):
            pass
        elif path is not None:
            new_line += 1
    return added


def parse_removed_lines(diff_text):
    removed = {}
    path = None
    for line in diff_text.splitlines():
        if line.startswith("+++ b/"):
            path = line[6:]
            removed.setdefault(path, [])
        elif line.startswith("--- b/"):
            path = line[6:]
            removed.setdefault(path, [])
        elif line.startswith("-") and not line.startswith("---") and path is not None:
            removed[path].append(line[1:])
    return removed


def normalize_code(text):
    text = re.sub(r"//.*", "", text)
    text = re.sub(r"/\*.*?\*/", "", text)
    return re.sub(r"\s+", " ", text).strip()


def parse_changed_ranges(diff_text):
    ranges = {}
    path = None
    for line in diff_text.splitlines():
        if line.startswith("+++ b/"):
            path = line[6:]
            ranges.setdefault(path, [])
        elif line.startswith("@@") and path is not None:
            m = re.search(r"\+([0-9]+)(?:,([0-9]+))?", line)
            if m:
                start = int(m.group(1))
                count = int(m.group(2) or "1")
                if count:
                    ranges[path].append((start, start + count - 1))
    return ranges


def static_findings(files, added, pr_files):
    findings = []
    for path, lines in added.items():
        for lineno, text in lines:
            if re.match(r"^(<{7}|={7}|>{7})", text):
                findings.append(finding(
                    f"conflict-marker:{path}:{lineno}", "BROKEN",
                    f"Conflict marker in `{path}:{lineno}`",
                    "The added line is a merge-conflict marker.",
                    "Resolve the conflict and remove the marker.",
                ))
            for name, pattern in SECRET_PATTERNS:
                if pattern.search(text):
                    findings.append(finding(
                        f"secret:{path}:{lineno}:{name}", "BROKEN",
                        f"Possible {name} committed in `{path}:{lineno}`",
                        "The added line matches a secret pattern (value redacted).",
                        "Remove the secret, rotate it, and load it from the environment.",
                    ))
            code_text = strip_strings(text)
            if re.search(r"\bdebugger\s*;", code_text):
                findings.append(finding(
                    f"debugger:{path}:{lineno}", "BROKEN",
                    f"`debugger` statement in `{path}:{lineno}`",
                    "A debugger statement was added.",
                    "Remove it.",
                ))
            if re.search(r"\.only\s*\(", code_text) and is_test_file(path):
                findings.append(finding(
                    f"only-test:{path}:{lineno}", "BROKEN",
                    f"`.only(` in `{path}:{lineno}`",
                    "A focused test makes the rest of the file skip, so CI would go quiet.",
                    "Remove `.only`.",
                ))
            if path.startswith("battle/") and re.search(r"\bMath\.random\s*\(", code_text):
                findings.append(finding(
                    f"rng:{path}:{lineno}", "GAP",
                    f"`Math.random()` in simulation code `{path}:{lineno}`",
                    "Simulation code is deterministic; an unseeded draw changes replays and benchmarks.",
                    "Use the battle's seeded RNG, or keep the draw out of simulation truth.",
                ))
            if path.startswith("battle/") and re.search(r"\b(setTimeout|setInterval)\s*\(", code_text):
                findings.append(finding(
                    f"timer:{path}:{lineno}", "GAP",
                    f"New timer in `{path}:{lineno}`",
                    "A new timer is a second clock; controller/skills changes need one owner and an off flag.",
                    "Drive the behavior from the existing simulation tick, or document the owner and off flag.",
                ))
            if path.startswith("battle/") and not is_test_file(path) and re.search(r"\bconsole\.log\s*\(", code_text):
                findings.append(finding(
                    f"console:{path}:{lineno}", "NOTE",
                    f"`console.log` in `{path}:{lineno}`",
                    "Debug logging was added to production simulation code.",
                    "Remove it or route it through the existing telemetry/diagnostics owner.",
                ))
    code_files = [f["path"] for f in files if f["status"] != "D" and is_production_code(f["path"])]
    test_files = [f["path"] for f in files if f["status"] != "D" and is_test_file(f["path"])]
    if code_files and not test_files:
        findings.append(finding(
            "no-test-for-code", "GAP",
            "Production code changed with no regression test in the diff",
            "Changed: " + ", ".join(f"`{p}`" for p in code_files[:8]),
            "Add an offline check that fails on the old code, or state why the existing suite covers it.",
        ))
    return findings


def is_production_code(path):
    if is_test_file(path) or is_support_file(path):
        return False
    return path.startswith(("battle/", "scripts/", "labs/", "wargame/")) or path.endswith(".php")


def finding(key, severity, title, evidence, fix, keywords=None):
    return {
        "key": key, "severity": severity, "title": title,
        "evidence": evidence, "fix": fix, "keywords": keywords or [],
    }


def gap_ids_in(text):
    ids = set()
    for pattern in (r"controllerGap\(\s*['\"]([^'\"]+)", r"gapCheck\(\s*['\"]([^'\"]+)"):
        ids.update(re.findall(pattern, text))
    return ids


def gap_output_ids(output):
    return set(re.findall(r"^\s*GAP\s+([^\s]+)", output, re.M))


def gap_pass_ids(output):
    """run.js gapCheck prints `PASS ... (gap <id> not shown on this seed)`."""
    return set(re.findall(r"\(gap\s+([^\s)]+)\s+not shown", output))


def closed_gap_ids(output):
    ids = set(re.findall(r"^\s*CLOSED\s+([^\s:]+)", output, re.M))
    ids.update(re.findall(r"controller gap (\S+) is closed", output))
    return ids


def assertion_calls(test_src):
    """Yield (method, args_source) for every assert/expect call, across lines."""
    calls = []
    pattern = re.compile(r"\bassert(?:\.([A-Za-z]+))?\s*\(")
    for m in pattern.finditer(test_src):
        i = m.end()
        depth = 1
        while i < len(test_src) and depth:
            c = test_src[i]
            if c in "'\"`":
                i = skip_string(test_src, i)
                continue
            if c == "(":
                depth += 1
            elif c == ")":
                depth -= 1
            i += 1
        calls.append((m.group(1) or "ok", test_src[m.end():i - 1]))
    return calls


def split_args(args):
    parts = []
    depth = 0
    last = 0
    i = 0
    while i < len(args):
        c = args[i]
        if c in "'\"`":
            i = skip_string(args, i)
            continue
        if c in "([{":
            depth += 1
        elif c in ")]}":
            depth -= 1
        elif c == "," and depth == 0:
            parts.append(args[last:i])
            last = i + 1
        i += 1
    parts.append(args[last:])
    return parts


def assertion_messages(test_src):
    messages = []
    min_args = {"ok": 2, "equal": 3, "strictEqual": 3, "deepEqual": 3,
                "throws": 3, "match": 3, "rejects": 3}
    for method, args in assertion_calls(test_src):
        parts = split_args(args)
        needed = min_args.get(method, 2)
        if len(parts) < needed:
            continue
        message_part = parts[-1]
        m = re.search(r"""['"`]((?:\\.|[^'"`\\])*)['"`]""", message_part)
        if m:
            messages.append(m.group(1))
    return messages


def gap_failure_findings(test_path, test_src, output):
    findings = []
    if not re.search(r"controllerGap\s*\(", strip_strings(test_src)) and not gap_output_ids(output):
        return findings
    declared = set(re.findall(r"controllerGap\(\s*['\"]([^'\"]+)", test_src))
    seen = gap_output_ids(output) | gap_pass_ids(output)
    closed = closed_gap_ids(output)
    for gid in sorted(declared - seen - closed):
        findings.append(finding(
            f"gap-not-run:{test_path}:{gid}", "BROKEN",
            f"Gap test `{gid}` never ran in `{test_path}`",
            "The test declares the gap but the run printed no `GAP`/`CLOSED` line for it, so it is skipped or dead code.",
            "Make the test execute the fixture and reach its assertion, or remove the dead declaration.",
        ))
    for gid in sorted(closed):
        findings.append(finding(
            f"gap-closed:{test_path}:{gid}", "BROKEN",
            f"Gap `{gid}` is closed but still marked expected-fail in `{test_path}`",
            "The expected-fail guard now passes and exits non-zero, so CI is red.",
            "Convert it to an ordinary regression test (or restore the expected-fail only if the behavior regressed).",
        ))
    messages = assertion_messages(test_src)
    for line in output.splitlines():
        if not re.match(r"^\s*GAP\s+", line) or ":: " not in line:
            continue
        gid = line.split()[1]
        detail = line.split(":: ", 1)[1]
        if any(p in detail for p in ERROR_PATTERNS):
            findings.append(finding(
                f"gap-setup-error:{test_path}:{gid}", "BROKEN",
                f"Gap `{gid}` fails for the wrong reason in `{test_path}`",
                f"The expected-fail guard caught a setup/runtime error, not the behavior assertion: `{detail[:220]}`",
                "Fix the fixture so it reaches the intended assertion; otherwise the test prints GAP even when the feature is never exercised.",
            ))
        elif (messages and not any(detail.startswith(p) for p in ASSERTION_FAILURE_PREFIXES)
              and not any(msg and (msg in detail or detail in msg) for msg in messages)):
            findings.append(finding(
                f"gap-wrong-assertion:{test_path}:{gid}", "NOTE",
                f"Gap `{gid}` failure does not match an assertion message in `{test_path}`",
                f"Failure: `{detail[:220]}`",
                "Verify the test fails at the intended assertion, not at an earlier fixture step.",
            ))
    return findings


# ---------------------------------------------------------------------------
# JavaScript function location and mutation


def skip_string(s, i):
    quote = s[i]
    i += 1
    while i < len(s):
        c = s[i]
        if c == "\\":
            i += 2
            continue
        if c == quote:
            return i + 1
        i += 1
    return i


def skip_regex(s, i):
    i += 1
    while i < len(s):
        c = s[i]
        if c == "\\":
            i += 2
            continue
        if c == "/":
            i += 1
            while i < len(s) and s[i].isalpha():
                i += 1
            return i
        i += 1
    return i


def match_brace(s, i, op="{", cl="}"):
    depth = 0
    while i < len(s):
        c = s[i]
        if c in "'\"`":
            i = skip_string(s, i)
            continue
        if c == "/" and i + 1 < len(s) and s[i + 1] == "/":
            j = s.find("\n", i)
            i = len(s) if j < 0 else j + 1
            continue
        if c == "/" and i + 1 < len(s) and s[i + 1] == "*":
            j = s.find("*/", i + 2)
            i = len(s) if j < 0 else j + 2
            continue
        if c == "/":
            prev = s[i - 1] if i else ""
            if prev in "=(,:[!&|?{};\n":
                i = skip_regex(s, i)
                continue
        if c == op:
            depth += 1
        elif c == cl:
            depth -= 1
            if depth == 0:
                return i
        i += 1
    return -1


def body_span(whole):
    """(start, end) of the function body inside `whole`, or None."""
    p = whole.find("(")
    arrow = whole.find("=>")
    if p < 0 or (0 <= arrow < p):
        if arrow < 0:
            return None
        j = arrow + 2
        while j < len(whole) and whole[j].isspace():
            j += 1
        if j < len(whole) and whole[j] == "{":
            k = match_brace(whole, j)
            return (j, k + 1) if k > 0 else None
        return (j, len(whole))
    depth = 0
    i = p
    while i < len(whole):
        c = whole[i]
        if c in "'\"`":
            i = skip_string(whole, i)
            continue
        if c == "(":
            depth += 1
        elif c == ")":
            depth -= 1
            if depth == 0:
                break
        i += 1
    if i >= len(whole):
        return None
    j = i + 1
    while j < len(whole) and whole[j].isspace():
        j += 1
    if whole.startswith("=>", j):
        j += 2
        while j < len(whole) and whole[j].isspace():
            j += 1
    if j < len(whole) and whole[j] == "{":
        k = match_brace(whole, j)
        return (j, k + 1) if k > 0 else None
    return (j, len(whole))


def trivial_body(body):
    norm = re.sub(r"\s|//[^\n]*|/\*.*?\*/", "", body)
    return norm in {"", "{}", "{return;}", "{returnundefined;}", "{returnnull;}", "{returntrue;}",
                    "{returnfalse;}", "{return0;}", "{return1;}", "{return '';}", "{return\"\";}"}


def load_coverage(cov_dir, repo_root):
    funcs = []
    for path in glob_json(cov_dir):
        try:
            data = json.loads(Path(path).read_text())
        except (OSError, json.JSONDecodeError):
            continue
        for entry in data.get("result", []):
            url = entry.get("url", "")
            if not url or url.startswith("node:"):
                continue
            if url.startswith("file://"):
                file_path = unquote(urlparse(url).path)
            else:
                file_path = os.path.join(str(repo_root), url)
            if not os.path.isfile(file_path):
                continue
            try:
                src = read_source(file_path)
            except OSError:
                continue
            shifts = []
            for fn in entry.get("functions", []):
                name = fn.get("functionName", "")
                if re.fullmatch(r"[A-Za-z_$][\w$]*", name or ""):
                    hits = [m.start() for m in re.finditer(r"function\s+" + re.escape(name) + r"\b", src)]
                    if len(hits) == 1:
                        shifts.append(fn["ranges"][0]["startOffset"] - hits[0])
            shift = int(statistics_median(shifts)) if shifts else 0
            for fn in entry.get("functions", []):
                if not fn.get("ranges"):
                    continue
                whole = fn["ranges"][0]
                if whole.get("count", 0) <= 0:
                    continue
                funcs.append({
                    "file": file_path,
                    "name": fn.get("functionName", ""),
                    "start": whole["startOffset"] - shift,
                    "end": whole["endOffset"] - shift,
                })
    return funcs


def glob_json(directory):
    return sorted(Path(directory).glob("*.json"))


def statistics_median(values):
    values = sorted(values)
    n = len(values)
    if not n:
        return 0
    mid = n // 2
    return values[mid] if n % 2 else (values[mid - 1] + values[mid]) / 2


def strip_strings(src):
    out = []
    i = 0
    while i < len(src):
        if src[i] in "'\"`":
            i = skip_string(src, i)
            out.append("''")
            continue
        out.append(src[i])
        i += 1
    return "".join(out)


def assertion_called_names(test_src):
    names = set()
    for _method, args in assertion_calls(test_src):
        names.update(re.findall(r"([A-Za-z_$][\w$]*)\s*\(", strip_strings(args)))
    return {n for n in names if n not in STOP_NAMES}


def defined_in_test(test_src):
    names = set(re.findall(r"function\s+([A-Za-z_$][\w$]*)", test_src))
    names.update(re.findall(r"(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=", test_src))
    return names


def select_mutants(test_src, test_rel, funcs, changed_code, changed_ranges, repo_root, limit):
    by_file = {}
    for f in funcs:
        by_file.setdefault(f["file"], []).append(f)
    aliases = {}
    for path, items in by_file.items():
        names = {i["name"] for i in items}
        try:
            src = read_source(path)
        except OSError:
            continue
        for m in re.finditer(r"([A-Za-z_$][\w$]*)\s*:\s*([A-Za-z_$][\w$]*)\s*[,}]", src):
            if m.group(2) in names and m.group(1) != m.group(2):
                aliases[(path, m.group(1))] = m.group(2)
        for m in re.finditer(r"\.([A-Za-z_$][\w$]*)\s*=\s*([A-Za-z_$][\w$]*)\s*[;,]", src):
            if m.group(2) in names and m.group(1) != m.group(2):
                aliases[(path, m.group(1))] = m.group(2)
    alias_targets = {}
    for (path, alias), target in aliases.items():
        alias_targets.setdefault(alias, set()).add((path, target))
    asserted = assertion_called_names(test_src)
    helpers = defined_in_test(test_src)
    name_files = {}
    for f in funcs:
        name_files.setdefault(f["name"].split(".")[-1], set()).add(f["file"])
    candidates = []
    seen = set()
    for f in funcs:
        name = f["name"] or ""
        short_name = name.split(".")[-1]
        if not re.fullmatch(r"[A-Za-z_$][\w$]*", short_name) or len(short_name) < 4:
            continue
        if short_name in STOP_NAMES or short_name in helpers:
            continue
        rel = os.path.relpath(f["file"], str(repo_root))
        if rel.startswith("tools/ai-sim-harness/") or rel == test_rel:
            continue
        is_changed = rel in changed_code
        if is_changed:
            ranges = changed_ranges.get(rel)
            if ranges is not None:
                src = read_source(f["file"])
                first_line = src.count("\n", 0, f["start"]) + 1
                last_line = src.count("\n", 0, f["end"]) + 1
                is_changed = bool(ranges) and any(
                    not (last_line < a or first_line > b) for a, b in ranges
                )
        called = short_name in asserted
        if not called:
            for alias in asserted:
                if (f["file"], name) in alias_targets.get(alias, set()):
                    called = True
                    break
        if short_name in alias_targets:
            called = True
            if (f["file"], name) not in alias_targets[short_name]:
                continue
        if not (is_changed or called):
            continue
        if called and not is_changed and len(name_files.get(short_name, set())) > 1 and short_name not in alias_targets:
            continue  # ambiguous: several modules export this name
        key = (f["file"], name)
        if key in seen:
            continue
        seen.add(key)
        try:
            src = read_source(f["file"])
        except OSError:
            continue
        whole = src[f["start"]:f["end"]]
        if len(whole) < 60:
            continue
        span = body_span(whole)
        if not span:
            continue
        if trivial_body(whole[span[0]:span[1]]):
            continue
        candidates.append({
            "file": f["file"], "rel": rel, "name": name, "short": short_name,
            "start": f["start"], "end": f["end"], "asserted": called,
        })
    candidates.sort(key=lambda c: (not c["asserted"], c["rel"], c["name"]))
    return candidates[:limit]


def mutate_file(path, start, end):
    original = read_source(path)
    whole = original[start:end]
    span = body_span(whole)
    if not span:
        return None
    mutated = original[:start] + whole[:span[0]] + "{ return undefined; }" + whole[span[1]:] + original[end:]
    return original, mutated


# ---------------------------------------------------------------------------
# Review


def ensure_worktree(path, sha):
    path.parent.mkdir(parents=True, exist_ok=True)
    rc, out = git("worktree", "add", "--detach", str(path), sha, timeout=180)
    if rc:
        raise RuntimeError(f"worktree add {path} {sha}: {out[:400]}")


def remove_worktree(path):
    rc, out = git("worktree", "remove", "--force", str(path), timeout=120)
    if rc:
        shutil.rmtree(path, ignore_errors=True)
        git("worktree", "prune", timeout=120)


def write_preloader(worktree):
    target = worktree / ".runtime" / "pr-watch" / "sourceurl.cjs"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(
        "const fs=require('fs'),path=require('path'),{pathToFileURL}=require('url');\n"
        "const REPO=process.cwd(),orig=fs.readFileSync;\n"
        "fs.readFileSync=function(p,o){const d=orig.apply(this,arguments);try{"
        "const a=path.resolve(String(p));"
        "if(/\\.(js|cjs|mjs)$/.test(a)&&a.startsWith(REPO+path.sep)&&!/node_modules/.test(a)"
        "&&!a.includes('/.runtime/')&&(a.includes(path.sep+'battle'+path.sep)"
        "||a.includes(path.sep+'scripts'+path.sep)||a.includes(path.sep+'tools'+path.sep))){"
        "const t=typeof d==='string'?d:d.toString('utf8');"
        "if(!t.includes('//# sourceURL='))return t+'\\n//# sourceURL='+pathToFileURL(a).href+'\\n';"
        "}}catch(e){}return d;};\n"
    )
    return target


def test_command(path):
    if path.endswith(".py"):
        return [sys.executable, path]
    return ["node", path]


def run_test(worktree, rel_path, timeout, coverage_dir=None):
    env = clean_env()
    if coverage_dir:
        write_preloader(worktree)
        Path(coverage_dir).mkdir(parents=True, exist_ok=True)
        env["NODE_V8_COVERAGE"] = str(coverage_dir)
        env["NODE_OPTIONS"] = (env.get("NODE_OPTIONS", "") +
                               " --require ./.runtime/pr-watch/sourceurl.cjs").strip()
    cmd = test_command(rel_path)
    return run(cmd, cwd=worktree, timeout=timeout, env=env)


def copy_into(src_root, dst_root, rel_paths):
    for rel in rel_paths:
        src = src_root / rel
        if not src.is_file():
            continue
        dst = dst_root / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)


def review_pr(pr, state, opts, repo_slug):
    num = pr["number"]
    head = pr["headRefOid"]
    base_branch = pr["baseRefName"]
    base_remote = opts.base_remote
    log(f"PR #{num}: reviewing {short(head)} ({pr['title']})")
    git("fetch", base_remote, base_branch, timeout=180)
    rc, base_sha = git("rev-parse", f"{base_remote}/{base_branch}", timeout=60)
    if rc:
        raise RuntimeError(f"cannot resolve {base_remote}/{base_branch}: {base_sha[:300]}")
    base_sha = base_sha.strip()
    rc, _ = git("cat-file", "-e", head + "^{commit}", timeout=60)
    if rc:
        git("fetch", base_remote, f"pull/{num}/head", timeout=180)
    WORK_DIR.mkdir(parents=True, exist_ok=True)
    head_wt = Path(tempfile.mkdtemp(prefix=f"pr{num}-head-", dir=str(WORK_DIR)))
    base_wt = None
    findings = []
    evidence = []
    try:
        ensure_worktree(head_wt, head)
        rc, ns = git("diff", "--name-status", f"{base_sha}...{head}", cwd=head_wt)
        files = parse_name_status(ns)
        rc, diff_text = git("diff", "--unified=0", f"{base_sha}...{head}", cwd=head_wt, timeout=180)
        added = parse_added_lines(diff_text)
        removed = parse_removed_lines(diff_text)
        changed_ranges = parse_changed_ranges(diff_text)
        pr_paths = {f["path"] for f in files}
        changed_code = {f["path"] for f in files
                        if f["status"] != "D" and is_production_code(f["path"])
                        and f["path"].endswith((".js", ".cjs", ".mjs", ".py"))}
        test_files = [f["path"] for f in files if f["status"] != "D" and is_test_file(f["path"])]
        added_tests = [f["path"] for f in files if f["status"] == "A" and is_test_file(f["path"])]
        support_files = [f["path"] for f in files if f["status"] != "D" and is_support_file(f["path"])]

        # Freshness and conflicts.
        rc, behind = git("rev-list", "--count", f"{head}..{base_sha}", cwd=head_wt)
        behind_n = int(behind.strip() or "0") if rc == 0 else 0
        if behind_n:
            rc, both = git("diff", "--name-only", f"{head}...{base_sha}", cwd=head_wt)
            both_set = set(both.split())
            overlap = sorted(pr_paths & both_set)
            detail = f"The branch is {behind_n} commit(s) behind `{base_remote}/{base_branch}` ({short(base_sha)})."
            if overlap:
                detail += " Changed on both sides: " + ", ".join(f"`{p}`" for p in overlap[:8]) + "."
            findings.append(finding(
                "behind-base", "GAP", "Branch is behind its base",
                detail,
                f"Rebase onto `{base_remote}/{base_branch}`, refresh any recorded-reads map, and re-run the checks on the new head.",
                keywords=[["behind"], ["rebase", "conflict"]],
            ))
        if pr.get("mergeable") == "CONFLICTING":
            findings.append(finding(
                "merge-conflict", "BROKEN", "PR has merge conflicts",
                "GitHub reports the PR as CONFLICTING with its base.",
                "Rebase and resolve the conflicts, then re-run CI on the new head.",
                keywords=[["conflict"]],
            ))

        findings.extend(static_findings(files, added, pr_paths))

        # Syntax / compile checks.
        for f in files:
            path = f["path"]
            if f["status"] == "D":
                continue
            full = head_wt / path
            if not full.is_file():
                continue
            if path.endswith((".js", ".cjs", ".mjs")):
                rc, out = run(["node", "--check", path], cwd=head_wt, timeout=60, env=clean_env())
                evidence.append(f"`node --check {path}` → {rc}")
                if rc:
                    findings.append(finding(
                        f"syntax:{path}", "BROKEN", f"Syntax error in `{path}`",
                        "`node --check` failed:\n```\n" + redact(out[-1200:]) + "```",
                        "Fix the syntax error.",
                    ))
            elif path.endswith(".py"):
                rc, out = run([sys.executable, "-c",
                               f"compile(open({path!r}).read(), {path!r}, 'exec')"],
                              cwd=head_wt, timeout=60, env=clean_env())
                evidence.append(f"`py_compile {path}` → {rc}")
                if rc:
                    findings.append(finding(
                        f"syntax:{path}", "BROKEN", f"Python syntax error in `{path}`",
                        "```\n" + redact(out[-1200:]) + "```",
                        "Fix the syntax error.",
                    ))
            elif path.endswith(".php"):
                rc, out = run(["php", "-l", path], cwd=head_wt, timeout=60, env=clean_env())
                evidence.append(f"`php -l {path}` → {rc}")
                if rc:
                    findings.append(finding(
                        f"syntax:{path}", "BROKEN", f"PHP syntax error in `{path}`",
                        "```\n" + redact(out[-1200:]) + "```",
                        "Fix the syntax error.",
                    ))

        # Duplicate gap ids across head and base.
        id_files = {}
        for rev in (head, base_sha):
            rc, grep_out = git("grep", "-n", "-E", "controllerGap\\(|gapCheck\\(", rev,
                               "--", "tools", "scripts", cwd=head_wt)
            for line in grep_out.splitlines():
                parts = line.split(":", 3)
                if len(parts) < 4:
                    continue
                path, text = parts[1], parts[3]
                for gid in gap_ids_in(text):
                    id_files.setdefault(gid, set()).add(path)
        for gid, where in sorted(id_files.items()):
            if len(where) > 1:
                findings.append(finding(
                    f"duplicate-gap:{gid}", "BROKEN",
                    f"Gap id `{gid}` is pinned more than once",
                    "Pinned in: " + ", ".join(f"`{p}`" for p in sorted(where)) +
                    ". A weaker fixture can print `CLOSED` or a setup `GAP` and mask the real pin.",
                    "Keep one canonical pin for the gap (the shared `H.controllerGap` helper) and delete the duplicate.",
                    keywords=[[gid], ["already", "duplicate", "second", "home", "reimplement"]],
                ))
        if re.search(r"function\s+controllerGap\s*\(", "\n".join(
                (head_wt / p).read_text(errors="ignore") for p in test_files
                if (head_wt / p).is_file())):
            rc, harness = git("show", f"{base_sha}:tools/ai-sim-harness/harness.js", cwd=head_wt)
            if rc == 0 and "controllerGap" in harness:
                findings.append(finding(
                    "reimplemented-gap-helper", "GAP",
                    "A test re-implements the shared `H.controllerGap` helper",
                    "The harness already exports `controllerGap`; a private copy can drift from the expected-fail contract.",
                    "Use `H.controllerGap(id, name, fn)` from `tools/ai-sim-harness/harness.js`.",
                    keywords=[["reimplement", "h.controllergap"]],
                ))

        # CI state.
        failing = []
        pending = []
        for check in pr.get("statusCheckRollup") or []:
            name = check.get("name") or check.get("context") or "check"
            conclusion = (check.get("conclusion") or "").upper()
            status = (check.get("status") or "").upper()
            if conclusion in {"FAILURE", "CANCELLED", "TIMED_OUT", "ACTION_REQUIRED"}:
                failing.append((name, check.get("detailsUrl") or check.get("targetUrl") or ""))
            elif status and status != "COMPLETED":
                pending.append(name)
        if failing:
            findings.append(finding(
                "ci-red", "BROKEN", "CI is red on this head",
                "Failing: " + ", ".join(f"`{n}` {u}" for n, u in failing[:6]),
                "Open the failing job, fix the cause, and re-run CI on the new head.",
                keywords=[["ci"], ["fail", "red"]],
            ))
        if pending:
            evidence.append("CI pending at review time: " + ", ".join(pending[:6]))

        # Muse/Kit handoff.
        labels = {l.get("name") for l in pr.get("labels") or []}
        comments = pr.get("comments") or []
        comment_text = "\n".join(
            [c.get("body", "") for c in comments] +
            [r.get("body", "") for r in pr.get("reviews") or []]
        )
        if "needs-kit-testing" in labels:
            handoff_text = "\n".join(
                c.get("body", "") for c in comments
                if "muse" in (c.get("body", "").lower()) and "handoff" in (c.get("body", "").lower())
            )
            if head not in handoff_text and short(head) not in handoff_text:
                findings.append(finding(
                    "missing-handoff", "GAP",
                    "`needs-kit-testing` is set but no handoff names this head",
                    f"No PR comment mentions `{short(head)}` (or the full SHA).",
                    "Post the Muse/Kit handoff for this exact SHA: branch, runs, flags, acceptance criteria, and whether the previous pinned run stays valid.",
                    keywords=[["handoff"], [short(head)]],
                ))
        elif any(p.startswith(("battle/", "labs/")) or p == "preview.php" for p in pr_paths):
            findings.append(finding(
                "needs-browser-qa", "NOTE",
                "This PR changes runtime/visual code but has no `needs-kit-testing` label",
                "Browser QA and benchmarks are Muse/Kit's; offline checks do not cover them.",
                "Before merge, request Kit with the label plus a handoff naming the exact head SHA, runs, flags and acceptance.",
                keywords=[["needs-kit-testing", "browser", "muse", "kit"]],
            ))

        # Selected offline Sim checks.
        if not opts.skip_checks and (head_wt / "scripts" / "run_sim_checks.py").is_file():
            changed_file = STATE_DIR / f"pr{num}-changed.txt"
            changed_file.write_text("\n".join(sorted(pr_paths)) + "\n")
            rc, dry = run([sys.executable, "scripts/run_sim_checks.py", "--changed", str(changed_file),
                           "--dry-run"], cwd=head_wt, timeout=180, env=clean_env())
            selected = [l for l in dry.splitlines() if l and not l.startswith("Sim regressions:")]
            evidence.append(f"`run_sim_checks.py --changed --dry-run` → {len(selected)} selected")
            if rc == 0 and 0 < len(selected) <= opts.max_checks:
                rc, out = run([sys.executable, "scripts/run_sim_checks.py", "--changed", str(changed_file),
                               "--jobs", "4"], cwd=head_wt, timeout=opts.checks_timeout, env=clean_env())
                evidence.append(f"`run_sim_checks.py --changed` → exit {rc}")
                if rc:
                    tail = "\n".join(out.splitlines()[-60:])
                    findings.append(finding(
                        "sim-checks", "BROKEN", "Selected offline Sim checks failed",
                        "```\n" + redact(tail[-4000:]) + "```",
                        "Fix the failing check(s) or refresh `sim-deps.json` if the recorded reads changed.",
                    ))
            elif len(selected) > opts.max_checks:
                evidence.append(f"skipped local Sim run: {len(selected)} checks selected (cap {opts.max_checks}); CI covers it")

        # Vacuous-test checks.
        if test_files and not opts.skip_mutation:
            base_wt = Path(tempfile.mkdtemp(prefix=f"pr{num}-base-", dir=str(WORK_DIR)))
            ensure_worktree(base_wt, base_sha)
            for rel in test_files[:opts.max_test_files]:
                review_test_file(rel, head_wt, base_wt, base_sha, rel in added_tests,
                                 support_files, changed_code, changed_ranges,
                                 [text for _ln, text in added.get(rel, [])],
                                 removed.get(rel, []), opts, findings, evidence)

        # Compose and post.
        body = compose_comment(pr, head, base_sha, findings, evidence, comment_text)
        report = REPORT_DIR / f"PR-{num}-{short(head)}.md"
        REPORT_DIR.mkdir(parents=True, exist_ok=True)
        report.write_text(body)
        log(f"PR #{num}: {len(findings)} finding(s): " +
            "; ".join(f["key"] for f in findings) + f" — report {report}")
        if not opts.no_comment:
            post_comment(num, body, findings, comment_text, repo_slug, head)
        return findings
    finally:
        remove_worktree(head_wt)
        if base_wt:
            remove_worktree(base_wt)


def review_test_file(rel, head_wt, base_wt, base_sha, is_added, support_files,
                     changed_code, changed_ranges, added_test_lines, removed_test_lines,
                     opts, findings, evidence):
    test_path = head_wt / rel
    if not test_path.is_file():
        return
    test_src = test_path.read_text(errors="ignore")
    cov_dir = STATE_DIR / "coverage" / (
        Path(rel).stem + "-" + hashlib.sha1(rel.encode()).hexdigest()[:8] + f"-{os.getpid()}"
    )
    shutil.rmtree(cov_dir, ignore_errors=True)
    rc, out = run_test(head_wt, rel, opts.test_timeout,
                       coverage_dir=cov_dir if rel.endswith((".js", ".cjs", ".mjs")) else None)
    is_js = rel.endswith((".js", ".cjs", ".mjs"))
    gap_lines = [l for l in out.splitlines() if re.match(r"^\s*GAP\s+", l)] if is_js else []
    closed_lines = [l for l in out.splitlines() if re.match(r"^\s*CLOSED\s+", l)] if is_js else []
    is_gap = is_js and (bool(gap_lines or closed_lines) or bool(gap_ids_in(test_src)))
    evidence.append(f"`{rel}` on head → exit {rc}" +
                    (f", {len(gap_output_ids(out))} GAP id(s)" if gap_lines else ""))
    if rc != 0 and not is_gap:
        findings.append(finding(
            f"test-fails:{rel}", "BROKEN", f"`{rel}` fails on the PR head",
            "Exit " + str(rc) + ":\n```\n" + redact(chr(10).join(out.splitlines()[-40:]))[-2500:] + "```",
            "Fix the test or the code it covers.",
        ))
        return
    if is_gap:
        findings.extend(gap_failure_findings(rel, test_src, out))

    # PR-level mutation: run the test on the base with production changes absent.
    copy_into(head_wt, base_wt, [rel] + support_files)
    base_rc, base_out = run_test(base_wt, rel, opts.test_timeout)
    evidence.append(f"`{rel}` on base {short(base_sha)} (test copied, code absent) → exit {base_rc}")
    removed_code = {normalize_code(text) for text in removed_test_lines}
    adds_assertion = any(
        re.search(r"\bassert|expect\s*\(|controllerGap|gapCheck", normalize_code(text))
        and normalize_code(text) not in removed_code
        for text in added_test_lines
    )
    if base_rc == 0 and not is_gap and (is_added or adds_assertion):
        findings.append(finding(
            f"vacuous-base:{rel}", "BROKEN" if is_added else "GAP",
            f"`{rel}` passes without this PR's production code",
            f"The test was copied onto base `{short(base_sha)}` and still exited 0. "
            "It does not pin the change: deleting the feature would leave it green.",
            "Assert the intermediate state the feature creates (or spy on the function) "
            "so the test fails when the code is absent.",
        ))

    if not rel.endswith((".js", ".cjs", ".mjs")):
        return
    funcs = load_coverage(cov_dir, head_wt)
    mutants = select_mutants(test_src, rel, funcs, changed_code, changed_ranges, head_wt,
                             opts.max_mutants)
    if not mutants:
        evidence.append(f"`{rel}`: no mutation candidates")
        return
    survivors = []
    for mutant in mutants:
        result = mutate_file(mutant["file"], mutant["start"], mutant["end"])
        if not result:
            continue
        original, mutated = result
        try:
            Path(mutant["file"]).write_text(mutated)
            rc_check, _ = run(["node", "--check", mutant["rel"]], cwd=head_wt, timeout=60,
                              env=clean_env())
            if rc_check:
                continue
            m_rc, m_out = run_test(head_wt, rel, opts.test_timeout)
        finally:
            Path(mutant["file"]).write_text(original)
        if is_gap:
            survived = m_rc == 0 and [l for l in m_out.splitlines() if l.startswith("GAP ")] == gap_lines
        else:
            survived = m_rc == 0
        if survived:
            survivors.append(mutant)
    evidence.append(f"`{rel}`: {len(mutants)} mutant(s), {len(survivors)} survived")
    for mutant in survivors:
        findings.append(finding(
            f"mutant:{rel}:{mutant['rel']}::{mutant['short']}",
            "BROKEN" if mutant["asserted"] else "GAP",
            f"`{rel}` does not pin `{mutant['rel']}::{mutant['short']}`",
            f"The test still {'reports the same gap' if is_gap else 'passes'} when "
            f"`{mutant['short']}` is stubbed out. It never verifies that the function ran or changed the outcome.",
            "Assert the intermediate state the function produces (or spy on the call) "
            "before asserting the final outcome.",
        ))


def compose_comment(pr, head, base_sha, findings, evidence, existing_text):
    lines = [MARKER, f"<!-- pr-watch:head={head} -->",
             f"## PR watch — `{short(head)}`", ""]
    fresh = [f for f in findings if not already_covered(f, existing_text)]
    blocking = [f for f in findings if f["severity"] in {"BROKEN", "GAP"}]
    if fresh:
        if not blocking:
            lines.append("Good to test — no broken behavior or gaps found in this pass.")
            lines.append("")
        for f in fresh:
            lines.append(f"### {f['severity']}: {f['title']}")
            lines.append(f"<!-- pr-watch:finding:{f['key']} -->")
            lines.append(f["evidence"])
            lines.append("")
            lines.append("**Fix:** " + f["fix"])
            lines.append("")
    elif findings:
        if blocking:
            lines.append("Findings in this pass are already covered by the existing review discussion.")
        else:
            lines.append("Good to test — no broken behavior or gaps found in this pass.")
        lines.append("")
    else:
        lines.append("Good to test — no broken behavior found in this pass.")
        lines.append("")
    lines.append("### What ran")
    if evidence:
        lines.extend(f"- {e}" for e in evidence)
    else:
        lines.append("- (nothing)")
    lines.append("")
    lines.append("Browser QA, Skills Lab and benchmarks are Muse/Kit's; this pass is offline only. "
                 "Automated review by `scripts/pr_watch.py`.")
    lines.append("")
    lines.append(SIGNATURE)
    return "\n".join(lines) + "\n"


def already_covered(f, existing_text):
    if not existing_text:
        return False
    if f"<!-- pr-watch:finding:{f['key']} -->" in existing_text:
        return True
    text = existing_text.lower()
    for group in f.get("keywords") or []:
        if not any(k.lower() in text for k in group):
            return False
    return bool(f.get("keywords"))


def comment_decision(findings, existing_text, head):
    """post, already-commented, or covered (known BROKEN/GAP, nothing new)."""
    if f"<!-- pr-watch:head={head} -->" in existing_text:
        return "already-commented"
    fresh = [f for f in findings if not already_covered(f, existing_text)]
    if fresh:
        return "post"
    if any(f["severity"] in {"BROKEN", "GAP"} for f in findings):
        return "covered"
    return "post"


def post_comment(num, body, findings, existing_text, repo_slug, head):
    decision = comment_decision(findings, existing_text, head)
    if decision == "already-commented":
        log(f"PR #{num}: this head was already reviewed; not commenting")
        return
    if decision == "covered":
        log(f"PR #{num}: all findings already covered in the discussion; not commenting")
        return
    body_file = STATE_DIR / f"pr{num}-comment.md"
    body_file.write_text(body)
    rc, out = run(["gh", "pr", "comment", str(num), "--repo", repo_slug,
                   "--body-file", str(body_file)], timeout=120)
    if rc:
        log(f"PR #{num}: comment failed: {out[:400]}")
    else:
        log(f"PR #{num}: comment posted")


# ---------------------------------------------------------------------------
# Polling


def movement(pr, prev, self_login):
    """Return (review_reasons, notes). Foreign comments are notes only.

    A review runs for a new PR, new commits, a state change or draft/ready.
    Review comments are recorded but never retrigger a local test pass: two
    watchers commenting on the same PRs must not wake each other in a loop.
    """
    reasons = []
    notes = []
    if prev is None:
        return ["new PR"], notes
    if pr["headRefOid"] != prev.get("head"):
        reasons.append(f"new commits {short(prev.get('head'))}..{short(pr['headRefOid'])}")
    if pr["state"] != prev.get("state"):
        reasons.append(f"state {prev.get('state')} -> {pr['state']}")
    if pr.get("isDraft") != prev.get("isDraft"):
        reasons.append("ready for review" if not pr.get("isDraft") else "converted to draft")
    seen_comments = set(prev.get("comment_ids") or [])
    new_comments = [c for c in pr.get("comments") or []
                    if c.get("id") not in seen_comments
                    and (c.get("author") or {}).get("login") != self_login
                    and MARKER not in (c.get("body") or "")]
    if new_comments:
        notes.append("new comment(s) from " +
                     ", ".join(sorted({(c.get("author") or {}).get("login", "?") for c in new_comments})))
    return reasons, notes


def poll_once(opts, repo_slug, self_login):
    fields = "number,title,author,headRefName,headRefOid,baseRefName,baseRefOid,state,isDraft,labels,mergeable,url,updatedAt"
    prs = gh_json(["pr", "list", "--author", "@me", "--state", "all", "--limit", "100",
                   "--json", fields], repo=repo_slug, timeout=180)
    state = load_state()
    for pr in prs:
        if pr["state"] == "OPEN":
            try:
                pr.update(gh_json(["pr", "view", str(pr["number"]), "--json",
                                   "body,comments,reviews,statusCheckRollup"],
                                  repo=repo_slug, timeout=120))
            except Exception as exc:
                log(f"PR #{pr['number']}: cannot read comments/CI yet: {exc}")
                save_state(state)
                continue
        num = str(pr["number"])
        title = pr.get("title") or ""
        labels = {l.get("name") for l in pr.get("labels") or []}
        if PARKED_RE.match(title) or "parked" in {x.lower() for x in labels}:
            log(f"PR #{num}: parked, skipping")
            continue
        if pr["headRefName"].startswith(SELF_BRANCH_PREFIXES) and not INCLUDE_SELF:
            if state["prs"].get(num, {}).get("head") != pr["headRefOid"]:
                log(f"PR #{num}: watcher's own branch, skipping")
            state["prs"][num] = {
                "head": pr["headRefOid"],
                "state": pr["state"],
                "isDraft": pr.get("isDraft"),
                "title": title,
                "updatedAt": pr.get("updatedAt"),
                "comment_ids": [c.get("id") for c in pr.get("comments") or []],
                "review_ids": [r.get("id") for r in pr.get("reviews") or []],
                "last_reviewed_head": state["prs"].get(num, {}).get("last_reviewed_head"),
                "last_review_at": state["prs"].get(num, {}).get("last_review_at"),
            }
            save_state(state)
            continue
        prev = state["prs"].get(num)
        reasons, notes = movement(pr, prev, self_login)
        should_review = bool(reasons) and pr["state"] == "OPEN"
        if opts.review_existing and pr["state"] == "OPEN":
            should_review = True
            reasons = reasons or ["initial review"]
        if opts.pr and int(num) != opts.pr:
            should_review = False
        reviewed_ok = False
        if should_review:
            log(f"PR #{num}: movement: {'; '.join(reasons)}")
            try:
                review_pr(pr, state, opts, repo_slug)
                reviewed_ok = True
            except Exception as exc:
                log(f"PR #{num}: review failed: {exc}\n{traceback.format_exc()}")
        elif reasons or notes:
            log(f"PR #{num}: movement noted ({'; '.join(reasons + notes)}), no review needed")
        if should_review and not reviewed_ok:
            # Leave the previous head in place so the next poll retries the review.
            save_state(state)
            continue
        state["prs"][num] = {
            "head": pr["headRefOid"],
            "state": pr["state"],
            "isDraft": pr.get("isDraft"),
            "title": title,
            "updatedAt": pr.get("updatedAt"),
            "comment_ids": [c.get("id") for c in pr.get("comments") or []],
            "review_ids": [r.get("id") for r in pr.get("reviews") or []],
            "last_reviewed_head": (state["prs"].get(num, {}).get("last_reviewed_head")
                                   if not should_review else pr["headRefOid"]),
            "last_review_at": (now_iso() if should_review
                               else state["prs"].get(num, {}).get("last_review_at")),
        }
        save_state(state)
    state["last_poll"] = now_iso()
    save_state(state)


def default_base_remote():
    configured = os.environ.get("PR_WATCH_BASE_REMOTE")
    if configured:
        return configured
    rc, out = run(["git", "remote"], cwd=REPO, timeout=30)
    remotes = out.split() if rc == 0 else []
    if "upstream" in remotes:
        return "upstream"
    if "origin" in remotes:
        return "origin"
    return remotes[0] if remotes else "origin"


def acquire_lock():
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    try:
        import fcntl
    except ImportError:
        return None
    fh = open(LOCK_PATH, "w")
    try:
        fcntl.flock(fh, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        return False
    fh.write(str(os.getpid()))
    fh.flush()
    return fh


def main(argv=None):
    global REPO, STATE_DIR, WORK_DIR, REPORT_DIR, STATE_PATH, LOG_PATH, LOCK_PATH
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--once", action="store_true", help="poll once and exit")
    ap.add_argument("--loop", action="store_true", help="poll forever (default interval 600s)")
    ap.add_argument("--interval", type=int, default=600)
    ap.add_argument("--review-existing", action="store_true", help="review open PRs even without movement")
    ap.add_argument("--no-comment", action="store_true", help="write reports but do not post PR comments")
    ap.add_argument("--pr", type=int, help="only this PR number")
    ap.add_argument("--repo", help="GitHub repo slug (default: from gh repo view)")
    ap.add_argument("--base-remote", default=None,
                    help="git remote for the base branch (default: upstream, else origin)")
    ap.add_argument("--max-mutants", type=int, default=8)
    ap.add_argument("--max-test-files", type=int, default=4)
    ap.add_argument("--max-checks", type=int, default=40)
    ap.add_argument("--test-timeout", type=int, default=120)
    ap.add_argument("--checks-timeout", type=int, default=900)
    ap.add_argument("--skip-checks", action="store_true")
    ap.add_argument("--skip-mutation", action="store_true")
    ap.add_argument("--include-self", action="store_true",
                    help="also review the watcher's own work/pr-watch-* branch")
    opts = ap.parse_args(argv)
    if not opts.base_remote:
        opts.base_remote = default_base_remote()
    if opts.include_self:
        globals()["INCLUDE_SELF"] = True
    if not opts.once and not opts.loop:
        opts.once = True
    lock = acquire_lock()
    if lock is False:
        print("another pr_watch instance holds the lock; exiting", file=sys.stderr)
        return 1
    repo_slug = opts.repo
    if not repo_slug:
        rc, out = run(["gh", "repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"], timeout=60)
        if rc:
            print(f"cannot determine GitHub repo: {out[:300]}", file=sys.stderr)
            return 1
        repo_slug = out.strip()
    rc, self_login = run(["gh", "api", "user", "--jq", ".login"], timeout=60)
    self_login = self_login.strip() if rc == 0 else ""
    log(f"pr_watch starting: repo={repo_slug} base_remote={opts.base_remote} "
        f"interval={opts.interval}s mode={'loop' if opts.loop else 'once'}")
    while True:
        try:
            poll_once(opts, repo_slug, self_login)
        except Exception as exc:
            log(f"poll failed: {exc}\n{traceback.format_exc()}")
        if opts.once:
            break
        time.sleep(opts.interval)
    return 0


if __name__ == "__main__":
    sys.exit(main())
