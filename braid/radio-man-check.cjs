'use strict';
// radioMan (Ivan 2026-12-31, logic review item 12): a squad's radio is its sergeant's.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');
const { sendOrder } = require('./tactics/core/tactics.js');

function rig(radioMan) {
  const b = createBattle({ scenario: 'meeting', seed: 3, ...(radioMan == null ? {} : { radioMan }) });
  const rt = b.rt;
  const sarge = Object.values(b.bodies).find(m => m.side === 0 && m.role === 3);
  const squad = rt.i.parent[sarge.idx],
    hq = rt.i.parent[squad];
  const last = () => rt.mailHeap.a.reduce((x, m) => (!x || m.seq > x.seq ? m : x), null);
  const sendAt = () => {
    const n = rt.stats.messages;
    rt.send(hq, squad, 'note', { x: 1 }, 'radio');
    return rt.stats.messages > n ? last().at - rt.t : null;
  };
  return { b, rt, sarge, squad, hq, sendAt };
}

// A loss roll must not shift delivery jitter or later decisions. Reset replays loss independently.
{
  const off = rig(false);
  const on = rig(true);
  on.rt.cfg.radioLoss = 0;
  for (let i = 0; i < 10; i++) assert.equal(on.sendAt(), off.sendAt(), 'intact radio jitter');
  assert.equal(on.rt.rng.next(), off.rt.rng.next());
  const { rt, sendAt } = rig(true);
  rt.cfg.radioLoss = 0.5;
  function outcomes() {
    return Array.from({ length: 32 }, () => sendAt() !== null);
  }
  const first = outcomes();
  assert.ok(first.includes(true) && first.includes(false));
  rt.reset(3);
  rt.rng.next();
  assert.deepEqual(outcomes(), first);
}

// Only the current HQ decision may retry. A failed send cannot suppress it or resurrect a superseded order.
{
  const { rt, hq, squad } = rig(true);
  const order = objectiveId => sendOrder(rt, hq, squad, { objectiveId, x: 1, z: 1, posture: 'defend' });
  rt.t = 1;
  rt.cfg.radioLoss = 1;
  order('A');
  assert.equal(rt.metrics.forceOrders, 0);
  rt.t = 2;
  rt.cfg.radioLoss = 0;
  order('A');
  assert.equal(rt.metrics.forceOrders, 1);
  rt.t = 3;
  order('A');
  assert.equal(rt.metrics.forceOrders, 1, 'accepted send still throttled');
  rt.cfg.radioLoss = 1;
  order('B');
  rt.t = 4;
  rt.cfg.radioLoss = 0;
  order('C');
  const messages = rt.mailHeap.a.filter(m => m.kind === 'directive').sort((a, b) => a.at - b.at);
  assert.deepEqual(messages.map(m => m.data.objectiveId), ['A', 'C']);
  rt.t = 7;
  for (const m of messages.reverse()) rt.deliver(m);
  assert.equal(rt.orders[squad].objectiveId, 'C');
  assert.deepEqual(rt.stats.radio.directive, {
    attempted: 4,
    fallback: 0,
    lost: 2,
    outOfRange: 0,
    queued: 2,
    arrived: 2,
    adopted: 1
  });
}

// Two-way fallback and restoration use the existing succession clock.
{
  const { rt, hq, squad, sarge } = rig(true);
  rt.signal(sarge.idx, 'death', {});
  rt.t = 10;
  assert.equal(rt.ensureLeader(squad), false);
  rt.f.z[squad] = rt.f.z[hq];
  for (const distance of [90, 91, 180, 181]) {
    rt.f.x[squad] = rt.f.x[hq] + distance;
    for (const [from, to] of [[hq, squad], [squad, hq]]) {
      const seq = rt.seq;
      rt.send(from, to, 'note', {}, 'radio');
      const mail = rt.mailHeap.a.find(m => m.seq > seq);
      if (distance > 180) assert.equal(mail, undefined);
      else if (distance > 90) assert.equal(mail.at, rt.t + Math.min(16, 2 + distance / 12));
      else assert.ok(mail.at - rt.t >= 1.33 && mail.at - rt.t < 1.42);
    }
  }
  assert.equal(rt.stats.radio.note.fallback, 8);
  assert.equal(rt.stats.radio.note.outOfRange, 2);
  rt.t = 15.99;
  assert.equal(rt.ensureLeader(squad), false);
  const attempt = () => sendOrder(rt, hq, squad, { objectiveId: 'A', x: 1, z: 1, posture: 'defend' });
  attempt();
  assert.equal(rt.stats.radio.directive.outOfRange, 1);
  rt.t = 16;
  assert.equal(rt.ensureLeader(squad), true);
  assert.equal(rt.hasRadio(squad), true);
  rt.cfg.radioLoss = 0;
  attempt();
  assert.equal(rt.stats.radio.directive.queued, 1, 'range rejection cannot throttle the new leader');
}
// Off: radio whoever is left.
{
  const { rt, sarge, sendAt } = rig(false);
  assert.equal(rt.flags.radioMan, undefined);
  const before = sendAt();
  rt.signal(sarge.idx, 'death', {});
  const after = sendAt();
  assert.ok(before >= 1.4 && before <= 1.8 && after >= 1.4 && after <= 1.8, 'off: radio either way');
}
// On: radio while the sergeant lives; then a runner or voice, by distance, or nothing past runner range.
{
  const { rt, sarge, squad, hq, sendAt } = rig(true);
  assert.equal(rt.flags.radioMan, true);
  assert.ok(rt.hasRadio(squad) && rt.hasRadio(hq));
  let sent = 0;
  for (let k = 0; k < 200; k++) {
    const d = sendAt();
    if (d != null) {
      sent++;
      assert.ok(d >= 1.4 && d <= 1.8, 'on, sergeant alive: radio');
    }
  }
  console.log('on: 200 radio messages, queued', sent, 'lost', rt.stats.radioLost || 0);
  assert.ok(sent > 170 && sent < 200, 'on: about one in twenty is lost');
  rt.signal(sarge.idx, 'death', {});
  assert.equal(rt.hasRadio(squad), false, 'on: his set went with him');
  const d = Math.hypot(rt.f.x[hq] - rt.f.x[squad], rt.f.z[hq] - rt.f.z[squad]);
  const after = sendAt();
  console.log('on, sergeant dead:', d.toFixed(0), 'm from HQ, delay', after);
  if (d > 180) assert.equal(after, null, 'past runner range: it does not arrive');
  else
    assert.ok(
      after !== null && Math.abs(after - (d > 90 ? Math.min(16, 2 + d / 12) : 0.25 + d * 0.012)) < 0.1
    );
  assert.ok(rt.stats.radioless >= 1);
}
// Off is the battle without it.
{
  const bare = battleOptions({ scenario: 'meeting', seed: 3, search: '' });
  delete bare.radioMan;
  const a = createBattle({ ...bare, duration: 120 }),
    o = createBattle({ ...bare, radioMan: false, duration: 120 }),
    on = createBattle({ ...bare, radioMan: true, duration: 120 });
  for (let t = 0; t < 1200; t++) {
    a.step();
    o.step();
    on.step();
  }
  assert.deepEqual(o.summary(), a.summary(), 'radioMan false is the battle without it');
  console.log('120 s on: radio lost', on.rt.stats.radioLost || 0, 'radioless', on.rt.stats.radioless || 0);
  assert.ok((on.rt.stats.radioLost || 0) > 0);
}
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '' }).radioMan, true);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, search: '?radioMan=0' }).radioMan, false);
assert.equal(battleOptions({ scenario: 'meeting', seed: 1, variant: 'no-radio-man' }).radioMan, false);
console.log('radio-man-check ok');
