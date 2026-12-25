#!/usr/bin/env node
/* Exact identity of two trees' battles, for a generals slice's off-flag rule (#905 8056982906, universal gate 4): the same
 * battles in --base and --head (default: this repository), and every one must be the same in all of:
 *   messages  every message sent: time, sender, receiver, kind, channel and data (a sitrep without the three fields
 *             G0 added, sentAt, order and assignedAt, so a tree before G0 compares too)
 *   traces    every decision trace record
 *   world     every 10 s: each man's place (full precision), alive and downed; the generals' plans; the trucks
 *   end       the summary, the runtime's metrics and stats
 * Battles: 8 setups (countryside 2, meeting 4, village 8 3v3, defense 8, strongpoint 8 3v3, command-delay 3, trench 3,
 * open-cover 3), trucks 0 and 2, respawn off and on: 32, 600 s each, one process a battle and tree, JOBS at a time.
 *   node scripts/braid-handoff/census/generals/exact-identity.cjs --base ../other-tree [--head .] [--jobs 7]
 *                                                               [--seconds 600] [--only village-8,trench-3]
 * Exit 0: every battle the same. 1: a battle differs or a worker failed. 2: nothing to compare (a missing tree, a bad
 * --jobs or --seconds, no battles selected). */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');

const SETUPS = [
  ['countryside-2', { scenario: 'countryside', seed: 2, squads: 5, enemySquads: 5 }],
  ['meeting-4', { scenario: 'meeting', seed: 4, squads: 5, enemySquads: 5 }],
  ['village-8', { scenario: 'village', seed: 8, squads: 3, enemySquads: 3 }],
  ['defense-8', { scenario: 'defense', seed: 8, squads: 5, enemySquads: 5 }],
  ['strongpoint-8', { scenario: 'strongpoint', seed: 8, squads: 3, enemySquads: 3 }],
  ['command-delay-3', { scenario: 'command-delay', seed: 3 }],
  ['trench-3', { scenario: 'trench', seed: 3 }],
  ['open-cover-3', { scenario: 'open-cover', seed: 3 }]
];

function sha() {
  return crypto.createHash('sha1');
}

/* One battle in one tree: its four digests. */
function worker(job) {
  const { createBattle } = require(path.join(job.root, 'braid', 'world.js'));
  const b = createBattle(Object.assign({ duration: job.seconds }, job.opts));
  const rt = b.rt,
    send = rt.send,
    trace = rt.trace;
  const H = { messages: sha(), traces: sha(), world: sha() };
  const n = { messages: 0, traces: rt.traces.length };
  // createBattle emits the force's first-plan traces before the caller can wrap this runtime. They are decision traces too.
  rt.traces.forEach(r => H.traces.update(JSON.stringify(r) + '\n'));
  rt.send = function (from, to, kind, data, channel) {
    const seq = this.seq;
    const out = send.apply(this, arguments);
    if (this.seq !== seq) {
      let d = data;
      if (kind === 'sitrep') {
        d = Object.assign({}, data);
        delete d.sentAt;
        delete d.order;
        delete d.assignedAt;
      }
      H.messages.update(JSON.stringify([this.t, from, to, kind, channel, d]) + '\n');
      n.messages++;
    }
    return out;
  };
  rt.trace = function () {
    const r = trace.apply(this, arguments);
    H.traces.update(JSON.stringify(r) + '\n');
    n.traces++;
    return r;
  };
  function world() {
    for (const u of b.bodyList())
      H.world.update(u.x + ',' + u.z + ',' + (u.alive ? 1 : 0) + ',' + (u.downed ? 1 : 0) + ';');
    H.world.update(
      JSON.stringify((rt.plans || []).map(P => P && [P.id, P.focus, P.step, P.effort, P.reserveOut, P.rev]))
    );
    if (b.trucks)
      H.world.update(
        JSON.stringify(b.trucks.trucks.map(t => [t.id, t.x, t.z, t.hp, t.wreck, t.mission, t.squad]))
      );
  }
  let next = 10;
  while (!b.ended && b.time < job.seconds) {
    b.step();
    if (b.time >= next) {
      next += 10;
      world();
    }
  }
  world();
  const s = b.summary();
  const res = {
    messages: n.messages + ' ' + H.messages.digest('hex').slice(0, 12),
    traces: n.traces + ' ' + H.traces.digest('hex').slice(0, 12),
    world: H.world.digest('hex').slice(0, 12),
    end: sha()
      .update(JSON.stringify([s, rt.metrics, rt.stats]))
      .digest('hex')
      .slice(0, 12),
    time: +b.time.toFixed(1),
    winner: b.winner || null,
    lifts: s.trucks ? s.trucks.lifts : null
  };
  process.stdout.write('RESULT ' + JSON.stringify(res) + '\n');
}

function run(job) {
  return new Promise(resolve => {
    const child = cp.spawn(process.execPath, [__filename, '--worker', JSON.stringify(job)], {
      stdio: ['ignore', 'pipe', 'inherit']
    });
    let out = '';
    child.stdout.on('data', d => (out += d));
    child.on('close', code => {
      const line = out.split('\n').find(l => l.startsWith('RESULT '));
      resolve(code === 0 && line ? JSON.parse(line.slice(7)) : null);
    });
  });
}

function fail(why) {
  console.error(why);
  process.exit(2);
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv[0] === '--worker') return worker(JSON.parse(argv[1]));
  const arg = (k, d) => (argv.includes('--' + k) ? argv[argv.indexOf('--' + k) + 1] : d);
  const roots = { base: arg('base'), head: arg('head', path.join(__dirname, '..', '..', '..', '..')) };
  for (const k of ['base', 'head'])
    if (!roots[k] || !fs.existsSync(path.join(roots[k], 'braid', 'world.js')))
      fail('--' + k + ' must be a tree with braid/world.js: ' + roots[k]);
  roots.base = path.resolve(roots.base);
  roots.head = path.resolve(roots.head);
  const jobs = +arg('jobs', 7),
    seconds = +arg('seconds', 600),
    only = arg('only');
  if (!(jobs > 0)) fail('--jobs must be a positive number');
  if (!(seconds > 0)) fail('--seconds must be a positive number');
  const battles = [];
  for (const [name, o] of SETUPS) {
    if (only && only.split(',').indexOf(name) < 0) continue;
    for (const trucks of [0, 2])
      for (const respawn of [false, true])
        battles.push({
          name: name + ' trucks ' + trucks + ' respawn ' + (respawn ? 'on' : 'off'),
          opts: Object.assign({}, o, trucks ? { trucks: trucks } : {}, respawn ? { respawn: true } : {})
        });
  }
  if (!battles.length) fail('no battles selected: check --only');
  console.error(battles.length + ' battles in each tree, ' + jobs + ' at a time');
  const queue = [];
  battles.forEach(bt => ['base', 'head'].forEach(k => queue.push({ bt, k })));
  const got = new Map();
  let next = 0;
  async function lane() {
    while (next < queue.length) {
      const q = queue[next++];
      got.set(q.bt.name + '|' + q.k, await run({ root: roots[q.k], opts: q.bt.opts, seconds: seconds }));
    }
  }
  await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, lane));
  let same = 0,
    bad = 0;
  for (const bt of battles) {
    const a = got.get(bt.name + '|base'),
      b = got.get(bt.name + '|head');
    const ok = a && b && JSON.stringify(a) === JSON.stringify(b);
    if (ok) same++;
    else bad++;
    const show = r =>
      r
        ? 'messages ' +
          r.messages +
          ', traces ' +
          r.traces +
          ', world ' +
          r.world +
          ', end ' +
          r.end +
          ', ' +
          r.time +
          ' s, winner ' +
          r.winner +
          (r.lifts != null ? ', truck lifts ' + r.lifts : '')
        : 'worker failed';
    console.log((ok ? 'same ' : 'DIFF ') + bt.name + ': ' + show(b) + (ok ? '' : '\n     base: ' + show(a)));
  }
  console.log(
    bad
      ? bad + ' of ' + battles.length + ' battles differ (or failed): not exact'
      : 'exact: all ' + same + ' battles the same in both trees'
  );
  process.exit(bad ? 1 : 0);
}
main();
