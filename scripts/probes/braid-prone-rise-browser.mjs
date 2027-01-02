// Browser checks for the played rifleman's prone crawl and stand-to-sprint (#975 follow-up), on what is drawn.
//
//   PLAYWRIGHT_CORE=<playwright-core/index.mjs> CHROME=<chromium> node scripts/probes/braid-prone-rise-browser.mjs
//
// Every rendered frame records the sheet, frame index and rotation actually blitted for the possessed man
// (a drawImage hook inside BraidAtlas.figure), so a check never rests on a clip name alone.
// 1. Crawl, US and GE: forward, sideways, diagonal and backward, the crawl sheet's frames advance with the
//    ground covered (no skating), the drawn body never turns faster than the prone turn limit, and he stops
//    to a steady prone idle.
// 2. Stand to sprint: tap then hold Shift (keyboard) or L3 (stub pad) from prone or crouched plays the
//    stand-up in place (frames in order, no movement), then sprints; let go or blurred mid-rise, no sprint;
//    hold Run alone keeps the crawl; ?playerGait=0 never stands him up.
// The lab is served from this checkout by request interception.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const tree = process.env.BRAID_ROOT ? path.resolve(process.env.BRAID_ROOT) : path.resolve(here, '../..');
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.png': 'image/png'
};
let failures = 0;
const check = (name, ok, detail) => {
  if (!ok) failures++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' (' + detail + ')' : ''));
};
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

async function open(query, side) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || undefined,
    env: { ...process.env, HOME: '/tmp' },
    args: [
      '--no-sandbox',
      '--no-zygote',
      '--single-process',
      '--disable-gpu-sandbox',
      '--disable-dev-shm-usage',
      '--disable-crash-reporter',
      '--disable-crashpad-for-testing',
      '--crash-dumps-dir=/tmp',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader'
    ]
  });
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(String(e.message).slice(0, 200)));
  await p.addInitScript(() => {
    // A stub standard gamepad: window.__pad.btn(i, on) holds or lets go of button i (0 A, 10 L3).
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
    const pad = {
      id: 'stub pad',
      index: 0,
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons,
      timestamp: 0
    };
    window.__pad = {
      use: false,
      btn: (i, on) => (buttons[i] = { pressed: on, touched: on, value: on ? 1 : 0 }),
      stick: (x, y) => ((pad.axes[0] = x), (pad.axes[1] = y))
    };
    navigator.getGamepads = () => [window.__pad.use ? pad : null];
    window.__log = [];
    window.__rec = false;
    const orig = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (img) {
      if (
        window.__rec &&
        window.__cur &&
        window.__cur === window.__me &&
        arguments.length === 9 &&
        img &&
        img.src &&
        /sprites\/rifleman\//.test(img.src)
      ) {
        const m = this.getTransform();
        window.__drawn = {
          sheet: img.src.replace(/^.*rifleman\/\w+\//, '').replace(/\.webp(\?.*)?$/, ''),
          k: Math.round(arguments[2] / 256) * 6 + Math.round(arguments[1] / 256),
          rot: Math.atan2(m.b, m.a)
        };
      }
      return orig.apply(this, arguments);
    };
    let A;
    Object.defineProperty(window, 'BraidAtlas', {
      configurable: true,
      get: () => A,
      set: v => {
        A = v;
        const fig = v.figure;
        v.figure = function (ctx, body) {
          window.__cur = body.id;
          try {
            return fig.apply(this, arguments);
          } finally {
            window.__cur = null;
          }
        };
      }
    });
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = cb =>
      raf(t => {
        cb(t);
        if (!window.__rec || !window.__drawn || !window.braidLab) return;
        const P = window.braidLab.controls.player();
        if (!P) return;
        const m = P.body;
        window.__log.push(
          Object.assign(
            {
              t: P.battle.time,
              st: m.stance,
              gait: m.gait || null,
              x: m.x,
              z: m.z,
              sta: m.stamina == null ? 1 : m.stamina,
              moving: !!m.moving,
              // the nearest other living man: tells world separation from his own motion
              near: Object.values(window.braidLab.battle().bodies).reduce(
                (d, o) => (o.alive && o.id !== m.id ? Math.min(d, Math.hypot(o.x - m.x, o.z - m.z)) : d),
                99
              )
            },
            window.__drawn
          )
        );
        window.__drawn = null;
      });
  });
  await p.route('**/*', async r => {
    const u = new URL(r.request().url());
    if (u.host !== 'braid.local') return r.abort();
    const f = path.join(tree, decodeURIComponent(u.pathname));
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({
      body: fs.readFileSync(f),
      contentType: types[path.extname(f)] || 'application/octet-stream'
    });
  });
  await p.goto('http://braid.local/braid/lab.html' + query, { waitUntil: 'load', timeout: 60000 });
  await p.waitForTimeout(2500);
  // A rifleman of the side asked for, selected, then taken with P as a player does.
  await p.evaluate(s => {
    const c = window.braidLab.controls,
      b = window.braidLab.battle(),
      m = Object.values(b.bodies).find(x => x.alive && !x.downed && x.side === s && x.role === 0);
    c.possess(m.id);
    c.release();
  }, side);
  await p.keyboard.press('p');
  await p.waitForTimeout(800);
  const me = await p.evaluate(() => (window.__me = window.braidLab.controls.player().body.id));
  return { browser, p, errors, me };
}
const record = async (p, fn) => {
  await p.evaluate(() => {
    window.__log = [];
    window.__rec = true;
  });
  await fn();
  await p.evaluate(() => (window.__rec = false));
  return p.evaluate(() => window.__log);
};
const keysDown = async (p, keys) => {
  for (const k of keys) await p.keyboard.down(k);
};
const keysUp = async (p, keys) => {
  for (const k of keys) await p.keyboard.up(k);
};
const moved = log =>
  log.length ? Math.hypot(log[log.length - 1].x - log[0].x, log[log.length - 1].z - log[0].z) : 0;
// Largest drawn turn per second of battle time between consecutive drawn frames.
const turnRate = log => {
  let max = 0;
  for (let i = 1; i < log.length; i++) {
    const dt = log[i].t - log[i - 1].t;
    if (dt > 1e-6) max = Math.max(max, Math.abs(wrap(log[i].rot - log[i - 1].rot)) / dt);
  }
  return max;
};
const PRONE_TURN = 4.5;

/* 1. Crawl, both factions. */
for (const [side, fac] of [
  [0, 'US'],
  [1, 'GE']
]) {
  const { browser, p, errors } = await open('?spriteAtlas=1', side);
  await p.keyboard.press('z');
  await p.waitForTimeout(2500);
  for (const [label, keys, sheet] of [
    ['forward', ['w'], 'prone-crawl'],
    ['sideways', ['d'], 'prone-crawl'],
    ['diagonal', ['w', 'a'], 'prone-crawl'],
    ['backward', ['s'], 'prone-back']
  ]) {
    const log = await record(p, async () => {
      await keysDown(p, keys);
      await p.waitForTimeout(2600);
      await keysUp(p, keys);
    });
    // Once he is under way: the last 2 s of the move.
    const t1 = log.length ? log[log.length - 1].t : 0,
      run = log.filter(r => r.t >= t1 - 2 && r.sheet === sheet),
      ks = new Set(run.map(r => r.k)),
      dist = moved(run);
    check(
      `${fac} crawl ${label}: the ${sheet} sheet's frames advance as he covers ground`,
      run.length >= 8 && dist > 0.3 && ks.size >= 8,
      `${run.length} drawn, ${ks.size} distinct frames over ${dist.toFixed(2)} m`
    );
    /* And the frames he was drawn in look different: mean |dRGBA| between consecutive drawn frames, over the
       pixels either covers (the old state-path crawl sheet: 1.7; a walk: 15). */
    const motion = await p.evaluate(
      async ([fac, sheet, ks]) => {
        const img = new Image();
        img.src = 'sprites/rifleman/' + fac + '/' + sheet + '.webp';
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        const n = img.width / 6,
          px = k => g.getImageData((k % 6) * n, Math.floor(k / 6) * n, n, n).data;
        let sum = 0,
          pairs = 0;
        for (let i = 1; i < ks.length; i++) {
          if (ks[i] === ks[i - 1]) continue;
          const a = px(ks[i - 1]),
            b = px(ks[i]);
          let s = 0,
            m = 0;
          for (let j = 0; j < a.length; j += 4)
            if (a[j + 3] > 20 || b[j + 3] > 20) {
              m++;
              s +=
                Math.abs(a[j] - b[j]) +
                Math.abs(a[j + 1] - b[j + 1]) +
                Math.abs(a[j + 2] - b[j + 2]) +
                Math.abs(a[j + 3] - b[j + 3]);
            }
          if (m) {
            sum += s / m / 4;
            pairs++;
          }
        }
        return pairs ? sum / pairs : 0;
      },
      [side ? 'ge' : 'us', sheet, run.map(r => r.k)]
    );
    check(
      `${fac} crawl ${label}: the frames drawn visibly differ (limbs move)`,
      motion > 8,
      'mean step ' + motion.toFixed(1)
    );
    const stop = await record(p, () => p.waitForTimeout(1200));
    const tail = stop.filter(r => r.t >= stop[stop.length - 1].t - 0.5);
    /* Drawn as a still prone idle, not turning. A position change there while the world has him not moving
       and another man within 1.5 m is the world's hard separation pushing the two apart (no part of his crawl
       or its animation): reported as such. Any other drift is a failure. */
    const drift = moved(tail),
      near = Math.min(...tail.map(r => r.near)),
      separation = drift >= 0.01 && near < 1.5 && tail.every(r => !r.moving);
    check(
      `${fac} crawl ${label}: stops to a steady prone idle`,
      tail.length >= 3 &&
        tail.every(r => r.sheet === 'prone-idle') &&
        (drift < 0.01 || separation) &&
        Math.max(...tail.map(r => Math.abs(wrap(r.rot - tail[0].rot)))) < 0.02,
      `${[...new Set(tail.map(r => r.sheet))].join(',')}, ${drift.toFixed(2)} m in the last 0.5 s` +
        (separation ? `: world separation, a man ${near.toFixed(1)} m away, not moving himself` : '') +
        (drift >= 0.01 && !separation ? `, nearest man ${near.toFixed(1)} m` : '')
    );
    const tr = turnRate(log.concat(stop));
    check(
      `${fac} crawl ${label}: the drawn body never turns faster than ${PRONE_TURN} rad/s`,
      tr <= PRONE_TURN + 0.05,
      tr.toFixed(2)
    );
  }
  check(`${fac} crawl: no page errors`, errors.length === 0, errors.join(' | '));
  await browser.close();
}

/* 2. Stand to sprint. */
const tapHold = async (p, pad) => {
  if (pad) {
    const hold = on => p.evaluate(v => window.__pad.btn(10, v), on);
    await hold(true);
    await p.waitForTimeout(70);
    await hold(false);
    await p.waitForTimeout(110);
    await hold(true);
  } else {
    await p.keyboard.down('Shift');
    await p.waitForTimeout(70);
    await p.keyboard.up('Shift');
    await p.waitForTimeout(110);
    await p.keyboard.down('Shift');
  }
};
const RISE = { prone: (1.8 / 1.35 + 1.1 / 1.5) / 1.5, crouch: 1.1 / 1.5 / 1.5 };
const rise = log => {
  const parts = log.filter(r => /-to-/.test(r.sheet)),
    first = log.findIndex(r => /-to-/.test(r.sheet)),
    last = log.length - 1 - [...log].reverse().findIndex(r => /-to-/.test(r.sheet));
  return { parts, first, last, block: first >= 0 ? log.slice(first, last + 1) : [] };
};
const ordered = parts => {
  // Frames never go back within one sheet, and the sheets come in the stand-up's order.
  const order = ['prone-to-crouch', 'crouch-to-stand'];
  for (let i = 1; i < parts.length; i++) {
    const a = parts[i - 1],
      b = parts[i];
    if (a.sheet === b.sheet && b.k < a.k) return false;
    if (a.sheet !== b.sheet && order.indexOf(b.sheet) < order.indexOf(a.sheet)) return false;
  }
  return true;
};
{
  const { browser, p, errors } = await open('?spriteAtlas=1', 0);
  for (const [from, key, pad] of [
    ['prone', 'z', false],
    ['crouch', 'c', false],
    ['prone', 'z', true]
  ]) {
    const how = pad ? 'L3' : 'Shift';
    if (pad) await p.evaluate(() => (window.__pad.use = true));
    if (pad) {
      await p.evaluate(() => window.__pad.btn(0, true));
      await p.waitForTimeout(150);
      await p.evaluate(() => window.__pad.btn(0, false));
    } else await p.keyboard.press(key);
    await p.waitForTimeout(2200);
    const log = await record(p, async () => {
      if (pad) await p.evaluate(() => window.__pad.stick(0, -1));
      else await p.keyboard.down('w');
      await p.waitForTimeout(600);
      await tapHold(p, pad);
      await p.waitForTimeout(3000);
    });
    if (pad) {
      await p.evaluate(() => {
        window.__pad.btn(10, false);
        window.__pad.stick(0, 0);
      });
    } else {
      await p.keyboard.up('Shift');
      await p.keyboard.up('w');
    }
    const r = rise(log),
      dur = r.block.length ? r.block[r.block.length - 1].t - r.block[0].t : 0,
      after = log.slice(r.last + 1),
      sprint = after.filter(x => x.sheet === 'sprint');
    check(
      `${from}, tap then hold ${how}: the stand-up plays once, in order`,
      r.parts.length >= 4 &&
        r.block.every(x => /-to-/.test(x.sheet)) &&
        ordered(r.parts) &&
        (from === 'prone' ? r.parts[0].sheet === 'prone-to-crouch' : r.parts[0].sheet === 'crouch-to-stand'),
      r.parts.map(x => x.sheet.replace(/-to-/, '>') + x.k).join(' ')
    );
    check(
      `${from}, tap then hold ${how}: it takes the battle's stand-up at 1.5x (${RISE[from].toFixed(2)} s)`,
      Math.abs(dur - RISE[from]) < 0.3,
      dur.toFixed(2) + ' s'
    );
    check(
      `${from}, tap then hold ${how}: he holds his place while he rises`,
      moved(r.block) < 0.05,
      moved(r.block).toFixed(3) + ' m'
    );
    check(
      `${from}, tap then hold ${how}: upright, he sprints`,
      sprint.length >= 5 && moved(sprint) > 3 && after.every(x => x.st === 'stand'),
      `${sprint.length} sprint frames, ${moved(sprint).toFixed(2)} m`
    );
    await p.waitForTimeout(1500);
  }
  await p.evaluate(() => (window.__pad.use = false));
  for (const [label, end] of [
    ['let go mid-rise', () => p.keyboard.up('Shift')],
    ['blur mid-rise', () => p.evaluate(() => window.dispatchEvent(new Event('blur')))]
  ]) {
    await p.keyboard.press('z');
    await p.waitForTimeout(2200);
    const log = await record(p, async () => {
      await p.keyboard.down('w');
      await p.waitForTimeout(600);
      await tapHold(p, false);
      await p.waitForTimeout(400);
      await end();
      await p.waitForTimeout(2600);
    });
    await p.keyboard.up('Shift');
    await p.keyboard.up('w');
    const r = rise(log),
      after = log.slice(r.last + 1);
    check(
      `prone, ${label}: the stand-up finishes and no sprint follows`,
      r.parts.length >= 4 &&
        ordered(r.parts) &&
        after.length > 3 &&
        !after.some(x => x.sheet === 'sprint' || x.gait === 'sprint'),
      [...new Set(after.map(x => x.sheet))].join(',')
    );
    await p.waitForTimeout(1500);
  }
  // A stance key during the rise ends it there, and he keeps that stance while Run is still held (review #977).
  for (const [key, want] of [
    ['c', 'crouch'],
    ['z', 'prone']
  ]) {
    await p.keyboard.press('z');
    await p.waitForTimeout(2200);
    const log = await record(p, async () => {
      await p.keyboard.down('w');
      await p.waitForTimeout(600);
      await tapHold(p, false);
      await p.waitForTimeout(300);
      await p.keyboard.press(key);
      await p.waitForTimeout(2500);
    });
    await p.keyboard.up('Shift');
    await p.keyboard.up('w');
    const tail = log.filter(r => r.t >= log[log.length - 1].t - 1.5),
      rises = log.filter(
        (r, i) => r.sheet === 'prone-to-crouch' && (i === 0 || log[i - 1].sheet !== 'prone-to-crouch')
      ).length,
      // From the first frame he is back in the stance asked for: no stand-up drawn again.
      k0 = log.findIndex((r, i) => i > 0 && log[i - 1].st === 'stand' && r.st === want),
      late = k0 >= 0 ? log.slice(k0).filter(r => /-to-stand$/.test(r.sheet)) : [];
    check(
      `prone, ${key.toUpperCase()} during the rise, Run still held: he stays ${want}, no new stand-up`,
      k0 >= 0 && tail.length > 5 && tail.every(r => r.st === want) && rises === 1 && late.length === 0,
      `last 1.5 s ${[...new Set(tail.map(r => r.st + ':' + r.sheet))].join(',')}; stand-ups started ${rises}`
    );
    const st = await p.evaluate(() => window.braidLab.controls.player().body.stance);
    if (st === 'crouch') await p.keyboard.press('c');
    if (st === 'prone') await p.keyboard.press('z');
    await p.waitForTimeout(1500);
  }
  // A sprint already held never stands him up: C or Z mid-sprint keeps that stance until Run is let go.
  for (const [key, want] of [
    ['c', 'crouch'],
    ['z', 'prone']
  ]) {
    const log = await record(p, async () => {
      await p.keyboard.down('w');
      await tapHold(p, false);
      await p.waitForTimeout(1200);
      await p.keyboard.press(key);
      await p.waitForTimeout(2500);
    });
    await p.keyboard.up('Shift');
    await p.keyboard.up('w');
    const sprinted = log.some(r => r.sheet === 'sprint'),
      tail = log.filter(r => r.t >= log[log.length - 1].t - 1.5);
    check(
      `sprinting, ${key.toUpperCase()} with Run still held: he stays ${want} (no stand-up)`,
      sprinted &&
        tail.length > 5 &&
        tail.every(r => r.st === want) &&
        !tail.some(r => /-to-stand$/.test(r.sheet)),
      `last 1.5 s ${[...new Set(tail.map(r => r.st + ':' + r.sheet))].join(',')}`
    );
    await p.waitForTimeout(600);
    const st = await p.evaluate(() => window.braidLab.controls.player().body.stance);
    if (st === 'crouch') await p.keyboard.press('c');
    if (st === 'prone') await p.keyboard.press('z');
    await p.waitForTimeout(1500);
  }
  {
    await p.keyboard.press('z');
    await p.waitForTimeout(2200);
    const log = await record(p, async () => {
      await p.keyboard.down('w');
      await p.waitForTimeout(500);
      await p.keyboard.down('Shift');
      await p.waitForTimeout(2200);
    });
    await p.keyboard.up('Shift');
    await p.keyboard.up('w');
    check(
      'prone, hold Shift alone: he keeps crawling (no stand-up)',
      log.length > 5 && log.every(x => x.st === 'prone') && !log.some(x => /-to-/.test(x.sheet)),
      [...new Set(log.map(x => x.sheet))].join(',')
    );
  }
  check('stand to sprint: no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
}
{
  const { browser, p, errors } = await open('?spriteAtlas=1&playerGait=0', 0);
  await p.keyboard.press('z');
  await p.waitForTimeout(2200);
  const log = await record(p, async () => {
    await p.keyboard.down('w');
    await p.waitForTimeout(500);
    await tapHold(p, false);
    await p.waitForTimeout(2200);
  });
  await p.keyboard.up('Shift');
  await p.keyboard.up('w');
  check(
    '?playerGait=0, prone, tap then hold Shift: no stand-up, he crawls as before',
    log.length > 5 && log.every(x => x.st === 'prone') && !log.some(x => /-to-/.test(x.sheet)),
    [...new Set(log.map(x => x.sheet))].join(',')
  );
  check('?playerGait=0: no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
}

/* 3. Fast crawl: Run held while prone is 1.5x the crawl, and the drawn crawl plays 1.5x as fast (frames per
   metre unchanged: the distance-driven sheet, no second speed-up). Stamina recovers as on a plain crawl. */
const pace = log => {
  // Over the last 1.5 s: metres per battle second, drawn frame advances per second (forward steps mod 24,
  // so a wrap counts as the step it is) and the stamina change per second.
  const t1 = log.length ? log[log.length - 1].t : 0,
    w = log.filter(r => r.t >= t1 - 1.5 && /^prone-(crawl|back)$/.test(r.sheet));
  if (w.length < 6) return null;
  const dt = w[w.length - 1].t - w[0].t;
  let path = 0,
    steps = 0;
  for (let i = 1; i < w.length; i++) {
    path += Math.hypot(w[i].x - w[i - 1].x, w[i].z - w[i - 1].z);
    if (w[i].sheet === w[i - 1].sheet) steps += (((w[i].k - w[i - 1].k) % 24) + 24) % 24;
  }
  return {
    v: path / dt,
    fps: steps / dt,
    perM: steps / Math.max(path, 1e-6),
    sta: (w[w.length - 1].sta - w[0].sta) / dt,
    n: w.length
  };
};
const crawlPace = async (p, keys, run) => {
  const log = await record(p, async () => {
    await keysDown(p, keys);
    if (run) await p.keyboard.down('Shift');
    await p.waitForTimeout(2600);
    if (run) await p.keyboard.up('Shift');
    await keysUp(p, keys);
  });
  await p.waitForTimeout(900);
  return pace(log);
};
for (const [query, label, ratio] of [
  ['?spriteAtlas=1', 'Run held', 1.5],
  ['?spriteAtlas=1&playerGait=0', '?playerGait=0, Run held', 1]
]) {
  const { browser, p, errors } = await open(query, 0);
  await p.keyboard.press('z');
  await p.waitForTimeout(2500);
  // Stamina off the top first, so recovery is measured below 1.
  await p.evaluate(() => (window.braidLab.controls.player().body.stamina = 0.4));
  for (const [dir, keys] of [
    ['forward', ['w']],
    ['sideways', ['d']],
    ['backward', ['s']]
  ]) {
    await p.evaluate(() => (window.braidLab.controls.player().body.stamina = 0.4));
    const off = await crawlPace(p, keys, false);
    await p.evaluate(() => (window.braidLab.controls.player().body.stamina = 0.4));
    const on = await crawlPace(p, keys, true);
    const ok = off && on,
      rv = ok ? on.v / off.v : 0,
      rf = ok ? on.fps / off.fps : 0,
      rm = ok ? on.perM / off.perM : 0,
      d = ok
        ? `${off.v.toFixed(2)} -> ${on.v.toFixed(2)} m/s (x${rv.toFixed(2)}), ${off.fps.toFixed(1)} -> ${on.fps.toFixed(1)} frames/s (x${rf.toFixed(2)}), frames/m x${rm.toFixed(2)}, stamina/s ${off.sta.toFixed(3)} / ${on.sta.toFixed(3)}`
        : 'too few crawl frames';
    check(`fast crawl ${dir}, ${label}: speed x${ratio}`, ok && Math.abs(rv - ratio) < 0.12 * ratio, d);
    check(
      `fast crawl ${dir}, ${label}: drawn crawl cadence x${ratio}, frames per metre unchanged`,
      ok && Math.abs(rf - ratio) < 0.2 * ratio && Math.abs(rm - 1) < 0.2,
      d
    );
    check(
      `fast crawl ${dir}, ${label}: stamina recovers as on a plain crawl`,
      ok && Math.abs(on.sta - off.sta) < 0.01,
      d
    );
  }
  check(`fast crawl, ${label}: no page errors`, errors.length === 0, errors.join(' | '));
  await browser.close();
}

console.log(failures + ' prone-rise failures');
process.exitCode = failures ? 1 : 0;
