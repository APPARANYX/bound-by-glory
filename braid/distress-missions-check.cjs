#!/usr/bin/env node
/* G2a/G2b of the generals (Sol's ruling on #1141, 8068574905): distress missions on the G1 axis ledger, behind
 * defendObserve and pullBackObserve (off by default, and only with axisLedger). Checked here:
 *
 *   off          with the G2 flags off (G1 alone) the general traces no distress and gives no mission
 *   missions     with them on (meeting 3 and countryside 42, 420 s): squads in distress are given missions, and they
 *                end; every mission order is intent only (posture defend, no objective, an area and an expiry); a
 *                squad on a mission is never ordered to assault before it ends; every pull-back names a safer area
 *                with the way clear of known contacts and the line to the HQ (the census's route out)
 *   trace        every mission trace ends ', until <N> s (ends at <T> s)', N its protection (the census's contract)
 *   in place     a defend-in-place replaces an assault (countryside 7, 330 s), never an order to hold or defend
 *   squad        a squad told to observe never bounds, advances, clears or sends men out to look while it is (from 3 s
 *                after the order reaches it: its next think; a squad waiting for a new leader decides after succession)
 *   brief        a squad on a mission is briefed as observe, pull back or defend in place, posture defend
 *   exits        every end of a consolidation is traced with the report that changed, or says none did
 *   beliefs      the force tactics reads only beliefs and its own unit list (the principles census's static scan)
 *   repeat       a second run makes the same decisions
 *   node braid/distress-missions-check.cjs
 */
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const crypto = require('node:crypto');
const { createBattle } = require(path.join(__dirname, 'world.js'));
const { KIND } = require(path.join(__dirname, 'braid.js'));
const P = require(
  path.join(__dirname, '..', 'scripts', 'braid-handoff', 'census', 'generals', 'principles-census.js')
);

const G2 = { axisLedger: true, defendObserve: true, pullBackObserve: true };
const FORBIDDEN = { bound: 1, advance: 1, clear: 1, investigate: 1 };

function forces(rt) {
  const out = [];
  for (let i = 0; i < rt.n; i++) if (rt.i.kind[i] === KIND.FORCE) out.push(i);
  return out;
}

/* One battle: every force trace, and at every step the orders of squads on a mission and the actions of squads
   told to observe, checked as they happen. */
function watched(opts, seconds) {
  const b = createBattle(Object.assign({ duration: seconds }, opts));
  const rt = b.rt,
    traces = rt.traces.filter(r => r.kind === 'force'),
    trace = rt.trace;
  rt.trace = function () {
    const r = trace.apply(this, arguments);
    if (r.kind === 'force') traces.push(r);
    return r;
  };
  const w = {
    b,
    traces,
    missionOrders: 0,
    badOrders: [],
    assaultOnMission: [],
    squadActs: [],
    obsSince: {},
    briefs: []
  };
  let next = 0;
  while (!b.ended && b.time < seconds) {
    b.step();
    for (const f of forces(rt)) {
      const plan = rt.plans && rt.plans[f];
      if (!plan || !plan.g2) continue;
      for (const k of Object.keys(plan.g2)) {
        const j = +k,
          m = plan.g2[k],
          o = rt.orders[j];
        if (!rt.i.alive[j] || rt.t >= m.until || !o) continue;
        if (o.mission) {
          w.missionOrders++;
          if (
            o.posture !== 'defend' ||
            o.objectiveId != null ||
            o.x == null ||
            o.r == null ||
            !(o.expiresAt > 0)
          )
            w.badOrders.push(rt.ext[j] + ' ' + JSON.stringify(o).slice(0, 80));
        }
        if (o.posture === 'assault' && rt.t - m.at > 6)
          w.assaultOnMission.push(b.time.toFixed(1) + ' ' + rt.ext[j]);
      }
    }
    for (let i = 0; i < rt.n; i++) {
      if (rt.i.kind[i] !== KIND.SQUAD || !rt.i.alive[i]) continue;
      const o = rt.orders[i];
      // From its first think after the order: 3 s (its reaction is under 1 s, unless it is fighting).
      if (!(o && o.observe)) {
        delete w.obsSince[i];
        continue;
      }
      // A squad waiting for a new leader makes no decision until succession (its tasks run on): its 3 s start then.
      if (w.obsSince[i] == null || rt.f.leaderlessUntil[i] > 0) w.obsSince[i] = rt.t;
      if (rt.t - w.obsSince[i] > 3 && FORBIDDEN[rt.actionName[i]])
        w.squadActs.push(b.time.toFixed(1) + ' ' + rt.ext[i] + ' ' + rt.actionName[i]);
    }
    if (b.time >= next) {
      next += 5;
      for (const f of forces(rt)) {
        const br = b.tactics.brief(rt, f);
        if (br) w.briefs.push(br);
      }
    }
  }
  return w;
}

const tests = [];
function test(name, fn) {
  tests.push([name, fn]);
}

let runs = null;
function battles() {
  if (!runs)
    runs = [
      watched(Object.assign({ scenario: 'meeting', seed: 3, squads: 5, enemySquads: 5 }, G2), 420),
      watched(Object.assign({ scenario: 'countryside', seed: 42, squads: 5, enemySquads: 5 }, G2), 420)
    ];
  return runs;
}

test('G1 alone: no distress traced and no mission given', function () {
  const w = watched({ scenario: 'meeting', seed: 3, squads: 5, enemySquads: 5, axisLedger: true }, 300);
  assert.equal(w.traces.filter(r => r.action === 'distress').length, 0, 'distress with the G2 flags off');
  assert.equal(w.missionOrders, 0, 'missions with the G2 flags off');
});

test('missions are given and end; each order is intent only; none is an assault before it ends', function () {
  let given = 0,
    released = 0,
    orders = 0;
  for (const w of battles()) {
    given += w.traces.filter(
      r => r.action === 'distress' && /^(defendObserve|pullBackObserve|defendInPlace) /.test(r.why)
    ).length;
    released += w.traces.filter(r => r.action === 'distress' && /^release /.test(r.why)).length;
    orders += w.missionOrders;
    assert.deepEqual(w.badOrders.slice(0, 3), [], w.badOrders.length + ' mission orders not intent only');
    assert.deepEqual(
      w.assaultOnMission.slice(0, 3),
      [],
      w.assaultOnMission.length + ' assault orders to squads on a mission'
    );
  }
  assert.ok(
    given >= 2 && released >= 1 && orders >= 50,
    given + ' missions, ' + released + ' released, ' + orders + ' mission-order steps'
  );
});

test('every pull-back names a safer area with the way clear of known contacts', function () {
  let n = 0;
  for (const w of battles())
    for (const r of w.traces.filter(r => r.action === 'distress' && /^pullBackObserve /.test(r.why))) {
      n++;
      assert.match(
        r.why,
        /: \w+, to -?\d+,-?\d+ \(safer area \d+ m back, the way clear of known contacts, and the line to the HQ\), /
      );
    }
  assert.ok(n >= 1, n + ' pull-backs');
});

test("every mission trace carries the census's ', until <N> s' (N its protection) and when it ends", function () {
  let n = 0;
  for (const w of battles())
    for (const r of w.traces.filter(
      r => r.action === 'distress' && /^(defendObserve|pullBackObserve|defendInPlace) /.test(r.why)
    )) {
      n++;
      const m = /, until (\d+) s \(ends at (\d+) s\)$/.exec(r.why);
      assert.ok(m, r.why);
      assert.ok(+m[1] === 60 || +m[1] === 120, r.why);
      assert.ok(Math.abs(+m[2] - (r.t + +m[1])) <= 1, r.t + ' ' + r.why);
    }
  assert.ok(n >= 2, n + ' missions');
});

test('a defend-in-place replaces an assault, never a squad already holding or defending', function () {
  // countryside 7 (5v5), respawn off: ge's squads assaulting B are surrounded with no way back at 305-310 s
  const w = watched(Object.assign({ scenario: 'countryside', seed: 7, squads: 5, enemySquads: 5 }, G2), 330);
  const dip = w.traces.filter(r => r.action === 'distress' && /^defendInPlace /.test(r.why));
  assert.ok(dip.length >= 1, dip.length + ' defend-in-place missions');
  for (const r of dip)
    assert.match(r.why, /, posture defend where it is, replacing its assault on \w+ \(no safer area: /);
});

test('a squad told to observe never bounds, advances, clears or sends men out to look', function () {
  for (const w of battles())
    assert.deepEqual(w.squadActs.slice(0, 3), [], w.squadActs.length + ' forbidden actions');
});

test('a squad on a mission is briefed as observe, pull back or defend in place, posture defend', function () {
  let seen = 0;
  for (const w of battles())
    for (const br of w.briefs)
      for (const o of br.orders)
        if (o.role === 'observe' || o.role === 'pull back' || o.role === 'defend in place') {
          seen++;
          assert.equal(o.posture, 'defend', o.squad + ' ' + o.role);
          assert.equal(o.objective, null, o.squad + ' ' + o.role);
        }
  assert.ok(seen >= 3, seen + ' mission briefs');
});

test('every end of a consolidation names the report that changed, or says none did', function () {
  for (const w of battles())
    for (const r of w.traces.filter(r => r.action === 'axis' && /^consolidation at /.test(r.why)))
      assert.match(
        r.why,
        /^consolidation at \w+ ends: ([\w-]+ report \d+ s old shows .+|no report of his squads changed since it began)$/
      );
});

test('a reopened axis does not churn a consolidation on the same old culmination', function () {
  // village 7 (5v5): the ledger's culmination at B reopens, and the balance there flickers across the reopen
  // threshold for the rest of the battle. G2 must not end a consolidation and re-enter it on that old record.
  const w = watched(Object.assign({ scenario: 'village', seed: 7, squads: 5, enemySquads: 5 }, G2), 800);
  const open = {};
  const spans = [];
  let starts = 0;
  for (const r of w.traces) {
    if (r.action !== 'axis') continue;
    let m = /^consolidate at (\w+)/.exec(r.why || '');
    if (m) {
      const k = r.id + ':' + m[1];
      if (open[k] == null) {
        open[k] = r.t;
        starts++;
      }
      continue;
    }
    m = /^consolidation at (\w+) ends:/.exec(r.why || '');
    if (m) {
      const k = r.id + ':' + m[1];
      if (open[k] != null) {
        spans.push(r.t - open[k]);
        delete open[k];
      }
    }
  }
  assert.ok(starts <= 3, starts + ' consolidations in 800 s: the reopened axis churned');
  assert.ok(spans.length >= 2, spans.length + ' consolidations ended');
  assert.ok(
    spans.every(d => d >= 59),
    'shortest consolidation ' + Math.min(...spans).toFixed(1) + ' s'
  );
});

test('the force tactics reads only beliefs and its own unit list', function () {
  assert.deepEqual(P.staticScan(path.join(__dirname, '..')).violations, []);
});

test('a second run makes the same decisions', function () {
  const opts = Object.assign({ scenario: 'village', seed: 7, squads: 3, enemySquads: 3 }, G2);
  const h = w =>
    crypto
      .createHash('sha1')
      .update(JSON.stringify(w.traces.map(r => [r.t, r.id, r.action, r.why])))
      .digest('hex');
  assert.equal(h(watched(opts, 240)), h(watched(opts, 240)));
});

let failed = 0;
for (const [name, fn] of tests) {
  try {
    fn();
    console.log('ok   ' + name);
  } catch (e) {
    failed++;
    console.error('FAIL ' + name + '\n  ' + String(e.message).split('\n').join('\n  '));
  }
}
if (failed) {
  console.error(failed + ' of ' + tests.length + ' failed');
  process.exit(1);
}
const all = battles();
console.log(
  'distress missions: ' +
    tests.length +
    ' checks; ' +
    all
      .map(
        w =>
          w.traces.filter(
            r => r.action === 'distress' && /^(defendObserve|pullBackObserve|defendInPlace) /.test(r.why)
          ).length + ' missions'
      )
      .join(', ')
);
