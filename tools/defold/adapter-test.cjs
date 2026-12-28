// Packet-v2 adapter cleanup: the Defold-negotiated packet removes only fields the Lua game does not consume,
// keeps all seven render moments byte-for-byte, reuses render-pose scratch safely, and actor transform caching
// suppresses only identical Defold setter calls. Metropolitan gives the before/after payload and section timing.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const { bundle, roleBooks } = require('./live.cjs');
const exported = require('./export.cjs');
const Presentation = require('../../braid/presentation.js');

// The optional pose output has exactly the fresh-copy fields, including after a temporary property disappears.
{
  const body = { x: 2, z: 3, heading: 0.2, aimHeading: 0.4, travel: 7, previous: { x: 1, z: 1, heading: 0 } };
  const scratch = {};
  assert.deepEqual(Presentation.pose(body, 0.5, scratch, true), Presentation.pose(body, 0.5));
  body.temporary = 1;
  Presentation.pose(body, 0.5, scratch, true);
  delete body.temporary;
  assert.deepEqual(Presentation.pose(body, 0.5, scratch, true), Presentation.pose(body, 0.5));
  assert.ok(!Object.hasOwn(scratch, 'temporary'));
}

const scenario = 'metropolitan';
const opts = {
  ...exported.labOptions(),
  ...exported.scenarios().get(scenario),
  scenario,
  seed: 7,
  destruction: true,
  trueFlight: true
};
const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlases[book].factions[side].clips))
      sheets.push({ book, file: c.file, clip: c });
}
const script = bundle(opts, { sheets, atlases });
const full = vm.runInNewContext(script)('{}');
const clean = vm.runInNewContext(script)('{}');
// Default availability spends nothing. Only a requested flight has a render packet.
for (const key of [
  'airSupport',
  'airBombing',
  'airDrop',
  'airStrafe',
  'airBattery',
  'respawn',
  'airGeneral',
  'airBearing'
])
  assert.equal(opts[key], true);
for (const key of ['airDemo', 'airDropPlayer', 'airAudit']) assert.ok(!opts[key]);
// Spectator diagnostics cannot activate air support or spend the first slot.
{
  const probe = opts => {
    const game = vm.runInNewContext(script)(JSON.stringify({ scenario: 'meeting', seed: 4, ...opts }));
    return JSON.parse(game(JSON.stringify({ peek: true, packet: 2 })));
  };
  assert.equal(probe({}).airAudit, undefined);
  const flags = { airAudit: true };
  const ready = probe(flags);
  assert.equal(ready.airAudit, 'AIR ON   US --   GE --');
  assert.ok(!ready.air);
  for (const off of ['airGeneral', 'ownForceReports', 'airSupport']) {
    const idle = probe({ ...flags, [off]: false });
    assert.equal(idle.airAudit, 'AIR OFF   US --   GE --');
    assert.ok(!idle.air);
  }
}
{
  const game = vm.runInNewContext(script)(
    JSON.stringify({
      scenario: 'meeting',
      seed: 4,
      squads: 1,
      enemySquads: 1,
      perSquad: 4,
      armor: 0,
      trucks: 0,
      airSupport: true,
      airBombing: true,
      airDrop: false,
      airStrafe: false,
      airDemo: true
    })
  );
  for (const setup of [{}, { airSupport: false, airDemo: true }]) {
    const idle = vm.runInNewContext(script)(JSON.stringify(setup));
    assert.ok(!Object.hasOwn(JSON.parse(idle(JSON.stringify({ peek: true, packet: 2 }))), 'air'));
  }
  let f = JSON.parse(game(JSON.stringify({ peek: true, packet: 2 })));
  assert.deepEqual(f.air, { shadow: [], flight: [], blast: [] });
  let both = false,
    bombs = false,
    blast = false;
  while (f.time < 13 && !f.ended) {
    f = JSON.parse(game(JSON.stringify({ packet: 2 })));
    both ||= f.air.shadow.length === 2;
    bombs ||= f.air.flight.length > 2;
    blast ||= f.air.blast.length > 0;
  }
  assert.ok(both && bombs && blast);
  assert.deepEqual(f.air, { shadow: [], flight: [], blast: [] });
}

// One squad from each side stays visual until a single ordinary join at touchdown.
// Switch packet modes mid-flight. Only the canopy fades over the passenger.
{
  const transport = airDropPlayer =>
    vm.runInNewContext(script)(
      JSON.stringify({
        scenario: 'meeting',
        seed: 4,
        squads: 1,
        enemySquads: 1,
        perSquad: 4,
        armor: 0,
        trucks: 0,
        airSupport: true,
        airBombing: false,
        airDrop: true,
        airStrafe: false,
        airDropPlayer,
        airDemo: true
      })
    );
  // First man out at 4.8 s. A 600 ft drop takes 33.3 s, then 0.6 s to stand.
  const ground = 38.1,
    join = 38.7,
    joinTick = Math.round(join * 10),
    clear = 41.9;
  const game = transport();
  let f = JSON.parse(game(JSON.stringify({ peek: true, packet: 2 })));
  let high = false,
    low = false,
    joins = 0,
    peak = 0;
  for (let tick = 0; tick < Math.round(clear * 10) + 2 && !f.ended; ++tick) {
    f = JSON.parse(game(JSON.stringify({ packet: 1 + (tick % 2) })));
    assert.ok(!f.drop && !f.player);
    peak = Math.max(peak, Buffer.byteLength(JSON.stringify(f.air)));
    assert.equal(f.air.blast.length, 0);
    if (f.time < join) assert.equal(f.men.length, 8);
    // During extraction the static line shares the straps layer. Count
    // individual harnesses only once the entire formation is under silk.
    if (f.time >= 8.4 && f.time < ground) {
      assert.equal(f.air.canopy.length, 8);
      assert.equal(f.air.chuteShadow.length, 8);
      assert.equal(f.air.straps.length, 8);
      assert.equal(f.air.soldier.length, 8);
      assert.ok([...f.air.straps, ...f.air.soldier].every(row => row[5] === 1));
      high ||= f.air.canopy.every(row => row[5] === 0.5);
      low ||= f.air.canopy.every(row => row[5] > 0.98 && row[5] <= 1);
    }
    if (f.time >= 12) assert.equal(f.air.flight.length, 0);
    if (f.time >= join && f.time < clear) {
      assert.equal(f.air.canopy.length, 8);
      assert.equal(f.air.chuteShadow.length, 8);
      assert.ok(!f.air.soldier && !f.air.straps);
    }
    if (f.joined) {
      assert.equal(f.time, join);
      assert.equal(f.joined.length, 8);
      assert.ok(!f.air.soldier);
      joins++;
    }
  }
  assert.ok(high && low);
  assert.equal(joins, 1);
  assert.equal(f.men.length, 16);
  assert.deepEqual(f.air, { shadow: [], flight: [], blast: [] });

  // The same screen-relative stick steers the first jumper, then walks him.
  // Exit under canopy gives up the seat without losing the reinforcement.
  for (const leave of [false, true]) {
    const play = transport(true);
    let last;
    for (let i = 1; i <= joinTick + 2; ++i) {
      const pl = {
        now: 100 * i,
        mz: 1,
        exit: leave ? i === 80 : i === joinTick + 2,
        next: i === 66,
        firing: i <= joinTick + 1,
        grenade: i === 70
      };
      // Alternate packets around the join. Only packet 1 carries hud.id.
      const packet = 1 + ((joinTick + i) % 2);
      const frame = JSON.parse(play(JSON.stringify({ packet, views: i >= joinTick ? 6 : 0, pl })));
      assert.equal(!!frame.drop, i >= 48 && i < (leave ? 80 : joinTick));
      if (frame.drop) {
        last = frame.drop;
        assert.deepEqual([last.x, last.y], frame.air.soldier[0].slice(0, 2));
      }
      assert.equal(frame.shots + frame.thrown, 0);
      if (i === joinTick) assert.equal(frame.joined.length, 8);
      if (leave || i < joinTick || i === joinTick + 2) assert.equal(frame.player, 0);
      else {
        assert.equal(frame.player, 9);
        const man = frame.men[frame.player - 1];
        if (i === joinTick) {
          assert.equal(frame.hud.id, 'us-r1-m0');
          assert.ok(last.z > 260);
          assert.deepEqual(man.slice(0, 2), [last.x, last.z]);
          assert.ok(frame.air.canopy.length < 8); // ground sight applies to the detached cloth
        } else {
          assert.ok(frame.pv && man[1] > last.z);
          assert.ok(frame.views.every(v => v.c));
        }
      }
    }
  }
  console.log('A3: 8 passengers, peak air packet ' + peak + ' bytes, single roster transition');
}

// Fighter shots must arrive in the same v2 FX stream used for ordinary traces.
// With both planes in view and the field quiet, test every endpoint, not just a shot count.
for (const airBattery of [false, true]) {
  const game = vm.runInNewContext(script)(
    JSON.stringify({
      scenario: 'open-cover',
      seed: 4,
      squads: 1,
      enemySquads: 1,
      perSquad: 4,
      armor: 0,
      trucks: 0,
      airSupport: true,
      airBombing: false,
      airDrop: false,
      airStrafe: true,
      ...(airBattery ? {} : { airBattery: false }), // Exercise the actual exported default and explicit rollback.
      airDemo: true
    })
  );
  const camera = {
    cx: 250,
    cz: 250,
    s: 2,
    rot: 0,
    ax: 512,
    ay: 512,
    x0: 0,
    y0: 0,
    x1: 1024,
    y1: 1024,
    reach: 400,
    pack: true
  };
  const counts = [0, 0];
  let f = JSON.parse(game(JSON.stringify({ peek: true, packet: 2 })));
  while (f.time < 7.3 && !f.ended) {
    f = JSON.parse(game(JSON.stringify({ packet: 2, view: f.time >= 4 ? camera : undefined })));
    if (!f.fx) continue;
    assert.equal(f.air.blast.length, 0);
    assert.equal(f.air.flight.length, 2);
    for (const [x, z, tx, tz, , , , side, landing, , bits] of f.fx.tr) {
      assert.equal(f.air.flight[side][7], 1056);
      if (airBattery) {
        assert.ok([0, 1, 2, 3].includes(bits));
        assert.ok(Math.abs(x - f.air.flight[side][0]) < 6 && Math.abs(z - f.air.flight[side][1]) < 5);
        assert.ok(Math.abs(tx - x) <= 20 && Math.abs(tz - z + 6) < 6);
      } else {
        assert.ok(Math.abs(x - f.air.flight[side][0]) < 1e-6 && Math.abs(z - f.air.flight[side][1]) <= 0.81);
        assert.ok(Math.abs(tx - x) <= 20 && Math.abs(tz - z + 6) < 1e-6);
      }
      assert.ok(landing === 1 || landing === 2);
      counts[side]++;
    }
  }
  assert.deepEqual(counts, airBattery ? [320, 224] : [15, 15]);
}

// The profiled one-pass serializer must remain byte-for-byte JSON.stringify before its appended metrics.
{
  const standard = vm.runInNewContext(script)('{}'),
    measured = vm.runInNewContext(script)('{}');
  for (let i = 0; i < 4; i++) {
    const req = { pl: { now: i * 100 }, views: 6, packet: 2 };
    const expected = standard(JSON.stringify(req));
    const actual = measured(JSON.stringify({ ...req, perf: true }));
    assert.equal(actual.slice(0, actual.lastIndexOf(',"ms":')) + '}', expected);
  }
}
const view = {
  cx: 250,
  cz: 250,
  s: 10.9,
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
  turnBeam: true
};
const sums = {
  full: { bytes: 0, sections: [0, 0, 0, 0, 0], made: [0, 0, 0, 0, 0] },
  clean: { bytes: 0, sections: [0, 0, 0, 0, 0], made: [0, 0, 0, 0, 0] }
};
const TICKS = 24;
function withoutMetrics(f) {
  const copy = JSON.parse(JSON.stringify(f));
  delete copy.ms;
  delete copy.sec;
  return copy;
}
function add(which, raw) {
  const f = JSON.parse(raw);
  const plain = withoutMetrics(f);
  sums[which].bytes += Buffer.byteLength(JSON.stringify(plain));
  const bytes = f.sec[0],
    made = f.sec[1];
  assert.equal(
    bytes.reduce((a, b) => a + b, 0),
    Buffer.byteLength(JSON.stringify(plain))
  );
  bytes.forEach((n, i) => (sums[which].sections[i] += n));
  made.forEach((n, i) => (sums[which].made[i] += n));
  return f;
}
for (let i = 0; i < TICKS; i++) {
  const pl = {
    now: i * 100,
    next: i === 0,
    id: i === 0 ? 'us-s0-m1' : undefined,
    mz: i > 4 && i < 18 ? 1 : 0,
    turn: i % 7 === 0 ? 0.12 : 0,
    firing: i > 8 && i < 12
  };
  const req = { pl, views: 6, fogReuse: true, fog: 110, fogEach: true, view, perf: true };
  const a = add('full', full(JSON.stringify(req)));
  const b = add('clean', clean(JSON.stringify({ ...req, packet: 2 })));
  const expected = withoutMetrics(a);
  delete expected.effects;
  delete expected.objectives;
  delete expected.hud;
  expected.men = expected.men.map(m => (m ? [m[0], m[1], m[6]] : false));
  assert.deepEqual(withoutMetrics(b), expected, 'packet v2 changed presentation at tick ' + i);
  assert.equal(b.views.length, 7);
  assert.ok(!Object.hasOwn(b, 'effects') && !Object.hasOwn(b, 'objectives') && !Object.hasOwn(b, 'hud'));
  assert.ok(b.men.every(m => !m || m.length === 3));
}
const average = name => {
  const r = sums[name];
  return {
    kb: r.bytes / TICKS / 1024,
    sections: r.sections.map(n => n / TICKS / 1024),
    made: r.made.map(n => n / TICKS)
  };
};
const before = average('full'),
  after = average('clean');
assert.ok(after.kb < before.kb, `${before.kb} -> ${after.kb} KB`);
console.log(
  `adapter packet metropolitan: ${before.kb.toFixed(1)} -> ${after.kb.toFixed(1)} KB/tick; ` +
    `sections [actors, fog, fx, men, other] ${before.sections.map(n => n.toFixed(1)).join('/')} -> ` +
    after.sections.map(n => n.toFixed(1)).join('/') +
    ' KB/tick; ' +
    `make [core, views, fog, fx, profile] ${before.made.map(n => n.toFixed(1)).join('/')} -> ` +
    after.made.map(n => n.toFixed(1)).join('/') +
    ' ms/tick (Node vm timing is relative)'
);

// actors.lua in a minimal Defold host: the cached arm leaves all transforms/tints in place but does not call the
// engine again for an identical frame. ?actorCache=0 makes the old unconditional calls and is the comparison arm.
const ACTOR_HOST = `
local ids = 0
COUNTS = {position = 0, rotation = 0, scale = 0, tint = 0}
socket = {gettime = function() return 0 end}
vmath = {
  vector3 = function(x, y, z) if type(x) == "table" then return {x=x.x,y=x.y,z=x.z} end return {x=x,y=y,z=z} end,
  vector4 = function(x, y, z, w) if type(x) == "table" then return {x=x.x,y=x.y,z=x.z,w=x.w} end return {x=x,y=y,z=z,w=w} end,
  quat = function() return 0 end, quat_rotation_z = function(a) return a end
}
graphics = {}
sys = {load_resource = function(p) return p end}
json = {decode = function() return SHEETS end}
image = {load_buffer = function() return {width=16,height=16,buffer=1} end}
resource = {create_texture = function(p) return p end, create_atlas = function(p) return p end, release = function() end}
factory = {create = function() ids=ids+1 return ids end}
sprite = {play_flipbook = function() end}
msg = {url = function(_, id) return id end, post = function() end}
go = {
  PLAYBACK_NONE = 0, set_parent = function() end,
  set_position = function() COUNTS.position=COUNTS.position+1 end,
  set_rotation = function() COUNTS.rotation=COUNTS.rotation+1 end,
  set_scale = function() COUNTS.scale=COUNTS.scale+1 end,
  set = function(_, k) if k == "tint" then COUNTS.tint=COUNTS.tint+1 end end
}
package.preload.state = function()
  return {ppm=1,camrot=0,flag=function(name, default)
    if name == "actorCache" then return CACHE end
    if name == "sheetAhead" then return false end
    return default
  end}
end
package.preload.perf = function() return {now=function() return 0 end,add=function() end} end
`;
function push(L, value) {
  if (value === null || value === undefined) lua.lua_pushnil(L);
  else if (typeof value === 'number') lua.lua_pushnumber(L, value);
  else if (typeof value === 'boolean') lua.lua_pushboolean(L, value);
  else if (typeof value === 'string') lua.lua_pushstring(L, to_luastring(value));
  else {
    lua.lua_newtable(L);
    for (const [key, part] of Array.isArray(value)
      ? value.map((x, i) => [i + 1, x])
      : Object.entries(value)) {
      push(L, key);
      push(L, part);
      lua.lua_settable(L, -3);
    }
  }
}
function actorCalls(cache) {
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const set = (name, value) => {
    push(L, value);
    lua.lua_setglobal(L, to_luastring(name));
  };
  const run = text => {
    if (lauxlib.luaL_dostring(L, to_luastring(text))) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
  };
  set('CACHE', cache);
  set('SHEETS', [{ png: 'one', frames: 1, cell: 16, cols: 1, texel: 1, px: 1 }]);
  const man = [1, 2, 10, 20, 1, 0, 0.3, 1, 0, 0, 0, -1, null, null, 1, 1];
  set('VIEWS', [{ m: [man] }, { m: [man] }]);
  run(ACTOR_HOST);
  set('SOURCE', fs.readFileSync(path.join(__dirname, 'actors.lua'), 'utf8'));
  run(
    `A=assert(load(SOURCE,"actors.lua"))(); A.init(1,"man","flash",false); A.draw(VIEWS,0); A.draw(VIEWS,0)
     VIEWS[1].m[1][3]=11; VIEWS[2].m[1][3]=11; A.draw(VIEWS,0)`
  );
  const result = {};
  for (const name of ['position', 'rotation', 'scale', 'tint']) {
    lua.lua_getglobal(L, to_luastring('COUNTS'));
    lua.lua_getfield(L, -1, to_luastring(name));
    result[name] = lua.lua_tonumber(L, -1);
    lua.lua_pop(L, 2);
  }
  return result;
}
const uncached = actorCalls(false),
  cached = actorCalls(true);
assert.deepEqual(uncached, { position: 6, rotation: 6, scale: 6, tint: 6 });
assert.deepEqual(cached, { position: 4, rotation: 2, scale: 2, tint: 2 });
console.log('actor transform cache, same frame then moved:', uncached, '->', cached);

// A paused/late frame must use the endpoint picture as well as the endpoint
// position. Reusing a texture under load must not carry a previous flash forward.
{
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const check = `
    CACHE=true
    SHEETS={}
    for i=1,3 do SHEETS[i]={png='sheet',frames=24,cell=2,cols=5,texel=1,px=1} end
    local time, pose, heading, flash=0, nil, nil, true
    local state = require('state')
    state.flag=function(_,default) return default end
    json.decode=function(path) if path == '/data/ahead.json' then return {} end return SHEETS end
    socket.gettime=function() return time end
    image.load_buffer=function() time=time+.009; return {width=10,height=10,buffer=1} end
    sprite.play_flipbook=function(id,_,_,p) if id==1 then pose=math.floor(p.offset*24) end end
    go.set_rotation=function(a,id) if id==1 then heading=-a end end
    msg.post=function(id,what) if id==3 then flash=what=='enable' end end
    local actors=(function() ${fs.readFileSync(path.join(__dirname, 'actors.lua'), 'utf8')} end)()
    actors.init(0,'man','flash',false)
    local v={}
    for k=0,6 do v[k+1]={m={{1,2,k,10,1,k,k*.1,1,0,0,0,-1,3,2}}} end
    actors.ahead()
    actors.draw(v,1)
    assert(ids==3 and actors.where[1].x==6 and pose==6 and math.abs(heading-.6)<1e-6 and flash, "endpoint pose "..tostring(pose).." heading "..tostring(heading).." flash "..tostring(flash))
    local nextView={m={{2,2,9,2,3,12,0,1,0,0,0,-1},{1,2,6,10,2,17,0,1,0,0,0,-1}}}
    actors.ahead()
    actors.draw({nextView,nextView},.5)
    assert(pose==6 and flash==false,'deferred sheet carries an old muzzle flash')
    actors.ahead()
    actors.draw({nextView,nextView},.5)
    assert(pose==17 and flash==false,'new pose did not take over')
  `;
  if (lauxlib.luaL_dostring(L, to_luastring(ACTOR_HOST + check)))
    throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
  console.log('Actor endpoints and muzzle flash under deferred sheet loads passed.');
}
