#!/usr/bin/env node
'use strict';
/* BRAID generals, one against the other: the US led by one command stack and the Germans by another, in the same battle.
 *
 *   node scripts/probes/braid-generals-duel.js [--arm g4b+someOption] [--against g4a] [--cases meeting:4:5:0:0,...]
 *                                              [--seconds 600] [--armor 0] [--jobs 4] [--json file]
 *
 * braid-generals-outcomes.js gives both sides the same general. That shows how a battle goes, not who wins it: a general who
 * waits looks careful when the other one waits as well. Here every case is fought twice, sides swapped.
 *
 * arm and case are those of braid-generals-outcomes.js, so off is the shipping general. --armor is the number of tanks a side.
 *
 * Read-only for the simulation's code. Each general thinks, hears his reports and makes his first plan with his own options and
 * his own picture of the reports, which are the ones the world gives him in a battle of his own. The held-out seeds are refused.
 *
 * end objectives held at the end, held minutes with each objective summed, down men dead or down at the end, from objectives
 * taken from the other general. */
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { options, refuseHeldOut, MEETING_4 } = require('./braid-generals-outcomes.js');
const { createBattle } = require('../../braid/world.js');
const Tactics = require('../../braid/tactics.js');
const { KIND } = require('../../braid/braid.js');

// The battle of `name` with a general for each side. For the check: `split` false, the same battle without the switch, and
// `also`, an arm neither of them has and the battle has nevertheless.
function duel(name, arms, { seconds = 600, armor = 0, split = true, also = arms[1] } = {}) {
  const each = arms.map(arm => options(arm, name, seconds));
  refuseHeldOut(each[0]);
  const world = { ...each[0] };
  for (const more of [each[1], options(also, name, seconds)])
    for (const [flag, value] of Object.entries(more)) if (value === true) world[flag] = true;
  if (armor) world.armor = armor;
  if (!split) return createBattle(world);
  // What the world makes of his options alone: one that lacks what it needs is off.
  const own = each.map(opts => createBattle({ ...opts, squads: 1, enemySquads: 1, trucks: 0 }).rt);
  const prepare = Tactics.prepare;
  // World.js calls this once, when the men stand and nobody has decided anything yet.
  Tactics.prepare = rt => {
    const as = (side, act) => {
      const { flags, cfg } = rt,
        reports = cfg.ownForceReports;
      rt.flags = own[side].flags;
      cfg.ownForceReports = own[side].cfg.ownForceReports;
      try {
        return act();
      } finally {
        rt.flags = flags;
        cfg.ownForceReports = reports;
      }
    };
    const { think, deliver, signal } = rt,
      { side, alive, kind } = rt.i;
    rt.think = i => as(side[i], () => think.call(rt, i));
    rt.deliver = m => as(side[m.to], () => deliver.call(rt, m));
    // objectiveSight: whose an objective is, seen later than the moment it fell, is news only to a general with that option.
    rt.signal = (i, type, data) => {
      const man = typeof i === 'number' ? i : rt.idOf(i);
      if (!data?.seen || own[side[man]].flags.objectiveSight) signal.call(rt, i, type, data);
    };
    const generals = Array.from({ length: rt.n }, (_, i) => i).filter(i => kind[i] === KIND.FORCE);
    for (const h of generals) {
      const his = own[side[h]];
      // The world notes the ways from the rear for a general who has rear areas, and what he knows of the objectives.
      if (!his.flags.assemblyIntel && rt.assemblyAreas) rt.assemblyAreas[h] = [];
      rt.objBelief[h] = his.objBelief[his.idOf(rt.ext[h])];
      const others = generals.filter(i => i !== h && alive[i]);
      for (const i of others) alive[i] = 0;
      as(side[h], () => prepare(rt));
      for (const i of others) alive[i] = 1;
    }
  };
  try {
    return createBattle(world);
  } finally {
    Tactics.prepare = prepare;
  }
}

function one(name, arms, set) {
  const b = duel(name, arms, set),
    held = [0, 0],
    down = [0, 0],
    owner = {},
    captures = [],
    side = o => ['us', 'ge'].indexOf(o.owner);
  for (const o of b.objectives) owner[o.id] = o.owner;
  let next = 0;
  while (!b.ended && b.time < (set?.seconds ?? 600)) {
    b.step();
    for (const o of b.objectives)
      if (o.owner !== owner[o.id]) {
        captures.push(`${b.time.toFixed(0)}:${o.id}:${owner[o.id]}>${o.owner}`);
        owner[o.id] = o.owner;
      }
    if (b.time < next) continue;
    next++;
    for (const o of b.objectives) if (side(o) >= 0) held[side(o)]++;
  }
  for (const m of b.bodyList()) if (!m.alive || m.downed) down[m.side]++;
  const end = [0, 1].map(s => b.objectives.filter(o => side(o) === s).length);
  return { case: name, us: arms[0], ge: arms[1], seconds: +b.time.toFixed(1), end, held, down, captures };
}

function table(rows) {
  const T = { won: 0, lost: 0, even: 0, end: [0, 0], held: [0, 0], down: [0, 0], from: [0, 0] };
  for (const r of rows) {
    const me = r.swap ? 1 : 0,
      names = ['us', 'ge'],
      mine = pair => [pair[me], pair[1 - me]],
      end = mine(r.end);
    T[end[0] > end[1] ? 'won' : end[0] < end[1] ? 'lost' : 'even']++;
    for (const key of ['end', 'held', 'down']) mine(r[key]).forEach((n, k) => (T[key][k] += n));
    for (const c of r.captures) {
      const [was, now] = c.split(':')[2].split('>');
      if (names.includes(was) && names.includes(now)) T.from[now === names[me] ? 0 : 1]++;
    }
    console.log(
      `${r.case.padEnd(20)} as ${names[me]}  end ${end.join(' v ')}  down ${mine(r.down)
        .map(n => String(n).padStart(2))
        .join(' v ')}  ${r.captures.join(' ')}`
    );
  }
  console.log(
    `total: battles ${rows.length}, more objectives at the end ${T.won}, fewer ${T.lost}, as many ${T.even}. Objectives ${T.end.join(' v ')},` +
      ` held ${T.held.map(n => (n / 60).toFixed(0)).join(' v ')} min, men down ${T.down.join(' v ')}, taken from the other ${T.from.join(' v ')}`
  );
}

async function main(argv) {
  const arg = (name, fallback) => {
    const k = argv.indexOf('--' + name);
    return k < 0 ? fallback : argv[k + 1];
  };
  const set = { seconds: +arg('seconds', 600), armor: +arg('armor', 0) };
  if (argv[0] === 'one') return console.log(JSON.stringify(one(argv[1], [argv[2], argv[3]], set)));
  const arm = arg('arm', 'g4b'),
    other = arg('against', 'g4a'),
    jobs = arg('cases', MEETING_4.join(','))
      .split(',')
      .flatMap(name => [
        [name, arm, other],
        [name, other, arm]
      ]),
    rows = [],
    queue = [...jobs.entries()];
  await Promise.all(
    Array.from({ length: +arg('jobs', 4) }, async () => {
      for (let job; (job = queue.shift()); ) {
        const [k, [name, us, ge]] = job;
        rows[k] = await new Promise((done, fail) =>
          execFile(
            process.execPath,
            [__filename, 'one', name, us, ge, '--seconds', String(set.seconds), '--armor', String(set.armor)],
            { maxBuffer: 1 << 26 },
            (error, out) => (error ? fail(error) : done({ ...JSON.parse(out), swap: k % 2 === 1 }))
          )
        );
      }
    })
  );
  if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify(rows, null, 1) + '\n');
  table(rows);
}

module.exports = { duel, one };
if (require.main === module)
  main(process.argv.slice(2)).catch(error => {
    console.error(error);
    process.exit(1);
  });
