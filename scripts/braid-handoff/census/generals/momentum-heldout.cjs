// The generals' axis ledger on held-out seeds (#1124; prediction 8051297511): the momentum census's 9 setups with
// seed + 1, baseline (flag off) against axisLedger=true, respawn off and on, 600 s, measured and gated with the census's
// own code (momentum-census.js beside it: record, analyse, aggregate, gate) and its
// momentum-gate.json. One process a battle, JOBS at a time.
//   node scripts/braid-handoff/census/generals/momentum-heldout.cjs [--jobs 6] [--json out.json]
// A --jobs that is not a positive number fails (exit 2) instead of passing on no battles (#1130).
// In G0 (#905 8056982906) the runtime has no axisLedger flag yet, so both arms are the same battle. The seed + 1 set is
// calibration data now; G1 freezes a new held-out set before its candidate run.
'use strict';
const path = require('node:path'),
  fs = require('node:fs'),
  cp = require('node:child_process');
const C = __dirname;
const M = require(path.join(C, 'momentum-census.js'));
const argv = process.argv.slice(2),
  arg = (k, d) => (argv.includes('--' + k) ? argv[argv.indexOf('--' + k) + 1] : d);
const HELD = M.CASES.map(([name, o]) => [
  name.replace(/-\d+/, '-' + (o.seed + 1)),
  { ...o, seed: o.seed + 1 }
]);
if (argv[0] === '--worker') {
  const job = JSON.parse(argv[1]);
  const res = M.analyse(
    M.record({ ...job.opts, respawn: job.respawn, ...(job.on ? { axisLedger: true } : {}) }, 600)
  );
  process.stdout.write('RESULT ' + JSON.stringify(res) + '\n');
  return;
}
const jobs = [];
for (const on of [false, true])
  for (const respawn of [false, true])
    for (const [name, opts] of HELD) jobs.push({ on, respawn, name, opts });
const nproc = +arg('jobs', 6);
if (!(nproc > 0)) {
  console.error('--jobs must be a positive number');
  process.exit(2);
}
if (!jobs.length) {
  console.error('no battles selected');
  process.exit(2);
}
const results = new Array(jobs.length);
let next = 0,
  running = 0,
  done = 0;
function pump(resolve) {
  while (running < nproc && next < jobs.length) {
    const i = next++;
    running++;
    const child = cp.spawn(process.execPath, [__filename, '--worker', JSON.stringify(jobs[i])]);
    let out = '';
    child.stdout.on('data', d => (out += d));
    child.on('exit', code => {
      const line = out.split('\n').find(l => l.startsWith('RESULT '));
      if (code || !line) throw new Error('worker failed: ' + JSON.stringify(jobs[i]));
      results[i] = JSON.parse(line.slice(7));
      running--;
      done++;
      process.stderr.write(
        `  ${done}/${jobs.length} ${jobs[i].on ? 'axisLedger' : 'baseline'} ${jobs[i].name} respawn ${jobs[i].respawn ? 'on' : 'off'}\n`
      );
      if (done === jobs.length) resolve();
      else pump(resolve);
    });
  }
}
new Promise(pump).then(() => {
  const agg = {};
  for (const on of [false, true])
    for (const respawn of [false, true])
      agg[(on ? 'axisLedger' : 'baseline') + '-' + (respawn ? 'on' : 'off')] = M.aggregate(
        jobs.map((j, i) => (j.on === on && j.respawn === respawn ? results[i] : null)).filter(Boolean)
      );
  if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify({ held: HELD.map(h => h[0]), agg }, null, 1));
  const rules = JSON.parse(fs.readFileSync(path.join(C, 'momentum-gate.json'))).rules;
  let failed = 0;
  for (const r of ['off', 'on']) {
    const x = agg['baseline-' + r],
      y = agg['axisLedger-' + r];
    console.log(`\nheld-out (${HELD.map(h => h[0]).join(', ')}), respawn ${r}: baseline -> axisLedger`);
    for (const k of Object.keys(y)) if (typeof y[k] !== 'object') console.log(`  ${k}: ${x[k]} -> ${y[k]}`);
    for (const g of M.gate(
      x,
      y,
      rules.filter(q => !q.respawn || q.respawn === r)
    )) {
      if (!g.ok) failed++;
      console.log(
        `  ${g.ok ? 'pass' : 'FAIL'} ${g.rule}: ${g.metric} ${g.baseline} -> ${g.arm} (needs ${g.op} ${g.limit})`
      );
    }
  }
  process.exit(failed ? 1 : 0);
});
