// ?dustGpu (the GPU dust slice of the perf loop, #905; Sol's criteria 8040186737): climate.js air's desert dust drawn
// by fx/dust.vp from the battle time every frame, not sent in the effects' 'x' layer every tick. Checked here:
// (1) the wiring and the draw order (the birds in 'x', then the dust, then the smoke and the hedges' 'j');
// (2) the bundle on the desert, played and in the map view: with ?dustGpu every field of every tick but 'x' and the
//     dust's cells (fx.dd) is ?dustGpu=0's, 'x' is ?dustGpu=0's without the dust, and the dust ?dustGpu=0 sends is,
//     puff by puff and in its order, what fx/dust.vp draws from the cells at the tick's battle time (centres and
//     corners within 0.01 m, alpha within 0.001);
// (3) when air draws dust at all (the climates, reduced motion, the 2 and 5 view-units-a-metre cut-offs), as fx.dd;
// (4) fx.lua in Fengari: the mesh of the cells, grown only for a cell it does not hold, emptied for a new battle,
//     and each frame's uniforms.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const { bundle, roleBooks } = require('./live.cjs');
const { HOST } = require('./fx-host.cjs');

const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

// (1) The wiring.
const live = read('live.script');
assert.match(live, /DUST_GPU = s\.flag\("dustGpu", true\)/);
assert.match(live, /dustGpu = DUST_GPU or nil/);
assert.match(live, /"x", "i", "z", "j"/, 'live.script: the dust mesh fxi');
const project = read('project.cjs');
const z = id => Number(project.match(new RegExp(`\\['${id}', '\\w+', ([\\d.]+)\\]`))[1]);
assert.ok(
  z('fxx') < z('fxi') && z('fxi') < z('fxz') && z('fxz') < z('fxj'),
  'fxi: after the birds, under the smoke'
);
assert.match(project, /\['fxi', 'fxdust', /);
assert.match(project, /name: "u_cells" type: CONSTANT_TYPE_USER/);
const vp = read('fx/dust.vp'),
  fp = read('fx/dust.fp');
for (const k of [
  'fract(dust.z + u_dust.x)',
  'dust.x * 32.0 + 24.0 * u',
  'dust.y * 16.0 + dust.w * 16.0 + 1.6 * u',
  'corner * 5.6568',
  '0.26 * sin(3.14159265 * u)'
])
  assert.ok(vp.includes(k), 'fx/dust.vp: ' + k);
assert.ok(fp.includes('clamp(1.0 - max(abs(var_at.x), abs(var_at.y)), 0.0, 1.0)'), 'fx/dust.fp: the fan');
assert.ok(
  fp.includes('vec3(1.0, 0.875, 0.678) * a, a'),
  "fx/dust.fp: '#ffdfad' as fx.js gave it, premultiplied"
);
const fxLua = read('fx.lua');
assert.match(fxLua, /if fx\.dd ~= nil and meshes\.i then dust_take\(fx\.dd\) end/);

// climate.js random, and fx/dust.vp's puff (float32 as the GPU works it; t0 = fx.lua's (0.135 t) mod 1).
const random = i => {
  const n = Math.sin(i * 78.233 + 4.35) * 43758.5453;
  return n - Math.floor(n);
};
const f32 = Math.fround;
function gpuPuff(i, j, t) {
  const k = i * 931 + j,
    t0 = f32((t * 0.135) % 1);
  let u = f32(f32(random(k)) + t0);
  u = f32(u - Math.floor(u));
  return {
    x: f32(i * 32 + f32(24 * u)),
    z: f32(f32(j * 16 + f32(f32(random(k + 15)) * 16)) + f32(1.6 * u)),
    a: f32(0.26 * Math.sin(3.14159265 * u))
  };
}

// (2) The bundle.
const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlases[book].factions[side].clips))
      sheets.push({ book, file: c.file, clip: c });
}
const DUST = "map.scenery.region === 'desert' && !reduced";
// noDust: air with no dust (its condition false), the reference for what 'x' is without it. reduced: as a browser
// that asks for reduced motion (climate.js reads matchMedia once, as it is made).
function battle(scenario, { scenery, noDust, reduced } = {}) {
  const opts = {
    ...(scenery ? { scenery } : {}),
    ...require('./export.cjs').labOptions(),
    scenario,
    seed: 7,
    squads: 3,
    enemySquads: 3,
    perSquad: 8,
    destruction: true,
    trueFlight: true
  };
  let code = bundle(opts, { sheets, atlases });
  assert.equal(code.split(DUST).length, 2, 'climate.js air: the dust condition, once');
  if (noDust) code = code.split(DUST).join('false && ' + DUST);
  if (reduced) globalThis.matchMedia = q => ({ matches: /reduce/.test(q) });
  try {
    return vm.runInThisContext(code)('{}');
  } finally {
    delete globalThis.matchMedia;
  }
}
// live.script's fx_view (a 1440 x 900 window in the player view, 75 m ahead), and the map view of that window.
const VIEW = {
  cx: 250,
  cz: 250,
  s: 6,
  rot: 0,
  ax: 512,
  ay: 307,
  x0: -307,
  y0: 0,
  x1: 1331,
  y1: 1024,
  reach: 110,
  pack: true,
  keepTraces: 2,
  keepCrowns: true,
  keepWoods: 2,
  keepSame: true,
  turnBeam: true,
  grenadeArt: true,
  gore: true,
  airGpu: true,
  dustGpu: true
};
const mapView = zoom => {
  const px = (1024 / 500) * zoom;
  return { ...VIEW, s: px, ax: 819.2, ay: 512, x0: 0, x1: 1638.4, reach: Math.hypot(819.2, 512) / px };
};
// view: one for every tick, or each tick's (i => view).
function run(tick, view, n, played) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const pl = played
      ? {
          now: i * 100,
          ...(i === 0 ? { next: true, id: 'us-s0-m1' } : {}),
          mz: i > 3 && i % 12 < 8 ? 1 : 0,
          turn: i % 5 === 0 ? 0.3 : 0,
          firing: i % 9 < 2
        }
      : { now: i * 100 };
    const v = typeof view === 'function' ? view(i) : view;
    const q = {
      pl,
      views: 6,
      fogReuse: true,
      fog: played ? 110 : 0,
      fogEach: true,
      fogGpu: true,
      packet: 2,
      view: v
    };
    out.push(JSON.parse(tick(JSON.stringify(q))));
  }
  return out;
}
// A layer's vertices in order: kind 4 [x, z, r, g, b, a]; any other record whole.
function vertices(list) {
  const out = [];
  for (const rec of list || []) {
    if (rec[0] === 4) for (let i = 1; i < rec.length; i += 6) out.push(rec.slice(i, i + 6));
    else out.push(rec);
  }
  return out;
}
// The packet but the dust's own fields: fx.x, fx.dd, and 'x' marked as last tick's (fx.sm.x).
function rest(f) {
  const fx = { ...f.fx };
  delete fx.x;
  delete fx.dd;
  if (fx.sm) {
    fx.sm = { ...fx.sm };
    delete fx.sm.x;
    if (!Object.keys(fx.sm).length) delete fx.sm;
  }
  return JSON.stringify({ ...f, fx });
}
const near = (a, b, d) => Math.abs(a - b) <= d;

// The dust ?dustGpu=0 sends against fx/dust.vp's puffs from the cells: [puffs checked, worst metres, worst alpha].
function checkDust(name, old, without, cells) {
  const a = vertices(old.fx.x),
    b = vertices(without.fx.x);
  assert.deepEqual(a.slice(0, b.length), b, `${name}: 'x' before the dust is 'x' without it`);
  const dust = a.slice(b.length);
  const want = [];
  if (cells)
    for (let i = cells[0]; i <= cells[1]; i++) for (let j = cells[2]; j <= cells[3]; j++) want.push([i, j]);
  assert.equal(
    dust.length,
    want.length * 36,
    `${name}: 36 corners a puff, a puff a cell (${want.length} cells)`
  );
  let dm = 0,
    da = 0;
  want.forEach(([i, j], k) => {
    const p = gpuPuff(i, j, old.time),
      corners = dust.slice(k * 36, k * 36 + 36);
    for (let e = 0; e < 4; e++) {
      const [c, a1, b1] = corners.slice(e * 9, e * 9 + 3);
      assert.ok(
        c.length === 6 && c[2] === 1 && c[3] === 0.875 && c[4] === 0.678,
        `${name}: '#ffdfad' (${c})`
      );
      dm = Math.max(dm, Math.abs(c[0] - p.x), Math.abs(c[1] - p.z));
      da = Math.max(da, Math.abs(c[5] - p.a));
      for (const q of [a1, b1]) {
        dm = Math.max(dm, Math.abs(Math.abs(q[0] - p.x) - 5.6568), Math.abs(Math.abs(q[1] - p.z) - 5.6568));
        assert.equal(q[5], 0, `${name}: clear at the fan's square`);
      }
      for (const q of corners.slice(e * 9 + 3, e * 9 + 9)) assert.equal(q[5], 0, `${name}: clear past it`);
    }
  });
  assert.ok(dm <= 0.01, `${name}: the puffs' centres and corners within 0.01 m (worst ${dm})`);
  assert.ok(da <= 0.001, `${name}: their alpha within 0.001 (worst ${da})`);
  return [want.length, dm, da];
}

let checked = 0,
  worstM = 0,
  worstA = 0;
for (const [name, view, n, played] of [
  // (his view moving over the map, as he walks: the cells change)
  ['desert, played', i => ({ ...VIEW, cx: 250 + 4 * i, cz: 250 - 3 * i }), 24, true],
  ['desert, map view zoom 1', mapView(1), 3, false],
  ['desert, map view zoom 4', mapView(4), 3, false]
]) {
  const at = typeof view === 'function' ? view : () => view;
  const fresh = (dustGpu, keepSame, noDust) =>
    run(
      battle('desert', { noDust }),
      i => ({ ...at(i), dustGpu: dustGpu || undefined, keepSame: keepSame || undefined }),
      n,
      played
    );
  const on = fresh(true, true),
    off = fresh(false, true);
  // The packet the game takes: all but the dust is ?dustGpu=0's.
  on.forEach((f, i) => assert.equal(rest(f), rest(off[i]), `${name} tick ${i}: the packet but the dust`));
  assert.ok(
    off.every(f => f.fx.dd === undefined),
    `${name}: ?dustGpu=0 sends no cells`
  );
  // 'x' each tick (keepSame off, so every tick has it): with ?dustGpu it is 'x' without the dust.
  const onX = fresh(true, false),
    offX = fresh(false, false),
    without = fresh(false, false, true);
  let cells = null;
  onX.forEach((f, i) => {
    if (f.fx.dd !== undefined) cells = f.fx.dd || null;
    assert.deepEqual(f.fx.x || [], without[i].fx.x || [], `${name} tick ${i}: 'x' without the dust`);
    if (i === 0) return; // the map's setup
    const [c, m, a] = checkDust(`${name} tick ${i}`, offX[i], without[i], cells);
    checked += c;
    worstM = Math.max(worstM, m);
    worstA = Math.max(worstA, a);
  });
  const kb = list =>
    list.slice(1).reduce((s, f) => s + JSON.stringify(f).length, 0) / (list.length - 1) / 1024;
  const sends = on.filter(f => f.fx.dd !== undefined).length;
  console.log(
    `dust: ${name}, ${n} ticks: the tick ${kb(off).toFixed(1)} -> ${kb(on).toFixed(1)} KB; the cells sent ${sends} times; ` +
      `${cells ? (cells[1] - cells[0] + 1) * (cells[3] - cells[2] + 1) : 0} puffs at the last`
  );
}
console.log(
  `dust: ${checked} puffs of ?dustGpu=0's packets are fx/dust.vp's from the cells: centres and corners within ` +
    `${worstM.toFixed(4)} m, alpha within ${worstA.toFixed(4)}`
);

// Other maps: nothing changes (metropolitan's air has its fountain and chimneys; meeting has no scenery).
for (const scenario of ['metropolitan', 'meeting']) {
  const on = run(battle(scenario), VIEW, 6, true),
    off = run(battle(scenario), { ...VIEW, dustGpu: undefined }, 6, true);
  on.forEach((f, i) =>
    assert.equal(JSON.stringify(f), JSON.stringify(off[i]), `${scenario} tick ${i}: unchanged`)
  );
}
console.log('dust: metropolitan and meeting send what they sent');

// (3) When air draws dust: as fx.dd says, cell for cell (3 ticks a case, played).
const cases = [
  ['clear (default)', {}, VIEW, true],
  ['mist', { scenery: { weather: 'mist' } }, VIEW, true],
  ['autumn', { scenery: { season: 'autumn' } }, VIEW, true],
  ['rain', { scenery: { weather: 'rain' } }, VIEW, false],
  ['storm', { scenery: { weather: 'storm' } }, VIEW, false],
  ['snow', { scenery: { weather: 'snow' } }, VIEW, false],
  ['winter', { scenery: { season: 'winter' } }, VIEW, false],
  ['reduced motion', { reduced: true }, VIEW, false],
  ['1.99 view units a metre', {}, { ...VIEW, s: 1.99 }, false],
  ['2 view units a metre', {}, { ...VIEW, s: 2 }, true],
  ["4.99 at the phone's detail", { scenery: { detail: 'mobile' } }, { ...VIEW, s: 4.99 }, false],
  ["5 at the phone's detail", { scenery: { detail: 'mobile' } }, { ...VIEW, s: 5 }, true]
];
for (const [name, opts, view, drawn] of cases) {
  const kept = { ...view, keepSame: undefined };
  const on = run(battle('desert', opts), kept, 3, true),
    off = run(battle('desert', { ...opts }), { ...kept, dustGpu: undefined }, 3, true),
    without = run(battle('desert', { ...opts, noDust: true }), { ...kept, dustGpu: undefined }, 3, true);
  const dd = on[0].fx.dd;
  assert.ok(drawn ? Array.isArray(dd) : dd === 0, `${name}: fx.dd ${JSON.stringify(dd)}`);
  for (let i = 1; i < 3; i++) {
    checkDust(`${name} tick ${i}`, off[i], without[i], drawn ? dd : null);
    assert.equal(on[i].fx.dd, undefined, `${name} tick ${i}: the same cells are not sent again`);
  }
}
console.log(
  `dust: air's dust where fx.dd says, in ${cases.length} cases (climates, reduced motion, the cut-offs)`
);

// (4) fx.lua in Fengari (fx-host.cjs's stand-in for the engine): the mesh, its growth and reset, the uniforms.
{
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const lua_run = text => {
    if (lauxlib.luaL_dostring(L, to_luastring(text))) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
    const r = lua.lua_gettop(L) ? to_jsstring(lua.lua_tostring(L, -1)) : '';
    lua.lua_settop(L, 0);
    return r;
  };
  lua_run(`FLAGS = {keptMs = "0"}\n${HOST}`);
  lua_run(`FXL = (function() ${read('fx.lua')} end)()
local s = require "state"
URLS = {}
for _, k in ipairs({"v","u","n","g","e","b","f","p","s","m","w","a","t","d","x","i","z","j","k","y","l","q"}) do URLS[k] = k end
FXL.init(URLS, "atlas", "sun")
s.ppm, s.zoom, s.size, s.climate = 1024 / 500, 3, 500, {detail = "full"}
FXL.reset()
FXL.tick(nil)
function MESH()
    local b = SHOWN.i
    local d = b.streams.dust
    return b.n .. " " .. d[1] .. " " .. d[2] .. " " .. string.format("%.17g %.17g", d[3], d[4]) .. " " .. d[(b.n - 1) * 4 + 1] .. " " .. d[(b.n - 1) * 4 + 2]
end
function FRAME(now, zoom)
    s.zoom = zoom
    FXL.frame(now, 0)
    local d, c = SET["iu_dust"], SET["iu_cells"]
    return string.format("%.17g %.17g %g %g", d.x, d.y, d.z, d.w) .. (c and string.format(" %g %g %g %g", c.x, c.y, c.z, c.w) or "")
end`);
  const mesh = () => lua_run('return MESH()').split(' ');
  const uploads = () => Number(lua_run('return UPLOADS'));
  assert.equal(mesh()[0], '3', 'a new battle: no puffs');
  // The played view's cells: the map and 192 m round it at first.
  lua_run('FXL.tick({dd = {2, 10, 6, 22}})');
  const first = mesh();
  const I = [Math.floor(-217 / 32), Math.ceil(692 / 32)],
    J = [Math.floor(-192 / 16) - 1, Math.floor(692 / 16)];
  assert.equal(Number(first[0]), (I[1] - I[0] + 1) * (J[1] - J[0] + 1) * 6, 'the map and 192 m round it');
  assert.deepEqual(first.slice(1, 3).map(Number), [I[0], J[0]], 'from its first cell');
  assert.deepEqual(first.slice(3, 5).map(Number), [
    random(I[0] * 931 + J[0]),
    random(I[0] * 931 + J[0] + 15)
  ]);
  assert.deepEqual(first.slice(5).map(Number), [I[1], J[1]], 'to its last');
  const u0 = uploads();
  lua_run('FXL.tick({dd = {0, 8, 0, 20}})');
  assert.equal(uploads(), u0, 'cells it holds: no new mesh');
  // A map view past them: the mesh grows to hold them too.
  lua_run('FXL.tick({dd = {-8, 23, -15, 45}})');
  const grown = mesh();
  assert.deepEqual([grown[1], grown[5], grown[2], grown[6]].map(Number), [-8, 23, -15, 45]);
  assert.equal(Number(grown[0]), 32 * 61 * 6);
  // Each frame: (0.135 t) mod 1, U, drawn, and the tick's cells; none zoomed out past 2 view units a metre.
  const t = 123.45;
  let u = lua_run(`return FRAME(${t}, 3)`).split(' ').map(Number);
  assert.ok(near(u[0], (t * 0.135) % 1, 1e-12) && near(u[1], 1024 / 500, 1e-12), 'u_dust: t and U');
  assert.deepEqual(u.slice(2), [1, 0, -8, 23, -15, 45], 'drawn, the cells');
  assert.equal(lua_run(`return FRAME(${t}, 0.97)`).split(' ')[2], '0', 'under 2 view units a metre: none');
  lua_run('require("state").climate = {detail = "mobile"}');
  assert.equal(lua_run(`return FRAME(${t}, 2.4)`).split(' ')[2], '0', "under 5 at the phone's detail: none");
  assert.equal(lua_run(`return FRAME(${t}, 2.5)`).split(' ')[2], '1', "5 at the phone's detail: drawn");
  lua_run('require("state").climate = {detail = "full"}');
  // None: hidden, the mesh kept; a new battle: the mesh emptied.
  // ?dustLag=1 (diagnostics only): a tick behind, where the glided 'x' layer's dust was.
  lua_run('FLAGS.dustLag = "1"; FXL.init(URLS, "atlas", "sun")');
  u = lua_run(`return FRAME(${t}, 3)`).split(' ').map(Number);
  assert.ok(near(u[0], ((t - 0.1) * 0.135) % 1, 1e-12), '?dustLag=1: a tick behind');
  lua_run('FLAGS.dustLag = nil; FXL.init(URLS, "atlas", "sun")');
  u = lua_run(`return FRAME(${t}, 3)`).split(' ').map(Number);
  assert.ok(near(u[0], (t * 0.135) % 1, 1e-12), 'off again: the battle time drawn');
  lua_run('FXL.tick({dd = 0})');
  assert.equal(lua_run(`return FRAME(${t}, 3)`).split(' ')[2], '0', 'fx.dd 0: none drawn');
  lua_run('FXL.tick(nil)');
  assert.equal(mesh()[0], '3', 'a new battle: the mesh emptied');
  assert.equal(lua_run(`return FRAME(${t}, 3)`).split(' ')[2], '0', 'a new battle: none drawn');
  console.log(
    'dust: fx.lua makes the mesh of the cells, grows it only for cells it lacks, empties it for a new battle'
  );
}
console.log('dust-test: ok');
