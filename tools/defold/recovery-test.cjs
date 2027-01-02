// Recoverable resource failures, deployment after a wipe and explicit Quick Play overrides.
'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { bundle } = require('./live.cjs');
const { labOptions } = require('./export.cjs');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const read = file => fs.readFileSync(__dirname + '/' + file, 'utf8');
const defaults = labOptions();
const source = bundle({
  ...defaults,
  scenario: 'meeting',
  seed: 7,
  squads: 1,
  enemySquads: 1,
  perSquad: 4,
  destruction: true,
  trueFlight: true
});
const factory = vm.runInNewContext(source);
const tick = factory('{}');
tick('{"peek":true}');
const sound = manifest =>
  JSON.parse(
    tick(
      JSON.stringify({
        sound: { on: true, at: 1, x: 100, z: 100, alt: 20, manifest }
      })
    )
  );
for (const bad of [
  '<html>maintenance</html>',
  '{"categories":',
  'null',
  '{}',
  '{"categories":{"broken":42}}'
]) {
  assert.equal(sound(bad).sound.invalidManifest, true);
}
const healthy = sound(read('../../Assets/audio/manifest.json'));
assert.ok(healthy.time > 0 && !healthy.sound.invalidManifest);
for (let i = 0; i < 100; i++) tick.paint('{"impacts":[[100,120,1]]}');
assert.ok(!JSON.parse(tick('{"peek":true}')).impacts, 'a painter replay must not enqueue outgoing impacts');

function runLua(code) {
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  if (lauxlib.luaL_dostring(L, to_luastring(code))) throw Error(to_jsstring(lua.lua_tostring(L, -1)));
  lua.lua_close(L);
}
runLua(`
  package.loaded.state = {}
  local t, calls = 0, 0
  socket = {gettime=function() return t end}
  http = {request=function(url,method,reply)
    calls=calls+1
    reply(nil,nil,calls==1 and {status=503} or {status=200,response=calls==2 and "bad" or "valid"})
  end}
  local sound = require("listen")
  local function request() return sound.input(true,0,0,0).manifest end
  for i=1,60 do assert(not request()) end
  assert(calls==1)
  t=2
  assert(request()=="bad")
  sound.output({invalidManifest=true})
  assert(not request())
  t=6
  assert(request()=="valid" and calls==3)
  sound.reset()
  assert(request()=="valid" and calls==3)
`);
const live = read('live.script');
const options = live.slice(
  live.indexOf('local function air_options'),
  live.indexOf('    opts = json.encode(opts)')
);
runLua(`
  local actors = {batch_ready=true}
  local query = {}
  local s={armor=0,trucks=0,option=function(k) return query[k] or "" end,
    switch_option=function(k) return query[k] or "" end,
    flag=function(k,d) if query[k] then return query[k] ~= "0" end return d end}
  local vehicle_sound={reset=function()end}
  local sys={load_resource=function()return "factory" end}
  ${options}
  return opts
  end
  for _,off in ipairs({"0","off","false"}) do
    for name in GENERAL_G4B:gmatch("%a%w+") do
      query={[name]=off}
      assert(reset({}, {})[name]==false, name)
    end
    query={respawn=off}
    local opts=reset({}, {})
    assert(opts.respawn==false and opts.airDrop==false)
    assert(reset({}, {mission="fixture"}).respawn==nil)
  end
  query={general="off",axisLedger="1"}
  assert(reset({},{}).axisLedger==false)
  query={}
  assert(reset({},{}).axisLedger==nil)
  assert(reset({},{}).corpseBatch==true)
  query={corpseBatch="0"}
  assert(reset({},{}).corpseBatch==false)
  query={}
  actors.batch_ready=false
  assert(reset({},{}).corpseBatch==false)
`);

// The real mission factory controls the replacement policy and end rule.
const missionFactory = vm.runInNewContext(
  require('./road/field/build.cjs')(source).replace('return tick;', 'tick.world = b; return tick;')
);
for (const respawn of [true, false]) {
  const mission = {
    format: 'braid-mission',
    version: 2,
    name: 'Relief',
    seed: 1,
    size: 250,
    perSquad: 4,
    objects: [
      { type: 'us', x: 35, z: 30 },
      { type: 'ge', x: 210, z: 210 },
      { type: 'objective', x: 100, z: 100 }
    ],
    plan: { policy: { us: { respawn, pool: 4, delay: 3 }, ge: { respawn: false } } }
  };
  const step = missionFactory(JSON.stringify({ scenario: 'mission', mission: JSON.stringify(mission) }));
  const send = input => JSON.parse(step(JSON.stringify(input)));
  const roster = () => send({ field: { side: 0 } });
  send({ peek: true });
  const group = roster().groups[0];
  assert.ok(send({ field: { side: 0, group: group.id, id: group.men[0].id } }).ok);
  send({ pl: { now: 100 }, views: 2 });
  const b = step.world;
  for (const id of b.order) {
    const m = b.bodies[id];
    if (m.side === 0) {
      m.alive = false;
      b.rt.signal(m.idx, 'death');
    }
  }
  send({ pl: { now: 200 }, views: 2 });
  assert.equal(roster().awaitingRelief, respawn);
  if (!respawn) assert.ok(roster().ended);
  else {
    assert.equal(b.reinforce.sides[0].due, 3.2);
    for (let i = 0; i < 40 && roster().awaitingRelief; i++) send({ views: 2 });
    assert.equal(
      roster()
        .groups.flatMap(g => g.men)
        .filter(m => m.state === 'ai').length,
      4
    );
    assert.equal(roster().awaitingRelief, false);
  }
}
console.log(
  'Recovery passed for audio, impact replay, Quick Play options and deployment with and without reserves'
);
