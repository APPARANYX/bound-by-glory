// PROBE ONLY (kiro/braid-defold-fog-lifecycle-probe, not for merge): the one-page reset in the engine for #1109's
// damage/reset condition. A hosted debug build in headless Chromium (software GL, fake clock as screen-parity.cjs),
// one page: metropolitan (?man=us-s2-m1), then through the battle menu (N, the arrows, Enter) meeting, trench and
// metropolitan again, P taking a man in each (player.js picks him with Math.random, seeded the same in both arms
// here). Each battle runs FRAMES frames from its first played frame, is paused, and is captured at the same total of
// frames in both arms. The two arms are the default (the fog shade on the GPU, fogpu.lua's meshes kept across the
// page) and ?fogGpu=0 (the battle's triangles, fogmesh.lua): an old battle's houses left in the GPU meshes would
// shade the new battle where the triangles do not. A control then loads trench in a fresh page, gives Math.random the
// state it had before P in the one-page run (so P takes the same man) and captures at the same total of frames: the
// one-page trench and the fresh one should be the same picture in each arm. (In trench P takes us-s2-m1 by the URL's
// id, so the fresh page takes him from the URL, and waits out the frames the one-page run spends pressing P.)
// Usage: node scripts/probes/braid-defold-fog-reset-pages.cjs <build dir> <out dir>
// <build dir>: node tools/defold/screen-parity.cjs fetch <hosted debug url> <dir>. Playwright from NODE_PATH.
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { diff } = require('../../tools/defold/screen-parity.cjs');

const [root, outDir] = process.argv.slice(2);
const FRAMES = 150;
const STAGES = [
  ['metropolitan', null, 700],
  ['meeting', ['ArrowDown', 10], 1200], // the menu's rows: metropolitan 3, meeting 13, trench 15 (export.cjs scenarios)
  ['trench', ['ArrowDown', 2], 1700],
  ['metropolitan', ['ArrowUp', 12], 2200]
];
const SEQUENCE = 'scenario=metropolitan&man=us-s2-m1';
const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.wasm': 'application/wasm',
  '.json': 'application/json'
};
function serve() {
  const server = http.createServer((q, r) => {
    let p = decodeURIComponent(q.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(root, p);
    if (!f.startsWith(path.resolve(root)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
      r.writeHead(404);
      return r.end();
    }
    r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(r);
  });
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok(server)));
}

async function arm(name, query, url = SEQUENCE, stages = STAGES, rngAt = {}) {
  const { chromium } = require('playwright');
  const server = await serve();
  const browser = await chromium.launch({
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist'
    ]
  });
  const errors = [],
    lives = [];
  try {
    const context = await browser.newContext({ viewport: { width: 640, height: 400 } });
    await context.addInitScript(() => {
      let s = 7;
      Math.random = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
      window.__rngState = () => s;
      window.__rngSet = v => (s = v);
    });
    const page = await context.newPage();
    page.on('console', m => {
      const t = m.text();
      if (t.includes('BRAID LIVE')) lives.push(t.slice(t.indexOf('BRAID LIVE')));
      if (/ERROR:SCRIPT/.test(t)) errors.push(t.slice(0, 200));
    });
    page.on('pageerror', e => errors.push('PAGEERROR ' + e.message.slice(0, 200)));
    const T0 = 1767225600000;
    await page.clock.install({ time: T0 });
    const q = [url, 'webWorker=0', 'paintWorker=0', 'sound=0', query];
    await page.goto(`http://127.0.0.1:${server.address().port}/index.html?${q.filter(Boolean).join('&')}`, {
      waitUntil: 'commit'
    });
    await page.clock.pauseAt(T0 + 1000);
    let steps = 0;
    const step = async wait => {
      await page.clock.runFor(16);
      steps++;
      await page.waitForTimeout(wait);
    };
    const key = async k => {
      await page.keyboard.down(k);
      for (let i = 0; i < 3; i++) await step(40);
      await page.keyboard.up(k);
      for (let i = 0; i < 3; i++) await step(40);
    };
    const shots = [],
      rng = [];
    for (const [n, [scenario, move, target]] of stages.entries()) {
      const before = lives.length;
      if (move) {
        await key('n');
        for (let i = 0; i < 25; i++) await step(40); // hud.gui_script: presses in the menu's first 0.3 s are not its own
        for (let i = 0; i < move[1]; i++) await key(move[0]);
        await key('Enter');
      }
      for (let i = 0; i < 1500 && lives.length === before; i++) await step(move ? 60 : 250);
      if (lives.length === before) throw new Error(`${name}: ${scenario} did not start`);
      if (!lives[lives.length - 1].includes(scenario))
        throw new Error(`${name}: started ${lives[lives.length - 1]}`);
      if (rngAt[n] != null) await page.evaluate(v => window.__rngSet(v), rngAt[n]);
      rng[n] = await page.evaluate(() => window.__rngState());
      if (move)
        await key('p'); // take a man (the sequence's first one is the URL's)
      else if (url !== SEQUENCE) for (let i = 0; i < 6; i++) await step(40); // (key's frames, without the key)
      for (let i = 0; i < FRAMES; i++) await step(i < 100 ? 30 : 8);
      await page.keyboard.press('Escape'); // paused: drawn at the end of the last tick
      if (steps > target) throw new Error(`${name}: ${scenario} reached frame ${steps}, past ${target}`);
      while (steps < target) await step(30);
      await page.waitForTimeout(500);
      const file = path.join(outDir, `${name}-${n}-${scenario}.png`);
      fs.writeFileSync(file, await page.screenshot());
      shots.push(file);
    }
    return { shots, errors, lives, rng };
  } finally {
    await browser.close();
    server.close();
  }
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const on = await arm('gpu', ''),
    off = await arm('cpu', 'fogGpu=0');
  console.log(`battles, gpu arm: ${on.lives.join(' | ')}`);
  console.log(`battles, fogGpu=0 arm: ${off.lives.join(' | ')}`);
  console.log(
    `script errors: gpu ${on.errors.length}, fogGpu=0 ${off.errors.length}${on.errors[0] ? ' (first: ' + on.errors[0] + ')' : ''}`
  );
  let bad = 0;
  const T = 2; // trench: the same man and frame in a fresh page
  const ctl = [['trench', null, STAGES[T][2]]];
  const conOn = await arm('gpu-fresh', '', 'scenario=trench&man=us-s2-m1', ctl, { 0: on.rng[T] }),
    conOff = await arm('cpu-fresh', 'fogGpu=0', 'scenario=trench&man=us-s2-m1', ctl, { 0: off.rng[T] });
  console.log(
    `Math.random before P: one page ${on.rng.join(', ')} / ${off.rng.join(', ')}; fresh trench ${conOn.rng[0]} / ${conOff.rng[0]}`
  );
  console.log(`script errors, fresh trench: gpu ${conOn.errors.length}, fogGpu=0 ${conOff.errors.length}`);
  for (const [what, a, b2] of [
    ['fresh trench, gpu against fogGpu=0', conOn.shots[0], conOff.shots[0]],
    ['trench, one page against fresh, gpu', on.shots[T], conOn.shots[0]],
    ['trench, one page against fresh, fogGpu=0', off.shots[T], conOff.shots[0]]
  ]) {
    const r = await diff(a, b2, path.join(outDir, `diff-${what.replace(/[^a-z0-9]+/gi, '-')}.png`));
    console.log(`${what}: ${r.differing} pixels differ (${r.over8} by over 8, largest ${r.max})`);
  }
  for (const [n, [scenario]] of STAGES.entries()) {
    const r = await diff(on.shots[n], off.shots[n], path.join(outDir, `diff-${n}-${scenario}.png`));
    const over = r.over8 > 40 || r.differing > 2560 || r.max > 32;
    if (over) bad++;
    console.log(
      `${n} ${scenario}: ${r.differing} pixels differ (${r.over8} by over 8, largest ${r.max}) of ${r.pixels} - ${over ? 'OUTSIDE' : 'within'} 2,560 / 40 / 32`
    );
  }
  process.exit(bad ? 1 : 0);
})();
