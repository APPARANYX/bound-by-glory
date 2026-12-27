'use strict';
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const Tactics = require('./tactics.js');
const { KIND } = require('./braid.js');
const flags = {
  axisLedger: true,
  evidenceAge: true,
  ownForceReports: true,
  defendObserve: true,
  pullBackObserve: true,
  terrainIntel: true,
  routeCover: true,
  footExposure: true,
  shiftAccess: true,
  footEta: true,
  shiftTies: true,
  etaSources: true,
  reportedPower: true,
  singleAssault: true,
  courseChoice: true,
  reactionConfidence: true,
  jointRendezvous: true,
  holderRelease: true,
  mutualSupport: true
};
const opts = { scenario: 'meeting', seed: 4, squads: 5, ...flags };
const Core = require('./tactics/core/tactics.js');
const Squad = require('./tactics/squad/tactics.js');
const enabled = { ...opts, selectiveCommitment: true, assemblyIntel: true, boundedProbe: true };
function stage({
  openingCommitment = false,
  on = true,
  hidden = false,
  young = false,
  missing = false,
  second = false,
  protectedSquad = false,
  stale = false,
  riding = false,
  pinnedSize = 8,
  blocked = false,
  change = {},
  weak = true,
  omit = false,
  mixed = false
} = {}) {
  const { rt } = createBattle({ ...enabled, boundedProbe: on, openingCommitment }),
    h = rt.idOf('us-hq'),
    p = rt.plans[h],
    kids = rt.children[h];
  const line = kids.filter(j => j !== p.reserve),
    [pinned, other] = line;
  p.g2log = Object.fromEntries(line.map(j => [j, 12]));
  rt.t = 80;
  Object.assign(p, {
    focus: null,
    consolidate: 'B',
    consolidatedAt: young ? 70 : 10,
    steps: [],
    step: 0,
    effort: [],
    holdAt: {},
    lastKid: kids.at(-1),
    committedAt: 10
  });
  for (const k of line) p.holdAt[k] = { x: k === pinned ? 100 : 250, z: 250 };
  for (const id of ['A', 'C'])
    Object.assign(rt.objectives.get(id), { priority: 2.4, x: id === 'A' ? 175 : 325 });
  Object.assign(rt.objectives.get('C'), { x: 180, z: 70, r: 5 });
  rt.objectives.get('B').priority = 2.5;

  const ground = [
    {
      axis: 'C',
      side: 'us',
      approach: '@us/slot-0',
      direction: 'inbound',
      mobility: 'foot',
      source: rt.ext[other] + '-m0',
      assemblyEpoch: rt.epoch,
      observation: 'closed',
      kind: 'blocked',
      observedAt: 77
    }
  ];
  function report(j) {
    const x = j === pinned ? 100 : mixed && j === other ? 150 : 70,
      z = j === pinned ? 250 : 35;
    const len = Math.hypot(180 - x, 70 - z);
    return {
      x,
      z,
      probeEpoch: rt.epoch,
      probeLegs:
        omit && j === other
          ? []
          : [
              {
                axis: 'C',
                x: x + (35 * (180 - x)) / len,
                z: z + (35 * (70 - z)) / len,
                r: 5,
                seconds: 29,
                clear: true,
                visible: true,
                observedAt: 79,
                ...(j === other ? change : {})
              }
            ]
    };
  }
  if (protectedSquad)
    p.g2 = {
      [other]: {
        course: 'defendObserve',
        axis: 'B',
        at: 75,
        until: 115,
        x: 250,
        z: 250,
        r: 25,
        lookX: 200,
        lookZ: 250
      }
    };
  for (const j of kids)
    rt.deliver({
      kind: 'sitrep',
      from: j,
      to: h,
      data: {
        sentAt: stale && j === other ? 60 : 79,
        assignedAt: 1,
        posture: 'defend',
        order: 'B',
        size: missing && j === pinned ? undefined : j === pinned ? pinnedSize : 8,
        strength: 1,
        stress: 0,
        transit: riding && j === other ? 1 : 0,
        ...report(j),
        ground: blocked && j === other ? ground : undefined,
        ...(j === pinned || (second && j === other)
          ? { contact: { x: 110, z: weak ? 250 : 160, conf: 0.5, observedAt: 79 } }
          : {})
      }
    });
  if (hidden) {
    for (const j of kids) rt.f.x[j] += 300;
    rt.f.x[rt.idOf('ge-s0')] += 400;
    for (const o of rt.objectives.values()) o.owner = 'ge';
  }
  const sent = [],
    send = rt.send;
  rt.send = function (from, to, kind, data) {
    if (from === h && kind === 'directive')
      sent.push({
        to: rt.ext[to],
        data: structuredClone(data),
        objective: data.objectiveId,
        posture: data.posture,
        x: data.x,
        z: data.z,
        mission: data.mission
      });
    return send.apply(this, arguments);
  };
  Tactics.tables[KIND.FORCE][0].run({ rt, i: h, t: rt.t });

  return {
    rt,
    h,
    sent,
    line,
    other,
    pinned,
    probe: rt.plans[h].probe,
    orders: sent.filter(o => o.mission === 'boundedProbe')
  };
}
const test = stage();
assert.equal(test.orders.length, 3, 'clear group should receive a short observation only');
assert.deepEqual(test.probe.power, { power: 24, denominator: 32, share: 0.75 });
assert.equal(test.rt.plans[test.h].consolidate, 'B');
assert.deepEqual(test.rt.plans[test.h].steps, []);
assert.ok(test.sent.every(o => o.posture === 'defend'));
assert.ok(test.orders.every(o => o.data.observe && o.data.objectiveId === null && o.data.expiresAt === 140));
assert.deepEqual(
  test.orders.map(o => o.to),
  test.probe.members.map(m => m.squad)
);
assert.deepEqual(
  test.sent.map(o => o.to).filter(s => !test.orders.some(o => o.to === s)),
  ['us-s0', 'us-s3']
);
assert.deepEqual(stage({ hidden: true }).sent, test.sent);
assert.equal(stage({ mixed: true }).orders.length, 3);
assert.equal(stage({ pinnedSize: 16 }).probe.power.share, 0.6);
assert.equal(stage({ riding: true }).orders.length, 2);
for (const args of [
  { on: false },
  { weak: false },
  { missing: true },
  { pinnedSize: 17 },
  { omit: true },
  { young: true },
  { protectedSquad: true },
  { stale: true },
  { second: true },
  { blocked: true },
  { mixed: true, blocked: true },
  ...[
    { x: 250 },
    { r: 20 },
    { axis: 'A' },
    { clear: false },
    { visible: false },
    { observedAt: 20 },
    { seconds: 1 },
    { seconds: 61 },
    { seconds: NaN }
  ].map(change => ({ change }))
]) {
  const r = stage(args);
  assert.equal(r.orders.length, 0, JSON.stringify(args));
  assert.ok(!r.sent.some(o => o.posture === 'assault'));
}
for (const name of [...Object.keys(flags), 'selectiveCommitment', 'assemblyIntel', 'boundedProbe']) {
  assert.ok(!createBattle({ ...enabled, [name]: false }).rt.flags.boundedProbe, name);
}
const runForce = (r, t) => {
  r.rt.t = t;
  Tactics.tables[KIND.FORCE][0].run({ rt: r.rt, i: r.h, t });
};
// Exercise the force sender and receiver together. Each order must refer
// to this recipient's original coordinates even for different starting areas.
const addressed = stage({ openingCommitment: true, mixed: true });
assert.equal(addressed.orders.length, 3);
addressed.rt.t = 81;
for (const { to, data } of addressed.orders) {
  const squad = addressed.rt.idOf(to),
    source = addressed.rt.reports[addressed.h][to];
  assert.deepEqual(
    [data.probe.squad, data.probe.fromX, data.probe.fromZ, data.probe.observedAt],
    [to, source.x, source.z, source.src]
  );
  addressed.rt.deliver({ kind: 'directive', from: addressed.h, to: squad, data });
  assert.equal(addressed.rt.probeStatus[squad].status, 'received');
}
const withdrawal = stage();
const msg = withdrawal.orders[0].data,
  recipient = withdrawal.rt.idOf(withdrawal.orders[0].to);
withdrawal.rt.t = 81;
withdrawal.rt.deliver({ kind: 'directive', from: withdrawal.h, to: recipient, data: msg });
withdrawal.rt.actionName[recipient] = 'withdraw';
Squad.probeOutcome(Core.context(withdrawal.rt, recipient));
assert.equal(withdrawal.rt.probeStatus[recipient].status, 'withdrawn');
const expired = stage();
runForce(expired, 140);
assert.equal(expired.probe.reason, 'expired');
assert.equal(expired.rt.plans[expired.h].probes.length, 1);
const reject = stage(),
  id = reject.other,
  record = reject.probe,
  leg = record.members.find(m => m.squad === reject.rt.ext[id]);
const ack = {
  epoch: record.epoch,
  at: 80,
  until: 140,
  id: record.id,
  axis: 'C',
  x: leg.x,
  z: leg.z,
  r: leg.r,
  receivedAt: 81,
  observedAt: 82,
  status: 'refused'
};
const deliver = (from, notice) => {
  reject.rt.t = 84;
  reject.rt.deliver({
    kind: 'sitrep',
    from,
    to: reject.h,
    data: {
      x: 70,
      z: 35,
      size: 8,
      strength: 1,
      transit: 0,
      stress: 0,
      posture: 'defend',
      assignedAt: 1,
      sentAt: 83,
      probeEpoch: record.epoch,
      probe: notice
    }
  });
};
for (const delta of [
  { id: 'other' },
  { at: 81 },
  { axis: 'B' },
  { epoch: 0 },
  { x: 25 },
  { r: 6 },
  { until: 141 },
  { observedAt: 84 },
  { receivedAt: 79 },
  { status: 'arrived' },
  { departedAt: 81 }
]) {
  deliver(id, { ...ack, ...delta });
  assert.ok(!leg.reply);
}
deliver(reject.pinned, ack);
assert.ok(record.members.every(m => !m.reply));
deliver(id, ack);
assert.equal(leg.reply.deliveredAt, 84);
assert.equal(record.members.filter(m => m.reply).length, 1);
runForce(reject, 84);
assert.equal(record.reason, 'stopped');
assert.ok(!reject.rt.plans[reject.h].steps.length);
const before = reject.sent.length;
runForce(reject, 85);
assert.ok(!reject.sent.slice(before).some(o => o.mission === 'boundedProbe'));
const snapshot = Tactics.brief(reject.rt, reject.h);
assert.equal(snapshot.probes[0].reason, 'stopped');
snapshot.probes[0].members[0].x = 0;
assert.notEqual(record.members[0].x, 0);
// A return delivered before the deadline is known before the force's next
// think lands on the deadline. Expiry must not erase that outcome.
function boundaryProbe(deliveredAt, sentAt) {
  const r = stage(),
    rec = r.probe;
  r.rt.t = deliveredAt;
  for (const leg of rec.members) {
    r.rt.deliver({
      kind: 'sitrep',
      from: r.rt.idOf(leg.squad),
      to: r.h,
      data: {
        x: 70,
        z: 35,
        size: 8,
        strength: 1,
        transit: 0,
        stress: 0,
        posture: 'defend',
        assignedAt: 1,
        sentAt,
        probeEpoch: rec.epoch,
        probe: {
          epoch: rec.epoch,
          at: rec.at,
          until: rec.until,
          id: rec.id,
          axis: rec.axis,
          x: leg.x,
          z: leg.z,
          r: leg.r,
          receivedAt: 81,
          acceptedAt: 82,
          departedAt: 83,
          observedAt: 138.5,
          status: 'arrived'
        }
      }
    });
  }
  assert.ok(rec.members.every(m => m.reply?.status === 'arrived'));
  runForce(r, Math.max(140, deliveredAt));
  return rec;
}
assert.equal(boundaryProbe(139, 138.9).reason, 'observed');
assert.equal(boundaryProbe(140, 139.9).reason, 'expired');
assert.equal(boundaryProbe(141, 140.5).reason, 'expired');
function walk(mode, openingCommitment) {
  const b = createBattle({ ...enabled, openingCommitment }),
    rt = b.rt,
    h = rt.idOf('us-hq'),
    j = rt.idOf('us-s2'),
    movers = rt.children[j];
  const send = rt.send;
  let order, task;
  assert.equal(!!rt.flags.openingCommitment, openingCommitment);
  // Place a fallback cue at the next squad decision. Leave timing, radio,
  // individual decisions and movement to the ordinary world simulation.
  if (mode === 'isolation' || mode === 'retreat') {
    const think = rt.think;
    rt.think = function (i) {
      const status = rt.probeStatus?.[j]?.status;
      if (i === j && mode === 'isolation' && status === 'received') rt.i.isolated[movers[0]] = 1;
      if (i === j && mode === 'retreat' && status === 'departed') {
        rt.i.sawWithdraw[movers[0]] = 1;
        rt.f.withdrawSeenAt[movers[0]] = rt.t;
      }
      return think.apply(this, arguments);
    };
  }
  // Hold the original attack directive out of this controlled squad exercise.
  // The world handles movement, local checks, radio delay and all soldier decisions.
  rt.send = function (from, to, kind, data, channel) {
    if (from === h && to === j && kind === 'directive' && !data.probe) return;
    if (
      from === j &&
      kind === 'directive' &&
      to === movers[0] &&
      (rt.i.sawWithdraw[to] || rt.i.isolated[to]) &&
      openingCommitment
    ) {
      assert.ok(!data.probeId && !data.probeWatch, 'a fallback member must retain control');
    }
    if (from === j && kind === 'directive' && data.probeId) task = { from, to, kind, data };
    return send.apply(this, arguments);
  };
  let max = 0,
    fromPos,
    log,
    first;
  while (b.time < 55) {
    b.step();
    const report = rt.reports[h]?.[rt.ext[j]];
    const chosen = report?.probeLegs?.find(p => p.axis === 'B');
    if (!order && chosen) {
      assert.equal(chosen.observedAt, report.src);
      assert.ok(report.src < report.t && report.t <= rt.t);
      const local = Core.context(rt, j),
        first = movers[0],
        seen = rt.memberCheck[first];
      const checked = () => Squad.probeLegs(local).some(p => p.axis === 'B');
      assert.ok(checked());
      rt.memberCheck[first] = undefined;
      assert.ok(!checked());
      rt.memberCheck[first] = seen;
      rt.i.underFire[first] = 1;
      assert.ok(!checked());
      rt.i.underFire[first] = 0;
      if (openingCommitment) {
        for (const key of ['sawWithdraw', 'isolated']) {
          rt.i[key][first] = 1;
          assert.ok(!checked(), key);
          rt.i[key][first] = 0;
        }
        const previous = rt.tasks[first];
        rt.tasks[first] = { roleCode: Core.TASK.withdraw };
        assert.ok(!checked());
        rt.tasks[first] = previous;
        assert.ok(checked());
      }
      const at = rt.t,
        until = at + 60,
        id = 'us-hq/' + rt.epoch + '/' + at;
      const source = { squad: rt.ext[j], fromX: report.x, fromZ: report.z, observedAt: report.src };
      const probe = { id, epoch: rt.epoch, axis: 'B', at, ...(openingCommitment ? source : {}) };
      log = { ...probe, until, members: [{ ...source, ...chosen }] };
      rt.plans[h].probes = [log];
      order = {
        objectiveId: null,
        x: chosen.x,
        z: chosen.z,
        r: 5,
        dx: 0,
        dz: 1,
        observe: 1,
        mission: 'boundedProbe',
        posture: 'defend',
        lookX: 250,
        lookZ: 250,
        expiresAt: until,
        probe,
        issuedAt: at
      };
      rt.send(h, j, 'directive', order, 'radio');
    }
    const state = rt.probeStatus?.[j];
    if (!state) continue;
    if (!first) first = state.receivedAt;
    if (mode === 'obstruction' && state.status === 'departed') {
      rt.adapter.probeMember = () => null;
    }
    if (mode === 'refuse') rt.adapter.probeMember = () => null;
    if (state.start && !fromPos)
      fromPos = { id: state.start.soldier, x: rt.f.x[state.start.soldier], z: rt.f.z[state.start.soldier] };
    if (fromPos)
      max = Math.max(max, Math.hypot(rt.f.x[fromPos.id] - fromPos.x, rt.f.z[fromPos.id] - fromPos.z));
    if (
      log.members[0].reply &&
      ['arrived', 'halted', 'expired', 'refused', 'withdrawn'].includes(log.members[0].reply.status)
    )
      break;
  }
  return { order, first, task, log, max, rt, h, j };
}
for (const openingCommitment of [false, true]) {
  const clear = walk('clear', openingCommitment),
    out = clear.log.members[0].reply;
  assert.equal(out.status, 'arrived');
  assert.ok(
    out.at < out.receivedAt &&
      out.receivedAt <= out.acceptedAt &&
      out.acceptedAt < out.departedAt &&
      out.departedAt < out.observedAt &&
      out.observedAt <= out.sentAt &&
      out.sentAt < out.deliveredAt
  );
  assert.ok(clear.max > 1);
  assert.ok(!clear.rt.reports.ground?.[clear.h]?.some(r => r.source.startsWith('us-s2')));
  assert.ok(
    clear.rt.children[clear.j].every(j => Math.hypot(clear.rt.f.x[j] - out.x, clear.rt.f.z[j] - out.z) < 6)
  );
  const halted = walk('obstruction', openingCommitment),
    stopped = halted.log.members[0].reply;
  assert.equal(stopped.status, 'halted');
  assert.ok(stopped.departedAt < stopped.observedAt);
  const refused = walk('refuse', openingCommitment).log.members[0].reply;
  assert.equal(refused.status, 'refused');
  assert.equal(refused.departedAt, undefined);
  if (openingCommitment) {
    const isolated = walk('isolation', true).log.members[0].reply;
    assert.equal(isolated.status, 'refused');
    assert.equal(isolated.departedAt, undefined);
    const retreat = walk('retreat', true).log.members[0].reply;
    assert.equal(retreat.status, 'halted');
    assert.ok(retreat.departedAt < retreat.observedAt);
  }
  const t = clear.rt,
    watermark = t.lastDirective[clear.task.to];
  t.t = clear.log.until + 1;
  t.deliver(clear.task);
  assert.equal(t.lastDirective[clear.task.to], watermark);
  t.reset(4);
  assert.ok(!t.probeStatus && !t.plans.length && !t.reports.ground);
  console.log(
    'Bounded probe controls passed',
    JSON.stringify({
      openingCommitment,
      receipt: out.receivedAt,
      departed: out.departedAt,
      arrived: out.observedAt,
      reported: out.deliveredAt,
      interrupted: stopped.status,
      unsafe: refused.status
    })
  );
}
