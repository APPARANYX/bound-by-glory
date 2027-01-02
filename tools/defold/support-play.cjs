// One ordinary development battle with the actual Defold option reader and JS worker.
// node tools/defold/support-play.cjs meeting 360 [on|off|omit]
'use strict';
const assert = require('node:assert/strict');
const { lauxlib, lualib, lua, to_luastring, to_jsstring } = require('fengari');
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const vm = require('node:vm');
const { bundle } = require('./live.cjs');
const { labOptions, scenarios } = require('./export.cjs');
const scenario = process.argv[2] || 'meeting',
  seconds = Number(process.argv[3] || 180),
  assessment = process.argv[4] ?? 'on';
assert(['on', 'off', 'omit'].includes(assessment), 'expected on, off or omit');
const enabled = assessment === 'on';
const option = assessment === 'omit' ? '' : enabled ? ",g5Assessment='1'" : ",g5Assessment='0'";
assert(['meeting', 'bocage', 'strongpoint'].includes(scenario));
assert(Number.isFinite(seconds) && seconds > 0 && seconds <= 1800);
const script = readFileSync(__dirname + '/live.script', 'utf8');
const air = script.match(/local function air_options\(opts\)[\s\S]*?\nend/)[0];
const L = lauxlib.luaL_newstate();
lualib.luaL_openlibs(L);
const source = `local query={vehicleDemand='1',supportBudget='1',mortarFX='1'${option}}
local s={option=function(k) return query[k] or "" end,switch_option=function(k) return query[k] or "" end}
${air}
local list={}
for k,v in pairs(air_options({})) do
 table.insert(list, '"'..k..'":'..tostring(v))
end
return '{'..table.concat(list,',')..'}'`;
if (lauxlib.luaL_dostring(L, to_luastring(source))) throw Error(to_jsstring(lua.lua_tostring(L, -1)));
const flags = JSON.parse(to_jsstring(lua.lua_tostring(L, -1)));
assert(
  flags.vehicleDemand &&
    flags.supportBudget &&
    flags.aaSites &&
    flags.aaMemory &&
    flags.supportPoints &&
    flags.mortarFX &&
    flags.airGeneral &&
    !flags.airDemo &&
    !flags.aaDemo
);
const opts = {
  ...labOptions(),
  ...scenarios().get(scenario),
  scenario,
  seed: 4,
  armor: 1,
  trucks: 2,
  destruction: true,
  trueFlight: true
};
let world;
const tick = vm.runInNewContext(
  bundle(opts).replace('const b = BraidWorld.createBattle(options);', '$& capture(b);'),
  { capture: b => (world = b) }
)(JSON.stringify(flags));
assert(world.rt.flags.supportBudget);
for (const suffix of ['Evidence', 'Courses', 'Links', 'Comparison', 'Shelter', 'Costs']) {
  const name = 'strongpoint' + suffix;
  assert.equal(flags[name] === true, enabled, 'Lua ' + name);
  assert.equal(world.rt.flags[name] === true, enabled, 'worker ' + name);
}
const packets = createHash('sha256');
const costs = { tank: 30, truck: 10, mortar: 15, bomb: 35, drop: 25, strafe: 20 };
const prior = [{}, {}],
  seen = new Set(),
  decisions = new Set();
const sources = new Set(),
  recorded = new WeakSet(),
  stops = new Map();
let decisionsWithSites = 0,
  rows = 0,
  comparable = 0,
  rejected = 0;
let f,
  frames = 0;
while (!world.ended && world.time < seconds) {
  const packet = tick('{"packet":2}');
  packets.update(packet).update('\n');
  f = JSON.parse(packet);
  frames++;
  assert.equal(f.aaReports, undefined);
  for (let side = 0; side < 2; side++) {
    const hq = world.rt.idOf((side ? 'ge' : 'us') + '-hq');
    const brief = world.tactics.brief(world.rt, hq);
    if (!enabled) {
      assert.equal(brief?.strongpoints, undefined);
      assert.equal(brief?.courseChoice?.defended, undefined);
    }
    for (const w of brief?.strongpoints?.sites || []) sources.add([hq, w.source, w.site].join('/'));
    const review = brief?.courseChoice?.defended;
    if (review && !recorded.has(review)) {
      recorded.add(review);
      decisionsWithSites++;
      if (review.rejectedFollowOn) rejected++;
      for (const r of review.observations) {
        rows++;
        const cost = r.links.costs;
        if (cost.result === 'observed only') {
          assert.equal(cost.expectedLosses, null);
          if (cost.alternatives.some(a => a.expectedLosses === null)) comparable++;
        } else {
          assert(cost.reason);
          stops.set(cost.reason, (stops.get(cost.reason) || 0) + 1);
        }
      }
    }
    const a = f.supportPoints[side],
      last = prior[side];
    assert(a.points >= 0 && a.points <= a.cap);
    const spent = Object.entries(a.purchases).reduce(
      (n, [k, v]) => n + costs[k] * (v - (last.purchases?.[k] || 0)),
      0
    );
    const income = a.points - (last.points ?? 80) + spent;
    assert(income >= 0 && income <= world.rt.objectives.size * 2);
    prior[side] = a;
    for (const r of world.aaReports(side)) seen.add(r.source + '/' + r.status);
    for (const reason of Object.values(a.decision)) decisions.add(reason);
  }
  const icons = f.squads.filter(q => q[1] === 'aa-site');
  const confirmed = [...world.aaReports(0), ...world.aaReports(1)].filter(r => r.status === 'confirmed');
  assert.equal(icons.length, confirmed.length);
  for (const q of icons)
    assert(confirmed.some(r => r.x === q[3] && r.z === q[4] && r.owner === (q[2] ? 'ge' : 'us')));
  assert.equal(f.squads.filter(q => q[1] === 'armor').length, world.armor.tanks.filter(k => !k.wreck).length);
  if (frames % 600 === 0)
    console.log(
      scenario,
      world.time,
      prior.map(a => a.purchases)
    );
}
console.log(
  JSON.stringify({
    scenario,
    frames,
    seconds: world.time,
    g5Assessment: assessment,
    packetSha256: packets.digest('hex'),
    seen: [...seen],
    decisions: [...decisions],
    assessment: {
      reportsBySourceAndSite: sources.size,
      decisionsWithSites,
      rejected,
      rows,
      comparable,
      stops: Object.fromEntries(stops)
    },
    accounts: prior
  })
);
