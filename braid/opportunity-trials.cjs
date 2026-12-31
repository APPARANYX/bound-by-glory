'use strict';

// G5i. Was the review right? It says of a moment: these squads could go straight for the main objective, or take a
// weaker one first, and what each way costs in time. Only one of them can happen, so the same battle is fought again
// from its start, the same to the last man up to that moment, and from there once each way.
// Offline only: nothing in the game loads this file, and neither way is ever counted as what he would have done.
//   node braid/opportunity-trials.cjs meeting:132                       up to two reviews a side, in words
//   node braid/opportunity-trials.cjs meeting:132 --with=frontLine=1    with another option of the address
//   node braid/opportunity-trials.cjs meeting:132 --json > a.jsonl      one line for each review, to be judged together
//   node braid/opportunity-trials.cjs --merge a.jsonl b.jsonl           what they say together
const { options } = require('./opportunity-census.cjs');
const { createBattle } = require('./world.js');

const SIDES = ['us', 'ge'];
const AFTER = 360; // s each way is followed
const APART = 240; // s between two reviews of one side, so that they are not the same moment twice
const EACH = 2; // reviews of one side at most
const EVERY = 5; // s between two notes
const NEAR_M = 100; // m beyond the circle: who stands at an objective
const UNDONE = /culminated at|spent at|assault stopped at/; // the attack failed, by his own rules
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
    owner: Object.fromEntries(b.objectives.map(o => [o.id, o.owner]))
  };
}
const standing = (b, o, side) =>
  b.fightingList(null).filter(m => m.side === side && gap(m, o) - o.r <= NEAR_M).length;

/* One battle to `until`. With a trial, from its moment on that side goes that way until the last objective of the way is
   taken, his own rules say that the attack failed, or nobody of it is left. */
function play(config, until, trial, watch) {
  const b = createBattle(options(...config));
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
    out.there = Object.fromEntries([...rt.objectives.values()].map(o => [o.id, standing(b, o, enemy)]));
    out.arrived = {};
    out.again = {};
    plan = impose(b, hq, steps, trial.squads);
    out.end = plan ? null : { t: b.time, why: 'nobody left' };
  }
  function follow() {
    const mine = b.objectives.find(o => o.id === steps[0]).owner === trial.side;
    const now = rt.plans[hq];
    const left = trial.squads.filter(s => rt.i.alive[rt.idOf(s)]);
    if (mine) {
      steps = steps.slice(1);
      if (!steps.length) out.end = { t: b.time, why: 'taken' };
    } else if (now === plan) return;
    else if (UNDONE.test(now.why)) out.end = { t: b.time, why: 'failed at ' + steps[0] };
    else out.again[now.why.replace(/ [\w-]+$/, '')] = (out.again[now.why.replace(/ [\w-]+$/, '')] || 0) + 1;
    if (out.end) return;
    plan = left.length && impose(b, hq, steps, left);
    if (!plan) out.end = { t: b.time, why: 'nobody left' };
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
      else if (!out.end) follow();
    }
    watch?.(b);
    if (b.time + 1e-9 < next) continue;
    next += EVERY;
    notes.push(census(b));
    if (hq != null) arrivals();
  }
  out.traces = SIDES.map(side => rt.opportunityLogs?.[rt.idOf(side + '-hq')]?.estimates?.traces || []);
  out.time = b.time;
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
    owner: last.owner
  };
}
const takenAt = (run, side, id, at) =>
  run.captures.filter(c => c.id === id && c.owner === side && c.t >= at).map(c => round(c.t - at))[0] ?? null;

// One review after the other: each takes two more battles.
function* trials(scenario, seed, { until = 1200, extra = [], each = pick } = {}) {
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
      for (const [name, steps] of [
        ['straight', [main]],
        ['via', [first, main]]
      ]) {
        const run = play(config, at + AFTER + EVERY, { side, at, steps, squads: movers });
        row.there = run.there;
        row.ways[name] = {
          ...worth(run, side, at),
          taken: { [first]: takenAt(run, side, first, at), [main]: takenAt(run, side, main, at) },
          arrived: run.arrived,
          again: run.again,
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
const balance = (r, way) => r.ways[way].killed - r.ways[way].lost;

// All moments together. Rates and differences with their range; nothing here is a chance for one moment.
function judge(rows) {
  const compare = (a, b) => {
    const of = (what, unit = 1) => {
      const m = q => mean(q.map(r => what(r, a) - what(r, b)));
      return [m(rows), ...range(rows, m)].map(n => round(n / unit));
    };
    const d = rows.map(r => lead(r, a) - lead(r, b));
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
      Object.values(r.ways[way].arrived?.[id(r)]?.squads || {}).map(s => ({ ...s, by: reckoned(r) }))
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
  const taken = (way, id) =>
    rows.filter(r => r.ways[way].taken[id(r)] != null && r.ways[way].taken[id(r)] <= AFTER).length;
  const first = r => r.first;
  const main = r => r.main;
  const fewer = rows.map(r => r.there[r.main] - r.there[r.first]);
  const pairs = q => q.map(r => [promise(r), lead(r, 'via') - lead(r, 'straight')]);
  return {
    moments: rows.length,
    battles: new Set(rows.map(r => r.scenario + ':' + r.seed)).size,
    marches: {
      toFirst: marches('via', first, r => r.row.seconds.first),
      straight: marches('straight', main, r => r.straight)
    },
    weaker: {
      right: fewer.filter(n => n > 0).length,
      same: fewer.filter(n => n === 0).length,
      wrong: fewer.filter(n => n < 0).length,
      men: { first: middle(rows.map(r => r.there[r.first])), main: middle(rows.map(r => r.there[r.main])) }
    },
    taken: {
      firstByWay: taken('via', first),
      mainByWay: taken('via', main),
      mainStraight: taken('straight', main),
      firstAsWas: taken('asWas', first),
      mainAsWas: taken('asWas', main)
    },
    wayAgainstStraight: compare('via', 'straight'),
    wayAgainstAsWas: compare('via', 'asWas'),
    straightAgainstAsWas: compare('straight', 'asWas'),
    promise: [together(pairs(rows)), ...range(rows, q => together(pairs(q)))].map(n => +n.toFixed(2))
  };
}

module.exports = { pick, impose, play, worth, trials, promise, together, range, judge, AFTER, APART, EACH };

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
    for (const row of trials(scenario, Number(seed), { until: Number(value('until', 1200)), extra })) {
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
