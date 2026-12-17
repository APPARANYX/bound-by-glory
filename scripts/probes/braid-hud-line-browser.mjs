// Browser check for the one-line player HUD (playerHud, #1040): on the narrowest phones the line stays one
// line, never clipped, with the clock and ammo whole, in both panel modes, and clear of the touch controls.
//
//   PLAYWRIGHT_CORE=<playwright-core/index.mjs> CHROME=<chromium> node scripts/probes/braid-hud-line-browser.mjs
//
// Kit 7794988509 (0d90b524): at 320 px a Carbine scout's line needed 330 px of 308 and cut the clock. For each
// viewport (320/360/390 portrait, 640/844 landscape, desktop), panels shown and hidden, and two men (a
// Carbine, and a Thompson reloading, bleeding, crouched, with 12 contacts), it checks:
//   - the line fits (scrollWidth <= clientWidth) and its font is at least 8 px;
//   - every visible field has a real width for its text (no zero-width glyphs), and the clock reads m:ss
//     and ends inside the line;
//   - the line does not run under touch Exit, the stick, Run or Play.
// The lab is served from this checkout by request interception.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const tree = process.env.BRAID_ROOT ? path.resolve(process.env.BRAID_ROOT) : path.resolve(here, '../..');
const pw = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const chromium = pw.chromium || pw.default.chromium;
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

const phone = (width, height) => ({
  viewport: { width, height },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 1,
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
});
const VIEWS = [
  ['320x640', phone(320, 640), true],
  ['360x740', phone(360, 740), true],
  ['390x844', phone(390, 844), true],
  ['640x320', phone(640, 320), true],
  ['844x390', phone(844, 390), true],
  ['1280x800 desktop', { viewport: { width: 1280, height: 800 } }, false]
];
const MEN = [
  ['carbine', 'M1 Carbine', false],
  ['thompson worst case', 'Thompson M1A1', true]
];

const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage']
});

for (const [vname, ctx, touch] of VIEWS) {
  for (const [mname, label, worst] of MEN) {
    const p = await (await browser.newContext(ctx)).newPage();
    const errors = [];
    p.on('pageerror', e => errors.push(String(e.message).slice(0, 160)));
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
    await p.goto('http://braid.local/braid/lab.html', { waitUntil: 'load', timeout: 60000 });
    await p.waitForTimeout(2500);
    const picked = await p.evaluate(label => {
      const c = window.braidLab.controls,
        b = window.braidLab.battle(),
        m = Object.values(b.bodies).find(
          x => x.alive && !x.downed && x.side === 0 && x.weapon && x.weapon.label === label
        );
      if (!m) return null;
      c.possess(m.id);
      c.release();
      return m.id;
    }, label);
    if (!picked) {
      check(vname + ' ' + mname + ': a man with ' + label, false, 'none in the battle');
      await p.context().close();
      continue;
    }
    if (touch)
      await p.evaluate(() => {
        const t = document.getElementById('touchPlay');
        t.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        t.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      });
    else await p.keyboard.press('p');
    await p.waitForTimeout(1200);
    const playing = await p.evaluate(id => {
      const P = window.braidLab.controls.player();
      return P && P.body.id === id;
    }, picked);
    check(vname + ' ' + mname + ': playing the chosen man', playing);
    if (worst)
      await p.evaluate(() => {
        const P = window.braidLab.controls.player(),
          m = P.body,
          rt = P.battle.rt,
          beliefs = rt.beliefs;
        m.reload = 30;
        m.bleedMinor = 0.02;
        m.stance = 'crouch';
        // 12 contacts for the HUD's count only (it reads the length); every other reader sees the real list.
        rt.beliefs = function (i) {
          const r = beliefs.apply(this, arguments);
          return i === m.idx && /updateHud/.test(new Error().stack)
            ? r.concat(new Array(Math.max(0, 12 - r.length)))
            : r;
        };
      });
    for (const clean of [false, true]) {
      await p.evaluate(c => document.documentElement.classList.toggle('clean-screen', c), clean);
      await p.waitForTimeout(500);
      const r = await p.evaluate(() => {
        const h = document.getElementById('playerHud'),
          hr = h.getBoundingClientRect(),
          px = parseFloat(getComputedStyle(h).fontSize),
          spans = [...h.querySelectorAll('[data-hud]')].filter(s => !s.hidden),
          time = h.querySelector('[data-hud="time"]'),
          tr = time.getBoundingClientRect(),
          thin = spans
            .filter(s => s.getBoundingClientRect().width < 0.3 * px * s.textContent.length)
            .map(s => s.dataset.hud + '=' + s.textContent),
          over = ['touchExit', 'touchStick', 'touchRun', 'touchPlay']
            .map(id => document.getElementById(id))
            .filter(
              e => e && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden'
            )
            .filter(e => {
              const r = e.getBoundingClientRect();
              return (
                r.width &&
                r.height &&
                Math.min(r.right, hr.right) - Math.max(r.left, hr.left) > 1 &&
                Math.min(r.bottom, hr.bottom) - Math.max(r.top, hr.top) > 1
              );
            })
            .map(e => e.id);
        return {
          text: spans.map(s => s.textContent).join(' · '),
          fits: h.scrollWidth <= h.clientWidth + 1,
          need: h.scrollWidth,
          have: h.clientWidth,
          px,
          thin,
          clock: time.textContent,
          clockIn: !time.hidden && tr.width > 0 && tr.right <= hr.right + 0.5 && tr.left >= hr.left - 0.5,
          over
        };
      });
      const tag = vname + ' ' + mname + ' panels ' + (clean ? 'hidden' : 'shown') + ': ';
      check(tag + 'one line, not clipped', r.fits, r.need + ' of ' + r.have + ' px · ' + r.text);
      check(tag + 'font >= 8 px', r.px >= 8, r.px + ' px');
      check(tag + 'every field has real width', !r.thin.length, r.thin.join(', '));
      check(tag + 'clock whole and inside the line', r.clockIn && /^\d+:\d\d/.test(r.clock), r.clock);
      if (worst)
        check(
          tag + 'worst case reads reload and bleeding',
          /reload/.test(r.text) && /!|bleeding/.test(r.text),
          r.text
        );
      check(tag + 'clear of the touch controls', !r.over.length, r.over.join(', '));
    }
    check(vname + ' ' + mname + ': no page errors', !errors.length, errors.join(' | '));
    await p.context().close();
  }
}
await browser.close();
console.log(failures + ' hud-line failures');
process.exit(failures ? 1 : 0);
