'use strict';

// G5i. Was the review right? It says of a moment: these squads could go straight for the main objective, or take a
// weaker one first, and what each way costs in time. Only one of them can happen, so the same battle is fought again
// from its start, the same to the last man up to that moment, and from there once each way.
// Offline only: nothing in the game loads this file, and neither way is ever counted as what he would have done.
//   node braid/opportunity-trials.cjs meeting:132                       up to two reviews a side, in words
//   node braid/opportunity-trials.cjs meeting:132 --with=frontLine=1    with another option of the address
//   node braid/opportunity-trials.cjs meeting:132 --skip=via,bigDrop    without some of the ways: each is a battle more
//   node braid/opportunity-trials.cjs meeting:132 --json > a.jsonl      one line for each review, to be judged together
//   node braid/opportunity-trials.cjs --merge a.jsonl b.jsonl           what they say together
const { options } = require('./opportunity-census.cjs');
const { createBattle } = require('./world.js');
const Air = require('./air-support.js');

const SIDES = ['us', 'ge'];
const AFTER = 360; // s each way is followed
const APART = 240; // s between two reviews of one side, so that they are not the same moment twice
const EACH = 2; // reviews of one side at most
const EVERY = 5; // s between two notes
const NEAR_M = 100; // m beyond the circle: who stands at an objective
const CLOSE_M = 50; // m. On many maps the circles of two objectives are less than 200 m apart: these stand at one of them
const UNDONE = /culminated at|spent at|assault stopped at/; // the attack failed, by his own rules
const COMMIT = 240; // s a committed way holds out against those rules: the longest trip he sends squads on (spec 020)
const WAIT = 120; // s he may wait for the points, the men or the place in the queue of a drop
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const round = n => +n.toFixed(1);

/* The reviews to fight out, settled before any of them is. The first with a comparison, and the next one at least APART s
   later. Of several objectives the one he would choose: the least extra travel. */
function pick(traces, until) {
  const out = [];
  for (const review of traces) {
    const rows = review.rows.filter(r => !r.reason);
    if (!rows.length || review.at + AFTER > until) continue;
    if (out.length === EACH || (out.length && review.at - out[out.length - 1].at < APART)) continue;
    const row = rows.reduce((a, r) => (r.extraTravel < a.extraTravel ? r : a));
    out.push({ ...review, rows: undefined, first: row.axis, row });
  }
  return out;
}

/* The plan a way asks for, in the place of the one he has just made. He still gives every order himself, and his squads,
   his other missions and his support are his. The squads of the review go, all of them, and do not stop for a fight on
   the way (spec 020): both ways alike. */
function impose(b, hq, steps, squads) {
  const { rt } = b;
  const old = rt.plans[hq];
  const effort = squads.map(s => rt.idOf(s)).filter(j => rt.i.alive[j]);
  if (!effort.length) return null;
  const plan = {
    ...old,
    id: steps.length > 1 ? steps[0] + '-first' : 'direct',
    steps,
    step: 0,
    committedAt: rt.t,
    why: 'trial',
    effort,
    garrison: Object.fromEntries(Object.entries(old.garrison).filter(([j]) => !effort.includes(+j))),
    consolidate: null,
    holdAt: Object.fromEntries(Object.entries(old.holdAt || {}).filter(([j]) => !effort.includes(+j))),
    focus: steps[0],
    progress: null,
    threatAt: Infinity, // more of the enemy than he believed does not call it off
    trigger: 'onFirst',
    next: true,
    wave: undefined,
    march: undefined,
    departure: { at: rt.t, axis: steps[0], members: effort.map(j => rt.ext[j]) },
    away: Object.fromEntries(effort.map(j => [j, rt.t]))
  };
  for (const j of effort) if (plan.g2) delete plan.g2[j];
  rt.plans[hq] = plan;
  return plan;
}

function census(b) {
  const men = b.fightingList(null);
  return {
    t: round(b.time),
    men: [0, 1].map(side => men.filter(m => m.side === side).length),
    reserve: Object.values(b.summary().reinforce?.pool || {}),
    owner: Object.fromEntries(b.objectives.map(o => [o.id, o.owner]))
  };
}
const standing = (b, o, side, within = NEAR_M) =>
  b.fightingList(null).filter(m => m.side === side && gap(m, o) - o.r <= within).length;

/* One battle to `until`. With a trial, from its moment on that side goes that way until the last objective of the way is
   taken, his own rules say that the attack failed, or nobody of it is left. */
function play(config, until, trial, watch) {
  let air;
  let world;
  const { create } = Air;
  Air.create = made => ((world = made), (air = create(made)));
  const b = createBattle(options(...config));
  Air.create = create;
  const { rt } = b;
  const notes = [];
  const out = { notes, captures: b.stats.captures };
  const place = id => rt.objectives.get(id);
  let plan = null;
  let steps = trial?.steps;
  let hq = null; // the American one is number 0
  let enemy;
  function start() {
    hq = rt.idOf(trial.side + '-hq');
    enemy = trial.side === 'us' ? 1 : 0;
    const each = within =>
      Object.fromEntries([...rt.objectives.values()].map(o => [o.id, standing(b, o, enemy, within)]));
    out.there = each(NEAR_M);
    out.close = each(CLOSE_M);
    out.arrived = {};
    out.again = {};
    if (trial.drop) return;
    plan = impose(b, hq, steps, trial.squads);
    out.end = plan ? null : { t: b.time, why: 'nobody left' };
  }
  const committed = () => !!(trial.commit || trial.drop) && b.time - trial.at < COMMIT;
  function follow() {
    const mine = b.objectives.find(o => o.id === steps[0]).owner === trial.side;
    const now = rt.plans[hq];
    const left = trial.squads.filter(s => rt.i.alive[rt.idOf(s)]);
    if (mine) {
      steps = steps.slice(1);
      if (!steps.length) out.end = { t: b.time, why: 'taken' };
    } else if (now === plan) return;
    else if (UNDONE.test(now.why) && !committed()) out.end = { t: b.time, why: 'failed at ' + steps[0] };
    else out.again[now.why.replace(/ [\w-]+$/, '')] = (out.again[now.why.replace(/ [\w-]+$/, '')] || 0) + 1;
    if (out.end) return;
    plan = left.length && impose(b, hq, steps, left);
    if (!plan) out.end = { t: b.time, why: 'nobody left' };
  }
  /* A drop: he goes on as he was, and squads of his reinforcements jump on the other objective as soon as the ordinary rules
     for a drop let him pay for it. There is one squad to a drop in the game. A bigger one is an idea of Ivan's (2026-12-31):
     here the others come down with the first, as many as he has the men for, for the price of one. What he sends them until the place is taken, or for COMMIT s, is an order to take it: his own plan has
     no such errand, and would call them away. */
  const jump = { asked: null, landed: null, squads: [], lacks: null };
  function drop() {
    const o = place(trial.steps[0]);
    if (jump.asked == null) {
      if (b.time - trial.at > WAIT) return;
      const side = rt.i.side[hq];
      const men = b.summary().reinforce.pool[trial.side];
      jump.lacks = !world.support.available(side, 'drop') ? 'points' : men < 8 ? 'men' : 'a free slot';
      const receipt = air?.request(hq, { id: 'trial', kind: 'drop', epoch: rt.epoch, x: o.x, z: o.z });
      if (receipt) Object.assign(jump, { asked: round(b.time - trial.at), before: rt.children[hq].slice() });
      return;
    }
    if (jump.landed != null) return;
    const near = k => !jump.before.includes(k) && gap({ x: rt.f.x[k], z: rt.f.z[k] }, o) < o.r + NEAR_M;
    if (!rt.children[hq].some(near)) return;
    jump.landed = round(b.time - trial.at);
    const side = rt.i.side[hq];
    for (let k = 1; k < trial.drop; k++) {
      const stick = world.reserveDrop(side);
      const points = stick?.sites(o.x + (k % 2 ? 1 : -1) * 28 * Math.ceil(k / 2), o.z, 1);
      if (!points) stick?.release();
      else stick.land(points);
    }
    const jumped = rt.children[hq].filter(near);
    jump.squads = jumped.map(j => rt.ext[j]);
    const { send } = rt;
    const taken = () => b.objectives.find(q => q.id === o.id).owner === trial.side;
    rt.send = function (from, to, kind, data, channel) {
      if (from !== hq || !jumped.includes(to) || kind !== 'directive' || !committed() || taken())
        return send.call(this, from, to, kind, data, channel);
      const [fromX, fromZ] = [rt.f.x[to], rt.f.z[to]];
      const far = Math.hypot(o.x - fromX, o.z - fromZ) || 1;
      const [rallyX, rallyZ] = [rt.f.safeX[hq], rt.f.safeZ[hq]];
      const way = { dx: (o.x - fromX) / far, dz: (o.z - fromZ) / far, fromX, fromZ, rallyX, rallyZ };
      const order = { objectiveId: o.id, x: o.x, z: o.z, r: o.r, posture: 'assault', ...way };
      return send.call(this, from, to, kind, { ...order, issuedAt: data.issuedAt }, channel);
    };
  }
  /* Committed: the squads really leave the fight they are in. His own order says so only until a squad, or the enemy it meets,
     is within 100 m of where it goes, and on most maps two objectives are nearer to each other than that. Here it says so until
     the squad is there. */
  function commit() {
    for (const s of trial.squads) {
      const order = rt.orders[rt.idOf(s)];
      if (order?.objectiveId === steps[0] && order.posture === 'assault') order.away = 1;
    }
  }
  // For each squad and each objective of the way: when its middle was first inside, how near it came (m from the edge),
  // and what stood there when the first of them came.
  function arrivals() {
    const men = b.fightingList(null);
    for (const s of trial.squads) {
      const own = men.filter(m => rt.ext[rt.i.parent[m.idx]] === s);
      if (!own.length) continue;
      const at = { x: 0, z: 0 };
      for (const m of own) (at.x += m.x / own.length), (at.z += m.z / own.length);
      for (const id of trial.steps) {
        const here = (out.arrived[id] ||= { enemy: null, squads: {} });
        const squad = (here.squads[s] ||= { in: null, nearest: Infinity });
        const left = Math.max(0, gap(at, place(id)) - place(id).r);
        squad.nearest = Math.min(squad.nearest, round(left));
        if (left > 0 || squad.in != null) continue;
        squad.in = round(b.time - trial.at);
        here.enemy ??= standing(b, place(id), enemy);
      }
    }
  }
  let next = 0;
  while (b.time < until && !b.ended) {
    b.step();
    if (trial && b.time + 1e-9 >= trial.at) {
      if (hq == null) start();
      else if (trial.drop) drop();
      else if (!out.end) follow();
      if (trial.commit && committed() && !out.end) commit();
    }
    watch?.(b);
    if (b.time + 1e-9 < next) continue;
    next += EVERY;
    notes.push(census(b));
    if (hq != null) arrivals();
  }
  out.traces = SIDES.map(side => rt.opportunityLogs?.[rt.idOf(side + '-hq')]?.estimates?.traces || []);
  out.time = b.time;
  if (trial?.drop) {
    const { asked, landed, squads, lacks } = jump;
    out.jump = { asked, landed, squads, lacks: asked == null ? lacks : null };
  }
  return out;
}

/* What a way was worth AFTER s later: seconds in which one objective was his, less the enemy's, and men lost by each side.
   A battle that ends sooner keeps its last state. */
function worth(run, side, at, after = AFTER) {
  const notes = run.notes.filter(n => n.t > at && n.t <= at + after + 1e-6);
  const before = run.notes.filter(n => n.t <= at).pop() || run.notes[0];
  if (!notes.length) return null;
  const last = notes[notes.length - 1];
  const me = side === 'us' ? 0 : 1;
  const lead = n =>
    Object.values(n.owner).reduce((s, o) => s + (o === side) - (o !== side && o !== 'neutral'), 0);
  let held = 0;
  for (let k = 0; k < Math.round(after / EVERY); k++)
    held += EVERY * lead(notes[Math.min(k, notes.length - 1)]);
  return {
    lead: held,
    lost: before.men[me] - last.men[me],
    killed: before.men[1 - me] - last.men[1 - me],
    reserve: (last.reserve?.[me] ?? 0) - (before.reserve?.[me] ?? 0), // men who can still come. A drop takes them from here
    owner: last.owner
  };
}
const takenAt = (run, side, id, at) =>
  run.captures.filter(c => c.id === id && c.owner === side && c.t >= at).map(c => round(c.t - at))[0] ?? null;

// One review after the other: each takes two more battles.
function* trials(scenario, seed, { until = 1200, extra = [], each = pick, skip = [] } = {}) {
  const config = [scenario, seed, ['g5Estimates=1', ...extra]];
  const base = play(config, until);
  for (const [k, side] of SIDES.entries()) {
    for (const review of each(base.traces[k], until)) {
      const { at, main, first, movers } = review;
      const row = { scenario, seed, side, ...review, ways: { asWas: { ...worth(base, side, at) } } };
      row.ways.asWas.taken = {
        [first]: takenAt(base, side, first, at),
        [main]: takenAt(base, side, main, at)
      };
      for (const [name, how] of Object.entries({
        straight: { steps: [main] },
        via: { steps: [first, main] },
        committed: { steps: [first, main], commit: true },
        drop: { steps: [first], drop: 1 },
        bigDrop: { steps: [first], drop: 4 }
      })) {
        if (skip.includes(name)) continue;
        const run = play(config, at + AFTER + EVERY, { side, at, squads: movers, ...how });
        row.there = run.there;
        row.close = run.close;
        row.ways[name] = {
          ...worth(run, side, at),
          taken: { [first]: takenAt(run, side, first, at), [main]: takenAt(run, side, main, at) },
          arrived: run.arrived,
          again: run.again,
          jump: run.jump,
          end: run.end && { t: round(run.end.t - at), why: run.end.why }
        };
      }
      yield row;
    }
  }
}

/* What the review itself promises: the seconds of the AFTER s in which the objectives of the way would be his, if each fell
   the moment his squads arrive. By way of the other one, less going straight. */
function promise(review) {
  const { first, onward } = review.row.seconds;
  const left = s => Math.max(0, AFTER - s);
  return round(left(first) + left(first + onward) - left(review.straight));
}

const mean = a => a.reduce((s, n) => s + n, 0) / a.length;
const middle = (a, p = 0.5) => [...a].sort((x, y) => x - y)[Math.round(p * (a.length - 1))] ?? null;
function ranks(a) {
  const order = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]);
  const out = [];
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j < order.length && order[j][0] === order[i][0]) j++;
    for (let k = i; k < j; k++) out[order[k][1]] = (i + j - 1) / 2;
    i = j;
  }
  return out;
}
// Do the two go up together? 1 always, 0 not at all, -1 the other way round (Spearman).
function together(pairs) {
  const [a, b] = [0, 1].map(k => ranks(pairs.map(p => p[k])));
  const [ma, mb] = [mean(a), mean(b)];
  const s = (u, mu, v, mv) => u.reduce((t, x, i) => t + (x - mu) * (v[i] - mv), 0);
  const d = Math.sqrt(s(a, ma, a, ma) * s(b, mb, b, mb));
  return d ? s(a, ma, b, mb) / d : 0;
}
/* The middle 95% of what `measure` gives over whole battles drawn again at random: moments of one battle are not
   independent. The draw is the same each time. */
function range(rows, measure, draws = 2000) {
  const battles = [...Map.groupBy(rows, r => r.scenario + ':' + r.seed).values()];
  let state = 1;
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
  const got = [];
  for (let k = 0; k < draws; k++) {
    const v = measure(battles.flatMap(() => battles[Math.floor(random() * battles.length)]));
    if (Number.isFinite(v)) got.push(v);
  }
  return [middle(got, 0.025), middle(got, 0.975)];
}
const lead = (r, way) => r.ways[way].lead;
const balance = (r, way) => r.ways[way].killed - r.ways[way].lost + (r.ways[way].reserve ?? 0);

// All moments together. Rates and differences with their range; nothing here is a chance for one moment.
function judge(rows) {
  const compare = (a, b) => {
    const both = rows.filter(r => r.ways[a] && r.ways[b]);
    if (!both.length) return null;
    const of = what => {
      const m = q => mean(q.map(r => what(r, a) - what(r, b)));
      return [m(both), ...range(both, m)].map(round);
    };
    const d = both.map(r => lead(r, a) - lead(r, b));
    return {
      lead: of(lead),
      men: of(balance),
      better: d.filter(n => n > 0).length,
      worse: d.filter(n => n < 0).length,
      same: d.filter(n => n === 0).length
    };
  };
  // The way to the first objective of each: what he reckoned, and what the squads that were still there made of it.
  const marches = (way, id, reckoned) => {
    const all = rows.flatMap(r =>
      Object.values(r.ways[way]?.arrived?.[id(r)]?.squads || {}).map(s => ({ ...s, by: reckoned(r) }))
    );
    const there = all.filter(s => s.in != null);
    return {
      squads: all.length,
      arrived: there.length,
      inTime: there.filter(s => s.in <= (4 / 3) * s.by).length,
      ratio: [0.25, 0.5, 0.75]
        .map(p =>
          middle(
            there.map(s => s.in / Math.max(s.by, EVERY)),
            p
          )
        )
        .map(n => n && round(n)),
      leftOver: middle(all.filter(s => s.in == null).map(s => s.nearest))
    };
  };
  const taken = (way, id) => rows.filter(r => (r.ways[way]?.taken[id(r)] ?? Infinity) <= AFTER).length;
  const first = r => r.first;
  const main = r => r.main;
  const enemies = count => {
    const q = rows.filter(r => r[count]);
    const fewer = q.map(r => r[count][r.main] - r[count][r.first]);
    return {
      right: fewer.filter(n => n > 0).length,
      same: fewer.filter(n => n === 0).length,
      wrong: fewer.filter(n => n < 0).length,
      men: { first: middle(q.map(r => r[count][r.first])), main: middle(q.map(r => r[count][r.main])) }
    };
  };
  const pairs = q => q.map(r => [promise(r), lead(r, 'via') - lead(r, 'straight')]);
  return {
    moments: rows.length,
    battles: new Set(rows.map(r => r.scenario + ':' + r.seed)).size,
    marches: {
      toFirst: marches('via', first, r => r.row.seconds.first),
      committed: marches('committed', first, r => r.row.seconds.first),
      straight: marches('straight', main, r => r.straight)
    },
    weaker: enemies('there'),
    weakerClose: enemies('close'),
    taken: {
      firstByWay: taken('via', first),
      mainByWay: taken('via', main),
      firstCommitted: taken('committed', first),
      mainCommitted: taken('committed', main),
      mainStraight: taken('straight', main),
      firstByDrop: taken('drop', first),
      mainWithDrop: taken('drop', main),
      firstByBigDrop: taken('bigDrop', first),
      mainWithBigDrop: taken('bigDrop', main),
      firstAsWas: taken('asWas', first),
      mainAsWas: taken('asWas', main)
    },
    wayAgainstStraight: compare('via', 'straight'),
    wayAgainstAsWas: compare('via', 'asWas'),
    straightAgainstAsWas: compare('straight', 'asWas'),
    committedAgainstStraight: compare('committed', 'straight'),
    committedAgainstAsWas: compare('committed', 'asWas'),
    dropAgainstAsWas: compare('drop', 'asWas'),
    bigDropAgainstAsWas: compare('bigDrop', 'asWas'),
    drops: rows.filter(r => r.ways.drop?.jump?.landed != null).length,
    promise: [together(pairs(rows)), ...range(rows, q => together(pairs(q)))].map(n => +n.toFixed(2))
  };
}

module.exports = {
  pick,
  impose,
  play,
  worth,
  trials,
  promise,
  together,
  range,
  judge,
  AFTER,
  APART,
  EACH
};

if (require.main === module) {
  const args = process.argv.slice(2);
  const plain = args.filter(a => !a.startsWith('--'));
  if (args.includes('--merge')) {
    const { readFileSync } = require('node:fs');
    const rows = plain.flatMap(f =>
      readFileSync(f, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map(l => JSON.parse(l))
    );
    console.log(JSON.stringify(judge(rows), null, 2));
  } else {
    const value = (name, fallback) =>
      args.find(a => a.startsWith('--' + name + '='))?.slice(name.length + 3) ?? fallback;
    const [scenario, seed] = plain[0].split(':');
    const extra = value('with', '').split('&').filter(Boolean);
    const skip = value('skip', '').split(',');
    const until = Number(value('until', 1200));
    for (const row of trials(scenario, Number(seed), { until, extra, skip })) {
      if (args.includes('--json')) console.log(JSON.stringify(row));
      else {
        console.log(
          `${row.side} at ${row.at} s: ${row.main} straight in ${row.straight} s, or ${row.first} first in ` +
            `${row.row.seconds.first} s and ${row.row.seconds.onward} s on. Really there: ` +
            `${row.there[row.main]} and ${row.there[row.first]} enemies. Promised ${promise(row)} s`
        );
        for (const [name, w] of Object.entries(row.ways))
          console.log(
            `  ${name}: lead ${w.lead} s, lost ${w.lost}, killed ${w.killed}, taken ${JSON.stringify(w.taken)}` +
              (w.end ? `, ${w.end.why} after ${w.end.t} s` : '')
          );
      }
    }
  }
}
