#!/usr/bin/env node
'use strict';
/* BRAID generals, outcomes side by side: what each command stack does with the same battle.
 *
 *   node scripts/probes/braid-generals-outcomes.js [--arms off,g4a,g4b] [--cases meeting:4:5:0:0,...]
 *                                                  [--seconds 600] [--jobs 4] [--root checkout] [--json file]
 *
 * arm     off (the shipping general), g4a (the accepted reference, through reportedPower), g4b (all 27 options), and
 *         more options after a plus: g4b+someOption, g4b+someOption=0, g4a+armor=2 (two tanks a side).
 * case    scenario:seed:squads a side:trucks:respawn. The default is the four fixed Meeting 4 controls.
 *
 * Observer only: momentum-census.js records and judges the battle, nothing here writes to it. Each battle runs in its
 * own process, so --jobs changes the time and never the result. Never point it at the held-out seeds of
 * census-sets.json: it refuses them.
 *
 * cap captures, loss men out of the fight at the end, D stalled or bleeding axis windows of all axis windows, cons and
 * att the share of the battle US/GE consolidate or attack, last the last sample with an assault order, idle the longest
 * stretch with neither side ordered to assault anything. */
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const G4A =
  'axisLedger evidenceAge ownForceReports defendObserve pullBackObserve terrainIntel routeCover footExposure shiftAccess footEta shiftTies etaSources reportedPower'.split(
    ' '
  );
const G4B = G4A.concat(
  'singleAssault courseChoice reactionConfidence jointRendezvous holderRelease mutualSupport selectiveCommitment assemblyIntel boundedProbe openingCommitment measuredProximity recoveryBarrage coordinatedAssault haltedCourse'.split(
    ' '
  )
);
const STACKS = { off: [], g4a: G4A, g4b: G4B };
const MEETING_4 = ['meeting:4:5:0:0', 'meeting:4:5:0:1', 'meeting:4:5:2:0', 'meeting:4:5:2:1'];

function options(arm, name, seconds) {
  const [stack, ...extra] = arm.split('+');
  if (!Object.hasOwn(STACKS, stack)) throw Error('unknown arm ' + arm);
  const [scenario, seed, squads, trucks, respawn] = name.split(':');
  const opts = {
    scenario,
    seed: +seed,
    squads: +squads,
    enemySquads: +squads,
    trucks: +(trucks || 0),
    respawn: respawn === '1',
    dt: 0.1,
    duration: seconds
  };
  for (const flag of STACKS[stack]) opts[flag] = true;
  for (const part of extra) {
    const [flag, value] = part.split('=');
    opts[flag] = value === '0' ? false : value === undefined || value === '1' ? true : Number(value);
  }
  return opts;
}

function refuseHeldOut(opts) {
  const sets = require('../braid-handoff/census/generals/census-sets.json').sets;
  for (const [id, set] of Object.entries(sets))
    for (const b of set.battles)
      if (b.scenario === opts.scenario && b.seed === opts.seed)
        throw Error(`${b.scenario} seed ${b.seed} is in the held-out set ${id}`);
}

/* The longest quiet run, measured between the samples that bound it: the last assault sample before it (or the
 * battle's start) and the next assault sample after it (or the battle's end). Counting whole SAMPLE intervals per
 * quiet sample reports 5 s for a 0.1 s battle and 605 s for a quiet 600 s battle. */
function idleTracker() {
  let previous = 0,
    quietFrom = null,
    longest = 0;
  const elapsed = (from, to) => +(to - from).toFixed(1);
  return {
    sample(t, assaults) {
      if (assaults) {
        if (quietFrom !== null) {
          longest = Math.max(longest, elapsed(quietFrom, t));
          quietFrom = null;
        }
      } else if (quietFrom === null) {
        quietFrom = previous;
      }
      previous = t;
    },
    finish() {
      if (quietFrom !== null) longest = Math.max(longest, elapsed(quietFrom, previous));
      return longest;
    }
  };
}

function one(root, arm, name, seconds) {
  const census = require(
    path.join(root, 'scripts', 'braid-handoff', 'census', 'generals', 'momentum-census.js')
  );
  const opts = options(arm, name, seconds);
  refuseHeldOut(opts);
  const state = { consolidating: [0, 0], attacking: [0, 0], last: [null, null] };
  const idle = idleTracker();
  let battle,
    samples = 0;
  const trace = census.record(opts, seconds, null, {
    root,
    prepare: b => (battle = b),
    sample(b, s) {
      samples++;
      let assaults = 0;
      for (const g of s.gens) {
        if (!g) continue;
        const n = g.orders.filter(o => o[3] === 'assault').length;
        assaults += n;
        if (n) state.last[g.side] = s.t;
        if (g.consolidate) state.consolidating[g.side]++;
        else if (n) state.attacking[g.side]++;
      }
      idle.sample(s.t, assaults);
    }
  });
  const judged = census.analyse(trace);
  const summary = battle.summary();
  const last = trace.samples[trace.samples.length - 1].men;
  const share = pair => pair.map(n => +(n / samples).toFixed(2));
  return {
    arm,
    case: name,
    end: trace.end.time,
    winner: summary.winner,
    captures: summary.captures.map(c => `${c.t}:${c.id}:${c.owner}`),
    loss: Object.keys(trace.roster).length - Object.values(last).filter(m => m[2] === 2).length,
    windows: judged.windows,
    bad: judged.stalled + judged.bleeding,
    longs: judged.longStalls,
    gaining: judged.gaining,
    consolidating: share(state.consolidating),
    attacking: share(state.attacking),
    lastAssault: state.last,
    idle: idle.finish(),
    barrages: summary.barrages || 0
  };
}

function table(rows) {
  const pad = (s, n) => String(s).padStart(n);
  for (const r of rows)
    console.log(
      `${r.case.padEnd(20)} ${r.arm.padEnd(26)} cap ${pad(r.captures.length, 2)}  loss ${pad(r.loss, 2)}  D ${pad(r.bad + '/' + r.windows, 6)}` +
        `  long ${r.longs}  cons ${r.consolidating.join('/').padEnd(9)}  att ${r.attacking.join('/').padEnd(9)}` +
        `  last ${pad(r.lastAssault.join('/'), 7)}  idle ${pad(r.idle, 3)}  ${r.captures.join(' ')}`
    );
  for (const arm of new Set(rows.map(r => r.arm))) {
    const mine = rows.filter(r => r.arm === arm);
    const sum = f => mine.reduce((n, r) => n + f(r), 0);
    const mean = f => (sum(f) / mine.length).toFixed(2);
    console.log(
      `total ${arm}: battles ${mine.length}, captures ${sum(r => r.captures.length)}, losses ${sum(r => r.loss)}, D ${sum(r => r.bad)}/${sum(r => r.windows)},` +
        ` long ${sum(r => r.longs)}, consolidating ${mean(r => (r.consolidating[0] + r.consolidating[1]) / 2)},` +
        ` attacking ${mean(r => (r.attacking[0] + r.attacking[1]) / 2)}, mean longest idle ${mean(r => r.idle)} s`
    );
  }
}

async function main(argv) {
  const arg = (name, fallback) => {
    const k = argv.indexOf('--' + name);
    return k < 0 ? fallback : argv[k + 1];
  };
  const root = path.resolve(arg('root', path.resolve(__dirname, '..', '..')));
  const seconds = +arg('seconds', 600);
  if (argv[0] === 'one') {
    console.log(JSON.stringify(one(root, argv[1], argv[2], seconds)));
    return;
  }
  const arms = arg('arms', 'off,g4a,g4b').split(',');
  const cases = arg('cases', MEETING_4.join(',')).split(',');
  const queue = cases.flatMap(name => arms.map(arm => [arm, name]));
  const rows = [];
  await Promise.all(
    Array.from({ length: +arg('jobs', 4) }, async () => {
      for (let job; (job = queue.shift()); )
        rows.push(
          await new Promise((done, fail) =>
            execFile(
              process.execPath,
              [__filename, 'one', job[0], job[1], '--seconds', String(seconds), '--root', root],
              { maxBuffer: 1 << 26 },
              (error, out) => (error ? fail(error) : done(JSON.parse(out)))
            )
          )
        );
    })
  );
  const at = r => cases.indexOf(r.case) * arms.length + arms.indexOf(r.arm);
  rows.sort((a, b) => at(a) - at(b));
  if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify(rows, null, 1) + '\n');
  table(rows);
}

module.exports = { options, refuseHeldOut, one, idleTracker, G4A, G4B, MEETING_4 };
if (require.main === module)
  main(process.argv.slice(2)).catch(error => {
    console.error(error);
    process.exit(1);
  });
