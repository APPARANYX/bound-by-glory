'use strict';
const assert = require('node:assert/strict');
const { Runtime, KIND } = require('./braid.js');
const { TASK } = require('./tactics/core/tactics.js');

// Direct kernel fixture. The world check covers the flag prerequisite chain.
function exercise(on) {
  const rt = new Runtime({ seed: 4 });
  rt.flags.boundedProbe = rt.flags.terrainIntel = true;
  if (on != null) rt.flags.openingCommitment = on;
  const h = rt.spawn({ id: 'hq', kind: KIND.FORCE });
  const s = rt.spawn({ id: 's', kind: KIND.SQUAD, parent: 'hq' });
  const other = rt.spawn({ id: 'second', kind: KIND.SQUAD, parent: 'hq' });
  const a = rt.spawn({ id: 'a', parent: 's' });
  const b = rt.spawn({ id: 'b', parent: 's' });
  rt.spawn({ id: 'c', parent: 's' });
  rt.defineObjective({ id: 'B', x: 250, z: 250, r: 30 });
  rt.t = 81;
  const probe = {
    id: 'hq/' + rt.epoch + '/80',
    axis: 'B',
    epoch: rt.epoch,
    at: 80,
    squad: 's',
    fromX: 250,
    fromZ: 35,
    observedAt: 79
  };
  const order = {
    probe,
    mission: 'boundedProbe',
    objectiveId: null,
    posture: 'defend',
    observe: 1,
    x: 250,
    z: 70,
    r: 5,
    issuedAt: 80,
    expiresAt: 140,
    lookX: 250,
    lookZ: 250
  };
  const send = (from, to, data) => rt.deliver({ kind: 'directive', from, to, data });
  if (on) {
    for (const bad of [
      { probe: undefined },
      { x: 251 },
      { z: 70.2 },
      ...[
        { squad: 'second' },
        { fromX: 200 },
        { fromZ: 36 },
        { id: 'other' },
        { observedAt: 81 },
        { observedAt: 64 },
        { observedAt: NaN },
        { fromZ: NaN }
      ].map(p => ({ probe: { ...probe, ...p } }))
    ]) {
      send(h, s, { ...order, ...bad });
      assert.equal(rt.lastDirective[s], undefined);
    }
    send(h, other, order);
    assert.equal(rt.lastDirective[other], undefined);
  }
  send(h, s, order);
  const state = rt.probeStatus[s];
  assert.equal(state.status, 'received');
  state.status = 'accepted';
  state.acceptedAt = 81;
  function see(j) {
    rt.observe(j, {
      x: 250,
      z: 35,
      hp: 100,
      ammo: 5,
      friends: [
        { id: 'b', withdrawing: true },
        { id: 'c', withdrawing: true }
      ]
    });
  }
  const move = {
    issuedAt: 81,
    probeId: probe.id,
    probeUntil: 140,
    roleCode: TASK.regroup,
    posture: 'defend',
    x: 250,
    z: 70,
    r: 5
  };
  const watch = {
    issuedAt: 81,
    probeWatch: probe.id,
    probeUntil: 140,
    roleCode: TASK.hold,
    posture: 'defend',
    x: 250,
    z: 35,
    r: 5
  };
  see(a);
  assert.equal(rt.i.sawWithdraw[a], 1);
  for (const task of [move, watch]) {
    rt.i.isolated[a] = 1;
    if (on) assert.equal(rt.i.sawWithdraw[a], 1);
    send(s, a, task);
    assert.equal(rt.tasks[a], task);
    assert.equal(rt.i.isolated[a], on ? 1 : 0);
    assert.equal(rt.i.sawWithdraw[a], on ? 1 : 0);
    if (on) {
      rt.i.sawWithdraw[a] = 0;
      see(a);
      assert.equal(rt.i.sawWithdraw[a], 1);
    }
  }
  // An observe withdrawal can itself have a defensive posture.
  const withdraw = { issuedAt: 81, roleCode: TASK.withdraw, posture: 'defend', x: 250, z: 15 };
  send(s, b, withdraw);
  const before = rt.lastDirective[b];
  rt.t = 82;
  for (const task of [move, watch]) {
    send(s, b, { ...task, issuedAt: 81.5 });
    assert.equal(rt.tasks[b] === withdraw, !!on);
    assert.equal(rt.lastDirective[b] === before, !!on);
  }
  const leg = { squad: 's', x: 250, z: 70, r: 5 };
  rt.plans[h] = { probes: [{ ...probe, until: 140, members: [leg] }] };
  const report = data =>
    rt.deliver({ kind: 'sitrep', from: s, to: h, data: { probeEpoch: rt.epoch, ...data } });
  const contact = { x: 245, z: 40, observedAt: 82.5, conf: 1 };
  rt.t = 85;
  report({ sentAt: 83, x: 250, z: 35, contact });
  const ack = { ...state, status: 'arrived', departedAt: 81, observedAt: 82 };
  report({ sentAt: 82, x: 249, z: 36, contact: null, probe: ack, probeLegs: [{ axis: 'B' }] });
  assert.equal(!!leg.reply, !on);
  // Even a late report can supply a valid independent receipt and geography.
  report({
    sentAt: 82.5,
    x: 248,
    z: 36,
    probe: { ...ack, departedAt: 81.5 },
    ground: [{ axis: 'B', approach: 'A', observedAt: 81 }]
  });
  assert.equal(leg.reply.departedAt, on ? 81.5 : 81);
  assert.equal(rt.reports.ground[h][0].receivedAt, 85);
  const kept = rt.reports[h].s;
  assert.equal(kept.src, on ? 83 : 82.5);
  assert.equal(kept.x, on ? 250 : 248);
  assert.equal(kept.contact, on ? contact : null);
  assert.equal(kept.probeLegs, undefined);
  report({ sentAt: 84, x: 251, z: 36 });
  assert.equal(rt.reports[h].s.src, 84);
}
// With fast reports the built-in radio jitter delivers the 0.3 s warning
// before the 0.2 s clear report. Exercise the actual mail heap and clock.
function radio(on) {
  const rt = new Runtime({ seed: 4, config: { sitrepEvery: 0.05 } });
  rt.flags.boundedProbe = true;
  if (on != null) rt.flags.openingCommitment = on;
  const h = rt.spawn({ id: 'h', kind: KIND.FORCE });
  const s = rt.spawn({ id: 's', kind: KIND.SQUAD, parent: 'h' });
  for (const t of [0.1, 0.2, 0.3]) {
    rt.step(t);
    const contact = t === 0.3 ? { x: 70, z: 30, observedAt: t } : null;
    rt.send(
      s,
      h,
      'sitrep',
      { sentAt: t, contact, probeEpoch: rt.epoch, probeLegs: contact ? [] : [{ axis: 'B', observedAt: t }] },
      'radio'
    );
  }
  rt.step(1.96);
  assert.equal(rt.reports[h].s.src, 0.3);
  rt.step(2);
  assert.equal(rt.reports[h].s.src, on ? 0.3 : 0.2);
  assert.equal(rt.reports[h].s.probeLegs.length, on ? 0 : 1);
  assert.equal(!!rt.reports[h].s.contact, !!on);
}
for (const on of [undefined, false, true]) {
  exercise(on);
  radio(on);
}
console.log('Probe delivery, chronology, withdrawal and rollback controls passed');
