#!/usr/bin/env node
/* G0 of the generals (Sol's spec on #905, 8056982906; Kit's review 8057023720): temporal belief and evidence integrity.
 *
 * A squad's sitrep says when it was sent (sentAt) and the assignment it was carrying out then: its order's objective
 * and that assignment's epoch (assignedAt, the issue time of the order that set its objective and posture; a resent
 * order of the same objective and posture keeps the epoch). The general stores the report with its receipt time t and
 * its source time src. Force tactics reads a report's age, its assignment and whether it is fresh (30 s, or 15 s for
 * exploit, axis gain and collapse/plug) through Force.evidence. No decision reads them yet, so every battle is the one
 * before G0: that is shown against bf137644 on the PR, not here, where a pinned digest would break on any later change.
 *
 *   attribution  two battles (slow comms, radio 4.5 s; and trucks=2 with respawn): every sitrep carries the squad's
 *                assignment at the moment it is sent, rebuilt here from the directives the squad obeyed, and the stored
 *                report keeps it and its send time, in 100% of reports. That includes reports that arrive after the
 *                squad's assignment has changed: at least 5 of them in the slow battle and 1 in the truck battle, which
 *                must also carry men by truck. Fewer is an empty denominator, and fails.
 *   freshness    the helpers at 15 s and 30 s, aged from the source time: a report that has just arrived but was sent
 *                16 s ago cannot feed an exploit; no report, or no source time, is never fresh and has no assignment
 *   inputs       each helper's answer is rebuilt from a JSON copy of the stored report and the clock alone
 *   reset        Runtime.reset leaves no ledger, plan, order, epoch, order memory, directive guard or report
 *   repeat       a second run sends and stores the same reports and ends the same
 *   observer     the battle with this check's observers is the battle without them, and a nudging observer is seen
 *   workers      the held-out runner exits nonzero, saying why, on --jobs 0, -1, abc or no value (#1130); so does
 *                exact-identity.cjs on --jobs 0, no battles selected or no --base tree
 *
 * scripts/braid-handoff/census/generals/generals-evidence-mutants.cjs breaks each rule in a copy of the runtime and
 * confirms this check fails on every one.
 *   node braid/generals-evidence-check.cjs
 */
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const { createBattle } = require(path.join(__dirname, 'world.js'));
const { KIND } = require(path.join(__dirname, 'braid.js'));
const E = require(path.join(__dirname, 'tactics', 'force', 'tactics.js')).evidence;

const SECONDS = 180;
const SLOW = {
  scenario: 'countryside',
  seed: 42,
  squads: 5,
  enemySquads: 5,
  config: { radioDelay: 4.5, voiceBase: 0.5, voicePerMetre: 0.03 }
};
const TRUCKS = { scenario: 'meeting', seed: 3, squads: 5, enemySquads: 5, trucks: 2, respawn: true };

function hash(x) {
  return crypto.createHash('sha1').update(JSON.stringify(x)).digest('hex').slice(0, 16);
}

/* Watches one battle's message stream without changing it: the directives each squad obeys (its assignment, rebuilt
   here by the spec's rule: a new epoch when the objective or posture changes, dated by the order's issue time), each
   sitrep as it is sent, and each report as the general stores it. */
function watch(b) {
  const rt = b.rt,
    send = rt.send,
    deliver = rt.deliver;
  const w = {
    now: Object.create(null), // squad -> { obj, posture, epoch }: its assignment as rebuilt here
    sent: new Map(), // message seq -> { from, sentAt, order, assignedAt }: what its sitrep had to carry
    sends: 0,
    stored: 0,
    crossing: 0, // stored after the squad's assignment changed while the report was on its way
    minAge: Infinity, // the youngest report on arrival, by its source time
    bad: [],
    log: []
  };
  function assignment(s) {
    const a = w.now[s];
    return { order: a ? a.obj || null : null, assignedAt: a ? a.epoch : null };
  }
  rt.send = function (from, to, kind, data) {
    const seq = this.seq;
    const out = send.apply(this, arguments);
    if (kind === 'sitrep' && this.seq !== seq) {
      const want = Object.assign({ from: from, sentAt: this.t }, assignment(from));
      w.sends++;
      if (data.sentAt !== want.sentAt || data.order !== want.order || data.assignedAt !== want.assignedAt)
        w.bad.push({ sent: this.ext[from], want: want, got: data });
      w.sent.set(this.seq, want);
      w.log.push(['sent', this.ext[from], this.t, want.order, want.assignedAt]);
    }
    return out;
  };
  rt.deliver = function (m) {
    const alive = this.i.alive[m.to],
      before = this.orders[m.to];
    const out = deliver.apply(this, arguments);
    if (m.kind === 'directive' && this.i.kind[m.to] === KIND.SQUAD && this.orders[m.to] !== before) {
      const d = this.orders[m.to],
        a = w.now[m.to];
      if (!a || a.obj !== d.objectiveId || a.posture !== d.posture)
        w.now[m.to] = {
          obj: d.objectiveId,
          posture: d.posture,
          epoch: d.issuedAt != null ? d.issuedAt : this.t
        };
    } else if (m.kind === 'sitrep' && alive) {
      const r = this.reports[m.to] && this.reports[m.to][this.ext[m.from]],
        want = w.sent.get(m.seq);
      w.stored++;
      if (
        !r ||
        !want ||
        r.t !== this.t ||
        r.src !== want.sentAt ||
        r.order !== want.order ||
        r.assignedAt !== want.assignedAt
      )
        w.bad.push({ stored: this.ext[m.from], want: want, got: r });
      else {
        const now = assignment(m.from);
        if (now.order !== want.order || now.assignedAt !== want.assignedAt) w.crossing++;
        w.minAge = Math.min(w.minAge, this.t - r.src);
      }
      w.log.push([
        'stored',
        this.ext[m.to],
        this.ext[m.from],
        this.t,
        r && r.src,
        r && r.order,
        r && r.assignedAt
      ]);
    }
    return out;
  };
  return w;
}

/* The battle's end, all of it that a change of behaviour would show: the summary, every man and every truck. */
function endOf(b) {
  return hash({
    time: b.time,
    ended: b.ended,
    winner: b.winner,
    summary: b.summary(),
    men: b.order.map(function (id) {
      const m = b.bodies[id];
      return [id, m.x, m.z, m.alive, m.downed];
    }),
    trucks: b.trucks
      ? b.trucks.trucks.map(function (t) {
          return [t.id, t.x, t.z, t.hp, t.wreck, t.mission, t.squad];
        })
      : null,
    stats: b.rt.stats,
    metrics: b.rt.metrics
  });
}

function play(opts, how) {
  how = how || {};
  const b = createBattle(Object.assign({ duration: SECONDS }, opts));
  const w = how.watch ? watch(b) : null;
  let next = 30,
    steps = 0;
  while (!b.ended && b.time < SECONDS) {
    b.step();
    steps++;
    if (how.nudge && steps === 200) b.bodies[b.order[0]].x += 0.5;
    if (how.every30 && b.time >= next) {
      next += 30;
      how.every30(b);
    }
  }
  return { b: b, w: w, end: endOf(b) };
}

/* The helpers' answers for every report a general holds, from a JSON copy of it and a clock that is only the time:
   so each is reproducible from the emitted evidence. Returns how many reports it compared. */
function rebuiltFromEvidence(rt) {
  let n = 0;
  for (let f = 0; f < rt.n; f++) {
    if (rt.i.kind[f] !== KIND.FORCE || !rt.reports[f]) continue;
    for (const k of Object.keys(rt.reports[f])) {
      const r = rt.reports[f][k],
        copy = JSON.parse(JSON.stringify(r)),
        clock = { t: rt.t };
      assert.equal(E.age(clock, copy), E.age(rt, r), 'age of ' + k);
      assert.equal(E.fresh(clock, copy), E.fresh(rt, r), 'fresh support, ' + k);
      assert.equal(E.fresh(clock, copy, true), E.fresh(rt, r, true), 'fresh for an exploit, ' + k);
      assert.deepEqual(E.assignment(copy), E.assignment(r), 'assignment of ' + k);
      n++;
    }
  }
  return n;
}

const tests = [];
function test(name, fn) {
  tests.push([name, fn]);
}

let slow = null,
  inputs = 0,
  truckRun = null;
function slowRun() {
  if (!slow)
    slow = play(SLOW, {
      watch: true,
      every30: function (b) {
        inputs += rebuiltFromEvidence(b.rt);
      }
    });
  return slow;
}

function attributed(w, minCrossing, label) {
  assert.deepEqual(
    w.bad.slice(0, 3),
    [],
    label + ': ' + w.bad.length + ' reports carry or keep the wrong assignment'
  );
  assert.ok(w.sends >= 200 && w.stored >= 200, label + ': ' + w.sends + ' sent, ' + w.stored + ' stored');
  assert.ok(
    w.crossing >= minCrossing,
    label + ': only ' + w.crossing + ' reports arrived after an assignment change (needs ' + minCrossing + ')'
  );
}

test('slow comms: every report is credited to the assignment its squad had when it sent it', function () {
  const s = slowRun();
  attributed(s.w, 5, 'slow comms');
  assert.ok(
    s.w.minAge >= SLOW.config.radioDelay - 1e-9,
    'aged from when it was sent: the youngest arrived ' +
      s.w.minAge.toFixed(2) +
      ' s old, under the radio delay'
  );
});

test('trucks=2, respawn on: the same, in a battle that carries men by truck', function () {
  const t = play(TRUCKS, { watch: true });
  attributed(t.w, 1, 'trucks');
  const lift = t.b.summary().trucks;
  assert.ok(lift && lift.lifts >= 1 && lift.riders.carried >= 1, 'men rode a truck: ' + JSON.stringify(lift));
  truckRun = { stored: t.w.stored, crossing: t.w.crossing, lifts: lift.lifts, carried: lift.riders.carried };
  resetFixture(t.b);
});

test('freshness at 15 s and 30 s, aged from when the report was sent', function () {
  const at = { t: 100 };
  assert.equal(E.AGE, 30);
  assert.equal(E.HOT, 15);
  assert.equal(E.age(at, { t: 99, src: 80 }), 20, 'from its source time, not its receipt');
  assert.equal(E.fresh(at, { t: 99, src: 85 }, true), true, '15 s old: fresh enough for an exploit');
  assert.equal(E.fresh(at, { t: 99, src: 84.9 }, true), false, '15.1 s old: not for an exploit');
  assert.equal(E.fresh(at, { t: 99, src: 84.9 }), true, '15.1 s old: still fresh support');
  assert.equal(E.fresh(at, { t: 99, src: 70 }), true, '30 s old: fresh support');
  assert.equal(E.fresh(at, { t: 99, src: 69.9 }), false, '30.1 s old: stale');
  assert.equal(
    E.fresh(at, { t: 100, src: 84 }, true),
    false,
    'arrived this moment, sent 16 s ago: no exploit on it'
  );
  assert.equal(E.age(at, null), Infinity, 'no report');
  assert.equal(E.fresh(at, null), false);
  assert.equal(E.fresh(at, null, true), false);
  assert.equal(E.age(at, { t: 99 }), Infinity, 'no source time: of unknown age');
  assert.equal(E.fresh(at, { t: 99 }), false, 'never fresh');
  assert.deepEqual(E.assignment({ t: 99, src: 80, order: 'B', assignedAt: 60 }), {
    objective: 'B',
    epoch: 60
  });
  assert.deepEqual(
    E.assignment({ t: 99, src: 80, order: null, assignedAt: null }),
    { objective: null, epoch: null },
    'sent with no order: no assignment'
  );
  assert.equal(E.assignment({ t: 99 }), null, 'no source time: unknown assignment');
  assert.equal(E.assignment(null), null);
});

test('a sitrep that does not say when it was sent is kept with no source time, never fresh', function () {
  const b = createBattle({ scenario: 'village', seed: 7, squads: 3, enemySquads: 3, duration: 5 });
  b.step();
  const rt = b.rt;
  let squad = -1;
  for (let i = 0; i < rt.n && squad < 0; i++) if (rt.i.kind[i] === KIND.SQUAD) squad = i;
  const force = rt.i.parent[squad];
  rt.deliver({
    at: rt.t,
    seq: 0,
    from: squad,
    to: force,
    kind: 'sitrep',
    data: { x: 1, z: 2, strength: 1, stress: 0 }
  });
  const r = rt.reports[force][rt.ext[squad]];
  assert.equal(r.t, rt.t, 'stored');
  assert.equal(r.src, null, 'no source time');
  assert.equal(E.fresh(rt, r), false, 'never fresh');
  assert.equal(E.assignment(r), null, 'no assignment');
});

test('every helper input is rebuilt from the emitted report and the clock alone', function () {
  slowRun();
  assert.ok(inputs >= 30, 'compared ' + inputs + ' stored reports');
});

function resetFixture(b) {
  const rt = b.rt,
    squads = [];
  for (let i = 0; i < rt.n; i++) if (rt.i.kind[i] === KIND.SQUAD) squads.push(i);
  // Something to forget, or the check proves nothing.
  assert.ok(
    squads.some(i => rt.orders[i]) && squads.some(i => rt.f.assignedAt[i] > 0),
    'orders and epochs held'
  );
  assert.ok(
    squads.some(i => rt.lastDirective[i]),
    'directive guards held'
  );
  assert.ok(
    rt._orderKeys && rt._taskKeys && rt.plans.length && rt.reports.some(Boolean),
    'order memory, plans, reports'
  );
  rt.ledgers = [{ obj: 'A', t: rt.t }]; // what G1 keeps there
  rt.reset(7);
  assert.equal(rt.ledgers, undefined, 'ledgers');
  assert.deepEqual(rt.plans, [], 'plans');
  assert.deepEqual(
    [rt._orderKeys, rt._orderAt, rt._taskKeys, rt._taskAt],
    [undefined, undefined, undefined, undefined],
    'order memory'
  );
  for (let i = 0; i < rt.n; i++) {
    assert.equal(rt.orders[i], null, 'order of ' + i);
    assert.equal(rt.f.assignedAt[i], 0, 'epoch of ' + i);
    assert.equal(rt.lastDirective[i], null, 'directive guard of ' + i);
    assert.equal(rt.reports[i], null, 'reports held by ' + i);
  }
}

test('a second run sends and stores the same reports, and ends the same', function () {
  const s = slowRun(),
    again = play(SLOW, { watch: true });
  assert.equal(again.w.log.length, s.w.log.length, 'as many reports');
  assert.equal(hash(again.w.log), hash(s.w.log), 'the same reports');
  assert.equal(again.end, s.end, 'the same end');
});

test('the observers change nothing, and a nudge is seen', function () {
  const s = slowRun(),
    bare = play(SLOW);
  assert.equal(s.end, bare.end, 'the watched battle ends as the unwatched one');
  assert.notEqual(play(SLOW, { nudge: true }).end, bare.end, 'one man moved 0.5 m once: another battle');
});

test('the held-out runner and the identity tool fail instead of running no battles (#1130)', function () {
  const dir = path.join(__dirname, '..', 'scripts', 'braid-handoff', 'census', 'generals'),
    repo = path.join(__dirname, '..');
  function fails(tool, args, why) {
    const r = cp.spawnSync(process.execPath, [path.join(dir, tool)].concat(args), {
      encoding: 'utf8',
      timeout: 20000
    });
    assert.notEqual(r.status, 0, tool + ' ' + args.join(' ') + ': exits nonzero');
    assert.ok(why.test(r.stderr), tool + ' ' + args.join(' ') + ': and says why');
  }
  for (const args of [['--jobs', '0'], ['--jobs', '-1'], ['--jobs', 'abc'], ['--jobs']])
    fails('momentum-heldout.cjs', args, /positive/);
  fails('exact-identity.cjs', ['--base', repo, '--jobs', '0'], /positive/);
  fails('exact-identity.cjs', ['--base', repo, '--only', 'no-such-battle'], /no battles/);
  fails('exact-identity.cjs', [], /--base/);
});

test('the identity tool hashes the first-plan traces createBattle emits before its observer', function () {
  const dir = path.join(__dirname, '..', 'scripts', 'braid-handoff', 'census', 'generals'),
    repo = path.join(__dirname, '..'),
    opts = { scenario: 'countryside', seed: 2, squads: 5, enemySquads: 5 };
  const initial = createBattle(Object.assign({ duration: 0 }, opts)).rt.traces;
  const want =
    initial.length +
    ' ' +
    crypto
      .createHash('sha1')
      .update(initial.map(r => JSON.stringify(r) + '\n').join(''))
      .digest('hex')
      .slice(0, 12);
  const r = cp.spawnSync(
    process.execPath,
    [
      path.join(dir, 'exact-identity.cjs'),
      '--worker',
      JSON.stringify({ root: repo, opts: opts, seconds: 0 })
    ],
    { encoding: 'utf8', timeout: 20000 }
  );
  assert.equal(r.status, 0, r.stderr);
  const line = r.stdout.split('\n').find(l => l.startsWith('RESULT '));
  assert.ok(line, 'the worker reports its digests');
  assert.equal(JSON.parse(line.slice(7)).traces, want);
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
const s = slowRun();
console.log(
  'generals evidence: ' +
    tests.length +
    ' checks; slow comms ' +
    s.w.stored +
    ' reports stored, ' +
    s.w.crossing +
    ' after an assignment change, all credited to the assignment they were sent under; trucks ' +
    truckRun.stored +
    ' stored, ' +
    truckRun.crossing +
    ' after a change, ' +
    truckRun.lifts +
    ' lifts carrying ' +
    truckRun.carried +
    ' men; ' +
    inputs +
    ' helper inputs rebuilt from evidence'
);
