// The game in any window (state.lua screen and touch_spots, run in Fengari): the HUD's edges and the touch
// buttons on phones and desktops, upright and on their side; web-page.html's canvas size; and a phone's nearer
// first view (player.js).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const { bundle } = require('./live.cjs');
const exported = require('./export.cjs');

function layout(w, h, ratio, safe, options = {}, more = '') {
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const flags = Object.entries({ pixels: ratio, safe, ...options })
    .map(([k, v]) => `["braid.${k}"]="${v}"`)
    .join(',');
  const text = `
    local flags = {${flags}}
    sys = {get_config_string = function(k, d) return flags[k] or d end}
    window = {get_size = function() return ${w}, ${h} end}
    socket = {gettime = function() return 0 end}
    local s = (function() ${fs.readFileSync(path.join(__dirname, 'state.lua'), 'utf8')} end)()
    local a, out = s.screen(), {}
    for _, k in ipairs({"L", "R", "B", "T", "w", "h", "css", "ui"}) do out[#out + 1] = '"' .. k .. '":' .. a[k] end
    for k, q in pairs(s.touch_spots()) do out[#out + 1] = '"' .. k .. '":[' .. table.concat(q, ",") .. ']' end
    ${more}
    return "{" .. table.concat(out, ",") .. "}"`;
  if (lauxlib.luaL_dostring(L, to_luastring(text))) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
  return JSON.parse(to_jsstring(lua.lua_tostring(L, -1)));
}

// 1. Every button on the screen, clear of the notch and home bar, at the Lab's css sizes, none over another.
const shapes = [
  ['iPhone upright', 390, 844, 2, [47, 0, 34, 0]],
  ['iPhone on its side', 844, 390, 2, [0, 47, 21, 47]],
  ['small phone', 320, 568, 2, [0, 0, 0, 0]],
  ['tablet', 1024, 768, 1.4, [0, 0, 0, 0]],
  ['desktop', 1440, 850, 1, [0, 0, 0, 0]]
];
for (const [name, cw, ch, ratio, safe] of shapes) {
  const a = layout(cw * ratio, ch * ratio, ratio, safe.join(','));
  const near = (x, y, what) => assert.ok(Math.abs(x - y) < 0.01, `${name}: ${what} ${x} not ${y}`);
  near(a.w * a.css, cw, 'width in css px');
  near((a.R - a.L) * a.css, cw - safe[1] - safe[3], 'width inside the safe areas');
  near((a.T - a.B) * a.css, ch - safe[0] - safe[2], 'height inside the safe areas');
  near(a.stick[2 + 1] * a.css, 66, 'stick radius');
  const shown = { map: ['play', 'battle'], play: ['exit', 'stick', 'run'] };
  for (const [view, ids] of Object.entries(shown)) {
    for (const id of ids) {
      const [x, y, rx, ry] = a[id];
      assert.ok(
        x - rx >= a.L && x + rx <= a.R && y - ry >= a.B && y + ry <= a.T,
        `${name}: ${id} off the ${view}`
      );
      for (const other of ids) {
        if (other === id) continue;
        const [X, Y, RX, RY] = a[other];
        assert.ok(Math.abs(x - X) > rx + RX || Math.abs(y - Y) > ry + RY, `${name}: ${id} over ${other}`);
      }
    }
  }
}
// ?fullWindow=0: the square of before.
const old = layout(800, 800, 1, '0,0,0,0', { fullWindow: 0 });
assert.deepEqual([old.L, old.R, old.B, old.T, old.ui], [0, 1024, 0, 1024, 1]);
assert.deepEqual(old.stick, [84, 84, 66, 66]);
console.log('Layout:', shapes.map(s => s[0]).join(', '), 'and the old square');

// A controller hides them while connected, unless its buttons are unknown or ?padHidesTouch=0.
const shown = (steps, options) =>
  layout(
    780,
    1688,
    2,
    '0,0,0,0',
    options,
    `s.mobile = true; ${steps}; out[#out + 1] = '"shown":' .. tostring(s.touch_shown())`
  ).shown;
assert.equal(shown(''), true);
assert.equal(shown('s.pad(0, true, false)'), false);
assert.equal(shown('s.pad(0, true, true)'), true, 'unknown buttons');
assert.equal(
  shown('s.pad(0, true, false); s.pad(1, true, false); s.pad(0, false)'),
  false,
  'one of two left'
);
assert.equal(shown('s.pad(0, true, false); s.pad(0, false)'), true, 'gone again');
assert.equal(shown('s.pad(0, true, false)', { padHidesTouch: 0 }), true);
assert.equal(shown('s.mobile = false'), false, 'a desktop');
console.log('Touch controls: hidden while a known controller is connected');

// 2. web-page.html's own script: the canvas fills its box, at no more pixels than its budget, unless asked.
function page(w, h, dpr, search = '') {
  const html = fs.readFileSync(path.join(__dirname, 'web-page.html'), 'utf8');
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const box = {
    style: {},
    getBoundingClientRect: () => ({
      width: parseFloat(box.style.width) || w,
      height: parseFloat(box.style.height) || h
    })
  };
  const canvas = { width: 0, height: 0 };
  const kept = {};
  const window = {
    devicePixelRatio: dpr,
    innerWidth: w,
    innerHeight: h,
    location: { search, protocol: 'https:' },
    localStorage: { getItem: k => kept[k] || null, setItem: (k, v) => (kept[k] = v) },
    addEventListener() {},
    document: { addEventListener() {}, getElementById: id => (id === 'canvas' ? canvas : box) },
    Module: {},
    CUSTOM_PARAMETERS: {},
    EngineLoader: { load: () => window.CUSTOM_PARAMETERS.resize_window_callback() }
  };
  window.window = window;
  vm.runInNewContext(script, window);
  return { canvas, window };
}
const phone = page(390, 844, 3);
assert.ok(
  phone.canvas.width > 390 * 2 && phone.canvas.width * phone.canvas.height <= 1.5e6,
  'a phone: sharp, in budget'
);
assert.ok(Math.abs(phone.canvas.width / phone.canvas.height - 390 / 844) < 0.002, 'its own shape');
phone.window.braidSharp('full');
assert.deepEqual({ ...phone.canvas }, { width: 1170, height: 2532 });
phone.window.braidSharp('low');
assert.deepEqual({ ...phone.canvas }, { width: 390, height: 844 });
assert.deepEqual({ ...page(1920, 1080, 1).canvas }, { width: 1920, height: 1080 });
assert.deepEqual({ ...page(1440, 800, 2, '?fullWindow=0').canvas }, { width: 800, height: 800 });
assert.deepEqual({ ...page(400, 800, 3, '?pixels=1.5').canvas }, { width: 600, height: 1200 });
console.log('Page: the canvas fills the window at a phone’s and a desktop’s pixels');

// 3. A phone's view starts nearer and has one nearer step; a desktop's starts at 75 m.
{
  const options = {
    ...exported.labOptions(),
    ...exported.scenarios().get('open-cover'),
    scenario: 'open-cover',
    seed: 7,
    destruction: true
  };
  // One tick; the view he gets shows from the second tick on.
  const start = () => {
    const tick = vm.runInNewContext(bundle(options))('{}');
    return pl => (JSON.parse(tick(JSON.stringify({ pl: { now: 0, id: 'us-s0-m1', ...pl } }))).pv || {}).ahead;
  };
  const desk = start();
  desk({ next: true });
  assert.equal(desk({}), 75);
  assert.equal(desk({ viewReach: -1 }), 60);
  const phone = start();
  phone({ next: true, startAhead: 25 });
  assert.equal(phone({ startAhead: 25 }), 25);
  assert.equal(phone({ startAhead: 40 }), 40, 'turned upright before he chooses');
  assert.equal(phone({ startAhead: 40, viewReach: 1 }), 60);
  assert.equal(phone({ startAhead: 25 }), 60, 'his choice stays');
  phone({ startAhead: 25, viewReach: -1 });
  assert.equal(phone({ startAhead: 25, viewReach: -1 }), 25);
  console.log('View reach: a phone 25 or 40 m at first, a desktop 75 m');
}

// Two fingers spread symmetrically about a landmark 188 GUI units right of centre.
// Exercise touch() itself, including the two sequential finger updates.
const live = fs.readFileSync(path.join(__dirname, 'live.script'), 'utf8');
for (const tileFit of [0, 1]) {
  const { drift } = layout(
    832,
    1801,
    2,
    '',
    { tileFit },
    `
    local SIZE, clamp = 1024, function(x,lo,hi) return math.max(lo,math.min(hi,x)) end
    s.frame, s.zoom = {player=0}, 4
    s.touch_shown = function() return false end
    local self = {pointers={},fingers={}}
    ${live.slice(live.indexOf('local PINCH_STEP'), live.indexOf('local function pad_change'))}
    touch(self, {{id=1,x=650,y=512,pressed=true},{id=2,x=750,y=512,pressed=true}})
    touch(self, {{id=1,x=600,y=512},{id=2,x=800,y=512}})
    assert(s.zoom==8)
    out[#out+1]='"drift":'..((512+188/4-s.cx)*s.zoom-188)
  `
  );
  console.log('pinch drift in GUI units', tileFit, drift);
  if (tileFit) assert.ok(Math.abs(drift) < 0.001);
  else assert.ok(Math.abs(drift) > 100);
}
