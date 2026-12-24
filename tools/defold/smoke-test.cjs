// ?airGpu (S1 of the perf loop): the chimneys' smoke drawn by fx/smoke.vp from the battle time every frame, not
// drawn into the effects' 'x' layer every tick and sent. Checks: (1) fx/smoke.vp's puffs and embers, written out
// here in JS as the shader works them out, are the ones the Lab's own climate.js air draws (every chimney of
// metropolitan, every puff, at many battle times, with and without embers); (2) the bundle sends the chimneys
// once and no smoke in 'x' (?airGpu=0: as before), and the tick's text before and after; (2b) the rest of air keeps
// the Lab's order round the smoke ('x' before it, 'j' after); (3) fx.lua (Fengari) makes the smoke's mesh from that
// list, again when it changes and empty for a new battle, and sets its time and whether it shows, as air does.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createCanvas } = require('@napi-rs/canvas');
const { createBattle } = require('../../braid/world.js');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

// (1) fx/smoke.vp in JS (its numbers are read from the shader, so a change there is a change here).
const vp = read('fx/smoke.vp');
for (const term of [
  'k = fract(t * 0.15 + smoke.z / 14.0)',
  'vec2(smoke.x + k * 5.0 + 0.42 * sin(t + smoke.z), smoke.y + k * 5.0)',
  'm = c + corner * (1.0 + k * 2.4);',
  'var_alpha = 0.53 * (1.0 - k);',
  'm = c + vec2(corner.x * 0.055, -corner.y * 0.09);',
  'var_alpha = 1.0 - k;'
])
  assert.ok(vp.includes(term), 'fx/smoke.vp: ' + term);
const fp = read('fx/smoke.fp');
assert.ok(fp.includes('vec4(0.086275, 0.105882, 0.098039, 0.666667), vec4(0.152941, 0.156863, 0.125490, 0.0)'));
assert.ok(fp.includes('vec4(1.0, 0.674510, 0.266667, 1.0)'));
function gpuPuff(x, z, i, t) {
  const k = (t * 0.15 + i / 14) % 1;
  const c = [x + k * 5 + 0.42 * Math.sin(t + i), z + k * 5];
  return { c, r: 1 + k * 2.4, a: 0.53 * (1 - k), ember: { x0: c[0], x1: c[0] + 0.055, z0: c[1] - 0.09, z1: c[1], a: 1 - k } };
}
// The Lab's climate.js, its air drawn on a canvas that records what it fills (metres back from fx.js's xy).
function lab(query) {
  const env = vm.createContext({ URLSearchParams, location: { search: '?terrainArt=normandy&' + query },
    document: { createElement: () => createCanvas(1, 1) },
    Image: function () { return createCanvas(1, 1); } });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../../braid/climate.js'), 'utf8'), env);
  return env.BraidClimate;
}
const S = 10; // view units a metre (fx.js scale)
const xy = (x, z) => [x * S, -z * S];
function recorded(climate, map, t) {
  const fills = [];
  let alpha = 1, fill = null, grad = null;
  const g = {
    save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {},
    set globalAlpha(v) { alpha = v; }, get globalAlpha() { return alpha; },
    set fillStyle(v) { fill = v; }, set strokeStyle(v) {}, set lineWidth(v) {},
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient(x0, y0, r0, x1, y1, r1) {
      grad = { x: x1 / S, z: -y1 / S, r: r1 / S, stops: [] };
      return (grad.g = { addColorStop: (o, c) => grad.stops.push([o, c]) });
    },
    fillRect(x, y, w, h) {
      const smoke = fill && grad && fill === grad.g && grad.stops[0] && grad.stops[0][1] === '#161b19aa';
      if (smoke) fills.push({ kind: 'cloud', x: grad.x, z: grad.z, r: grad.r, a: alpha, rect: [x / S, -y / S, w / S, h / S] });
      else if (fill === '#ffac44') fills.push({ kind: 'ember', x0: x / S, x1: (x + w) / S, z1: -y / S, z0: -(y + h) / S, a: alpha });
    }
  };
  climate.air(g, xy, { x0: -20, z1: 520, w: 540 * S, h: 540 * S, ppm: S }, map, t);
  return fills;
}
const battle = createBattle({ scenario: 'metropolitan', seed: 7, destruction: true });
const T = battle.terrain;
const chimneysOf = (wet, winter) =>
  T.scenery.smoke.map(([x, z]) => [x, z, !wet && !winter && x !== 192 && x > 100 && x !== 297 ? 1 : 0]);
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} vs ${b}`);
let puffs = 0;
for (const [query, wet, winter] of [['', false, false], ['weather=rain', true, false], ['season=winter', false, true]]) {
  const climate = lab(query);
  for (const t of [0, 0.05, 1.7, 13.3, 59.99, 61, 250.4, 1234.5]) {
    const fills = recorded(climate, T, t);
    let at = 0;
    for (const [x, z, ember] of chimneysOf(wet, winter))
      for (let i = 0; i < 14; i++) {
        const p = gpuPuff(x, z, i, t),
          f = fills[at++];
        assert.equal(f && f.kind, 'cloud', `${query} t ${t}: chimney ${x},${z} puff ${i}`);
        near(f.x, p.c[0], 'centre x');
        near(f.z, p.c[1], 'centre z');
        near(f.r, p.r, 'radius');
        near(f.a, p.a, 'alpha');
        // Its square: 2 r wide, centred on it.
        near(f.rect[0], p.c[0] - p.r, 'square x');
        near(f.rect[2], 2 * p.r, 'square side');
        if (ember) {
          const e = fills[at++];
          assert.equal(e && e.kind, 'ember', `${query} t ${t}: chimney ${x},${z} ember ${i}`);
          for (const q of ['x0', 'x1', 'z0', 'z1', 'a']) near(e[q], p.ember[q], 'ember ' + q);
        }
        puffs++;
      }
    assert.equal(at, fills.length, 'nothing else of the smoke drawn');
  }
}
console.log(`smoke: fx/smoke.vp's puffs and embers are climate.js air's: ${puffs} puffs (rain and winter: no embers)`);

// (2) The bundle: the chimneys once, no smoke in 'x'; ?airGpu=0 as before.
const { bundle, roleBooks } = require('./live.cjs');
const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlases[book].factions[side].clips)) sheets.push({ book, file: c.file, clip: c });
}
function ticks(scenario, man, airGpu, n) {
  const opts = { ...require('./export.cjs').labOptions(), scenario, seed: 7, destruction: true, trueFlight: true };
  const tick = vm.runInNewContext(bundle(opts, { sheets, atlases }))('{}');
  const S = (1024 * 0.8) / 75;
  let cam = null;
  const out = [];
  for (let i = 0; i < n; i++) {
    const view = { cx: cam ? cam[0] : 250, cz: cam ? cam[1] : 250, s: S, rot: cam ? cam[2] : 0, ax: 512, ay: 204.8,
      x0: -307.2, y0: 0, x1: 1331.2, y1: 1024, reach: 106, pack: true, keepTraces: 2, keepCrowns: true, keepWoods: 2,
      keepSame: true, turnBeam: true, airGpu: airGpu || undefined };
    const pl = { now: i * 100, next: i === 0, id: i === 0 ? man : undefined, mz: i > 3 ? 1 : 0 };
    const raw = tick(JSON.stringify({ pl, views: 6, fogReuse: true, fog: 111, fogEach: true, view }));
    const f = JSON.parse(raw);
    const last = f.views && f.views[f.views.length - 1];
    if (last && last.c) cam = last.c;
    out.push({ f, kb: raw.length / 1024, first: i === 0 });
  }
  return out;
}
const dark = x => {
  let n = 0;
  for (const r of x || []) if (r[0] === 4) for (let i = 1; i + 5 <= r.length; i += 6) if (r[i + 2] < 0.2 && r[i + 3] < 0.2 && r[i + 4] < 0.2) n++;
  return n;
};
for (const [scenario, man] of [['metropolitan', 'us-s4-m1'], ['meeting', 'us-s0-m1']]) {
  const before = ticks(scenario, man, false, 10),
    after = ticks(scenario, man, true, 10);
  // (the first tick's text left out of the averages: the chimneys, the woods and the crowns all go then)
  const kb = (list, k) => {
    const rest = list.filter(t => !t.first);
    return rest.reduce((a, t) => a + (k ? k.split('+').reduce((b, q) => b + JSON.stringify(t.f.fx[q] || []).length / 1024, 0) : t.kb), 0) / rest.length;
  };
  const sent = after.filter(t => t.f.fx.zc);
  assert.ok(before.every(t => !t.f.fx.zc), '?airGpu=0 sends no chimneys');
  assert.equal(sent.length, 1, `${scenario}: the chimneys go once`);
  const zc = sent[0].f.fx.zc;
  assert.ok(after.every(t => dark(t.f.fx.x) === 0), `${scenario}: no smoke left in 'x'`);
  if (scenario === 'metropolitan') {
    assert.equal(zc.length, 32);
    assert.ok(before.some(t => dark(t.f.fx.x) > 0), 'metropolitan: smoke in x before');
  }
  // fx.lua's making of those effects a tick, in Fengari (fx-host.cjs; ranks the work, not the browser's ms). SMOKE_LUA=1
  // (a minute: the first tick's woods and crowns are made in Fengari too); off, npm test leaves it out.
  const { game } = require('./fx-host.cjs');
  const lua = list => {
    if (process.env.SMOKE_LUA !== '1') return NaN;
    const run = game({}, []);
    run(list[1].f.fx, list[1].f.time, (1024 * 0.8) / 75 / (1024 / 500), 1024 / 500);
    const t = Date.now();
    for (const x of list.slice(2)) run(x.f.fx, x.f.time, (1024 * 0.8) / 75 / (1024 / 500), 1024 / 500);
    return (Date.now() - t) / (list.length - 2);
  };
  console.log(
    `${scenario} (${man}): ${zc.length} chimneys sent once; air ('x' and 'j') ${kb(before, 'x+j').toFixed(1)} -> ${kb(after, 'x+j').toFixed(1)} KB a tick, ` +
      `the tick ${kb(before).toFixed(1)} -> ${kb(after).toFixed(1)} KB` +
      (process.env.SMOKE_LUA === '1' ? `; fx.lua ${lua(before).toFixed(1)} -> ${lua(after).toFixed(1)} ms a tick in Fengari` : '')
  );
}

// (2b) The Lab's order round the smoke (Sol's review of #1104): air draws dust and the fountain, then the chimneys'
// smoke, then the hedges' sun rays, glints and pollen. With ?airGpu the game draws 'x' (air's part before the smoke,
// after the birds), the smoke (fxz) and 'j' (its part after) in that order; so 'x' then 'j' must be ?airGpu=0's 'x'
// with only the smoke and its embers left out, in the same order. At sunset (the rays and glints), clear (pollen),
// the view over the whole map (every hedge and chimney); and on a map with no scenery, where air draws nothing at all.
{
  const order = require('./project.cjs').FX_MESHES || null;
  const src = read('project.cjs');
  const zOf = id => +new RegExp(`\\['${id}', '[a-z]+', ([0-9.]+)\\]`).exec(src)[1];
  assert.ok(zOf('fxx') < zOf('fxz') && zOf('fxz') < zOf('fxj'), "the sky pass draws 'x', then the smoke, then 'j'");
  void order;
  const run = (airGpu, scenario, light) => {
    const opts = { ...require('./export.cjs').labOptions(), scenario, seed: 7, destruction: true, trueFlight: true,
      scenery: { light } };
    const tick = vm.runInNewContext(bundle(opts, { sheets, atlases }))('{}');
    const out = [];
    for (let i = 0; i < 5; i++) {
      const view = { cx: 250, cz: 250, s: 10.92, rot: 0, ax: 512, ay: 204.8, x0: -307.2, y0: 0, x1: 1331.2, y1: 1024, reach: 300,
        pack: true, keepTraces: 2, keepCrowns: true, keepWoods: 2, keepSame: false, turnBeam: true, airGpu: airGpu || undefined };
      out.push(JSON.parse(tick(JSON.stringify({ pl: { now: i * 100 }, views: 2, view }))).fx);
    }
    return out;
  };
  // A layer as its drawing steps in order: each packed or textured triangle, each curve or sheet record whole.
  const steps = list => {
    const out = [];
    for (const r of list || []) {
      const per = r[0] === 4 ? 6 : r[0] === 0 ? 8 : 0;
      if (!per) out.push(JSON.stringify(r));
      else for (let i = 1; i + 3 * per <= r.length; i += 3 * per) out.push(JSON.stringify([r[0], ...r.slice(i, i + 3 * per)]));
    }
    return out;
  };
  const smokeOrEmber = step => {
    const t = JSON.parse(step);
    if (t[0] !== 4) return false;
    for (let v = 1; v < t.length; v += 6) {
      const [R, G, B] = [t[v + 2], t[v + 3], t[v + 4]];
      const ember = Math.abs(R - 1) < 0.002 && Math.abs(G - 0.675) < 0.002 && Math.abs(B - 0.267) < 0.002;
      const k = (R - 0.086) / (0.153 - 0.086);
      const cloud = k > -0.02 && k < 1.02 && Math.abs(G - (0.106 + k * 0.051)) < 0.003 && Math.abs(B - (0.098 + k * 0.027)) < 0.003;
      if (!ember && !cloud) return false;
    }
    return true;
  };
  // Metropolitan (scenery, chimneys, tall hedges) at sunset; the countryside (no scenery: air draws nothing, though
  // it has 31 tall hedges) at sunset and noon, where 'x' then 'j' must be ?airGpu=0's 'x' exactly.
  for (const [scenario, light] of [['metropolitan', 'sunset'], ['countryside', 'sunset'], ['countryside', 'noon']]) {
    const old = run(false, scenario, light),
      now = run(true, scenario, light);
    let kept = 0,
      left = 0,
      after = 0;
    old.forEach((fx, i) => {
      const a = steps(fx.x),
        b = steps(now[i].x).concat(steps(now[i].j));
      after += steps(now[i].j).length;
      let at = 0;
      for (const step of a) {
        if (at < b.length && step === b[at]) {
          at++;
          kept++;
        } else {
          assert.ok(smokeOrEmber(step), `${scenario} tick ${i}: ?airGpu=0's 'x' has a step 'x' then 'j' do not, and it is not smoke`);
          left++;
        }
      }
      assert.equal(at, b.length, `${scenario} ${light} tick ${i}: 'x' then 'j' have steps ?airGpu=0's 'x' does not`);
      assert.ok(!(fx.j && fx.j.length), "?airGpu=0 draws nothing in 'j'");
    });
    if (scenario === 'metropolitan') assert.ok(after > 0 && left > 0, 'the check saw hedges after the smoke and smoke to leave out');
    else assert.ok(left === 0 && after === 0, `${scenario} ${light}: no scenery, so no smoke and nothing of air in 'j'`);
    console.log(`smoke: the Lab's order on ${scenario} at ${light}: ${kept} steps the same and in order ('j': ${after}), ${left} of smoke and embers left to the GPU`);
  }
}

// (3) fx.lua: the smoke's mesh from the list, and its time and showing each frame.
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const { HOST } = require('./fx-host.cjs');
const L = lauxlib.luaL_newstate();
lualib.luaL_openlibs(L);
const run = text => {
  if (lauxlib.luaL_dostring(L, to_luastring(text))) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
  return lua.lua_gettop(L) ? to_jsstring(lua.lua_tostring(L, -1)) : '';
};
run('FLAGS = {}\n' + HOST);
run(`FXL = (function() ${read('fx.lua')} end)()`);
const got = run(`
local s = require "state"
local urls = {}
for _, k in ipairs({"v","u","n","g","e","b","f","p","s","m","w","a","t","d","x","z","j","k","y","l","q"}) do urls[k] = k end
FXL.init(urls, "atlas", "sun")
assert(SET["ztexture0"] == nil, "the smoke draws no texture")
s.ppm, s.zoom, s.frame = 1024 / 500, 5, {time = 0}
s.climate = {detail = "full", still = false}
FXL.reset()
FXL.tick(nil)
local empty = SHOWN.z.n
FXL.tick({zc = {{100.5, 200, 1}, {192, 40, 0}}})
local b = SHOWN.z
local n, sm, co = b.n, b.streams.smoke, b.streams.corner
FXL.frame(12.5, 0)
local on = SET["zu_smoke"]
s.zoom = .9 -- 1.8 units a metre: past the Lab's air
FXL.frame(12.5, 0)
local off = SET["zu_smoke"]
s.zoom, s.climate.still = 5, true
FXL.frame(12.5, 0)
local still = SET["zu_smoke"]
-- A chimney's building falls: the list comes again without it; then none are left.
FXL.tick({zc = {{100.5, 200, 1}}})
local fewer = SHOWN.z.n
FXL.tick({zc = {}})
local none = SHOWN.z.n
s.climate.still = false
FXL.frame(12.5, 0)
local noneOn = SET["zu_smoke"].z
-- Lit again, then a new battle (live.script started: fx reset, tick(nil)): empty, and off.
FXL.tick({zc = {{100.5, 200, 1}, {192, 40, 0}}})
FXL.reset()
FXL.tick(nil)
local after = SHOWN.z.n
FXL.frame(12.5, 0)
local afterOn = SET["zu_smoke"].z
return table.concat({empty, n, sm[1], sm[2], sm[3], sm[4], co[1], co[2], sm[6 * 4 + 4], sm[12 * 4 + 3],
    on.x, on.y, on.z, off.z, still.x, still.z, fewer, none, noneOn, after, afterOn}, " ")
`).split(' ').map(Number);
const [empty, n, sx, sz, si, part, cx, cy, ember, nextPuff, onT, onU, onZ, offZ, stillT, stillZ, fewer, none, noneOn, afterReset, afterOn] = got;
assert.equal(empty, 3, 'no chimneys: one triangle with no area');
assert.equal(n, 14 * 12 + 14 * 6, 'a lit chimney 14 puffs and embers, an unlit one 14 puffs');
assert.deepEqual([sx, sz, si, part, cx, cy], [100.5, 200, 0, 0, -1, -1]);
assert.equal(ember, 1, 'the ember follows its puff');
assert.equal(nextPuff, 1, 'then the next puff');
assert.deepEqual([onT, onU, onZ, offZ, stillT, stillZ], [12.5, 1024 / 500, 1, 0, 0, 1]);
assert.deepEqual([fewer, none, noneOn], [14 * 12, 3, 0], 'a fallen chimney leaves the mesh; none left: empty and off');
assert.deepEqual([afterReset, afterOn], [3, 0], 'a new battle: empty and off until its chimneys come');
console.log('smoke-test: ok');
