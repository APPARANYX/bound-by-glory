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

// Run the packet producer with tagged, hidden and ordinary records.
const battle = read('battle.js');
const send = require('node:vm').compileFunction(
  battle.slice(battle.indexOf('const satchelArt ='), battle.indexOf('let armorTold =')) +
    'return demolitionFrame;',
  ['b']
)({});
const fresh = {
  time: 1,
  armor: {
    e: [
      [1, 1, 50, 77, 'he', 0, 'ground', 1, 1, 1],
      [2, 1, 80, 44, 'he', 0, 'ground', 0, 1, 1],
      [3, 1, 28, 11, 'he', 0, 'ground', 1, 1]
    ]
  }
};
send(fresh);
assert.deepEqual(JSON.parse(JSON.stringify(fresh.demolition)), [{ x: 50, z: 77, age: 0 }]);
const later = { time: 1.5 };
send(later);
assert.equal(later.demolition[0].age, 0.5);
const clear = { time: 3 };
send(clear);
assert.ok(!clear.demolition);

// A live bag is rendered above the actor layer, never baked into a tile.
// A mute, pause or hidden satchel must not replay or disclose a beat.
const vm = require('node:vm');
const bag = { x: 106, z: 206, heading: 0, at: 0 };
const site = { charge: bag, armedUntil: 10 };
const world = {
  time: 0,
  engineers: { sites: [site] },
  grenades: [],
  rt: {},
  terrain: {},
  bodyList: () => [],
  order: [],
  objectives: [],
  smokes: [],
  effects: []
};
const eye = { id: 1, x: 106, z: 206 };
const clock = vm.compileFunction(
  battle.slice(battle.indexOf('const heardBags ='), battle.indexOf('function hear(s, m)')) +
    'return countdown;',
  ['b', 'viewer', 'sees']
)(
  world,
  () => eye,
  () => false
);
const fx = vm.compileFunction(read('fx.js') + ';return createFx')()(world, {
  viewer: () => null,
  memory: {},
  memo: () => null
});
const layer = () => fx.frame({ s: 24, cx: 106, cz: 206, reach: 50, pack: true }).s;
const sprite = layer().find(r => r[0] === 0);
assert.equal(sprite.length, 1 + 5 * 6 * 8);
assert(Math.abs(sprite[3] - 1040 / 1744) < 1e-5 && Math.abs(sprite[4] - (1 - 880 / 2048)) < 1e-5);
const beat = (on = true) => clock({ on }, eye);
assert.deepEqual(beat(), [10, 1]);
assert.equal(beat(), undefined);
world.time = 1;
assert.equal(beat(false), undefined);
assert.equal(beat(), undefined);
world.time = 7;
assert.deepEqual(beat(), [3, 1]);
site.armedUntil = null;
assert.equal(layer().length, 0);
const loose = { kind: 'satchel', from: 2, t: 0, fuse: 10, x: 106, z: 206 };
world.grenades.push(loose);
assert.equal(beat(), undefined);
loose.from = 1;
for (let i = 0; i < 10; i++) {
  loose.t = i;
  assert.deepEqual(beat(), [10 - i, 1]);
  assert.equal(beat(), undefined);
}
loose.t = 10;
assert.equal(beat(), undefined);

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
image = {load_buffer=function() return {width=1024,height=1280} end}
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
-- Ground-only campaign. The blast page comes up without an aircraft packet.
local street = (function() ${read('air.lua')} end)()
street.init(false,false,false,false)
street.take(nil,nil,true)
local shells = {{x=52,z=70,age=0,variant=2}}
street.take(nil,nil,false,shells)
street.frame(0)
assert(enabled[url])
local cloud = uploads[url].position[1]
street.frame(1/60)
assert(uploads[url].position[1]~=cloud)
street.take(nil,nil,false,nil)
street.frame(0)
assert(not enabled[url])
local changes, old = 0, nil
for frame=0,119 do
    shells[1].age=math.floor(frame/6)/10
    local n=blast.sample(rows,nil,(frame%6)/60,nil,shells)
    assert(n<=26)
    if n>0 and rows[1][4]~=old then changes=changes+1; old=rows[1][4] end
end
assert(changes>=115)
shells[1].age=2
assert(blast.sample(rows,nil,0,nil,shells)==0)
shells[1].age=0.2
local n=blast.sample(rows,nil,0,nil,shells)
local span, spin=rows[1][4],rows[2][3]
shells[1].variant=1
assert(blast.sample(rows,nil,0,nil,shells)>0 and rows[2][3]~=spin)
local flight={{x=52,z=70,progress=0.1}}
assert(blast.sample(rows,flight,0)>0 and span>rows[1][4]*0.4 and span<rows[1][4]*0.6)
for i=2,5 do shells[i]={x=52,z=70,age=0.2,variant=1} end
assert(blast.sample(rows,nil,0,nil,shells)<=4*26)
local lanes = {}
for i=1,4 do lanes[i]={x=106,z=206,age=0,lane=i} end
street.take(nil,lanes)
street.frame(0)
assert(enabled[url])
street.take(nil,nil)
street.frame(0)
assert(not enabled[url])

local function strips(t, lane)
    local n = blast.sample(rows,nil,0,{{x=106,z=206,age=t,lane=lane}})
    local width, count = 0,0
    for i=1,n do
        local r = rows[i]
        assert(r[7]>=0 and r[8]>=0 and r[7]+r[9]<=1024 and r[8]+r[10]<=1280)
        if r[10]==128 then
            assert(r[8]==1024+128*math.floor((lane-1)/2))
            assert(math.abs(math.abs(r[1]-106)+r[4]/2-12.5)<0.0001)
            width, count = width+r[4], count+1
        end
    end
    assert(count==2 or count==0)
    return width
end
for lane=1,4 do
    local previous=25
    for j=0,5 do
        local width=strips(j*0.078+0.001,lane)
        assert(width<previous)
        previous=width
    end
    assert(previous==0)
end
for i=1,8 do lanes[#lanes+1]={x=i,z=45,age=0} end
for frame=0,156,3 do
    for _,d in ipairs(lanes) do d.age=frame/60 end
    local n=blast.sample(rows,events,0,lanes,shells)
    assert(n<=blast.capacity)
end
assert(blast.sample(rows,nil,0,lanes)==0)
assert(strips(0.1,0)==0)

-- A tagged ground satchel still has its crater and sound record, but no
-- duplicate generic burst. Untagged HE and hidden hits stay as before.
local armor = (function() ${read('tank_battle.lua')} end)()
local destruction = (function() ${read('destruction.lua')} end)()
armor.take({t={},e={{1,0,1,2,"he",0,"ground",1,1,1},{2,0,3,4,"he",0,"ground",1,1},
    {3,0,5,6,"he",0,"ground",0,1,1}}},0)
local seen, heard=armor.hits()
assert(#seen==2 and #heard==3 and seen[1].satchel and not seen[2].satchel)
local pool, parts={hits={}},{}
destruction.add(pool,seen[1])
destruction.rounds(parts,pool,0.15)
assert(#parts==1 and parts[1].anim=="crater")
destruction.add(pool,seen[2])
destruction.rounds(parts,pool,0.15)
assert(#parts>3)
return "Four lane strips, satchel and ground-only mesh OK. Six simultaneous impacts: "..peak.." peak quads, "..poses.." changing samples. Mesh reset OK."
`;
if (lauxlib.luaL_dostring(L, to_luastring(test))) throw Error(to_jsstring(lua.lua_tostring(L, -1)));
console.log(to_jsstring(lua.lua_tostring(L, -1)));

// Run the game's audio consumer against the Defold host. A repeated frame
// cannot replay the collapse. A missing local buffer uses one normal clip.
async function checkCollapse(local) {
  const host = vm.compileFunction(read('sound.js') + ';return createSoundHost()')();
  const api = vm.compileFunction(read('../../braid/audio.js') + ';return globalThis.BraidAudio;', [
    'globalThis',
    'window',
    'fetch',
    'module'
  ])({}, host.window, host.fetch, undefined);
  const mix = api.create({ base: host.base });
  const b = { engineers: { sites: [{ kind: 'demo' }] }, sounds: [], order: [], time: 0 };
  const ear = { x: 100, z: 206, alt: 7 };
  host.input(0, { categories: { grenades: { explosion: ['grenades/explosion-01.mp3'] } } });
  assert(await mix.setEnabled(true, b));
  mix.update(b, ear, 1);
  const requests = host.drain().need;
  assert.equal(requests.filter(x => x.startsWith('audio/mortar/burst-')).length, 3);
  host.input(
    1,
    null,
    requests.map(k => [k, local || !k.startsWith('audio/mortar/')])
  );
  await new Promise(resolve => setImmediate(resolve));
  b.time = 1;
  b.sounds.push({ kind: 'explosion', demolition: true, x: 106, z: 206, seq: 1, t: 1 });
  mix.update(b, ear, 1);
  mix.update(b, ear, 1);
  const first = host.drain().play;
  assert.equal(first.length, 1);
  const [, clip, gain, pan, rate, delay] = first[0];
  assert.equal(clip, local ? 'audio/mortar/burst-1' : 'audio/grenades/explosion-01.mp3');
  assert(gain > 0 && pan > 0 && rate < 1 && delay > 0);
  b.sounds.push({ kind: 'explosion', x: 106, z: 206, seq: 2, t: 1 });
  mix.update(b, ear, 1);
  const normal = host.drain().play;
  assert.equal(normal.length, 1);
  assert.equal(normal[0][1], 'audio/grenades/explosion-01.mp3');
  assert.equal(normal[0][4], 1);
  await mix.setEnabled(false, b);
  b.sounds.push({ ...b.sounds[0], seq: 3 });
  mix.update(b, ear, 1);
  assert.equal(host.drain().play.length, 0);
}
Promise.all([checkCollapse(true), checkCollapse(false)]).then(() =>
  console.log('One spatial collapse, fallback, mute and ordinary explosion passed.')
);
