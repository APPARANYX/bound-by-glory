#!/usr/bin/env python3
"""Lab vs Defold on your own machine: same battle, same seed, same map size, same stretch of battle time.

    pip3 install playwright      (uses the Google Chrome you already have)
    python3 compare.py           (about 6 minutes; leave the Chrome window in front and don't touch it)
"""
import argparse, statistics, sys, time

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sys.exit("Playwright is missing. Run:  pip3 install playwright")

SITE = "https://test.ivandpopov.com/bound-by-glory"
BRANCH = "experiment-braid-solid-world"
# Metropolitan is the heaviest map either client draws (253 buildings, ~4,700 terrain
# features at seed 7, against meeting's open field), so it is the default battle.
QUERY = "?scenario=metropolitan&seed=7"
URLS = {
    "lab": f"{SITE}/preview/{BRANCH}/braid/lab.html{QUERY}",
    "defold": f"{SITE}/defold/{BRANCH}/index.html{QUERY}",
}
SIDE = 850
LAB_CSS = f""".map-viewport{{position:fixed!important;inset:0!important;width:{SIDE}px!important;height:{SIDE}px!important;max-height:none!important;margin:0!important;border:0!important;z-index:99999!important}}
.map-viewport canvas{{width:{SIDE}px!important;height:{SIDE}px!important;max-width:none!important;max-height:none!important}}"""

# Frame gaps, and a count of the 0.1 s battle ticks the Defold page takes from its worker.
HOOKS = """
window.__gaps = []; window.__ticks = 0;
let last = 0, take;
const frame = (t) => { if (last) window.__gaps.push(t - last); last = t; requestAnimationFrame(frame); };
requestAnimationFrame(frame);
Object.defineProperty(window, '__braidTake', { configurable: true, get: () => take, set: (f) => {
  take = () => { const out = f(); if (out && !out.startsWith('ERROR:')) window.__ticks++; return out; };
} });
"""
RENDERER = """() => { const gl = document.createElement('canvas').getContext('webgl');
  const i = gl && gl.getExtension('WEBGL_debug_renderer_info');
  return i ? gl.getParameter(i.UNMASKED_RENDERER_WEBGL) : 'unknown'; }"""


def clock(page, name):
    return page.evaluate("window.braidLab.battle().time" if name == "lab" else "window.__ticks / 10")


def until(page, name, t):
    give_up = time.time() + 600
    while clock(page, name) < t:
        if time.time() > give_up:
            raise RuntimeError(f"{name}: the battle never reached {t} s (stuck at {clock(page, name)})")
        page.wait_for_timeout(250)
    return clock(page, name)


def metrics(cdp):
    return {m["name"]: m["value"] for m in cdp.send("Performance.getMetrics")["metrics"]}


def measure(pw, name, args):
    browser = pw.chromium.launch(channel="chrome", headless=args.headless)
    try:
        page = browser.new_page(viewport={"width": SIDE, "height": SIDE})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.add_init_script(HOOKS)
        page.goto(URLS[name], wait_until="load", timeout=180000)
        if name == "lab":
            page.add_style_tag(content=LAB_CSS)
            page.evaluate("() => { window.dispatchEvent(new Event('resize')); document.getElementById('run').click(); }")
        renderer = page.evaluate(RENDERER)
        start = until(page, name, args.start)
        cdp = page.context.new_cdp_session(page)
        cdp.send("Performance.enable")
        before = metrics(cdp)
        page.evaluate("window.__gaps = []")
        end = until(page, name, args.end)
        after = metrics(cdp)
        gaps = sorted(page.evaluate("window.__gaps"))
        page.screenshot(path=f"compare-{name}.png")
        wall = after["Timestamp"] - before["Timestamp"]
        return {
            "renderer": renderer,
            "fps": len(gaps) / wall,
            "slow": gaps[int(len(gaps) * 0.99)],
            "script": (after["ScriptDuration"] - before["ScriptDuration"]) * 1000 / len(gaps),
            "busy": (after["TaskDuration"] - before["TaskDuration"]) * 1000 / len(gaps),
            "pace": (end - start) / wall,
            "errors": len(errors),
        }
    finally:
        browser.close()


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--runs", type=int, default=3)
    p.add_argument("--start", type=float, default=10, help="battle second to start measuring")
    p.add_argument("--end", type=float, default=70, help="battle second to stop")
    p.add_argument("--headless", action="store_true", help="no window (frame rates then mean little)")
    args = p.parse_args()

    results = {"lab": [], "defold": []}
    with sync_playwright() as pw:
        for run in range(args.runs):
            for name in ("lab", "defold") if run % 2 == 0 else ("defold", "lab"):
                print(f"Run {run + 1}/{args.runs}: {name}...", flush=True)
                results[name].append(measure(pw, name, args))

    rows = [
        ("Frames per second (higher is better)", "fps"),
        ("Slowest 1% of frames, ms", "slow"),
        ("Script ms per frame", "script"),
        ("Main thread busy, ms per frame", "busy"),
        ("Battle speed (1.0 = real time)", "pace"),
    ]
    lines = [f"Lab vs Defold, median of {args.runs}, battle {args.start:g}-{args.end:g} s",
             f"Graphics: {results['lab'][0]['renderer']}", "",
             f"{'':40}{'Lab':>10}{'Defold':>10}"]
    for label, key in rows:
        a, b = (statistics.median(r[key] for r in results[n]) for n in ("lab", "defold"))
        lines.append(f"{label:40}{a:10.1f}{b:10.1f}")
    lines.append(f"{'Page errors':40}{sum(r['errors'] for r in results['lab']):10}{sum(r['errors'] for r in results['defold']):10}")
    lines += ["", "The screen caps frames per second, so if both sit at the cap, compare the ms rows."]
    report = "\n".join(lines)
    print("\n" + report)
    with open("compare-report.txt", "w") as f:
        f.write(report + "\n")


if __name__ == "__main__":
    main()
