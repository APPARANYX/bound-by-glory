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
 *   in place     a defend-in-place replaces an assault (controlled reports, countryside 7), never a hold or defence
 *   bounds       (Sol 8073000832) on its way back in contact a squad bounds: every task it sends gives the moving
 *                team withdraw and the other hold (hold to all while no covered bound exists); each bound goes to a
 *                cover spot 5 m back or more, both teams move, and 75% of the bounds that end by their rule end
 *                with the movers stopped at their own spots (meeting 3, countryside 42 and 11; the 90% leg bar is
 *                the census's, on the frozen set)
 *   controlled   a squad on a pull-back, in contact (planted cover, shelter and movement): with no cover the world
 *                reports on its way back it holds and observes (no task to cross open ground); with cover but its
 *                covering team out of cover, nobody moves; with both, team 0 bounds, each man to a cover spot of his
 *                own, and a contact lost for one think does not send it walking back; when the bound's time is up
 *                with team 0 out of cover, team 1 does not go on the timer; once team 0 is in cover, team 1 bounds
 *   intent       while its squad bounds the force orders one area a mission and never orders a soldier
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
    else if (r.kind === 'squad' && r.action === 'observe') w.bounds.push(r);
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
    briefs: [],
    // the bounded way back (squad tactics, observe): its traces, its tasks that break the roles, the tasks it sent
    bounds: [],
    badRoles: [],
    boundTasks: 0,
    // the force's mission orders: squad and expiry -> the areas ordered; force orders sent to a soldier
    missionAreas: {},
    toSoldier: 0
  };
  const send = rt.send;
  rt.send = function (from, to, kind, data) {
    if (kind === 'directive' && data) {
      const fk = rt.i.kind[from],
        tk = rt.i.kind[to];
      if (fk === KIND.FORCE && tk === KIND.SOLDIER) w.toSoldier++;
      if (fk === KIND.FORCE && data.mission) {
        const key = rt.ext[to] + '@' + data.expiresAt;
        (w.missionAreas[key] = w.missionAreas[key] || {})[[data.x, data.z, data.r, data.posture].join(',')] =
          1;
      }
      if (fk === KIND.SQUAD && tk === KIND.SOLDIER && rt.actionName[from] === 'observe') {
        const mv = rt.i.boundTeam[from],
          kids = rt.children[from].filter(j => rt.i.alive[j]),
          two = kids.some(j => rt.i.team[j] === 0) && kids.some(j => rt.i.team[j] === 1);
        if (two && (mv === 0 || mv === 1 || mv === -4)) {
          w.boundTasks++;
          const want = mv === -4 ? 0 : rt.i.team[to] === mv ? 4 : 0; // TASK.hold 0, TASK.withdraw 4
          if (data.roleCode !== want)
            w.badRoles.push(
              rt.t.toFixed(1) + ' ' + rt.ext[from] + ' ' + rt.ext[to] + ' role ' + data.roleCode
            );
        }
      }
    }
    return send.apply(this, arguments);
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
  // Supply the reports that make the squads surrounded instead of relying on a late battle outcome.
  const b = createBattle({
    scenario: 'countryside',
    seed: 7,
    squads: 5,
    enemySquads: 5,
    duration: 60,
    ...G2
  });
  while (!b.ended && b.time < 3) b.step();
  const rt = b.rt,
    f = rt.idOf('ge-hq'),
    squads = rt.children[f].filter(j => j !== rt.plans[f].reserve).slice(0, 3),
    x = rt.f.safeX[f] - 80,
    z = rt.f.safeZ[f];
  const orders = [
    { posture: 'assault', objectiveId: 'B' },
    { posture: 'defend', objectiveId: null },
    { posture: 'defend', objectiveId: 'B' }
  ];
  const contacts = [
    [30, 0],
    [-15, -26],
    [-15, 26]
  ];
  for (const delta of [1, 30]) {
    rt.t += delta;
    for (const [i, j] of squads.entries()) {
      const [dx, dz] = contacts[i];
      rt.orders[j] = orders[i];
      rt.deliver({
        at: rt.t,
        seq: i,
        from: j,
        to: f,
        kind: 'sitrep',
        data: {
          x,
          z,
          strength: 1,
          stress: 0,
          contact: { x: x + dx, z: z + dz, conf: 0.9, observedAt: rt.t },
          sentAt: rt.t,
          order: orders[i].objectiveId,
          assignedAt: rt.f.assignedAt[j],
          posture: orders[i].posture,
          transit: 0
        }
      });
    }
    rt.think(f);
  }
  const missions = squads.map(j => rt.plans[f].g2[j]);
  assert.deepEqual(
    missions.map(m => m.kind),
    ['surrounded', 'surrounded', 'surrounded']
  );
  assert.deepEqual(
    missions.map(m => m.course),
    ['defendInPlace', 'defendObserve', 'defendObserve']
  );
  const dip = rt.traces.filter(r => r.action === 'distress' && /^defendInPlace /.test(r.why));
  assert.equal(dip.length, 1);
  assert.match(dip[0].why, /, posture defend where it is, replacing its assault on B \(no safer area: /);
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

/* The bounded way back (Sol 8073000832): squad tactics owns it. Every task a squad on a mission sends while it
   bounds gives the moving team withdraw and the other team hold, and while it holds for want of a covered bound,
   hold to all; every bound goes to a cover spot at least 5 m back, both teams move, and of the bounds that end by
   their own rule (at their spots, or time up) most end with the movers stopped at their own spots. */
let bounding = null;
const BOUND_BACK = /^bound-back: team-(0|1|all) to cover at -?\d+,-?\d+ \((\d+) m back\)$/;
test('on its way back in contact a squad bounds: one team moves to a covered bound while the other holds', function () {
  let tasks = 0,
    starts = 0,
    there = 0,
    timeUp = 0;
  const teams = {};
  // and countryside 11 (5v5) to 600 s, where squads on missions bound often
  if (!bounding)
    bounding = watched(
      Object.assign({ scenario: 'countryside', seed: 11, squads: 5, enemySquads: 5 }, G2),
      600
    );
  for (const w of battles().concat([bounding])) {
    tasks += w.boundTasks;
    assert.deepEqual(w.badRoles.slice(0, 3), [], w.badRoles.length + ' tasks against the roles');
    for (const r of w.bounds) {
      if (!/^(bound-|abort-)/.test(r.why || '')) continue; // the action's own choice and continue traces
      const m = BOUND_BACK.exec(r.why);
      if (/^bound-back/.test(r.why)) {
        assert.ok(m, r.why);
        assert.ok(+m[2] >= 5, r.why);
        starts++;
        teams[m[1]] = 1;
      } else if (/ at its spots after /.test(r.why)) there++;
      else if (/ time up after /.test(r.why)) timeUp++;
      else
        assert.match(
          r.why,
          /^(abort-to-observe: no covered next bound|bound-done: team-(\d|all) (in the area|no enemy believed|a team lost after \d+ s))$/
        );
    }
  }
  assert.ok(tasks >= 20 && starts >= 2, tasks + ' bound tasks, ' + starts + ' bounds');
  assert.ok(teams['0'] && teams['1'], 'both teams moved: ' + Object.keys(teams));
  /* Most bounds that end by their rule end with the movers at their spots. A sanity bar, not the gate: the census
     judges each observable leg on the frozen set (90%, Sol 8073000832), and the controlled test below that roles
     never change on a timer while the movers are out of cover. */
  assert.ok(
    there + timeUp >= 5 && there >= 0.75 * (there + timeUp),
    there + ' at their spots, ' + timeUp + ' time up'
  );
});

/* Controlled: one squad of meeting 3 on a pull-back, out of its area and in contact, with the cover the world
   reports for it set by the check: none on the way back, then one spot 20 m back. Its own observe action decides. */
test('with no covered next bound a squad does not cross open ground; it bounds only with its covering team in cover', function () {
  const Core = require(path.join(__dirname, 'tactics', 'core', 'tactics.js'));
  const Squad = require(path.join(__dirname, 'tactics', 'squad', 'tactics.js'));
  const observe = Squad.table.find(a => a.id === 'observe');
  const b = createBattle(
    Object.assign({ scenario: 'meeting', seed: 3, squads: 5, enemySquads: 5, duration: 60 }, G2)
  );
  while (!b.ended && b.time < 20) b.step();
  const rt = b.rt;
  let sq = -1;
  for (let i = 0; i < rt.n && sq < 0; i++) {
    if (rt.i.kind[i] !== KIND.SQUAD || !rt.i.alive[i]) continue;
    const kids = rt.children[i].filter(j => rt.i.alive[j]);
    if (kids.filter(j => rt.i.team[j] === 0).length >= 2 && kids.filter(j => rt.i.team[j] === 1).length >= 2)
      sq = i;
  }
  assert.ok(sq >= 0, 'a squad with two teams');
  const kids = rt.children[sq].filter(j => rt.i.alive[j]);
  const cx = kids.reduce((a, j) => a + rt.f.x[j], 0) / kids.length,
    cz = kids.reduce((a, j) => a + rt.f.z[j], 0) / kids.length,
    hx = rt.f.safeX[rt.i.parent[sq]],
    hz = rt.f.safeZ[rt.i.parent[sq]],
    hl = Math.hypot(hx - cx, hz - cz),
    ux = (hx - cx) / hl,
    uz = (hz - cz) / hl;
  // the mission: 80 m back toward the HQ; the enemy 60 m the other way
  rt.orders[sq] = {
    objectiveId: null,
    x: cx + ux * 80,
    z: cz + uz * 80,
    r: 20,
    dx: -ux,
    dz: -uz,
    posture: 'defend',
    observe: 1,
    mission: 'pullBackObserve',
    expiresAt: rt.t + 60,
    lookX: cx - ux * 60,
    lookZ: cz - uz * 60
  };
  const sent = [],
    traced = [],
    send = rt.send,
    trace = rt.trace,
    cover = rt.adapter.cover;
  rt.send = function (from, to, kind, data) {
    if (from === sq && kind === 'directive')
      sent.push({ to, role: data.roleCode, rx: data.rallyX, rz: data.rallyZ });
    return send.apply(this, arguments);
  };
  rt.trace = function (i, action, why) {
    if (i === sq && action === 'observe') traced.push(why);
    return trace.apply(this, arguments);
  };
  // The check sets what the squad knows: the cover the world reports, each man's own cover state, who is moving.
  const t0 = kids.filter(j => rt.i.team[j] === 0),
    t1 = kids.filter(j => rt.i.team[j] === 1);
  const decide = (spots, opt) => {
    opt = opt || {};
    rt.adapter.cover = () => ({ sheltered: false, spots: spots });
    if (!rt.coverState) rt.coverState = [];
    for (const j of kids) {
      const sheltered = opt.sheltered ? opt.sheltered.includes(j) : true;
      rt.coverState[j] = { t: rt.t, sheltered: sheltered, spots: [] };
      rt.i.move[j] = opt.moving && opt.moving.includes(j) ? 1 : 0;
      if (rt._taskKeys) rt._taskKeys[j] = undefined;
    }
    sent.length = 0;
    traced.length = 0;
    const c = Core.context(rt, sq);
    c.contact = opt.contact !== false;
    c.threat = { x: cx - ux * 60, z: cz - uz * 60, conf: 1, d: 60 };
    observe.run(c);
  };
  const roles = () => sent.map(s => rt.i.team[s.to] + ':' + s.role);
  const back = m => ({ x: cx + ux * m, z: cz + uz * m });
  try {
    // 1. No cover the world reports on the way back: no order to cross open ground; all hold and observe.
    decide([]);
    assert.deepEqual(traced, ['abort-to-observe: no covered next bound']);
    assert.equal(rt.i.boundTeam[sq], -4);
    assert.equal(sent.length, kids.length, sent.length + ' tasks');
    assert.ok(
      sent.every(s => s.role === 0),
      'a task to cross open ground: ' + roles()
    );
    // 2. Cover 20 m back, but the team that would cover the bound (team 1) is not in cover: nobody moves.
    decide([back(20)], { sheltered: t0 });
    assert.deepEqual(traced, []);
    assert.ok(
      sent.every(s => s.role === 0),
      'a bound with its covering team out of cover: ' + roles()
    );
    // 3. Team 1 in cover: team 0 bounds, each man to a spot of his own; team 1 holds and covers.
    const four = [0, 1, 2, 3].map(k => ({
      x: back(20).x + (k - 1.5) * 4 * uz,
      z: back(20).z - (k - 1.5) * 4 * ux
    }));
    decide(four, { contact: false }); // a contact lost for one think: it still bounds, it does not walk back
    assert.equal(traced.length, 1, traced.join('; '));
    assert.match(traced[0], /^bound-back: team-0 to cover at -?\d+,-?\d+ \(\d+ m back\)$/);
    assert.equal(rt.i.boundTeam[sq], 0);
    const given = {};
    for (const s of sent) {
      if (rt.i.team[s.to] === 1) {
        assert.equal(s.role, 0, 'team 1 holds');
        continue;
      }
      assert.equal(s.role, 4, 'team 0 withdraws');
      const at = four.find(p => Math.hypot(p.x - s.rx, p.z - s.rz) <= 2.5); // the task's rally, to 5 m
      assert.ok(at, 'team 0 goes to a cover spot: ' + s.rx + ',' + s.rz);
      given[four.indexOf(at)] = (given[four.indexOf(at)] || 0) + 1;
    }
    assert.ok(
      Object.keys(given).length >= Math.min(t0.length, 4) - 1,
      'spots of their own: ' + JSON.stringify(given)
    );
    // 4. The bound's time is up with team 0 still out of cover: team 1 does not go on a timer; all hold.
    rt.t += 40;
    decide(four, { sheltered: t1, moving: t0 });
    assert.match(traced[0] || '', /^bound-done: team-0 time up after \d+ s$/);
    assert.ok(
      sent.every(s => s.role === 0),
      'roles changed on a timer: ' + roles()
    );
    // 5. Team 0 now stopped and in cover: team 1 bounds.
    decide(four.map(p => ({ x: p.x + ux * 15, z: p.z + uz * 15 })));
    assert.match(traced[0] || '', /^bound-back: team-1 to cover at /);
    assert.ok(
      sent.every(s => s.role === (rt.i.team[s.to] === 1 ? 4 : 0)),
      'roles: ' + roles()
    );
  } finally {
    rt.send = send;
    rt.trace = trace;
    rt.adapter.cover = cover;
  }
});

test('while its squad bounds the force orders only the mission: one area a mission, nothing to a soldier', function () {
  let missions = 0;
  for (const w of battles()) {
    assert.equal(w.toSoldier, 0, 'force orders sent to a soldier');
    for (const [key, areas] of Object.entries(w.missionAreas)) {
      missions++;
      assert.equal(Object.keys(areas).length, 1, key + ' ordered to ' + Object.keys(areas).join(' | '));
    }
  }
  assert.ok(missions >= 2, missions + ' missions');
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
