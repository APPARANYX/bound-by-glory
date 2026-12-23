// CPU comparison of the Lab and the Defold web build: same scenario, seed, window and wall-clock window.
// Measures the page's main thread only (Chrome's Performance metrics). No GPU: never read the FPS as real.
//   node compare.cjs <labUrl> <defoldUrl> <outDir>
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');

const [labUrl, defoldUrl, outDir] = process.argv.slice(2);
const SETTLE_S = Number(process.env.SETTLE_S || 45);
const MEASURE_S = Number(process.env.MEASURE_S || 60);
const RUNS = Number(process.env.RUNS || 3);

async function metrics(cdp) {
  const { metrics: m } = await cdp.send('Performance.getMetrics');
  return Object.fromEntries(m.map((x) => [x.name, x.value]));
}

async function measure(browser, name, url, run) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 850 } });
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
  });
  await page.goto(url, { waitUntil: 'load', timeout: 180000 });
  if (name === 'lab') await page.click('#run', { timeout: 60000 });
  await page.waitForTimeout(SETTLE_S * 1000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const a = await metrics(cdp);
  const f0 = await page.evaluate(() => window.__frames);
  await page.waitForTimeout(MEASURE_S * 1000);
  const b = await metrics(cdp);
  const frames = (await page.evaluate(() => window.__frames)) - f0;
  await page.screenshot({ path: path.join(outDir, `${name}-${run}.png`) });
  await page.close();
  const per = (k) => (frames ? ((b[k] - a[k]) * 1000) / frames : null);
  return { name, run, frames, scriptMs: per('ScriptDuration'), taskMs: per('TaskDuration'), errors, perf };
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const results = [];
  for (let run = 1; run <= RUNS; run++) {
    for (const [name, url] of [['lab', labUrl], ['defold', defoldUrl]]) {
      const browser = await chromium.launch({
        channel: 'chrome',
        args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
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
    return `| ${n} | ${num('scriptMs')} | ${num('taskMs')} | ${num('frames')} | ${r.reduce((s, x) => s + x.errors.length, 0)} |`;
  };
  const report = [
    `## Lab vs Defold, main-thread CPU (median of ${RUNS} runs of ${MEASURE_S} s)`,
    '',
    '| Game | Script ms per frame | All main-thread ms per frame | Frames | Errors |',
    '| --- | --- | --- | --- | --- |',
    row('lab'),
    row('defold'),
    '',
    'No GPU on this runner: not a frame-rate result. Worker threads (the battle) are not counted.',
  ].join('\n');
  fs.writeFileSync(path.join(outDir, 'report.md'), report + '\n');
  fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(results, null, 2));
  console.log(report);
  if (results.some((x) => !x.frames || x.errors.length)) process.exitCode = 1;
})();
