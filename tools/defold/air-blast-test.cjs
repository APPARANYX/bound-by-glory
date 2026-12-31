'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const { sampleBattle } = require('../../braid/air-art');
const manifest = require('../../braid/sprites/air/air.json');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const state = { planes: [], falling: [], blasts: [{ x: 52, z: 70, progress: 0.1 }] };
const before = JSON.stringify(state);
const legacy = sampleBattle(manifest, state);
assert.equal(legacy.blast[0].length, 10);
const packet = sampleBattle(manifest, state, null, true);
assert.deepEqual(packet.blast, state.blasts);
assert.equal(JSON.stringify(state), before);
assert.match(read('battle.js'), /sampleBattle\(AIR_MANIFEST, air, sight, true\)/);
assert.match(read('live.script'), /air\.frame\(alpha \* TICK\)/);
assert.ok(read('live.cjs').includes("'air_blast.lua'"));

const L = lauxlib.luaL_newstate();
lualib.luaL_openlibs(L);
const test = `
local blast = (function() ${read('air_blast.lua')} end)()
local events, rows = {}, {}
for i=1,6 do events[i] = {x=40+i*12, z=70, progress=0} end
local peak, poses, last = 0, 0, nil
for frame=0,215 do
    local dt = (frame % 6) / 60
    for _,b in ipairs(events) do b.progress = math.floor(frame / 6) / 36 end
    local n = blast.sample(rows, events, dt)
    assert(n <= blast.capacity)
    peak = math.max(peak,n)
    local signature = 0
    for i=1,n do
        local r = rows[i]
        assert(r[4]>0 and r[5]>0 and r[6]>0 and r[6]<=1)
        assert(r[7]>=0 and r[8]>=0 and r[7]+r[9]<=1024 and r[8]+r[10]<=1024)
        signature = signature + r[4]*r[6]
    end
    if last ~= signature then poses = poses+1 end
    last = signature
end
assert(peak>=144 and poses>=210)
local one = {events[1]}
one[1].progress=1
assert(blast.sample(rows,one,0)==0)
assert(blast.sample(rows,{},0)==0)
local function angle(x)
    blast.sample(rows,{{x=x,z=70,progress=0.1}},0)
    return rows[2][3]
end
local first=angle(52)
assert(first~=angle(64) and first==angle(52))

-- Exercise the actual upload path against plain tables in place of Defold streams.
package.loaded.state = {ppm=2}
package.loaded.air_blast = blast
hash = function(s) return s end
local uploads, enabled = {}, {}
msg = {url=hash, post=function(url,cmd) enabled[url]=(cmd=="enable") end}
sys = {load_resource=hash}
image = {load_buffer=function() return {width=1024,height=1024} end}
resource = {create_texture=hash, set_buffer=function(url,b) uploads[url]=b end}
go = {set=function() end, get=hash}
graphics = {}
buffer = {create=function(n) return {position={},texcoord0={},rgba={},size=n} end,
    get_stream=function(b,k) return b[k] end}
local air = (function() ${read('air.lua')} end)()
local url = "fxairblast#mesh"
air.init(true,false,false,false)
air.take({blast=events,flight={{3,4,0,2,2,1,0,0,256,256}}})
air.frame(0)
assert(uploads["fxairflight#mesh"].position[1]==-508)
for _,b in ipairs(events) do b.progress=0.03 end
air.take({blast=events})
air.frame(0)
local mesh=uploads[url]
assert(enabled[url] and #mesh.position==mesh.size*3)
local p=mesh.position[1]
air.frame(1/60)
assert(mesh.position[1]~=p)
uploads[url]=nil
air.frame(1/60)
assert(uploads[url]==nil)
air.take({blast=one})
air.frame(0)
assert(mesh.rgba[26*24+4]==0)
air.take({blast={}})
air.frame(0)
assert(not enabled[url])
air.take({blast=one})
air.frame(0)
assert(enabled[url])
air.reset()
air.frame(0)
assert(not enabled[url])
return "Six simultaneous impacts: "..peak.." peak quads, "..poses.." changing samples. Mesh reset OK."
`;
if (lauxlib.luaL_dostring(L, to_luastring(test))) throw Error(to_jsstring(lua.lua_tostring(L, -1)));
console.log(to_jsstring(lua.lua_tostring(L, -1)));
