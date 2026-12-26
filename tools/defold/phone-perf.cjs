#!/usr/bin/env node
// A perf arm of the Defold game at phone size, on software GL: the game's own HTML5 build (hosted or local) in
// headless Chromium as a 390 x 844 touch device, the played man walking, ?perf=1, in real time for N seconds,
// and the console's BRAID PERF / BRAID SLOW lines summarized by perf-summary.cjs. Arms alternate (A B A B ...)
// so the machine's drift lands on both. Nothing here changes the game.
//
//   node phone-perf.cjs --build <dir> --arm "" --arm "fogBuffers=0" --scenario metropolitan --seconds 60 --repeats 3 --out <dir>
//   node phone-perf.cjs --build <dir> --arm "" --arm "airGpu=0" --scenario meeting --size desktop      (1280x800)
//
// What it can say: script time (Lua per frame and per tick, the fog, effects and men parts), bytes and
// generation time of the tick's sections, garbage-collector growth, slow-frame counts and what they were made
// of, battle speed. What it cannot: frame rate or GPU cost. Software GL renders a frame in a good part of a
// second, so FPS and "rest" (engine, render, vsync) measure SwiftShader, not a phone; Ivan's iPhone and M1
// decide. A pair is only as good as the spread of its repeats: the table gives the median of each arm's runs
// and the range, and a difference smaller than the ranges say nothing.
//
// Options: --seconds 60 (per run, after the game starts), --skip 5 (leading PERF windows left out: load and warm-up),
// --repeats 3, --size phone|desktop, --dpr 1, --man us-s0-m1 (or none: the map view, nobody played), --walk 1 (hold W from 5 s in), --zoom 0 (E presses, map view), --query "extra=1",
// --min-windows 5 (a run with fewer, or with a figure on no line, fails the tool).
// Needs playwright (npm i --no-save playwright@1.66.1 && npx playwright install chromium).
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { parse, blind } = require('./perf-summary.cjs');

const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.wasm': 'application/wasm',
  '.json': 'application/json'
};
function serve(root) {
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
  return new Promise(res =>
    server.listen(0, '127.0.0.1', () => res({ server, port: server.address().port }))
  );
}

async function run(o, arm, tag) {
  const { chromium } = require('playwright');
  const phone = o.size !== 'desktop';
  const [W, H] = phone ? [390, 844] : [1280, 800];
  const { server, port } = await serve(path.resolve(o.build));
  const browser = await chromium.launch({
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist'
    ]
  });
  const lines = [];
  const errors = [];
  try {
    const context = await browser.newContext({
      viewport: { width: W, height: H },
      deviceScaleFactor: Number(o.dpr || 1),
      ...(phone ? { isMobile: true, hasTouch: true } : {})
    });
    const page = await context.newPage();
    let started = null;
    page.on('console', m => {
      const t = m.text();
      if (t.includes('BRAID LIVE')) started = Date.now();
      if (t.includes('BRAID PERF ') || t.includes('BRAID SLOW ') || t.includes('BRAID ground painter'))
        lines.push(t);
      if (/ERROR:SCRIPT/.test(t)) errors.push(t.slice(0, 240));
    });
    page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
    const query = [
      'scenario=' + o.scenario,
      o.man === 'none' ? '' : 'man=' + (o.man || 'us-s0-m1'), // --man none: the map view, nobody played
      'perf=1',
      'sound=0',
      arm,
      o.query || ''
    ]
      .filter(Boolean)
      .join('&');
    await page.goto(`http://127.0.0.1:${port}/index.html?${query}`);
    for (let i = 0; i < 600 && !started; i++) await page.waitForTimeout(100);
    if (!started) throw new Error('the game did not start');
    // Walk (W held) once the first ground has had a few seconds, so the fog and effects move as they do in play.
    await page.waitForTimeout(5000);
    // --zoom N: N presses of E (the map view zooms in on the town at its centre).
    for (let i = 0; i < Number(o.zoom || 0); i++) {
      await page.keyboard.press('KeyE');
      await page.waitForTimeout(400);
    }
    if (o.walk !== '0') await page.keyboard.down('KeyW');
    const end = Date.now() + Number(o.seconds || 60) * 1000;
    while (Date.now() < end) await page.waitForTimeout(500);
    if (o.walk !== '0') await page.keyboard.up('KeyW');
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(o.out, tag + '.png') });
  } finally {
    await browser.close();
    server.close();
  }
  fs.writeFileSync(path.join(o.out, tag + '.log'), lines.join('\n') + '\n');
  return { arm, tag, lines, errors };
}

const med = a => {
  const s = [...a].sort((x, y) => x - y);
  return s.length
    ? s.length % 2
      ? s[(s.length - 1) / 2]
      : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
    : NaN;
};
const f1 = x => (Number.isFinite(x) ? (Math.abs(x) >= 100 ? x.toFixed(0) : x.toFixed(1)) : '-');

// What a pair is compared on: [label, field, how a run is reduced]. A run is its windows' median (or max, or sum).
const FIGURES = [
  ['Lua ms / frame', 'lua', 'median'],
  ['Lua ms / tick', 'luaTick', 'median'],
  ['fog ms / frame', 'fog', 'median'],
  ['effects ms / frame', 'fx', 'median'],
  ['men ms / frame', 'men', 'median'],
  ['decode ms / frame', 'decode', 'median'],
  ['mesh ms / tick', 'mesh', 'median'],
  ['tick KB (text)', 'kb', 'median'],
  ['  fog KB / tick', 'kbFog', 'median'],
  ['  effects KB / tick', 'kbFx', 'median'],
  ['make fog ms / tick', 'makeFog', 'median'],
  ['make fx ms / tick', 'makeFx', 'median'],
  ['GC growth MB/s', 'gcMBs', 'median'],
  ['frames over 33 ms / window', 'over33', 'median'],
  ['FPS (software GL: not judged)', 'fps', 'median'],
  ['worst frame ms (max of windows)', 'maxMs', 'max'],
  ['battle speed x', null, 'speed']
];
function reduce(summary, field, how) {
  if (how === 'speed') return summary.battleSpeed ? summary.battleSpeed.speed : NaN;
  const s = summary.fields[field];
  if (!s) return NaN;
  return how === 'max' ? s.max : s.median;
}

async function main() {
  const o = {};
  const arms = [];
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++)
    if (a[i].startsWith('--')) {
      const k = a[i].slice(2),
        v = a[i + 1] != null && !a[i + 1].startsWith('--') ? a[++i] : true;
      if (k === 'arm') arms.push(v === true ? '' : v);
      else o[k] = v;
    }
  if (!o.build || arms.length < 1) {
    console.error(
      fs
        .readFileSync(__filename, 'utf8')
        .split('\n')
        .filter(l => l.startsWith('//   node phone-perf'))
        .map(l => l.slice(2))
        .join('\n')
    );
    process.exit(2);
  }
  o.scenario = o.scenario || 'metropolitan';
  o.out = path.resolve(o.out || 'phone-perf-out');
  fs.mkdirSync(o.out, { recursive: true });
  const repeats = Number(o.repeats || 3),
    skip = Number(o.skip ?? 5);
  const runs = Object.fromEntries(arms.map(x => [x, []]));
  for (let r = 0; r < repeats; r++) {
    // A B A B ... then B A B A: the machine's drift does not sit on one arm.
    for (const arm of r % 2 ? [...arms].reverse() : arms) {
      const tag = `${o.scenario}-${arm.replace(/\W+/g, '_') || 'default'}-r${r + 1}`;
      const t = Date.now();
      const res = await run(o, arm, tag);
      const s = parse(res.lines.join('\n'), { skip });
      runs[arm].push({ ...res, summary: s });
      const why = blind(s, Number(o['min-windows'] ?? 5));
      if (why) res.errors.push('blind run ' + tag + ': ' + why);
      console.error(
        `${tag}: ${((Date.now() - t) / 1000).toFixed(0)} s, ${s.windows} windows, ${s.slowSummary.frames} slow frames, ${res.errors.length} script errors`
      );
    }
  }
  const out = [
    `phone-perf: ${o.scenario}, ${o.size === 'desktop' ? '1280x800' : '390x844 touch'}, dpr ${o.dpr || 1}, ${o.seconds || 60} s a run (first ${skip} PERF windows left out), ${repeats} repeats, arms alternate`,
    `build ${fs.existsSync(path.join(o.build, 'build.json')) ? fs.readFileSync(path.join(o.build, 'build.json'), 'utf8').trim() : '?'}`,
    ''
  ];
  const head = [
    'figure',
    ...arms.map(x => '`' + (x || 'default') + '` median [range]'),
    ...(arms.length === 2 ? ['change'] : [])
  ];
  out.push(
    '| ' + head.join(' | ') + ' |',
    '| ' + head.map((_, i) => (i ? '---:' : '---')).join(' | ') + ' |'
  );
  for (const [label, field, how] of FIGURES) {
    const cells = arms.map(arm => {
      const v = runs[arm].map(r => reduce(r.summary, field, how)).filter(Number.isFinite);
      return v.length ? { m: med(v), lo: Math.min(...v), hi: Math.max(...v) } : null;
    });
    if (cells.every(c => !c)) continue;
    const row = [label, ...cells.map(c => (c ? `${f1(c.m)} [${f1(c.lo)}-${f1(c.hi)}]` : '-'))];
    if (arms.length === 2) {
      const [x, y] = cells;
      if (x && y && x.m) {
        const ch = y.m / x.m - 1;
        // Beyond both arms' own range: the difference is more than the repeats disagree by.
        const clear = y.lo > x.hi || y.hi < x.lo;
        row.push(`${(ch * 100).toFixed(0)}%${clear ? '' : ' (within the ranges)'}`);
      } else row.push('-');
    }
    out.push('| ' + row.join(' | ') + ' |');
  }
  const errs = Object.entries(runs).flatMap(([arm, rs]) =>
    rs.flatMap(r => r.errors.map(e => `${arm || 'default'}: ${e}`))
  );
  out.push(
    '',
    errs.length
      ? `Errors and blind runs: ${errs.length} (first: ${errs[0]})`
      : 'No script or page errors, and no blind runs.'
  );
  const slow = Object.entries(runs).map(
    ([arm, rs]) =>
      `\`${arm || 'default'}\` ${rs.reduce((n, r) => n + r.summary.slowSummary.frames, 0)} BRAID SLOW lines (${rs.reduce((n, r) => n + r.summary.slowSummary.mostlyRest, 0)} mostly outside Lua)`
  );
  out.push('', 'Slow frames over 33 ms: ' + slow.join('; ') + '.');
  const text = out.join('\n');
  fs.writeFileSync(path.join(o.out, 'summary.md'), text + '\n');
  console.log(text);
  process.exit(errs.length ? 1 : 0);
}
main().catch(e => (console.error(e), process.exit(1)));
