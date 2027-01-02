// Offline stress fixture. Use the game's recorder, combat frames and ground marks.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = name => fs.readFileSync(require.resolve(name), 'utf8');
const ctx = vm.createContext({ URLSearchParams });
vm.runInContext(
  read('../../braid/ground-marks.js') +
    '\n' +
    read('./fx.js') +
    '\n;(function(Image){' +
    read('../../braid/combat-art.js') +
    '})(fxImage(FX_ATLAS.decals,1024));',
  ctx
);
const mark = (i, x = 8 + (i % 30) / 2, z = 8 + Math.floor(i / 30) / 2) => ({
  kind: 'blood',
  t: 0,
  x,
  z,
  s: 1,
  h: (i % 7) / 7,
  ang: i / 9
});
const view = { s: 6, cx: 16, cz: 16, reach: 100, gore: true, pack: true, keepSame: true };
function scene(decalTiles, marks) {
  const bodies = Array.from({ length: 240 }, (_, i) => ({ ...mark(i), alive: false, downed: false }));
  const b = {
    rt: {},
    terrain: {},
    time: 100,
    effects: [],
    objectives: [],
    grenades: [],
    smokes: [],
    order: [],
    marks,
    bodyList: () => bodies
  };
  const look = { viewer: () => null, sees: () => false, memo: () => null, memory: {}, decalTiles };
  const fx = ctx.createFx(b, look);
  return { b, look, bodies, frame: (overrides = {}) => fx.frame({ ...view, ...overrides }) };
}
const crowded = Array.from({ length: 899 }, (_, i) => mark(i));
const fresh = { ...mark(4), t: 100 };
const old = scene(false, [...crowded, fresh]);
const fast = scene(true, [...crowded, fresh]);
const bytes = f => JSON.stringify(f).length;
const start = old.frame();
old.b.time += 0.3;
const control = old.frame();
console.log('900 marks, one fading. First and next FX packet bytes', bytes(start), bytes(control));
assert.ok(bytes(control) > 100000);
const first = fast.frame();
assert.equal(first.decals?.paint.length, 1, 'one dense tile');
assert.deepEqual(
  Array.from(first.u, r => r[0]),
  [11, 0]
);
const bake = first.decals.paint[0][3][0];
assert.equal(bake.length, 1 + 899 * 48);
assert.deepEqual(Array.from(bake), Array.from(start.u[0]).slice(0, bake.length));
fast.b.time += 0.3;
const update = fast.frame();
assert.equal(update.decals, undefined);
assert.ok(bytes(update) < 512);
assert.deepEqual(Array.from(update.u[1]).slice(1), Array.from(control.u[0]).slice(bake.length));
console.log('Cached FX packet bytes on the same update', bytes(update));
for (let i = 0; i < 180; i++) {
  fast.b.time += 0.1;
  assert.equal(fast.frame().decals, undefined);
}
fast.b.time = 190;
const all = fast.frame();
assert.equal(all.decals.paint.length, 1);
assert.equal(all.decals.layout, undefined);
assert.equal(all.decals.paint[0][3][0].length, 49, 'one new stamp');
assert.equal(all.decals.paint[0][4], true);
assert.equal(all.u.length, 1);
assert.equal(fast.frame({ cx: 28, cz: 25, s: 7 }).decals, undefined);
assert.ok(fast.frame({ s: 10 }).decals.clear);
assert.ok(fast.frame().decals.layout);
assert.ok(fast.frame({ gore: false }).decals.clear);
fast.frame();
fast.look.viewer = () => ({ id: 1 });
const hidden = fast.frame();
assert.ok(hidden.decals.clear);
assert.equal(hidden.u.length, 0);
assert.equal(fast.frame().decals, undefined);
fast.look.viewer = () => null;
fast.frame();
fast.b.marks.shift();
fast.b.marks.push({ ...fresh, t: 190 });
const evicted = fast.frame();
assert.equal(evicted.decals.paint[0][4], false);
assert.equal(evicted.decals.paint[0][3][0].length, bake.length);
assert.notDeepEqual(Array.from(evicted.decals.paint[0][3][0]), Array.from(bake));
// Below 5 px/m the stamp has a minimum screen size. Measure repaint traffic
// separately from stationary samples. Frame times require the real GPU.
const sweep = scene(true, crowded);
const traffic = [2, 2, 4, 4, 2, 2].map(s => {
  const { decals } = sweep.frame({ s });
  if (!decals) return 0;
  assert.equal(decals.paint.length, 1);
  assert.equal(decals.paint[0][4], false);
  return bytes(decals.paint);
});
assert.deepEqual(
  traffic.filter((_, i) => i % 2),
  [0, 0, 0]
);
console.log('Settled paint bytes at 2, 2, 4, 4, 2, 2 px/m', traffic);
const split = scene(true, [...crowded.slice(0, 8), mark(50, 32, 32)]);
const edge = split.frame();
assert.equal(edge.decals.paint.length, 4);
assert.deepEqual(
  Array.from(edge.decals.paint, c => c[3][0].length),
  [433, 49, 49, 49]
);
split.b.marks.push(mark(51, 45, 12));
const one = split.frame();
assert.deepEqual(Array.from(one.decals.paint[0].slice(1, 3)), [32, 0]);
assert.equal(one.decals.paint.length, 1);
assert.equal(one.decals.layout, undefined);
split.b.marks.push({ ...mark(52), kind: 'drip' });
assert.equal(split.frame().decals, undefined);
split.bodies[0].downed = true;
split.bodies[0].downedAt = 98;
const pool = split.frame();
assert.ok(pool.u[1].length > 1, 'growing pool stays live');
split.b.time++;
assert.notEqual(split.frame().u[1][1], pool.u[1][1]);
const scorch = scene(
  true,
  Array.from({ length: 8 }, (_, i) => ({ ...mark(i), kind: 'scorch', r: 2 }))
);
const burnt = scorch.frame({ gore: false });
assert.equal(burnt.decals.paint[0][3][0][0], 1);
assert.equal(
  scene(
    true,
    Array.from({ length: 16 }, (_, i) => mark(i, i * 32 + 8, 12))
  ).frame().decals,
  undefined
);
const overflow = scene(
  true,
  Array.from({ length: 80 }, (_, i) => mark(i, Math.floor(i / 4) * 32 + 8, 12))
);
const capped = overflow.frame({ reach: 900 });
assert.equal(capped.decals.layout.length, 16);
assert.equal(capped.u[1].length, 1 + 16 * 48, 'overflow stays live');
assert.equal(scene(true, [...crowded.slice(0, 7)]).frame().decals, undefined);
console.log(
  'Timing, corner overlap, one-cell updates, eviction, zoom, pools, drips, visibility and overflow passed'
);

// Execute both Lua paths with recording engine calls. No GPU or device timing implied.
const { lua, lauxlib, lualib, to_jsstring, to_luastring } = require('fengari');
const L = lauxlib.luaL_newstate();
lualib.luaL_openlibs(L);
function run(code) {
  if (lauxlib.luaL_dostring(L, to_luastring(code))) throw Error(to_jsstring(lua.lua_tostring(L, -1)));
}
const table = a => (Array.isArray(a) ? '{' + a.map(table).join(',') + '}' : String(a));
const project = {};
require('./project.cjs')(
  (k, v) => (project[k] = String(v)),
  { scenario: 'meeting', seed: 7, pixels: 1024 },
  [],
  true
);
assert.match(project['fx/fxdecals.material'], /name: "decal_sheet"/);
assert.match(project['fx/fxpaint.material'], /tags: "decal_paint"/);
assert.match(project['fx/fxpaint.material'], /VERTEX_SPACE_LOCAL/);
assert.ok(project['fx/decal.fp']);
run(
  require('./fx-host.cjs').HOST +
    `
FLAGS={}
local f=(function()
` +
    read('./fx.lua').replace('ART, ART_SLOTS = 2048, 3', 'ART, ART_SLOTS = 30, 3') +
    `
end)()
local urls={}
for _,k in ipairs({"u","g","fresh","paint","decals","e","f","s","w","a","x","j","y","v","b","n"}) do urls[k]=k end
f.init(urls,"atlas","sun")
local uploads, write={},resource.set_buffer
resource.set_buffer=function(k,b) uploads[k]=(uploads[k] or 0)+1;write(k,b) end
local posted,replaced={},{}
msg={post=function(where,id,p) assert(where=="@render:" and id=="braid_decals");posted[#posted+1]=p.dirty;replaced[#posted]=p.replace end}
f.tick({u=${table(first.u)},decals={paint=${table(first.decals.paint)},layout=${table(first.decals.layout)}}})
f.flush_decals()
assert(SHOWN.paint.n==899*6 and SHOWN.decals.n==6 and SHOWN.fresh.n==6)
assert(math.abs(SHOWN.paint.streams.position[1]-${bake[1]}) < 0.001)
assert(SHOWN.decals.streams.texcoord0[1]==1/1024)
assert(SHOWN.decals.streams.texcoord0[3]==255/1024)
assert(posted[1]==1)
for i=1,180 do
    f.tick({u={{5},{11},${table(update.u[1])}}})
    f.flush_decals()
end
assert(uploads.paint==1 and uploads.decals==1 and #posted==1)
assert(SHOWN.fresh.streams.rgba[4]>0)
f.tick({u={{11}},decals={paint=${table(edge.decals.paint)},layout=${table(edge.decals.layout)}}})
f.tick({u={{11}},decals={paint=${table(one.decals.paint)}}})
f.flush_decals()
assert(posted[2]==15 and replaced[2]==15 and SHOWN.decals.n==24)
assert(SHOWN.paint.streams.rgba[4]>0)
f.tick({u={{11}},decals={paint=${table(one.decals.paint)}}})
f.flush_decals()
assert(replaced[3]==0 and posted[3]==2^${one.decals.paint[0][0]})
f.reset()
assert(posted[4]==0 and SHOWN.decals.streams.rgba[4]==0 and SHOWN.fresh.streams.rgba[4]==0)
`
);
run(project['fx/braid.render_script']);
run(`
local no=function() end
local draws,target,erased,deleted=0,nil,0,0
local viewport,projection
vmath.matrix4=function() return {} end
vmath.matrix4_orthographic=function(l,r,b,t) return r-l end
render=setmetatable({
  render_target=function(name,p)
    assert(name=="decal_tiles" and p[graphics.BUFFER_TYPE_COLOR0_BIT].width==1024)
    return 'cache'
  end,
  get_window_width=function() return 1024 end,
  get_window_height=function() return 1024 end,
  set_projection=function(p) projection=p end,
  set_render_target=function(t) target=t end,
  delete_render_target=function(t) assert(t=='cache');deleted=deleted+1 end,
  set_viewport=function(x,y,w,h)
    assert(w==h)
    if target=='cache' then assert(w==256 and x>=0 and x<=768 and y>=0 and y<=768)
    else assert(x==0 and y==0) end
    viewport=w
  end,
  clear=function() assert(target=='scene', "cleared the whole decal atlas") end,
  draw=function(pred)
    if pred=='tile' then
      assert(target=='scene' and viewport==1024 and projection==1024, 'scene not restored')
      return coroutine.yield('world')
    end
    assert(target=='cache' and viewport==256)
    if pred=='paint' then
      assert(math.abs(projection*254/32-256)<0.001)
      draws=draws+1
    else assert(pred=='quad');erased=erased+1 end
  end
},{__index=function() return no end})
local self={fill={},paint="paint",quad="quad",tile="tile",scene="scene",w=1024,h=1024,samples=1}
-- Run the actual render update up to and including the first world draw.
local function through_tile()
    local ok,stage=coroutine.resume(coroutine.create(update), self)
    assert(ok and stage=="world", tostring(stage))
end
on_message(self,"braid_decals",{dirty=32769,replace=1})
through_tile()
for i=1,180 do through_tile() end
assert(draws==2 and erased==1)
on_message(self,"braid_decals",{dirty=0})
through_tile()
assert(deleted==1 and self.decals==nil)
`);
console.log(
  'Lua buffers and render commands passed. One settled quad, no repeat paint or tile uploads over 180 updates.'
);

// Integrated snapshot through the live game exporter. No simulation steps.
const { bundle, roleBooks } = require('./live.cjs');
const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  const atlas = (atlases[book] = require('../../braid/sprites/' + book + '/atlas.json'));
  for (const side of ['us', 'ge'])
    for (const clip of Object.values(atlas.factions[side].clips))
      sheets.push({ book, file: clip.file, clip });
}
const captured = {};
const source = bundle(
  {
    ...require('./export.cjs').labOptions(),
    seed: 7,
    scenario: 'meeting',
    destruction: true,
    squads: 6,
    enemySquads: 6,
    perSquad: 20
  },
  { sheets, atlases }
).replace(
  'const b = BraidWorld.createBattle(options);',
  'const b = captured.value = BraidWorld.createBattle(options);'
);
const tick = vm.runInNewContext(source, { captured })(
  JSON.stringify({ corpseBatch: true, decalTiles: true })
);
const battle = captured.value;
assert.ok(battle.order.length >= 240);
for (const [i, id] of battle.order.slice(0, 240).entries()) {
  const { x, z } = mark(i);
  Object.assign(battle.bodies[id], { alive: false, diedAt: -10, deathStance: 'stand', x, z });
}
battle.marks.push(...Array.from({ length: 900 }, (_, i) => ({ ...mark(i), t: -100 })));
const snap = () => JSON.parse(tick(JSON.stringify({ packet: 2, views: 6, peek: true, view })));
const init = snap();
assert.equal(init.views[0].settled.length, 240);
assert.equal(init.fx.decals.paint.length, 1);
assert.equal(init.fx.decals.paint[0][3][0].length, 1 + 900 * 48);
const repeat = snap();
assert.deepEqual(repeat.views[0].settled, init.views[0].settled);
assert.ok(repeat.views.slice(1).every(v => !v.settled));
assert.equal(repeat.fx.decals, undefined);
console.log(
  'Meeting 7 live bundle with 900 settled marks and 240 bodies together. No repeated decal packet. One body list per tick.'
);
