// PROBE ONLY (kiro/braid-defold-alloc-probe, not for merge): the S6 measurement on #905. Runs a hosted Defold debug
// build of this branch in headless Chromium (software GL, Playwright's fake clock, 16 ms frames, W held), and gives:
// - with ?allocProbe=1: the "BRAID ALLOC" lines, the KB of Lua heap each perf section allocates a frame
//   (tools/defold/perf.lua; the collector is stopped, with one full collect each 120 frames);
// - either way: the main thread's own CPU time each frame (CDP Performance metrics, threadTicks) and the JS heap.
//   The battle is deterministic on the fake clock, so ?perf=1 (collector on) against ?perf=1&allocProbe=1
//   (collector stopped) is the same work but for Lua's collector.
// Frames over 30 ms of main thread are counted as tick frames (with webWorker=0 the battle's sim runs on them).
// Usage: node scripts/probes/braid-defold-alloc.cjs <build dir> <query> <frames> <out.json> [walk]
// <build dir>: node tools/defold/screen-parity.cjs fetch <hosted debug url> <dir>. Playwright from NODE_PATH.
// e.g. query 'scenario=metropolitan&man=us-s2-m1&webWorker=0&paintWorker=0&sound=0&perf=1&allocProbe=1', 900 frames.
const { chromium } = require('playwright');
const http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path');
const [root, query, framesArg, out, walk] = process.argv.slice(2);
const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.wasm': 'application/wasm',
  '.json': 'application/json'
};
const FROM = 480; // the summary's frames start here: the sheets' one-off loads are over by then
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    r.writeHead(404);
    return r.end();
  }
  r.writeHead(200, {
    'content-type': MIME[path.extname(f)] || 'application/octet-stream',
    'cache-control': 'no-store'
  });
  fs.createReadStream(f).pipe(r);
});
server.listen(0, '127.0.0.1', async () => {
  const port = server.address().port;
  const browser = await chromium.launch({
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist'
    ]
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable', { timeDomain: 'threadTicks' });
  let started = false;
  const lines = [];
  page.on('console', m => {
    const t = m.text();
    if (t.includes('BRAID LIVE')) started = true;
    if (/BRAID ALLOC|ERROR:SCRIPT/.test(t)) lines.push(t.replace(/^DEBUG:SCRIPT: /, ''));
  });
  const T0 = 1767225600000;
  await page.clock.install({ time: T0 });
  await page.goto(`http://127.0.0.1:${port}/index.html?${query}`, { waitUntil: 'commit' });
  await page.clock.pauseAt(T0 + 1000);
  const step = async w => {
    await page.clock.runFor(16);
    await page.waitForTimeout(w);
  };
  for (let i = 0; i < 1200 && !started; i++) await step(250);
  if (!started) {
    console.log('did not start');
    process.exit(1);
  }
  const metric = async () => {
    const m = (await cdp.send('Performance.getMetrics')).metrics;
    const g = n => (m.find(x => x.name === n) || {}).value || 0;
    return { task: g('TaskDuration') * 1000, heap: g('JSHeapUsedSize') / 1e6 };
  };
  const n = +framesArg;
  if (walk) await page.keyboard.down('w');
  const frames = [];
  let prev = await metric();
  for (let i = 0; i < n; i++) {
    await step(i < 60 ? 40 : 12);
    const cur = await metric();
    frames.push({ task: cur.task - prev.task, heap: cur.heap, rise: Math.max(0, cur.heap - prev.heap) });
    prev = cur;
  }
  if (walk) await page.keyboard.up('w');
  fs.writeFileSync(out, JSON.stringify({ query, frames, lines }));
  console.log(lines.join('\n'));
  const part = (name, xs) => {
    const task = xs.reduce((s, x) => s + x.task, 0) / Math.max(1, xs.length);
    const rise = (xs.reduce((s, x) => s + x.rise, 0) * 1000) / Math.max(1, xs.length);
    return `${name} x${xs.length} main thread ${task.toFixed(2)} ms/frame, JS heap rises ${rise.toFixed(0)} KB/frame`;
  };
  const win = frames.slice(FROM);
  console.log(
    `frames ${FROM}-${n}: ` +
      [
        part('all', win),
        part(
          'tick',
          win.filter(x => x.task > 30)
        ),
        part(
          'other',
          win.filter(x => x.task <= 30)
        )
      ].join(' | ')
  );
  await browser.close();
  server.close();
});
