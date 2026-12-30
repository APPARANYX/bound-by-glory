#!/usr/bin/env node
// Screen parity for the Defold game: the same battle moment drawn with a slice's flag on and off, compared
// pixel by pixel. For work that must not change the picture (a skipped pass, a reused buffer, fog moved to the
// graphics card): Phase 2 of the BRAID Defold perf loop, the gate for the GPU fog work.
//
// It runs the game's own HTML5 build (the hosted release or debug bundle, or one built locally) in headless
// Chromium on software GL (SwiftShader), with Playwright's fake clock, so the frame it captures is a function
// of the build, the flags and the frame count only:
//   - the clock stands still unless the harness steps it, 1/60 s a frame, so the battle's ticks, the fog's
//     drifting wisps (they read the clock) and the film are the same on every run;
//   - the battle runs on the page (?webWorker=0, ?paintWorker=0), not in a Web Worker, so a tick is answered in
//     the frame that asks for it and not whenever a thread gets to it;
//   - every frame is 16 ms; frame 0 is the engine's own start ("BRAID LIVE" in the console), then FRAMES frames, then the game is
//     paused (Esc: drawn at the end of the last tick), then frames more until the clock has stepped TOTAL
//     frames in all (the same time on every run however long the start took), so pictures decoded off the main
//     thread (ground tiles, soldier sheets) have arrived, then a screenshot.
// Frame rates here are meaningless and not judged; only the picture is.
//
//   node screen-parity.cjs fetch  <hosted-build-url> <dir>      mirror a hosted build (and its terrain art)
//   node screen-parity.cjs capture --build <dir> --out a.png [--query "scenario=metropolitan&play=1"] [...]
//   node screen-parity.cjs ab --build <dir> --a "" --b "fogWisps=0" --out <dir> [--max-over8 0] [...]
//   node screen-parity.cjs repeat --build <dir> --query "..." --out <dir>     the arm against itself: must be 0
//   node screen-parity.cjs suite --build <dir> --arm coneSkip=0 --arm fogBuffers=0 --out <dir> [--sizes desktop,phone]
//   node screen-parity.cjs diff a.png b.png [--out diff.png] [--max-over8 N] [--max-differing N]
//
// --man none: the map view, nobody played. --keys "KeyE:120,ArrowLeft:30": keys held for that many frames each, in order, from
// the first (a zoomed map cell: E zooms in, the arrows pan). Options: --frames 240 (battle frames: 0:03), --total 420, --size 640x400, --scenario (default
// metropolitan), --man (default us-s0-m1), --seed, --query (extra query, both arms), --a / --b (the arms' own query).
//
// `ab` and `repeat` exit 1 when more than --max-over8 pixels (default 0) differ by over 8 of 255 in any
// channel, or more than --max-differing (default: any) differ at all. A change that is not meant to alter the
// picture must pass with both at 0; one that is (a new fog shape) states its tolerance and why.
// Needs `playwright` (not a dependency of this package: npm i --no-save playwright@1.66.1 and
// npx playwright install chromium), and the build's terrain art next to it (fetch does that).
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const crypto = require('node:crypto');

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

// ---- the pixels -------------------------------------------------------------------------------------------
function canvasLib() {
  try {
    return require('@napi-rs/canvas');
  } catch (e) {
    return require(path.join(__dirname, 'node_modules/@napi-rs/canvas'));
  }
}
async function pixels(file) {
  // Browser captures are opaque. Preserve the old premultiplied-alpha rounding
  // for transparent input until that conversion has its own parity check.
  const decoded = require('./read-png.cjs')(Buffer.isBuffer(file) ? file : fs.readFileSync(file));
  if (decoded?.opaque) return { w: decoded.width, h: decoded.height, d: decoded.rgba };
  const { createCanvas, loadImage } = canvasLib();
  const img = await loadImage(file);
  const c = createCanvas(img.width, img.height);
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  return { w: img.width, h: img.height, d: g.getImageData(0, 0, img.width, img.height).data };
}
// Differences between two screenshots of the same size: how many pixels differ at all, by over 8 and over 32 (of
// 255, in the largest channel), the largest difference, the box round those over 8, and the mean difference.
async function diff(fileA, fileB, out) {
  const a = await pixels(fileA),
    b = await pixels(fileB);
  if (a.w !== b.w || a.h !== b.h) return { sameSize: false, a: [a.w, a.h], b: [b.w, b.h] };
  let differing = 0,
    over8 = 0,
    over32 = 0,
    max = 0,
    sum = 0,
    x0 = 1e9,
    y0 = 1e9,
    x1 = -1,
    y1 = -1;
  const mark = out ? new Uint8ClampedArray(a.w * a.h * 4) : null;
  for (let i = 0; i < a.w * a.h; i++) {
    const d = Math.max(
      Math.abs(a.d[i * 4] - b.d[i * 4]),
      Math.abs(a.d[i * 4 + 1] - b.d[i * 4 + 1]),
      Math.abs(a.d[i * 4 + 2] - b.d[i * 4 + 2])
    );
    sum += d;
    if (d > 0) {
      differing++;
      max = Math.max(max, d);
      if (d > 8) {
        over8++;
        const x = i % a.w,
          y = (i / a.w) | 0;
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
      if (d > 32) over32++;
    }
    if (mark) {
      // Grey picture, differences in red (brighter for larger).
      const g = (a.d[i * 4] + a.d[i * 4 + 1] + a.d[i * 4 + 2]) / 3 / 3;
      mark[i * 4] = Math.min(255, g + (d ? 80 + d * 2 : 0));
      mark[i * 4 + 1] = g;
      mark[i * 4 + 2] = g;
      mark[i * 4 + 3] = 255;
    }
  }
  if (mark) {
    const { png } = require('../terrain-bake/png.js');
    fs.writeFileSync(out, png(a.w, a.h, mark, 4));
  }
  return {
    sameSize: true,
    pixels: a.w * a.h,
    differing,
    over8,
    over32,
    max,
    mean: sum / (a.w * a.h),
    bbox: over8 ? [x0, y0, x1, y1] : null
  };
}

// ---- the browser -----------------------------------------------------------------------------------------
const ARGS = [
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist'
];
async function capture(o) {
  const { chromium } = require('playwright');
  // A phone is a touch device at 390 x 844 CSS px: the game picks its phone layout, controls and closer view
  // from that (matchMedia pointer: coarse), as on the iPhone. --dpr 2 gives its density (about 5 times the pixels).
  const phone = o.size === 'phone';
  const [W, H] = (phone ? '390x844' : !o.size || o.size === 'desktop' ? '640x400' : o.size)
    .split('x')
    .map(Number);
  const { server, port } = await serve(path.resolve(o.build));
  const browser = await chromium.launch({ args: ARGS });
  const log = [];
  try {
    const context = await browser.newContext({
      viewport: { width: W, height: H },
      deviceScaleFactor: Number(o.dpr || 1),
      ...(phone ? { isMobile: true, hasTouch: true } : {})
    });
    const page = await context.newPage();
    let started = false;
    page.on('console', m => {
      const t = m.text();
      if (t.includes('BRAID LIVE')) started = true;
      if (/ERROR:SCRIPT|PAGEERROR/.test(t)) log.push(t.slice(0, 300));
    });
    page.on('pageerror', e => log.push('PAGEERROR ' + e.message));
    const T0 = 1767225600000;
    await page.clock.install({ time: T0 });
    const query = [
      'scenario=' + (o.scenario || 'metropolitan'),
      o.seed != null ? 'seed=' + o.seed : '',
      o.man === 'none' ? '' : 'man=' + (o.man || 'us-s0-m1'), // --man none: the map view, nobody played
      'webWorker=0',
      'paintWorker=0',
      'sound=0',
      o.query || ''
    ]
      .filter(Boolean)
      .join('&');
    await page.goto(`http://127.0.0.1:${port}/index.html?${query}`, { waitUntil: 'commit' });
    await page.clock.pauseAt(T0 + 1000);
    // Every frame is 16 ms of fake time, so a battle's ticks never depend on how a frame length rounds.
    let steps = 0;
    const step = async wait => {
      await page.clock.runFor(16);
      steps++;
      await page.waitForTimeout(wait);
    };
    // Until the engine has started the battle (how long that takes depends on how fast the files arrive).
    for (let i = 0; i < 1200 && !started; i++) await step(250);
    const startedAt = steps;
    if (!started) throw new Error('the game did not start: ' + log.join('; '));
    // Whatever the start took, the clock the game reads (the drifting mist, the film) must read the same at the
    // capture, so the frames after the pause make the total up to --total.
    const total = o.total ?? 420,
      frames = o.frames ?? 240;
    // --keys "KeyE:120,ArrowLeft:30": each key held for that many frames, one after another from frame 0 (the map view
    // zooms on Q and E and pans on the arrows, as its on-screen help says; --man none for it). Part of the frame count, so the run stays deterministic.
    const held = String(o.keys || '')
      .split(',')
      .filter(Boolean)
      .map(k => k.split(':'))
      .map(([key, n]) => ({ key, n: Number(n || 30) }));
    let hold = null,
      queue = [...held],
      left = 0;
    for (let i = 0; i < frames; i++) {
      if (hold && left === 0) {
        await page.keyboard.up(hold);
        hold = null;
      }
      if (!hold && queue.length) {
        const next = queue.shift();
        hold = next.key;
        left = next.n;
        await page.keyboard.down(hold);
      }
      if (left > 0) left--;
      await step(i < 200 ? 30 : 5);
    }
    if (hold) await page.keyboard.up(hold);
    await page.keyboard.press('Escape'); // paused: drawn at the end of the last tick
    while (steps < total) await step(40);
    if (steps > total)
      throw new Error(`the game started after ${startedAt} frames; raise --total (now ${total})`);
    await page.waitForTimeout(500);
    const png = await page.screenshot();
    fs.mkdirSync(path.dirname(path.resolve(o.out)), { recursive: true });
    fs.writeFileSync(o.out, png);
    return {
      out: o.out,
      sha: crypto.createHash('sha256').update(png).digest('hex').slice(0, 16),
      errors: log,
      query,
      startedAt
    };
  } finally {
    await browser.close();
    server.close();
  }
}

async function fetchBuild(base, dir) {
  base = base.replace(/\/$/, '');
  const get = async (rel, bin) => {
    const r = await fetch(base + '/' + rel);
    if (!r.ok) throw new Error(r.status + ' ' + rel);
    return Buffer.from(await r.arrayBuffer());
  };
  const put = (rel, buf) => {
    const f = path.join(dir, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, buf);
  };
  const html = (await get('')).toString();
  put('index.html', Buffer.from(html));
  const names = new Set(['dmloader.js', 'archive/archive_files.json', 'build.json']);
  for (const m of html.matchAll(/(?:href|src)="([^":?]+\.(?:js|wasm|json))"/g)) names.add(m[1]);
  const list = JSON.parse((await get('archive/archive_files.json')).toString());
  for (const c of list.content) for (const p of c.pieces) names.add('archive/' + p.name);
  // The terrain art the page asks for beside itself (sprites/terrain/<name>.webp): every sheet in the repo's folder.
  const art = path.join(__dirname, '../../braid/sprites/terrain');
  if (fs.existsSync(art))
    for (const f of fs.readdirSync(art)) if (f.endsWith('.webp')) names.add('sprites/terrain/' + f);
  let n = 0;
  const queue = [...names];
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      while (queue.length) {
        const rel = queue.shift();
        try {
          put(rel, await get(rel));
          n++;
        } catch (e) {
          if (!rel.startsWith('sprites/')) throw e; // a guessed sheet name may not exist
        }
      }
    })
  );
  console.log('fetched', n, 'files to', dir);
}

// The standard set for a slice: each map at each size, the default build against each named arm. The default
// arm is captured once a map and size, and (with --repeat) twice, the second as the harness's own check.
//   node screen-parity.cjs suite --build <dir> --arm coneSkip=0 [--arm fogBuffers=0] --out <dir>
//        [--sizes desktop,phone] [--maps metropolitan,trench] [--repeat] [--max-over8 N] [--max-differing N]
//        [--canary fx=0,fogWisps=0 | none] [--need-fog]
// Canaries (on by default) are switches that must change the picture, so a PASS is known to be able to fail:
// fx=0 must always differ; fogWisps=0 differs where fog is in view, and --need-fog makes a cell without it fail.
// Desktop is 640 x 400, phone 390 x 844 as a touch device; both keep apart (--sizes phone) because phone runs cost
// about four times as much. Maps: metropolitan 240 frames (battle 0:03, the heaviest fog) and trench 1,560 (battle
// 0:26: the first fire, a blast). About 1.5 and 2.5 minutes an arm on desktop. Exit 1 if any arm fails.
const MAPS = {
  metropolitan: { scenario: 'metropolitan', frames: 240, total: 420 },
  trench: { scenario: 'trench', frames: 1560, total: 1700 }
};
async function suite(o, base) {
  const arms = [].concat(o.arm || o.arms || []).flatMap(a => String(a).split(','));
  if (!arms.length) throw new Error('suite needs at least one --arm flag=0');
  const canaries = o.canary === 'none' ? [] : (o.canary ? String(o.canary) : 'fx=0,fogWisps=0').split(',');
  const needFog = !!o['need-fog'];
  const sizes = (o.sizes || 'desktop').split(',');
  const maps = (o.maps || 'metropolitan,trench').split(',');
  const dir = path.resolve(o.out || 'screen-parity-suite');
  const rows = [];
  let failed = false;
  for (const size of sizes)
    for (const map of maps) {
      const m = MAPS[map];
      if (!m) throw new Error('unknown map ' + map + ' (' + Object.keys(MAPS).join(', ') + ')');
      const cell = { ...base, ...m, size, query: o.query };
      const tag = `${map}-${size}`;
      const ref = await capture({ ...cell, out: path.join(dir, tag, 'default.png') });
      if (ref.errors.length) console.log(tag, 'script errors:', ref.errors.slice(0, 2).join(' | '));
      if (o.repeat) {
        const again = await capture({ ...cell, out: path.join(dir, tag, 'default-again.png') });
        const r = await diff(ref.out, again.out);
        const bad = !r.sameSize || r.differing > 0;
        failed ||= bad;
        rows.push([tag, '(default again)', bad ? 'FAIL' : 'PASS', r.differing, r.over8, r.max]);
      }
      // Canaries: switches that DO change the picture. A cell whose canary shows nothing cannot show a change from
      // the slice either, so a PASS there proves nothing: fx=0 (the screen passes: shade, cone, warps) must differ,
      // and fogWisps=0 differs only where fog is in view (--need-fog makes a blind cell a failure).
      for (const canary of canaries) {
        const b = await capture({
          ...cell,
          query: [o.query, canary].filter(Boolean).join('&'),
          out: path.join(dir, tag, canary.replace(/\W+/g, '-') + '.png')
        });
        const r = await diff(ref.out, b.out, path.join(dir, tag, canary.replace(/\W+/g, '-') + '-diff.png'));
        const sees = r.sameSize && r.over8 >= 50;
        const must = canary === 'fx=0' || (needFog && canary === 'fogWisps=0');
        failed ||= !sees && must;
        rows.push([
          tag,
          canary + ' (canary)',
          sees ? 'sees it' : must ? 'BLIND' : 'blind (no fog in view)',
          r.differing,
          r.over8,
          r.max
        ]);
        console.log(
          tag,
          canary,
          'canary',
          sees ? 'sees it' : must ? 'BLIND: a PASS here proves nothing' : 'blind to fog here',
          `(${r.over8} pixels by over 8)`
        );
      }
      for (const arm of arms) {
        const b = await capture({
          ...cell,
          query: [o.query, arm].filter(Boolean).join('&'),
          out: path.join(dir, tag, arm.replace(/\W+/g, '-') + '.png')
        });
        const r = await diff(ref.out, b.out, path.join(dir, tag, arm.replace(/\W+/g, '-') + '-diff.png'));
        const v = verdict(r, o);
        failed ||= !v.startsWith('PASS');
        rows.push([tag, arm, v.split(':')[0], r.differing, r.over8, r.max]);
        console.log(tag, arm, v);
      }
    }
  const table = [
    '| map-size | arm | verdict | pixels differ | by over 8 | largest |',
    '| --- | --- | --- | ---: | ---: | ---: |',
    ...rows.map(r => '| ' + r.join(' | ') + ' |')
  ].join('\n');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'summary.md'), table + '\n');
  console.log('\n' + table);
  process.exit(failed ? 1 : 0);
}

// ---- the command line --------------------------------------------------------------------------------------
function parseArgs(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const k = argv[i].slice(2),
        v = argv[i + 1] != null && !argv[i + 1].startsWith('--') ? argv[++i] : true;
      o[k] = k === 'arm' && o[k] ? [].concat(o[k], v) : v; // --arm may repeat
    } else o._.push(argv[i]);
  }
  return o;
}
const num = (v, d) => (v == null ? d : Number(v));
function verdict(r, o) {
  if (!r.sameSize) return 'FAIL: the screenshots differ in size';
  const maxOver8 = num(o['max-over8'], 0),
    maxDiffering = num(o['max-differing'], Infinity);
  const bad = r.over8 > maxOver8 || r.differing > maxDiffering;
  return (
    (bad ? 'FAIL' : 'PASS') +
    `: ${r.differing} pixels differ (${r.over8} by over 8, ${r.over32} by over 32, largest ${r.max}) of ${r.pixels}`
  );
}
async function main() {
  const o = parseArgs(process.argv.slice(2));
  const cmd = o._[0];
  const base = {
    build: o.build,
    man: o.man,
    keys: o.keys,
    size: o.size,
    scenario: o.scenario,
    seed: o.seed,
    frames: num(o.frames),
    total: num(o.total)
  };
  if (cmd === 'fetch') return fetchBuild(o._[1], path.resolve(o._[2]));
  if (cmd === 'diff') {
    const r = await diff(o._[1], o._[2], o.out);
    console.log(JSON.stringify(r));
    console.log(verdict(r, o));
    return process.exit(verdict(r, o).startsWith('PASS') ? 0 : 1);
  }
  if (cmd === 'capture') {
    console.log(JSON.stringify(await capture({ ...base, out: o.out, query: o.query })));
    return;
  }
  if (cmd === 'suite') return suite(o, base);
  if (cmd === 'ab' || cmd === 'repeat') {
    const join = (...q) => q.filter(Boolean).join('&');
    const A = join(o.query, cmd === 'ab' ? o.a : ''),
      B = join(o.query, cmd === 'ab' ? o.b : '');
    const dir = path.resolve(o.out || 'screen-parity-out');
    const [ra, rb] = [
      await capture({ ...base, out: path.join(dir, 'a.png'), query: A }),
      await capture({ ...base, out: path.join(dir, 'b.png'), query: B })
    ];
    for (const r of [ra, rb])
      if (r.errors.length) console.log('script errors:', r.errors.slice(0, 3).join(' | '));
    const r = await diff(ra.out, rb.out, path.join(dir, 'diff.png'));
    const v = verdict(r, o);
    console.log(
      JSON.stringify({
        a: ra.query,
        b: rb.query,
        shaA: ra.sha,
        shaB: rb.sha,
        startedAt: [ra.startedAt, rb.startedAt],
        ...r
      })
    );
    console.log(cmd + ' ' + v);
    return process.exit(v.startsWith('PASS') ? 0 : 1);
  }
  console.error(
    fs
      .readFileSync(__filename, 'utf8')
      .split('\n')
      .filter(l => l.startsWith('//   node screen-parity.cjs'))
      .join('\n')
      .replace(/^\/\/ ?/gm, '')
  );
  process.exit(2);
}
if (require.main === module) main().catch(e => (console.error(e), process.exit(1)));
module.exports = { diff, capture, fetchBuild };
