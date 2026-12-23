// CPU comparison of the Lab and the Defold web build: same scenario, seed, map size and stretch of battle time.
// Measures the page's main thread only (Chrome's Performance metrics). A runner's FPS is not a player's FPS.
//   node compare.cjs <labUrl> <defoldUrl> <outDir>
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');

const [labUrl, defoldUrl, outDir] = process.argv.slice(2);
const FROM_S = Number(process.env.FROM_S || 10); // battle seconds
const TO_S = Number(process.env.TO_S || 40);
const RUNS = Number(process.env.RUNS || 3);
const SIDE = 850; // both games draw the whole map into a SIDE x SIDE square
const ANGLE = process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const LAB_CSS = `.map-viewport{position:fixed!important;inset:0!important;width:${SIDE}px!important;height:${SIDE}px!important;max-height:none!important;margin:0!important;border:0!important;z-index:99999!important}
.map-viewport canvas{width:${SIDE}px!important;height:${SIDE}px!important;max-width:none!important;max-height:none!important}`;

// The battle clock: the Lab's battle says it; the Defold page takes one 0.1 s tick at a time from its worker.
const clock = (page, name) =>
  page.evaluate((n) => (n === 'lab' ? window.braidLab.battle().time : window.__ticks / 10), name);

async function until(page, name, t) {
  const give_up = Date.now() + 12 * 60 * 1000;
  while ((await clock(page, name)) < t) {
    if (Date.now() > give_up) throw new Error(`${name}: battle clock never reached ${t} s (at ${await clock(page, name)})`);
    await page.waitForTimeout(250);
  }
  return clock(page, name);
}

async function metrics(cdp) {
  const { metrics: m } = await cdp.send('Performance.getMetrics');
  return Object.fromEntries(m.map((x) => [x.name, x.value]));
}

async function measure(browser, name, url, run) {
  const page = await browser.newPage({ viewport: { width: SIDE, height: SIDE } });
  const errors = [];
  const perf = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    const t = m.text();
    if (t.includes('BRAID PERF')) perf.push(t);
    else if (t.includes('ERROR:SCRIPT')) errors.push(t);
  });
  await page.addInitScript(() => {
    window.__frames = 0;
    const tick = () => {
      window.__frames++;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    window.__ticks = 0;
    let take;
    Object.defineProperty(window, '__braidTake', {
      configurable: true,
      get: () => take,
      set: (f) => {
        take = () => {
          const out = f();
          if (out && !out.startsWith('ERROR:')) window.__ticks++;
          return out;
        };
      },
    });
  });
  await page.goto(url, { waitUntil: 'load', timeout: 180000 });
  if (name === 'lab') {
    await page.addStyleTag({ content: LAB_CSS });
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    // Clicked in the page: the full-size map covers the button, so a mouse click would land on the map.
    await page.evaluate(() => document.getElementById('run').click());
  }
  const renderer = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl');
    const info = gl && gl.getExtension('WEBGL_debug_renderer_info');
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown';
  });
  const from = await until(page, name, FROM_S);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const a = await metrics(cdp);
  const f0 = await page.evaluate(() => window.__frames);
  const to = await until(page, name, TO_S);
  const b = await metrics(cdp);
  const frames = (await page.evaluate(() => window.__frames)) - f0;
  const wall = b.Timestamp - a.Timestamp;
  await page.screenshot({ path: path.join(outDir, `${name}-${run}.png`) });
  await page.close();
  const per = (k) => (frames ? ((b[k] - a[k]) * 1000) / frames : null);
  const perBattle = (k) => ((b[k] - a[k]) * 1000) / (to - from);
  return {
    name, run, renderer, from, to, frames, fps: frames / wall, pace: (to - from) / wall,
    scriptMs: per('ScriptDuration'), taskMs: per('TaskDuration'), scriptPerBattleS: perBattle('ScriptDuration'), errors, perf,
  };
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const results = [];
  for (let run = 1; run <= RUNS; run++) {
    for (const [name, url] of [['lab', labUrl], ['defold', defoldUrl]]) {
      const browser = await chromium.launch({
        channel: 'chrome',
        args: [...ANGLE, '--ignore-gpu-blocklist'],
      });
      try {
        results.push(await measure(browser, name, url, run));
      } finally {
        await browser.close();
      }
      console.log(JSON.stringify({ ...results.at(-1), perf: results.at(-1).perf.slice(-1) }));
    }
  }
  const median = (xs) => xs.sort((x, y) => x - y)[Math.floor(xs.length / 2)];
  const row = (n) => {
    const r = results.filter((x) => x.name === n);
    const num = (k) => median(r.map((x) => x[k] ?? Infinity)).toFixed(1);
    return `| ${n} | ${num('scriptMs')} | ${num('taskMs')} | ${num('scriptPerBattleS')} | ${num('fps')} | ${num('pace')} | ${r.reduce((s, x) => s + x.errors.length, 0)} |`;
  };
  const report = [
    `## Lab vs Defold on ${process.platform}, main-thread CPU (median of ${RUNS} runs, battle ${FROM_S}-${TO_S} s)`,
    '',
    `Graphics: ${results[0].renderer}`,
    '',
    '| Game | Script ms per frame | All main-thread ms per frame | Script ms per battle second | Frames per second | Battle seconds per real second | Errors |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    row('lab'),
    row('defold'),
    '',
    "Runner frame rates are not a player's. Worker threads (the battle) are not counted.",
  ].join('\n');
  fs.writeFileSync(path.join(outDir, 'report.md'), report + '\n');
  fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(results, null, 2));
  console.log(report);
  if (results.some((x) => !x.frames || x.errors.length)) process.exitCode = 1;
})();
