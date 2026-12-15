// Browser checks for the played rifleman's prone rolls (?proneRoll=1), on what is drawn and where the world puts him.
//
//   PLAYWRIGHT_CORE=<playwright-core/index.mjs> CHROME=<chromium> node scripts/probes/braid-prone-roll-browser.mjs
//
// Every rendered frame records the sheet, frame index and rotation blitted for the possessed man (a drawImage
// hook inside BraidAtlas.figure) with his world position. For US and GE: E (keyboard) rolls right and D-pad left
// (stub pad) rolls left, each one roll for one press even when held, square to his facing, the clip played in
// order with his facing held, then a steady prone idle. Beside a wall the world stops the roll short and he
// never enters the wall's clearance. No roll standing, without the flag, or a second one from a stance key.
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
          k: Math.round(arguments[2] / arguments[3]) * 6 + Math.round(arguments[1] / arguments[3]), // frame size from the blit (roll frames are 384 px)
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
              // the nearest other living man: tells world separation from the roll's own motion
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
const pad = (p, i, on) => p.evaluate(([i, on]) => window.__pad.btn(i, on), [i, on]);
const body = p =>
  p.evaluate(() => {
    const m = window.braidLab.controls.player().body;
    return { x: m.x, z: m.z, h: m.heading, st: m.stance };
  });
const rollSheet = /^prone-roll-(left|right)$/;
/* Put him (test-only) at a spot facing heading 0 (his right is +x) and keep that facing (the player's own aim).
   want: 'open' (4 m clear of solids and other men) or 'wall' (a solid's clearance 0.35-0.75 m to his right). */
async function place(p, want) {
  const spot = await p.evaluate(want => {
    const b = window.braidLab.battle(),
      T = b.terrain,
      m = window.braidLab.controls.player().body,
      others = Object.values(b.bodies).filter(o => o.alive && o.id !== m.id);
    const clearOfMen = (x, z) => others.every(o => Math.hypot(o.x - x, o.z - z) > 4);
    for (let r = 2; r < 200; r += 1)
      for (let a = 0; a < 64; a++) {
        const x = m.x + Math.sin((a / 64) * 2 * Math.PI) * r,
          z = m.z + Math.cos((a / 64) * 2 * Math.PI) * r;
        if (!clearOfMen(x, z)) continue;
        if (want === 'open' && T.free(x, z, 4)) return { x, z };
        if (
          want === 'wall' &&
          T.free(x, z, 0.7) &&
          T.free(x + 0.3, z, 0.65) &&
          !T.free(x + 0.75, z, 0.65) &&
          T.free(x - 1.5, z, 0.7)
        )
          return { x, z };
      }
    return null;
  }, want);
  if (!spot) return null;
  await p.evaluate(s => {
    const b = window.braidLab.battle(),
      m = window.braidLab.controls.player().body,
      f = b.rt.f,
      pl = window.braidMobile.playerState();
    m.x = f.x[m.idx] = f.safeX[m.idx] = s.x;
    m.z = f.z[m.idx] = f.safeZ[m.idx] = s.z;
    m.heading = f.heading[m.idx] = 0;
    m.previous = null;
    pl.aim = 0;
    pl.yaw = 0; // the FPS view's turn, when that is the view
    pl.owed = 0;
    pl.mouseAim = true;
  }, spot);
  await p.waitForTimeout(1500);
  return spot;
}
// One roll from a settled prone: press (and hold) the key or pad button, then let go once it has played out.
async function roll(p, how, holdMs) {
  const b0 = await body(p);
  const log = await record(p, async () => {
    if (how.key) await p.keyboard.down(how.key);
    else await pad(p, how.btn, true);
    await p.waitForTimeout(holdMs);
    if (how.key) await p.keyboard.up(how.key);
    else await pad(p, how.btn, false);
    await p.waitForTimeout(4200 - holdMs);
  });
  return { b0, log };
}
function judge(label, b0, log, side, want) {
  const R = log.filter(r => rollSheet.test(r.sheet)),
    starts = log.filter(
      (r, i) => rollSheet.test(r.sheet) && (i === 0 || !rollSheet.test(log[i - 1].sheet))
    ).length,
    ux = Math.cos(b0.h) * (side === 'right' ? 1 : -1),
    uz = -Math.sin(b0.h) * (side === 'right' ? 1 : -1),
    // where the roll left him: its last drawn frame (after it, only the world moves him)
    end = R.length ? R[R.length - 1] : log[log.length - 1],
    last = log[log.length - 1],
    lat = (end.x - b0.x) * ux + (end.z - b0.z) * uz,
    fwd = (end.x - b0.x) * Math.sin(b0.h) + (end.z - b0.z) * Math.cos(b0.h),
    dur = R.length ? R[R.length - 1].t - R[0].t : 0,
    ordered = R.every((r, i) => i === 0 || r.k >= R[i - 1].k),
    rot = R.length ? Math.max(...R.map(r => Math.abs(wrap(r.rot - R[0].rot)))) : 9,
    tail = log.filter(r => r.t >= last.t - 0.5);
  if (process.env.TRACE)
    console.log(
      label,
      log
        .map(
          r =>
            `${r.t.toFixed(1)}:${((r.x - b0.x) * ux + (r.z - b0.z) * uz).toFixed(2)}${rollSheet.test(r.sheet) ? 'R' : r.sheet[6]}/${r.near.toFixed(1)}`
        )
        .join(' ')
    );
  check(
    `${label}: one ${side} roll, its frames in order`,
    starts === 1 &&
      R.every(r => r.sheet === 'prone-roll-' + side) &&
      ordered &&
      new Set(R.map(r => r.k)).size >= 12,
    `${starts} roll(s), ${new Set(R.map(r => r.k)).size} distinct frames over ${dur.toFixed(2)} s`
  );
  check(
    `${label}: it plays its clip's length (${want.dur.toFixed(2)} s)`,
    Math.abs(dur - want.dur) < 0.35,
    dur.toFixed(2) + ' s'
  );
  check(`${label}: his facing is held through it`, rot < 0.02, rot.toFixed(3) + ' rad');
  check(
    `${label}: the world carries him ${want.lat[0]}-${want.lat[1]} m ${side}, square to his facing`,
    lat >= want.lat[0] && lat <= want.lat[1] && Math.abs(fwd) < 0.12,
    `${lat.toFixed(2)} m sideways, ${fwd.toFixed(2)} m forward, at the roll's last frame`
  );
  idle(label, tail);
  return { R, lat };
}
/* Back to a steady prone idle. Movement in the idle with another man within 1.5 m is the world's hard
   separation pushing them apart (no part of the roll): reported, not counted against the roll. */
function idle(label, tail) {
  const near = Math.min(...tail.map(r => r.near)),
    drift = moved(tail),
    sheets = tail.length >= 3 && tail.every(r => r.sheet === 'prone-idle' && r.st === 'prone');
  check(
    `${label}: back to a steady prone idle`,
    sheets && (drift < 0.01 || near < 1.5),
    `${[...new Set(tail.map(r => r.sheet))].join(',')}, ${drift.toFixed(2)} m in the last 0.5 s` +
      (drift >= 0.01 && near < 1.5 ? `: world separation, a man ${near.toFixed(1)} m away` : '')
  );
}
const RIGHT = { dur: 3.27, lat: [0.88, 1.15] },
  LEFT = { dur: 2.5, lat: [0.98, 1.27] };

for (const [side, fac] of [
  [0, 'US'],
  [1, 'GE']
]) {
  const { browser, p, errors } = await open('?spriteAtlas=1&proneRoll=1', side);
  await p.keyboard.press('z');
  await p.waitForTimeout(2500);
  check(`${fac}: open ground found`, !!(await place(p, 'open')));
  // E held for the whole roll and after it: still one roll.
  let r = await roll(p, { key: 'e' }, 4000);
  judge(`${fac}, E held`, r.b0, r.log, 'right', RIGHT);
  await p.waitForTimeout(600);
  await p.evaluate(() => (window.__pad.use = true));
  await p.waitForTimeout(200);
  r = await roll(p, { btn: 14 }, 150);
  judge(`${fac}, D-pad left`, r.b0, r.log, 'left', LEFT);
  await p.evaluate(() => (window.__pad.use = false));
  await p.waitForTimeout(600);
  // A stance key mid-roll waits: he stays prone and the roll plays out.
  {
    const b0 = await body(p);
    const log = await record(p, async () => {
      await p.keyboard.press('q');
      await p.waitForTimeout(700);
      await p.keyboard.press('c');
      await p.waitForTimeout(3300);
    });
    judge(`${fac}, Q then C mid-roll`, b0, log, 'left', LEFT);
  }
  // Beside a wall on his right: the roll stops short, outside the wall's clearance.
  {
    const spot = await place(p, 'wall');
    if (!spot) check(`${fac}, wall: a spot beside a wall was found`, false);
    else {
      const b0 = await body(p);
      const log = await record(p, async () => {
        await p.keyboard.press('e');
        await p.waitForTimeout(4200);
      });
      const inWall = await p.evaluate(
        pts => pts.filter(q => !window.braidLab.battle().terrain.free(q.x, q.z, 0.6)).length,
        log.map(q => ({ x: q.x, z: q.z }))
      );
      if (process.env.TRACE)
        console.log(
          'WALL',
          fac,
          JSON.stringify(b0),
          await p.evaluate(s => {
            const T = window.braidLab.battle().terrain,
              out = [];
            for (let d = 0; d <= 1.6; d += 0.1)
              out.push(d.toFixed(1) + ':' + (T.free(s.x + d, s.z, 0.65) ? 'o' : 'X'));
            return out.join(' ');
          }, spot),
          log
            .map(q => `${(q.x - b0.x).toFixed(2)},${(q.z - b0.z).toFixed(2)}`)
            .filter((v, i, a) => i === 0 || v !== a[i - 1])
            .join(' ')
        );
      const R = log.filter(q => rollSheet.test(q.sheet)),
        last = log[log.length - 1],
        right = q => (q.x - b0.x) * Math.cos(b0.h) - (q.z - b0.z) * Math.sin(b0.h),
        ahead = q => (q.x - b0.x) * Math.sin(b0.h) + (q.z - b0.z) * Math.cos(b0.h),
        lat = Math.max(...log.map(right)),
        along = Math.max(...log.map(q => Math.abs(ahead(q)))),
        // the first point to his right a body may not stand on (the world's 0.65 m clearance)
        edge = await p.evaluate(s => {
          const T = window.braidLab.battle().terrain;
          for (let d = 0; d <= 2; d += 0.01) if (!T.free(s.x + d, s.z, 0.65)) return d;
          return 2;
        }, b0);
      check(
        `${fac}, wall on his right: the roll stops at the wall's clearance and never enters it`,
        R.length >= 8 && lat <= edge + 0.02 && lat < 0.85 && inWall === 0,
        `${lat.toFixed(2)} m sideways at most, clearance edge at ${edge.toFixed(2)} m (a free roll is about 1.0), ${inWall} samples inside 0.6 m of a solid`
      );
      /* Along his length (his heading): the world's prone shuffle (settleProne) moves a man lying with his rifle
         or legs in a wall up to 1.2 m along himself; a roll itself only goes square to his facing. */
      check(
        `${fac}, wall: he is not steered round it (along his length only the prone shuffle, 1.2 m at most)`,
        along <= 1.2,
        `${along.toFixed(2)} m along his length`
      );
      const tail = log.filter(q => q.t >= last.t - 0.5);
      check(
        `${fac}, wall: the clip still plays out`,
        R.length >= 8 && tail.length >= 3 && tail.every(q => q.sheet === 'prone-idle'),
        [...new Set(tail.map(q => q.sheet))].join(',')
      );
      idle(`${fac}, wall`, tail);
    }
  }
  // Standing: no roll.
  await p.keyboard.press('z');
  await p.waitForTimeout(2200);
  {
    const b0 = await body(p);
    const log = await record(p, async () => {
      await p.keyboard.press('e');
      await p.waitForTimeout(1500);
    });
    const last = log[log.length - 1];
    check(
      `${fac}, standing: E does not roll him`,
      b0.st === 'stand' &&
        !log.some(q => rollSheet.test(q.sheet)) &&
        Math.hypot(last.x - b0.x, last.z - b0.z) < 0.05,
      `${b0.st}: ${[...new Set(log.map(q => q.sheet))].join(',')}, moved ${Math.hypot(last.x - b0.x, last.z - b0.z).toFixed(2)}`
    );
  }
  /* Leaving his man mid-roll (review #979): P (the next soldier) and V (exit), 0.4 s into a roll, leave no roll
     marks on the body he left. */
  for (const [key, what] of [
    ['p', 'the next soldier'],
    ['v', 'exit']
  ]) {
    if (key === 'v' || (await p.evaluate(() => window.braidLab.controls.player().body.stance)) !== 'prone') {
      if (!(await p.evaluate(() => window.braidMobile.playing()))) {
        await p.keyboard.press('p');
        await p.waitForTimeout(800);
      }
      await p.keyboard.press('z');
      await p.waitForTimeout(2500);
    }
    const id = await p.evaluate(() => window.braidLab.controls.player().body.id);
    await p.keyboard.press('e');
    await p.waitForTimeout(400);
    const during = await p.evaluate(id => window.braidLab.battle().bodies[id].rollAt != null, id);
    await p.keyboard.press(key);
    await p.waitForTimeout(300);
    const left = await p.evaluate(id => {
      const b = window.braidLab.battle().bodies[id];
      return {
        rollAt: b.rollAt,
        rollDur: b.rollDur,
        rollSide: b.rollSide,
        rollHeading: b.rollHeading,
        riseAt: b.riseAt
      };
    }, id);
    check(
      `${fac}, ${what} mid-roll: no roll marks stay on the man he left`,
      during && Object.values(left).every(v => v == null),
      `rolling before: ${during}; after: ${JSON.stringify(left)}`
    );
  }
  check(`${fac}: no page errors`, errors.length === 0, errors.join(' | '));
  await browser.close();
}
{
  const { browser, p, errors } = await open('?spriteAtlas=1', 0);
  await p.keyboard.press('z');
  await p.waitForTimeout(2500);
  const b0 = await body(p);
  const log = await record(p, async () => {
    await p.keyboard.press('e');
    await p.waitForTimeout(1500);
  });
  const last = log[log.length - 1];
  check(
    'without ?proneRoll=1: E does not roll him',
    !log.some(q => rollSheet.test(q.sheet)) && Math.hypot(last.x - b0.x, last.z - b0.z) < 0.05,
    [...new Set(log.map(q => q.sheet))].join(',')
  );
  check('without ?proneRoll=1: no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
}

console.log(failures + ' prone-roll failures');
process.exitCode = failures ? 1 : 0;
