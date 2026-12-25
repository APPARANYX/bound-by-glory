'use strict';
// Synthetic clock only. Exercise delivery, squad reporting and actual force scoring.
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { KIND } = require('./braid.js');
const Force = require('./tactics/force/tactics.js');
const Post = require('./tactics/post/tactics.js');

function relay(options, seen, sent, received) {
  const { rt } = createBattle({ scenario: 'meeting', seed: 7, ...options });
  const squad = rt.ext.indexOf('us-s0'),
    hq = rt.i.parent[squad];
  const { x, z } = rt.objectives.get(rt.plans[hq].focus);
  rt.t = sent - 1;
  rt.deliver({
    kind: 'contact',
    from: rt.ext.indexOf('us-s0-m0'),
    to: squad,
    data: { sub: -2, x, z, conf: 1, observedAt: seen, sentAt: seen }
  });
  rt.t = sent;
  const threat = rt.bestTrack(squad);
  assert.equal(threat.seen, seen);
  let message;
  rt.send = (from, to, kind, data) => {
    if (kind === 'sitrep') message = { from, to, kind, data };
  };
  Post.post({
    rt,
    kind: KIND.SQUAD,
    i: squad,
    t: sent,
    x,
    z,
    contact: true,
    strength: 0.7,
    morale: 0,
    threat
  });
  assert.ok(message?.data.contact);
  rt.t = received;
  rt.deliver(message);
  const report = rt.reports[hq][rt.ext[squad]];
  function score() {
    rt.plans[hq] = null;
    Force.prepare(rt);
    return rt.plans[hq].considered;
  }
  return { rt, hq, report, score };
}
function threat(scores) {
  return scores.some(s => s.terms.some(t => t.threat < 0));
}
const on = { evidenceAge: true };
const failures = [];
function check(name, run) {
  try {
    run();
  } catch (e) {
    failures.push(name + ' ' + e.message);
  }
}
check('delayed delivery', () => {
  const a = relay(on, 18, 20, 51);
  assert.equal(threat(a.score()), false);
});
check('relay and independent status', () => {
  const a = relay(on, 0, 33, 34);
  assert.equal(a.report.contact.observedAt, 0);
  assert.equal(Force.evidence.fresh(a.rt, a.report, true), true);
  assert.equal(a.report.strength, 0.7);
  assert.equal(threat(a.score()), false);
});
check('expiry without another message', () => {
  const a = relay(on, 10, 22, 25);
  for (const age of [15, 15.001, 30, 30.001]) {
    a.rt.t = 10 + age;
    assert.equal(threat(a.score()), age <= 30);
    assert.equal(Force.evidence.contactFresh(a.rt, a.report, true), age <= 15);
  }
});
check('unknown or impossible provenance', () => {
  const a = relay(on, 10, 22, 25);
  for (const t of [undefined, null, NaN, Infinity, -1, 23, '10']) {
    a.report.contact.observedAt = t;
    assert.equal(threat(a.score()), false);
  }
});
check('reset', () => {
  const a = relay(on, 10, 22, 25);
  assert.ok(threat(a.score()));
  a.rt.reset(7);
  assert.ok(!a.rt.reports[a.hq] && !a.rt.plans[a.hq]);
});
check('rollback', () => {
  const a = relay({}, 0, 33, 34),
    b = relay({ evidenceAge: false }, 0, 33, 34);
  assert.deepEqual(a.report, b.report);
  assert.deepEqual(a.score(), b.score());
  assert.ok(!('observedAt' in b.report.contact));
  assert.ok(threat(b.score()));
});
assert.deepEqual(failures, []);
console.log('contact age OK');
