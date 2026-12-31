// Staged campaign world, actual engineer releases and AI movement.
// The only soldier moved by the harness is the human opening the lanes.
'use strict';
const assert = require('node:assert/strict');
module.exports = function check(start) {
  const { b, select, step } = start(false, 1, true, true, false, true, true);
  const actor = select(0, 0),
    rt = b.rt,
    hq = rt.idOf('us-hq');
  const squads = rt.children[hq];
  for (const e of b.bodyList(1)) e.alive = false;
  const seen = new Map(),
    searched = new Set(),
    inland = new Set(),
    reached = new Set();
  function observe() {
    for (const j of squads) {
      const o = rt.orders[j];
      if (!o?.shingleSector) continue;
      const flag = o.shingleSector;
      const lane = b.engineers.sites.find(s => s.flag === flag);
      const area = b.sectors.find(a => a.flag === flag);
      assert(lane.done, 'premature sector order');
      assert.notEqual(j, rt.i.parent[actor.idx]);
      assert.notEqual(j, rt.plans[hq].reserve);
      if (seen.has(flag)) assert.equal(seen.get(flag), j);
      seen.set(flag, j);
      if (rt.actionName[j] === 'clear' && rt.clearing?.[j]?.id === 'shingle-' + flag) searched.add(flag);
      for (const i of rt.children[j]) {
        if (rt.f.z[i] < lane.z - 3) inland.add(flag);
        if (rt.f.z[i] < 203 && Math.hypot(rt.f.x[i] - area.x, rt.f.z[i] - area.z) <= 13) reached.add(flag);
      }
    }
  }
  for (const q of [0, 3, 2, 1, 5, 4]) {
    const s = b.engineers.sites[q],
      z = s.z + (s.skin === 'marker' ? 0.8 : 1.4);
    Object.assign(actor, { x: s.x, z, heading: Math.PI, aimHeading: Math.PI, vx: 0, vz: 0 });
    rt.f.x[actor.idx] = s.x;
    rt.f.z[actor.idx] = z;
    for (let i = 0; i < 127; i++) {
      step({ engineer: true });
      observe();
    }
    assert(s.done);
  }
  while (
    !b.ended &&
    b.time < 320 &&
    (reached.size < 4 || searched.size < 4 || !b.sectors.every(s => s.done))
  ) {
    b.step();
    observe();
  }
  console.log(
    'Shingle at',
    b.time,
    's: orders',
    [...seen],
    'inland',
    [...inland],
    'search',
    [...searched],
    'visit',
    [...reached]
  );
  assert.equal(seen.size, 4);
  assert.equal(new Set(seen.values()).size, 4);
  assert.equal(inland.size, 4);
  assert.equal(searched.size, 4);
  assert.equal(reached.size, 4);
  assert(b.sectors.every(s => s.done));
  assert.equal(rt.player, actor.idx);
  assert.deepEqual(
    b.objectives.map(o => o.id),
    ['A', 'B', 'C']
  );
  checkPolicy(start);
  checkSpecial(start);
};

// Special missions and probes stay under ordinary control. They must not
// reserve a lane, and a lane already assigned must be released when one starts.
function checkSpecial(start) {
  const ordinary = { objectiveId: 'C' },
    special = { mission: 'defendInPlace' };
  for (const beforeOpening of [true, false]) {
    const { b } = start(true, 1, true, true);
    const rt = b.rt,
      hq = rt.idOf('us-hq'),
      lane = b.engineers.sites[2],
      squads = rt.children[hq].slice(),
      first = squads[0],
      other = squads[1];
    for (const j of squads) rt.f.x[j] = 1000;
    rt.f.x[first] = lane.x;
    if (beforeOpening) {
      assert.equal(rt.shingleOrder(hq, first, special), special);
      lane.done = true;
    } else {
      lane.done = true;
      assert.equal(rt.shingleOrder(hq, first, ordinary).shingleSector, '1');
      assert.equal(rt.shingleOrder(hq, first, special), special);
    }
    rt.f.x[other] = lane.x;
    rt.t++;
    const assigned = rt.shingleOrder(hq, other, ordinary);
    assert.equal(assigned.shingleSector, '1');
  }
  console.log('PASS Shingle special missions and probes leave lane assignments available');
}

// A separate, unstepped world for policy inputs. No staged state above
// decides when a visit or the search action counts.
function checkPolicy(start) {
  const { b } = start(true, 1, true, true);
  const rt = b.rt,
    hq = rt.idOf('us-hq'),
    other = rt.idOf('ge-hq');
  const squads = rt.children[hq],
    lane = b.engineers.sites[2],
    area = b.sectors[0];
  const ordinary = { objectiveId: 'C' },
    read = j => rt.shingleOrder(hq, j, ordinary);
  assert(squads.every(j => read(j) === ordinary));
  lane.done = true;
  const owner = squads.find(j => read(j).shingleSector === '1');
  assert.equal(read(owner).z, lane.z - 14);
  assert.equal(rt.shingleOrder(other, owner, ordinary), ordinary);
  const special = { mission: 'defendInPlace' };
  assert.equal(rt.shingleOrder(hq, owner, special), special);
  const member = rt.children[owner][0];
  rt.f.x[member] = area.x;
  rt.f.z[member] = area.z - 8;
  rt.t = 20;
  assert.equal(read(owner).posture, 'assault');
  const report = (src, contact = null) => {
    rt.reports[hq] = { [rt.ext[owner]]: { src, contact, x: area.x, z: area.z, status: 'clear' } };
    return read(owner).posture;
  };
  rt.t = 25;
  assert.equal(report(19), 'assault');
  assert.equal(report(22), 'defend');
  assert.equal(report(21, {}), 'defend');
  assert.equal(report(24, {}), 'assault');
  assert(!area.done && !area.visited);
  rt.player = member;
  rt.t++;
  assert.equal(read(owner), ordinary);
  const replacement = squads.find(j => read(j).shingleSector === '1');
  assert(replacement !== undefined && replacement !== owner);
  rt.i.alive[replacement] = 0;
  rt.t++;
  assert.equal(read(replacement), ordinary);
  assert.equal(squads.filter(j => read(j).shingleSector).length, 1);
  assert(!start(false, 1, true, true, false, true, true, { beachClearing: false }).b.rt.shingleOrder);
  assert(!start(false, 1, true, true, false, false).b.rt.shingleOrder);
  assert(!start(false, 2, true, true).b.rt.shingleOrder);
  console.log('PASS Shingle squad policy, reports, handover, rollback and chapter isolation');
}
