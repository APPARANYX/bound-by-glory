'use strict';
// One development layout. Read the actual Lab scenario and flags used by the Defold export.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createBattle } = require('./world.js');
const lab = fs.readFileSync(require.resolve('./lab.js'), 'utf8');
const scenarios = vm.runInNewContext(lab.match(/var SCENARIOS = [\s\S]*?\n  };/)[0] + '\nSCENARIOS');
const scenario = 'twin-valleys';
function options(id, assess = true) {
  const flags = ['Evidence', 'Courses', 'Links', 'Comparison', 'Shelter', 'Costs'];
  const page = {
    location: { search: assess ? '?' + flags.map(k => 'strongpoint' + k + '=1').join('&') : '' },
    PLAYER_CONE: true,
    TRUE_FLIGHT: true,
    DOCTRINES: { balanced: { doctrine: null } },
    el: key => ({ value: key === 'doctrine' ? 'balanced' : key === 'scenario' ? id : '', checked: false }),
    scenario: () => scenarios[id],
    seed: () => 4,
    BraidWorld: { createBattle: m => m }
  };
  const fn = lab.match(/function makeBattle\(which, comparing\)[\s\S]*?\n  }/)[0];
  const opts = vm.runInNewContext(fn + '\nmakeBattle("A");', page);
  delete opts.__opts;
  return JSON.parse(JSON.stringify(opts));
}
function opening(b) {
  b.step();
  return ['us-hq', 'ge-hq'].map(name => b.rt.plans[b.rt.idOf(name)].considered.map(p => p.steps.join('>')));
}
const control = createBattle(options('meeting'));
const before = opening(control);
assert.equal(control.size, 500);
assert.deepEqual(control.objectives.map(o => o.id), ['A', 'B', 'C']);
console.log('Meeting', before);
assert.ok(scenarios[scenario], 'Missing Twin Valleys in Lab and Defold scenario table');
assert.ok(fs.readFileSync(__dirname + '/lab.html', 'utf8').includes('value="twin-valleys"'));
const b = createBattle(options(scenario));
assert.equal(b.size, 1200);
assert.equal(b.bodyList(0).length, 64);
assert.equal(b.bodyList(1).length, 64);
assert.equal(b.rt.flags.strongpointCosts, true);
assert.equal(b.objectives.length, 8);
assert.equal(b.rt.objectives.size, 8);
const field = b.objectives.filter(o => o.owner === 'neutral');
assert.deepEqual(field.map(o => o.id).sort(), [...'ABCDEF']);
for (const o of b.objectives) {
  assert.equal(b.rt.objective(o.id).owner, o.owner);
  for (const p of b.objectives) {
    if (p !== o) assert.ok(Math.hypot(p.x - o.x, p.z - o.z) >= 250);
  }
  assert.ok(b.terrain.roads.some(r => r.pts.some(([x, z]) => o.x === x && o.z === z)));
}
for (const { pts } of b.terrain.roads) {
  for (let i = 1; i < pts.length; i++) {
    assert.ok(!b.terrain.segmentBlocked(...pts[i - 1], ...pts[i], 1.5), 'Road obstruction');
  }
}
for (const o of field) {
  assert.ok(b.covers.some(f => f.type === 'foxhole' && b.rt.workAt(f.x, f.z)?.axis === o.id), o.id);
}
function bases(game) {
  const rt = game.rt;
  for (const side of ['us', 'ge']) {
    const home = game.objectives.find(o => o.owner === side);
    const hq = rt.idOf(side + '-hq');
    assert.equal(home.id, side.toUpperCase());
    assert.equal(rt.initialObjectives[hq][home.id].owner, side);
    assert.equal(home.x, rt.f.safeX[hq]);
    assert.equal(home.z, rt.f.safeZ[hq]);
  }
}
bases(b);
const switched = createBattle({ ...options(scenario, false), swap: true });
bases(switched);
assert.ok(!switched.rt.flags.strongpointCosts);
assert.notEqual(b.rt.objective('US').z, switched.rt.objective('US').z);
const after = opening(b);
console.log('Twin Valleys', after);
after.forEach((plans, i) => {
  assert.ok(plans.includes('B'));
  for (const id of 'ACDEF') assert.ok(plans.includes(id + '>B'));
  assert.ok(!plans.some(p => p.startsWith(i ? 'GE' : 'US')));
  assert.equal(plans.length, 7);
  assert.equal(before[i].length, 3);
});

// Geometry only. No additional battles or simulated orders.
if (process.argv.includes('--roads')) {
  const terrain = require('./terrain.js');
  const { generate } = require('./countryside.js');
  let count = 0;
  for (let seed = 1; seed <= 25; seed++) {
    const map = terrain.create(generate(seed, 1200, { twinValleys: true }));
    for (const { pts } of map.roads) {
      for (let i = 1; i < pts.length; i++) {
        assert.ok(!map.segmentBlocked(...pts[i - 1], ...pts[i], 1.5), 'Road obstruction on layout ' + seed);
        count++;
      }
    }
  }
  assert.equal(count, 375);
  console.log(count, 'clear road segments across 25 layouts');
}

// Optional single-scenario observation. Never infer a G5 pass from the opening plans.
if (process.argv.includes('--observe')) {
  const sites = new Set();
  const decisions = new Set();
  const stops = new Map();
  let comparisons = 0;
  while (b.time < 360 && !b.ended) {
    b.step();
    for (const id of ['us-hq', 'ge-hq']) {
      const hq = b.rt.idOf(id);
      const brief = b.tactics.brief(b.rt, hq);
      for (const s of brief?.strongpoints?.sites || []) sites.add([hq, s.source, s.site].join('/'));
      const review = brief?.courseChoice?.defended;
      if (!review) continue;
      const key = id + '/' + b.rt.plans[hq].committedAt;
      if (decisions.has(key)) continue;
      decisions.add(key);
      for (const row of review.observations) {
        const cost = row.links.costs;
        if (cost.result === 'observed only' && cost.alternatives.length) comparisons++;
        else stops.set(cost.reason, (stops.get(cost.reason) || 0) + 1);
      }
    }
    if (Math.round(b.time * 10) % 600 === 0) console.log(b.time, b.objectives.map(o => o.owner));
  }
  console.log({ sites: sites.size, decisions: decisions.size, comparisons, stops });
}
