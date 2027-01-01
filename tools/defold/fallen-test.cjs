'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const { bundle, roleBooks } = require('./live.cjs');
const { finalCell, packFinalCells } = require('./fallen.cjs');

// Unique corners, nonzero row and column in the original, no alpha threshold.
const src = Buffer.alloc(12 * 12 * 4);
src.fill(255, 0, 4);
src.set([34, 56, 78, 1], 4 * (12 * 7 + 8));
src.set([77, 66, 55, 255], 4 * (12 * 9 + 10));
// This adjacent cell touches the same ASTC block but must stay outside the UV rectangle.
src.set([7, 6, 4, 68], 4 * (12 * 5 + 8));
const original = { cell: 6, cols: 2, frames: 4 };
const last = finalCell(original, 12, src);
const page = packFinalCells([last]);
assert.equal(page.width % 4, 0);
assert.equal(page.height % 4, 0);
const [x, y, l, t, w, h] = original.rest;
assert.equal(page.rgba[4 * ((y - 1) * page.width + x + 1) + 3], 68);
assert.deepEqual([l, t, w, h], [1, 0, 5, 5]);
assert.equal(x % 4, (6 + l) % 4);
assert.equal((page.height - y) % 4, (6 - t) % 4);
for (let j = 0; j < h; j++)
  for (let i = 0; i < w; i++) {
    const off = 4 * ((y + j) * page.width + x + i);
    const old = 4 * ((6 + t + j) * 12 + 6 + l + i);
    assert.equal(page.rgba.readUInt32LE(off), src.readUInt32LE(old));
  }
const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  const a = (atlases[book] = require('../../braid/sprites/' + book + '/atlas.json'));
  for (const side of ['us', 'ge'])
    for (const clip of Object.values(a.factions[side].clips)) sheets.push({ book, file: clip.file, clip });
}
// Seed an offline presentation snapshot. The simulation never advances here.
const source = bundle(
  {
    ...require('./export.cjs').labOptions(),
    scenario: 'meeting',
    destruction: true,
    seed: 7,
    squads: 1,
    enemySquads: 1,
    perSquad: 4
  },
  { sheets, atlases }
).replace(
  'const b = BraidWorld.createBattle(options);',
  'const b = capture.value = BraidWorld.createBattle(options);'
);
function snapshot(corpseBatch, player) {
  const ctx = { capture: {} };
  const tick = vm.runInNewContext(source, ctx)(JSON.stringify({ corpseBatch }));
  const b = ctx.capture.value;
  const men = Array.from(b.order, id => b.bodies[id]);
  for (const i of [0, 2, 4])
    Object.assign(men[i], { alive: false, diedAt: i === 2 ? -0.15 : -9, deathStance: 'stand' });
  men[3].downed = true;
  if (player) b.rt.player = men[1].idx;
  const f = JSON.parse(tick(JSON.stringify({ packet: 2, views: 6, peek: true })));
  if (player) assert.ok(f.player > 0);
  return f.views;
}
const originalViews = snapshot(false, false),
  views = snapshot(true, false);
const rows = views[0].settled;
assert.equal(rows.length, 2);
assert.equal(views[0].m.filter(e => e[1] === 0).length, 1, 'fall still animated');
assert.ok(
  views[0].m.some(e => e[1] === 1),
  'downed actor retained'
);
assert.ok(views.slice(1).every(v => !v.settled));
assert.ok(JSON.stringify(views).length < JSON.stringify(originalViews).length);
delete views[0].settled;
for (const v of views) for (const row of rows) v.m.splice(row[16] - 1, 0, row.slice(0, 16));
assert.deepEqual(views, originalViews);
assert.deepEqual(snapshot(true, true), snapshot(false, true), 'player visibility and memory');
console.log('Final pixels and pivots, all seven map samples and player visibility match');

// Execute the production Lua path with a recording Defold host. Pin the vertex
// positions, UV flip, shadow offset, upload count and live/settled transitions.
const L = lauxlib.luaL_newstate();
lualib.luaL_openlibs(L);
const run = code => {
  if (lauxlib.luaL_dostring(L, to_luastring(code))) throw Error(to_jsstring(lua.lua_tostring(L, -1)));
};
run(
  `
package.loaded.state={ppm=2,camrot=0,flag=function(k,v) return k~="sheetAhead" and v end}
package.loaded.perf={add=function()end,now=function()return 0 end,count=function()end}
vmath={vector4=function(x,y,z,w) if type(x)=="table" then return x end return {x=x,y=y,z=z,w=w} end,
vector3=function(x,y,z)return {x=x,y=y,z=z} end, quat=function()end, quat_rotation_z=function()end}
sys={load_resource=function(p) return p end}
json={decode=function()return {
{png="first",frames=2,cols=2,cell=8,px=2,texel=1,rest={4,4,1,2,6,4}},
{png="end",settled=true,frames=1,cols=1,cell=16}
} end}
socket={gettime=function()return 0 end}
hash=function(k)return k end
image={load_buffer=function()return {width=16,height=16} end}
graphics={}
local created,deleted,uploads=0,0,0
local mesh,status,placed={},{},{}
factory={create=function()created=created+1;return created end}
go={set_parent=function()end,set_rotation=function()end,set_scale=function()end,
set_position=function(idata,id)placed[id]=idata end, set=function()end,get=function(url)return url end,
delete=function()deleted=deleted+1 end}
sprite={play_flipbook=function()end}
msg={url=function(k,id)return k or id end,post=function(k,v)status[k]=v end}
buffer={create=function(n)return {n=n} end,get_stream=function(b,k)b[k]={};return b[k] end}
resource={create_texture=function(p)return p end,create_atlas=function(p)return p end,
set_buffer=function(url,b)mesh[url]=b;uploads=uploads+1 end}
local a=(function()
` +
    fs.readFileSync(__dirname + '/actors.lua', 'utf8') +
    `
end)()
a.init(0,'man','flash',false)
a.init_batch('blank')
local body,shadow="fxfallen#mesh","fxfallenShadow#mesh"
local function pose(i,x,theta)
  return {i,0,x,20,1,1,theta,1,2,-1,0,1,nil,nil,1,1,i}
end
local function render(rows,active)
  local v={m=active or {},settled=rows}
  a.draw({v,v},0)
end
render(nil,{pose(1,10,0)})
assert(created==2 and uploads==0)
local rows={pose(1,10,0),pose(2,15,math.pi/2)}
local alive={3,2,11,20,1,0,0,1,0,0,0,-1,nil,nil,1,1}
render(rows,{alive})
assert(deleted==2 and created==4 and uploads==2)
assert(math.abs(placed[3].z-.1003)<.000001)
local m,s=mesh[body],mesh[shadow]
assert(m.n==12 and s.n==12 and status[body]=="enable")
local function near(x,y) assert(math.abs(x-y)<.000001,tostring(x).." vs "..tostring(y)) end
near(m.position[1],20-512-5);near(m.position[2],40-512-3)
near(m.position[19],30-512-3);near(m.position[20],40-512+5)
near(s.position[1]-m.position[1],.8*.07*2);near(s.position[2]-m.position[2],-.07*2)
near(s.rgba[4],.42);near(m.rgba[4],1);near(m.texcoord0[1],4/16);near(m.texcoord0[2],.5)
for tick=1,30 do
 local scene={m={alive},settled={pose(1,10,0),pose(2,15,math.pi/2)}}
 local views={scene,scene}
 for frame=0,5 do a.draw(views,frame/6) end
end
assert(uploads==2 and created==4)
render({pose(1,11,0),pose(2,15,math.pi/2)},{alive})
assert(uploads==4 and a.where[1].x==11)
render(nil,{pose(1,10,0)})
assert(created==6 and status[body]=="disable" and status[shadow]=="disable")
local mass={}
for i=1,240 do mass[i]=pose(i,i,0) end
render(mass)
assert(created==6 and deleted==6 and uploads==6 and mesh[body].n==1440)
render(nil)
assert(status[body]=="disable" and status[shadow]=="disable")
`
);
console.log(
  '240 settled actors in two meshes. No repeat uploads over 180 stable frames. Reset and return to sprites passed.'
);
