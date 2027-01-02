// M3: feed actual M2 placements and real Builder tile memberships to the Defold policy.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { lua, lauxlib, lualib, to_luastring: bytes, to_jsstring: text } = require('fengari');
const { project } = require('../../braid/scenery/manifest.cjs');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const L = lauxlib.luaL_newstate();
lualib.luaL_openlibs(L);
function run(code) {
  if (lauxlib.luaL_dostring(L, bytes(code))) throw Error(text(lua.lua_tostring(L, -1)));
  const out = lua.lua_gettop(L) ? text(lua.lua_tostring(L, -1)) : '';
  lua.lua_settop(L, 0);
  return out;
}
function table(value) {
  if (value == null) return 'nil';
  if (typeof value !== 'object') return JSON.stringify(value);
  const rows = Array.isArray(value)
    ? value.map(table)
    : Object.entries(value).map(([k, v]) => '[' + table(k) + ']=' + table(v));
  return '{' + rows.join(',') + '}';
}
const planner = vm.runInNewContext(read('mission/terrain-plan.js') + '\nmissionTerrainPlan');
const items = [
  ['water', 'river'],
  ['grass', 'field/wheat'],
  ['cross', 'bridge/stone'],
  ['rail', 'fence'],
  ['ash', 'tree/ash'],
  ['oak', 'tree/oak'],
  ['van', 'truck/allies'],
  ['home', 'house/clay'],
  ['lane', 'road'],
  ['bed', 'trench'],
  ['flowers', 'flowers']
];
const records = items.map(([instance, key]) =>
  project({ instance, key, x: 200, z: 200, angle: 0.4, size: [18, 9] })
);
function tiles(zoom) {
  const objects = records.map(({ id, physical: p }) => ({
    type: id,
    instance: p.instance,
    x: p.x,
    z: p.z,
    w: p.size[0],
    h: p.size[1]
  }));
  return planner({ size: 400, seed: 7, objects }, 400 * zoom, 400 * zoom, { a: zoom, d: zoom })
    .tiles.map(t => t.objects.map(o => o.instance))
    .filter(t => t.length);
}
run('D=(function()\n' + read('scene_depth.lua') + '\nend)()');
run(`
  function trace(placements,tiles,view)
    local rows=D.resolve(placements,tiles,view,{"selection"})
    local out={}
    for _,r in ipairs(rows) do
      out[#out+1]=table.concat({r.instance,r.role,r.slot,r.pass,r.layer,r.z,r.alpha},"|")
    end
    return table.concat(out,";")
  end
`);
function trace(objects = records, groups = tiles(2.56), view = {}) {
  return run('return trace(' + [objects, groups, view].map(table).join(',') + ')')
    .split(';')
    .map(line => line.split('|'));
}
function check(rows) {
  const pos = (id, role) => {
    const i = rows.findIndex(r => r[0] === id && (!role || r[1] === role));
    assert(i >= 0, 'missing ' + id + ' ' + role);
    return i;
  };
  const before = (a, b) => assert(pos(...a) < pos(...b), a + ' must precede ' + b);
  before(['water'], ['cross', 'shadow']);
  before(['cross', 'shadow'], ['cross', 'deck']);
  before(['cross', 'deck'], ['cross', 'threshold']);
  before(['grass'], ['oak', 'crown']);
  before(['rail'], ['oak', 'crown']);
  before(['rail'], ['ash', 'crown']);
  before(['grass'], ['ash', 'crown']);
  before(['ash', 'crown'], ['oak', 'crown']);
  before(['van', 'shadow'], ['van', 'wheels']);
  before(['van', 'wheels'], ['van', 'body']);
  before(['van', 'body'], ['home', 'roof']);
  before(['oak', 'crown'], ['home', 'roof']);
  before(['home', 'roof'], ['selection']);
  for (const id of ['ash', 'oak', 'van', 'cross'])
    assert.equal(rows.filter(r => r[0] === id && r[1] === 'shadow').length, 1, 'shadow count');
  assert.equal(rows[pos('home', 'roof')][3], 'roof');
  assert.equal(+rows[pos('home', 'roof')][6], 1, 'roof opacity');
  assert.equal(rows[pos('selection')][3], 'gui');
  assert.deepEqual(
    rows.filter(r => r[0] === 'cross').map(r => +r[2]),
    Array.from({ length: 14 }, (_, i) => i)
  );
}
const baseline = trace();
check(baseline);
assert.equal(tiles(2.56).length, 4);
for (const zoom of [1.28, 2.56, 5.12]) {
  const groups = tiles(zoom);
  for (const seed of [0, 107, 4294967295]) {
    let state = seed;
    function shuffle(arr) {
      const a = [...arr];
      for (let i = a.length - 1; i > 0; i--) {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        const j = state % (i + 1);
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }
    const moved = shuffle(records).map(r => ({
      ...r,
      parts: shuffle(r.parts).map(p => ({ ...p, frame: 'repacked', phase: seed }))
    }));
    assert.deepEqual(trace(moved, groups.slice().reverse().map(shuffle)), baseline);
  }
}
const opacity = (state, inside) =>
  +trace(records, tiles(2.56), { home: { state, inside } }).find(r => r[0] === 'home')[6];
assert.equal(opacity(1, true), 0.14);
assert.equal(opacity(2, false), 0.52);
assert(Math.abs(opacity(2, true) - 0.0728) < 1e-9);
assert(!trace(records, tiles(2.56), { home: { state: 0 } }).some(r => r[0] === 'home' && r[1] === 'roof'));
assert(!trace(records, [['rail']]).some(r => r[0] === 'oak'));
assert.throws(() => trace(records, [['missing']]), /unknown/);
assert.throws(() => trace([...records, records[0]]), /duplicate/);
const duplicate = structuredClone(records);
duplicate[4].parts.push({ ...duplicate[4].parts[0], id: 'ash/shadow/2' });
assert.throws(() => trace(duplicate), /shadow/);
const reversed = baseline.map(r => [...r]);
reversed.unshift(
  reversed.splice(
    reversed.findIndex(r => r[1] === 'crown'),
    1
  )[0]
);
assert.throws(() => check(reversed), /precede/);
assert.throws(() => check([...baseline, baseline.find(r => r[1] === 'shadow')]), /shadow count/);
assert.throws(() => check(trace(records, tiles(2.56), { home: { state: 1, inside: true } })), /roof opacity/);
console.log(
  'M3:',
  baseline.length,
  'ordered parts, 9 permutations, 4-tile seam, roof states and negative controls passed'
);

// Assert the exported pass sequence independently of the resolver's own table.
// Alpha writes start with the tops pass. The actual shaders still own occlusion.
const renderer = read('fx/braid.render_script');
// Scope the offscreen pass by its function, never by ignoring a predicate
// globally. A stray paint draw in the scene must still fail the order check.
const draws = source =>
  [...source.matchAll(/render\.draw\(self\.(\w+)/g)].map(m => m[1]).filter(id => id !== 'quad');
const paint = renderer.match(/^local function paint_decals\(self, identity\)[\s\S]*?^end$/m);
assert.ok(paint, 'missing decal prepass');
assert.deepEqual(draws(paint[0]), ['paint']);
const explorer = renderer.match(/^    if self\.explorer then[\s\S]*?^    end$/m);
assert.ok(explorer, 'missing isolated Explorer pass');
assert.deepEqual(draws(explorer[0]), ['tile']);
assert.match(explorer[0], /render\.draw\(self\.tile[^]*msg\.post\(self\.editor_sender, "braid_presented"/);
assert.match(read('live.script'), /hash\("braid_presented"\)[^]*explorerReady/);
assert.match(explorer[0], /return\s+end$/);
const passes = draws(renderer.replace(paint[0], '').replace(explorer[0], ''));
assert.deepEqual(passes, ['tile', 'fxadd', 'roof', 'fogt', 'sky', 'screen', 'sky2', 'gui', 'text']);
const tops = renderer.slice(
  renderer.indexOf('render.draw(self.fxadd'),
  renderer.indexOf('render.draw(self.roof')
);
assert.match(tops, /render\.set_color_mask\(true, true, true, true\)/);
assert.match(read('hud.gui_script'), /1-ground\.roof_cover\(x,z\)/);
assert.match(read('fieldworks/canopies.vp'), /foliage.z < 0.0 \? 0.14 : 1.0/);
run(`
  for _,layer in ipairs({"roof","scenery"}) do
    local last=0
    for _,id in ipairs({1,2,16,100,1024,4096,4097,65535,65536}) do
      local z=D.sprite_z(layer,id)
      assert(z>last and z<(layer=="roof" and .35 or .059),"depth escaped its pass")
      last=z
    end
  end
  local fade, tint=D.roof_alpha(2,true,1,.85)
  assert(math.abs(fade-(.14+.86*.85))<1e-10 and tint==fade*.52)
  local recovered=D.roof_alpha(1,false,fade,.85)
  assert(recovered>fade and recovered<1)
  local ordered={{1},{2},{3}}
  assert(D.features(ordered)==ordered)
  local reversed={{3},{1},{2}}
  local result=D.features(reversed)
  assert(reversed[1][1]==3 and result[1][1]==1 and result[3][1]==3)
`);
console.log('Defold pass sequence, roof fade reversal and stable feature IDs passed');
if (process.argv.includes('--records')) console.log(JSON.stringify(baseline));
