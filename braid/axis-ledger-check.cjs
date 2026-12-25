#!/usr/bin/env node
/* G1 of the generals (Sol's spec on #905, 8056982906 section 2; rulings 8061472286, 8061506899): the axis ledger
 * (axisLedger, off by default). With it off the battle is the one before G1: that is shown against c6c751f5 on the PR
 * (exact-identity.cjs), not here, where a pinned digest would break on any later change. Checked here:
 *
 *   off          with the flag off a stored sitrep has no G1 field (posture, transit) and the generals keep no ledger
 *   one effort   with it on (meeting 3, 420 s, and countryside 42), in every brief every assault order is the main
 *                effort's on the focus, a garrison's (a plug) or a named support mission's (traced with its squad,
 *                objective, the focus and the main effort's share; not while consolidating); no squad is ordered
 *                to assault an axis the ledger has culminated; at least one axis culminates and the general
 *                consolidates (an empty denominator fails)
 *   reserve      every release is named exploit or plug (the census's legal names)
 *   shifts       every shift states its evidence: off a culminated axis, seen within 30 s, within 300 m and
 *                PLAN_MARGIN over consolidating; off an axis it was attacking, seen within 30 s and within 300 m,
 *                with staying on that axis named as the alternative
 *   transit      with trucks (meeting 3, trucks=2): after each force think, a squad whose last report has men on a
 *                truck has an empty window, and such reports exist
 *   reopen       (synthetic, Sol 8069779380 (a)) a consolidation on the ledger's own culmination, past AXIS_HOLD and
 *                AXIS_DWELL, holds while the balance is unchanged, ends on the sitrep that changes it (the trace names
 *                that report), and the record does not culminate again when the balance flickers back; one entered
 *                on a squad report alone does not end on the reopen rule; G1 alone on village 7 (5v5, 800 s) does
 *                not churn (Ergo's #1151 regression)
 *   evidence     a sitrep that does not say when it was sent never enters the ledger
 *   manpower     the ledger counts the men reported (strength x the size the sitrep gave, or a squad's establishment
 *                of 8 when it gives none): a man moved to another squad, a casualty or a strength field changed
 *                unreported changes nothing (#905 8075051630)
 *   beliefs      the force tactics reads only beliefs and its own unit list (the principles census's static scan)
 *   repeat       a second run with the flag on sends the same decisions
 *   node braid/axis-ledger-check.cjs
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

const LEGAL_RELEASE = /^(exploit: main effort gaining at \w+|plug: enemy at \w+)/;
const SHIFT_CONSOLIDATE = /: \w+ seen (\d+) s ago, (\d+) m, (-?[\d.]+) against consolidating (-?[\d.]+)$/;
const SHIFT_ATTACK = /: \w+ seen (\d+) s ago, (\d+) m, staying on \w+ the alternative \(/;

function checkShift(why) {
  const c = SHIFT_CONSOLIDATE.exec(why),
    a = SHIFT_ATTACK.exec(why);
  assert.ok(c || a, 'the destination evidence is stated: ' + why);
  if (c) assert.ok(+c[1] <= 30 && +c[2] <= 300 && +c[3] >= +c[4] + 0.15 - 0.005, why);
  else assert.ok(+a[1] <= 30 && +a[2] <= 300, why);
}

function forces(rt) {
  const out = [];
  for (let i = 0; i < rt.n; i++) if (rt.i.kind[i] === KIND.FORCE) out.push(i);
  return out;
}

/* One battle with the flag on: every force trace, and the briefs every 5 s checked as they are made. */
function watched(opts, seconds) {
  const b = createBattle(Object.assign({ duration: seconds, axisLedger: true }, opts));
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
    briefs: 0,
    assaults: 0,
    support: 0,
    offFocus: [],
    intoCulminated: [],
    consolidating: 0
  };
  let next = 0;
  while (!b.ended && b.time < seconds) {
    b.step();
    if (b.time < next) continue;
    next += 5;
    for (const f of forces(rt)) {
      const br = b.tactics.brief(rt, f);
      if (!br) continue;
      w.briefs++;
      if (br.consolidate) w.consolidating++;
      for (const o of br.orders) {
        if (o.posture !== 'assault') continue;
        w.assaults++;
        // Named support: its mission traced (squad, objective, the focus, the main effort's share), not consolidating.
        const named =
          o.role === 'supporting' &&
          !br.consolidate &&
          traces.some(
            r =>
              r.action === 'axis' &&
              r.why.indexOf(
                'support: ' +
                  o.squad +
                  ' to seize ' +
                  o.objective +
                  ' beside the main effort at ' +
                  br.focus +
                  ' ('
              ) === 0 &&
              /\(main effort \d+% of the reported power\)$/.test(r.why)
          );
        if (named) w.support++;
        if (!((o.role === 'main effort' && o.objective === br.focus) || o.role === 'garrison' || named))
          w.offFocus.push(b.time.toFixed(1) + ' ' + o.squad + ' ' + o.role + ' -> ' + o.objective);
        if (br.axes && br.axes[o.objective] && br.axes[o.objective].culminated)
          w.intoCulminated.push(b.time.toFixed(1) + ' ' + o.squad + ' -> ' + o.objective);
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
      watched({ scenario: 'meeting', seed: 3, squads: 5, enemySquads: 5 }, 420),
      watched({ scenario: 'countryside', seed: 42, squads: 5, enemySquads: 5 }, 420)
    ];
  return runs;
}

test('flag off: no G1 field in a stored sitrep, and no ledger', function () {
  const b = createBattle({
    scenario: 'meeting',
    seed: 3,
    squads: 5,
    enemySquads: 5,
    trucks: 2,
    duration: 60
  });
  let reports = 0;
  while (!b.ended && b.time < 60) b.step();
  for (const f of forces(b.rt))
    for (const r of Object.values(b.rt.reports[f] || {})) {
      reports++;
      assert.ok(!('posture' in r) && !('transit' in r) && !('size' in r), 'a G1 field with the flag off');
    }
  assert.ok(reports >= 8, reports + ' reports');
  assert.equal(b.rt.ledgers, undefined, 'no ledger with the flag off');
});

test('one main effort: every assault is the main effort on the focus, a garrison, or a named support mission', function () {
  for (const w of battles()) {
    assert.ok(w.assaults >= 50, w.assaults + ' assault orders seen');
    assert.deepEqual(w.offFocus.slice(0, 5), [], w.offFocus.length + ' off-focus assaults');
  }
});

test('one main effort: a squad outside it never assaults the focus as support', function () {
  const w = watched({ scenario: 'countryside', seed: 2, squads: 5, enemySquads: 5 }, 5);
  assert.deepEqual(w.offFocus.slice(0, 5), [], w.offFocus.length + ' off-focus assaults');
});

test('no squad is ordered into an axis the ledger has culminated; axes culminate and the general consolidates', function () {
  let culminated = 0,
    consolidated = 0;
  for (const w of battles()) {
    assert.deepEqual(
      w.intoCulminated.slice(0, 5),
      [],
      w.intoCulminated.length + ' assaults into a culminated axis'
    );
    culminated += w.traces.filter(r => r.action === 'axis' && /^culminated at \w+/.test(r.why)).length;
    consolidated += w.traces.filter(r => r.action === 'axis' && /^consolidate at \w+/.test(r.why)).length;
  }
  assert.ok(
    culminated >= 1 && consolidated >= 1,
    culminated + ' culminations, ' + consolidated + ' consolidations'
  );
});

test('the reserve goes in only to exploit or plug', function () {
  let n = 0;
  for (const w of battles())
    for (const r of w.traces.filter(r => r.action === 'reserve')) {
      n++;
      assert.match(r.why, LEGAL_RELEASE);
    }
  assert.ok(n >= 1, n + ' releases');
});

test('a shift states fresh, reachable evidence: margin over consolidating, or the attacked-axis alternative', function () {
  for (const w of battles())
    for (const r of w.traces.filter(r => r.action === 'axis' && /^shift from /.test(r.why)))
      checkShift(r.why);
});

test('a shift off an attacked axis states its destination evidence', function () {
  checkShift(
    'shift from B to A: A seen 2 s ago, 42 m, staying on B the alternative (stronger than believed at B)'
  );
});

test('trucks: a squad with men on a truck has no axis window', function () {
  const b = createBattle({
    scenario: 'meeting',
    seed: 3,
    squads: 5,
    enemySquads: 5,
    trucks: 2,
    duration: 150,
    axisLedger: true
  });
  const rt = b.rt,
    think = rt.think;
  let riding = 0,
    checked = 0;
  rt.think = function (i) {
    const out = think.apply(this, arguments);
    if (this.i.kind[i] === KIND.FORCE && this.ledgers && this.ledgers[i])
      for (const [key, r] of Object.entries(this.reports[i] || {}))
        if (r.transit > 0) {
          riding++;
          const list = this.ledgers[i].sq[key];
          assert.ok(
            !list || list.length === 0,
            key + ' on a truck with ' + (list && list.length) + ' entries'
          );
        } else checked++;
    return out;
  };
  while (!b.ended && b.time < 150) b.step();
  assert.ok(riding >= 5 && checked >= 5, riding + ' riding reports, ' + checked + ' others');
  assert.ok(b.summary().trucks.lifts >= 1, 'men rode a truck');
});

test('a support start is judged on the census window, squads and contact, not the ledger approximation', function () {
  const tr = P.record(
    {
      scenario: 'countryside',
      seed: 1,
      squads: 5,
      enemySquads: 5,
      trucks: 2,
      respawn: false,
      axisLedger: true,
      duration: 470
    },
    470
  );
  const c = P.analyse(tr).conc;
  assert.equal(c.supportIllegal.stuck, 0, JSON.stringify(c.supportIllegal));
  assert.equal(c.supportIllegal.share, 0, JSON.stringify(c.supportIllegal));
});

test('a sitrep that does not say when it was sent never enters the ledger', function () {
  const w = battles()[0],
    rt = w.b.rt,
    f = forces(rt)[0];
  let squad = -1;
  for (let i = 0; i < rt.n && squad < 0; i++)
    if (rt.i.kind[i] === KIND.SQUAD && rt.i.parent[i] === f && rt.i.alive[i]) squad = i;
  const key = rt.ext[squad];
  rt.deliver({
    at: rt.t,
    seq: 0,
    from: squad,
    to: f,
    kind: 'sitrep',
    data: { x: 1, z: 2, strength: 1, stress: 0, posture: 'assault', transit: 0 }
  });
  const before = (rt.ledgers[f].sq[key] || []).length;
  rt.think(f);
  const after = (rt.ledgers[f].sq[key] || []).length;
  assert.ok(
    after <= before,
    'the ledger took a report with no source time (' + before + ' -> ' + after + ')'
  );
});

/* Synthetic (Sol 8069779380, (a)): the general of meeting 3 consolidating at the main objective on the ledger's
   own culmination there, its record 200 s old (past AXIS_HOLD) and the consolidation 100 s old (past AXIS_DWELL).
   One squad's sitreps, as sent, move the balance; each is weighed by the force's next think. */
function consolidating(culminated) {
  const b = createBattle({
    scenario: 'meeting',
    seed: 3,
    squads: 5,
    enemySquads: 5,
    duration: 60,
    axisLedger: true
  });
  while (!b.ended && b.time < 20) b.step();
  const rt = b.rt,
    f = forces(rt)[0],
    P = rt.plans[f],
    B = rt.objectives.get(P.main),
    sq = P.effort[0],
    traces = [],
    trace = rt.trace;
  rt.trace = function () {
    const r = trace.apply(this, arguments);
    if (r.kind === 'force' && r.id === rt.ext[f] && r.action !== 'idle') traces.push(r.action + ': ' + r.why);
    return r;
  };
  if (culminated)
    rt.ledgers[f].culm[B.id] = {
      t: rt.t - 200,
      cost: 2,
      ground: 0,
      contact: 1,
      men: 2,
      threat: 1,
      power: 1e9
    };
  P.holdAt = Object.create(null);
  for (const j of P.effort) P.holdAt[j] = { x: rt.reports[f][rt.ext[j]].x, z: rt.reports[f][rt.ext[j]].z };
  Object.assign(P, {
    steps: [],
    step: 0,
    effort: [],
    consolidate: B.id,
    consolidatedAt: rt.t - 100,
    consolidatedCulminated: culminated,
    committedAt: rt.t - 100
  });
  // A sitrep from 60 m outside B (within his eyes on it), the enemy at B seen (conf 0.9) or not.
  const report = seen => {
    rt.t += 1;
    rt.deliver({
      at: rt.t,
      seq: 0,
      from: sq,
      to: f,
      kind: 'sitrep',
      data: {
        x: B.x + B.r + 60,
        z: B.z,
        strength: 1,
        stress: 0,
        contact: seen ? { x: B.x, z: B.z, conf: 0.9 } : null,
        objective: B.id,
        status: 'hold',
        culminated: null,
        sentAt: rt.t,
        order: null,
        assignedAt: rt.f.assignedAt[sq],
        posture: 'defend',
        transit: 0
      }
    });
    traces.length = 0;
    rt.think(f);
    return rt.plans[f];
  };
  return { b, rt, f, B, sq, traces, report };
}

test('a consolidation ends when its axis reopens, on the report that reopened it; the clock alone never ends it', function () {
  const s = consolidating(true);
  // The enemy still met there (0.9, the record's 1.0 less RESUME_THREAT is 0.5): past both clocks, it holds.
  let P = s.report(true);
  assert.equal(P.consolidate, s.B.id, 'a consolidation ended with the balance unchanged: ' + s.traces);
  assert.ok(!s.traces.some(t => /reopens/.test(t)), s.traces.join('; '));
  // The same squad reports no enemy there: the axis reopens, the plans are weighed, the report is named.
  P = s.report(false);
  assert.equal(P.consolidate, null, 'still consolidating: ' + s.traces.join('; '));
  assert.ok(
    s.traces.includes(
      'axis: consolidation at ' +
        s.B.id +
        ' reopens: the enemy met there 0.00 (was 1.00): ' +
        s.rt.ext[s.sq] +
        ' report 0 s old, ' +
        (s.B.r + 60) +
        ' m from it, no contact'
    ),
    s.traces.join('; ')
  );
  assert.ok(s.traces.includes('plan: the balance at ' + s.B.id + ' changed -> ' + P.id), s.traces.join('; '));
  // The balance flickers back: the record that reopened does not culminate again (Ergo #1151).
  P = s.report(true);
  const ax = (s.b.tactics.brief(s.rt, s.f).axes || {})[s.B.id];
  assert.ok(!(ax && ax.culminated), 'the reopened record culminated again: ' + JSON.stringify(ax));
  assert.equal(P.consolidate, null, s.traces.join('; '));
});

test('a consolidation entered on a squad report alone, with no ledger record, does not end on the reopen rule', function () {
  const s = consolidating(false);
  const P = s.report(false);
  assert.equal(P.consolidate, s.B.id, s.traces.join('; '));
  assert.ok(!s.traces.some(t => /reopens/.test(t)), s.traces.join('; '));
});

test('a reopened axis does not churn a consolidation: G1 alone, village 7 (5v5), 800 s', function () {
  // Ergo's #1151 regression for G2, here for G1, whose path the reopen is in (Sol 8069779380, (a)).
  const w = watched({ scenario: 'village', seed: 7, squads: 5, enemySquads: 5 }, 800);
  const starts = [],
    spans = [];
  for (const r of w.traces) {
    if (r.action !== 'axis') continue;
    if (/^consolidate at \w+/.test(r.why)) starts.push(r.t);
    else if (/^consolidation at \w+ reopens: /.test(r.why) && starts.length)
      spans.push(r.t - starts[starts.length - 1]);
  }
  assert.ok(starts.length >= 2 && starts.length <= 3, starts.length + ' consolidations in 800 s: ' + starts);
  assert.ok(spans.length >= 2, spans.length + ' reopened');
  assert.ok(
    spans.every(d => d >= 59),
    'a consolidation reopened inside AXIS_DWELL: ' + spans.map(d => d.toFixed(1))
  );
});

/* The men the ledger counts are the men reported (#905 8075051630, Astra's paired test): the same sitreps give the
   same ledger, power and main-effort share whatever the runtime does unreported meanwhile (a man moved to another
   squad, a casualty, a squad's own strength field); a sitrep's size is its denominator, and none is a squad's
   establishment. */
test('the ledger counts the men reported, not the men the runtime holds: a silent transfer changes nothing', function () {
  const book = (change, size) => {
    const b = createBattle({ scenario: 'meeting', seed: 7, axisLedger: true, duration: 30 });
    const rt = b.rt,
      hq = rt.ext.indexOf('us-hq'),
      [a, c] = rt.children[hq];
    rt.t = 12;
    for (const j of rt.children[hq])
      rt.deliver({
        from: j,
        to: hq,
        kind: 'sitrep',
        data: Object.assign(
          {
            sentAt: 10,
            assignedAt: 1,
            order: 'B',
            posture: 'assault',
            strength: 0.75,
            stress: 0.1,
            x: 100 + j,
            z: 80
          },
          size ? { size: size } : {}
        )
      });
    const man = rt.children[a][0];
    if (change === 'transfer') rt.reparent(man, c);
    if (change === 'casualty') rt.i.alive[man] = 0;
    if (change === 'strength') rt.f.strength[a] = 0.05;
    rt.think(hq);
    const L = rt.ledgers[hq];
    return JSON.stringify({ hist: L.hist, sq: L.sq, men: L.hist[rt.ext[a]].map(h => h.men) });
  };
  const base = book('');
  for (const change of ['transfer', 'casualty', 'strength']) assert.equal(book(change), base, change);
  assert.deepEqual(JSON.parse(base).men, [0.75 * 8], 'no size given: a squad establishment of 8');
  assert.deepEqual(JSON.parse(book('', 6)).men, [0.75 * 6], 'the size the sitrep gave');
  assert.equal(book('transfer', 6), book('', 6), 'with its size, a transfer since changes nothing');
});

test('the force tactics reads only beliefs and its own unit list', function () {
  const scan = P.staticScan(path.join(__dirname, '..'));
  assert.deepEqual(scan.violations, []);
});

test('a second run with the flag on makes the same decisions', function () {
  const opts = { scenario: 'village', seed: 7, squads: 3, enemySquads: 3 };
  const h = w =>
    crypto
      .createHash('sha1')
      .update(JSON.stringify(w.traces.map(r => [r.t, r.id, r.action, r.why])))
      .digest('hex');
  assert.equal(h(watched(opts, 200)), h(watched(opts, 200)));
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
  'axis ledger: ' +
    tests.length +
    ' checks; ' +
    all.map(w => w.assaults + ' assault orders, ' + w.consolidating + ' consolidating briefs').join('; ')
);
