#!/usr/bin/env node
/* Mutation check of G0's evidence integrity: each change below must make braid/generals-evidence-check.cjs FAIL.
 *   node scripts/braid-handoff/census/generals/generals-evidence-mutants.cjs [--jobs 4]
 * Each mutant is made in its own temporary copy of the runtime (braid/*.js, braid/tactics, this folder), never in the
 * working tree, so an interrupted run leaves nothing changed. A mutant the check does not catch is a rule it does not
 * test: the script exits 1. The observer rule has no runtime mutant; the check's own nudge control shows it can fail. */
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..', '..', '..');
const BRAID = 'braid/braid.js',
  POST = 'braid/tactics/post/tactics.js',
  FORCE = 'braid/tactics/force/tactics.js',
  HELD = 'scripts/braid-handoff/census/generals/momentum-heldout.cjs',
  IDENT = 'scripts/braid-handoff/census/generals/exact-identity.cjs';

const MUTANTS = [
  // the assignment epoch
  [
    'a resent order starts a new epoch',
    BRAID,
    'if (!prevOrder || prevOrder.objectiveId !== d.objectiveId || prevOrder.posture !== d.posture)',
    'if (true)'
  ],
  [
    'a change of posture keeps the epoch',
    BRAID,
    'prevOrder.objectiveId !== d.objectiveId || prevOrder.posture !== d.posture',
    'prevOrder.objectiveId !== d.objectiveId'
  ],
  [
    'the epoch is dated on receipt',
    BRAID,
    'f.assignedAt[to] = d.issuedAt != null ? d.issuedAt : this.t;',
    'f.assignedAt[to] = this.t;'
  ],
  // the sitrep, as sent
  ['a sitrep does not say when it was sent', POST, 'sentAt: c.t,', ''],
  [
    'a sitrep carries no order',
    POST,
    'order: rt.orders[c.i] ? rt.orders[c.i].objectiveId || null : null,',
    'order: null,'
  ],
  [
    'a sitrep dates its assignment by its last order arriving',
    POST,
    'assignedAt: rt.orders[c.i] ? f.assignedAt[c.i] : null',
    'assignedAt: rt.orders[c.i] ? f.lastOrderAt[c.i] : null'
  ],
  // the report, as stored
  [
    'a stored report is aged from its receipt',
    BRAID,
    'src: d.sentAt != null ? d.sentAt : null,',
    'src: this.t,'
  ],
  [
    'a report without a send time is dated on receipt',
    BRAID,
    'src: d.sentAt != null ? d.sentAt : null,',
    'src: d.sentAt != null ? d.sentAt : this.t,'
  ],
  [
    "a stored report takes the squad's order on arrival",
    BRAID,
    'order: d.order !== undefined ? d.order : null,',
    'order: this.orders[m.from] ? this.orders[m.from].objectiveId || null : null,'
  ],
  [
    "a stored report takes the squad's epoch on arrival",
    BRAID,
    'assignedAt: d.assignedAt != null ? d.assignedAt : null',
    'assignedAt: this.orders[m.from] ? f.assignedAt[m.from] : null'
  ],
  // reset
  ['reset keeps the epochs', BRAID, '      this.f.assignedAt[i] = 0;\n', ''],
  ['reset keeps the directive guards', BRAID, '      this.lastDirective[i] = null;\n', ''],
  ['reset keeps the ledgers', BRAID, 'this.ledgers = undefined;', ''],
  ['reset keeps the order memory', BRAID, 'this._orderKeys = undefined;', ''],
  ['reset keeps the task memory', BRAID, 'this._taskKeys = undefined;', ''],
  // repeat
  [
    'the radio delay is drawn outside the seeded generator',
    BRAID,
    'delay = this.cfg.radioDelay + this.rng.range(0, 0.4);',
    'delay = this.cfg.radioDelay + Math.random() * 0.4;'
  ],
  // the evidence helpers
  ['support evidence 30 -> 31 s', FORCE, 'EVIDENCE_AGE = 30', 'EVIDENCE_AGE = 31'],
  ['support evidence 30 -> 29 s', FORCE, 'EVIDENCE_AGE = 30', 'EVIDENCE_AGE = 29'],
  ['exploit evidence 15 -> 16 s', FORCE, 'EVIDENCE_HOT = 15', 'EVIDENCE_HOT = 16'],
  ['exploit evidence 15 -> 14 s', FORCE, 'EVIDENCE_HOT = 15', 'EVIDENCE_HOT = 14'],
  [
    'an exploit takes 30 s evidence',
    FORCE,
    'reportAge(rt, r) <= (hot ? EVIDENCE_HOT : EVIDENCE_AGE)',
    'reportAge(rt, r) <= EVIDENCE_AGE'
  ],
  [
    'freshness excludes its boundary',
    FORCE,
    'reportAge(rt, r) <= (hot ? EVIDENCE_HOT : EVIDENCE_AGE)',
    'reportAge(rt, r) < (hot ? EVIDENCE_HOT : EVIDENCE_AGE)'
  ],
  [
    'age runs from receipt',
    FORCE,
    'return r && r.src != null ? rt.t - r.src : Infinity;',
    'return r ? rt.t - r.t : Infinity;'
  ],
  [
    'a report without a source time is aged from receipt',
    FORCE,
    'return r && r.src != null ? rt.t - r.src : Infinity;',
    'return r ? rt.t - (r.src != null ? r.src : r.t) : Infinity;'
  ],
  [
    'a report without a source time has an assignment',
    FORCE,
    'return r && r.src != null ? { objective: r.order, epoch: r.assignedAt } : null;',
    'return r ? { objective: r.order, epoch: r.assignedAt } : null;'
  ],
  [
    'age reads the runtime beyond its clock',
    FORCE,
    'return r && r.src != null ? rt.t - r.src : Infinity;',
    'return r && r.src != null ? rt.t - r.src + rt.f.x.length * 0 : Infinity;'
  ],
  // the held-out runner's workers (#1130), and the identity tool's
  ['--jobs 0 or not a number is accepted', HELD, 'if (!(nproc > 0)) {', 'if (nproc < 0) {'],
  [
    'a bad --jobs exits 0',
    HELD,
    "console.error('--jobs must be a positive number');\n  process.exit(2);",
    "console.error('--jobs must be a positive number');\n  process.exit(0);"
  ],
  ['identity: --jobs 0 is accepted', IDENT, "if (!(jobs > 0)) fail('--jobs", "if (jobs < 0) fail('--jobs"],
  [
    'identity: no battles is exact',
    IDENT,
    "if (!battles.length) fail('no battles selected: check --only');",
    ''
  ],
  [
    'identity: first-plan traces are not hashed',
    IDENT,
    "rt.traces.forEach(r => H.traces.update(JSON.stringify(r) + '\\n'));",
    ''
  ]
];

const argv = process.argv.slice(2);
const jobs = argv.includes('--jobs') ? +argv[argv.indexOf('--jobs') + 1] : 4;
if (!(jobs > 0)) {
  console.error('--jobs must be a positive number');
  process.exit(2);
}

// A copy of what the check runs: the runtime and this folder, nothing else.
function copyTree() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'g0-mutant-'));
  const code = f => fs.statSync(f).isDirectory() || /\.(c?js|json)$/.test(f);
  fs.mkdirSync(path.join(dir, 'braid'), { recursive: true });
  for (const f of fs.readdirSync(path.join(ROOT, 'braid')))
    if (/\.js$/.test(f) || f === 'generals-evidence-check.cjs')
      fs.copyFileSync(path.join(ROOT, 'braid', f), path.join(dir, 'braid', f));
  fs.cpSync(path.join(ROOT, 'braid', 'tactics'), path.join(dir, 'braid', 'tactics'), {
    recursive: true,
    filter: code
  });
  const here = path.join(dir, 'scripts', 'braid-handoff', 'census', 'generals');
  fs.cpSync(__dirname, here, { recursive: true, filter: code });
  return dir;
}

function check(dir) {
  return new Promise(resolve => {
    const child = cp.spawn(process.execPath, [path.join(dir, 'braid', 'generals-evidence-check.cjs')], {
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let err = '';
    child.stderr.on('data', d => (err += d));
    child.stdout.resume();
    child.on('close', code => resolve({ code, err }));
  });
}

async function main() {
  const base = copyTree();
  try {
    const clean = await check(base);
    if (clean.code !== 0) throw new Error('the check fails on the unmutated copy:\n' + clean.err);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
  for (const [name, file, from, to] of MUTANTS) {
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
    if (text.split(from).length !== 2)
      throw new Error(
        'mutant "' + name + '": the text to change is not in ' + file + ' exactly once: ' + from
      );
  }
  const missed = [];
  let next = 0;
  async function lane() {
    while (next < MUTANTS.length) {
      const [name, file, from, to] = MUTANTS[next++];
      const dir = copyTree();
      try {
        const f = path.join(dir, file);
        fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(from, to));
        const r = await check(dir);
        const why = (r.err.match(/^FAIL .*/m) || [''])[0];
        console.log(
          (r.code !== 0 ? 'caught ' : 'MISSED ') + name + (r.code !== 0 ? '  (' + why.slice(5, 90) + ')' : '')
        );
        if (r.code === 0) missed.push(name);
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(jobs, MUTANTS.length) }, lane));
  console.log(
    missed.length
      ? missed.length + ' of ' + MUTANTS.length + ' mutants missed'
      : 'all ' + MUTANTS.length + ' mutants caught'
  );
  process.exit(missed.length ? 1 : 0);
}
main().catch(e => {
  console.error(e.message);
  process.exit(1);
});
