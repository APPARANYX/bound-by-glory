#!/usr/bin/env node
/* Each fireteam holds its own ground. When team anchors were averaged from interleaved per-man formation
   slots they collapsed onto each other and the teams walked through one another. Under the tactical controller
   each man has his own place, so this samples where each fireteam's men actually are (their centre) while the
   controller's squads march, deploy and fight. */
'use strict';
const H = require('./harness');
const SEED = +(process.env.HARNESS_SEED || 12345),
  MIN_GAP = 5;
let failures = 0;
function check(name, ok, detail) {
  if (ok) console.log('  PASS  ' + name);
  else {
    failures++;
    console.log('  FAIL  ' + name + (detail ? '  (' + detail + ')' : ''));
  }
}
function sampleGaps(root, sq, out) {
  const Q = root.BattleSquadStability,
    teams = {};
  sq.members.forEach(s => {
    if (s.dead) return;
    const k = Q.teamKeyFor(s);
    (teams[k] = teams[k] || []).push(s.root.position);
  });
  const keys = Object.keys(teams).filter(k => teams[k].length >= 2),
    c = k => ({
      x: teams[k].reduce((a, p) => a + p.x, 0) / teams[k].length,
      z: teams[k].reduce((a, p) => a + p.z, 0) / teams[k].length
    });
  for (let i = 0; i < keys.length; i++)
    for (let j = i + 1; j < keys.length; j++) {
      const a = c(keys[i]),
        b = c(keys[j]),
        d = Math.hypot(a.x - b.x, a.z - b.z);
      out.samples++;
      if (d < MIN_GAP) {
        out.close++;
        out.pairs[keys[i] + '/' + keys[j] + ' ' + (sq.formation || '?')] =
          (out.pairs[keys[i] + '/' + keys[j] + ' ' + (sq.formation || '?')] || 0) + 1;
      }
      out.min = Math.min(out.min, d);
    }
}
const forms = {};
function scenario(name, gap, objectiveDist) {
  H.resetIds();
  const root = H.bootstrap({ search: '?tacticalController=new', controller: true }),
    battle = H.makeBattle(root, { obstacles: [], seed: SEED });
  const us = H.addSquad(root, battle, {
    id: 'us-0',
    faction: 'us',
    x: 0,
    z: -gap / 2,
    objective: { x: 0, z: -gap / 2 + objectiveDist },
    facing: 0,
    seed: SEED
  });
  const brief = (q, p) => {
    q.route = [p];
    q.routeIndex = 0;
    q._macroMission = {
      owner: 'force-command',
      intent: 'capture',
      status: 'executing',
      version: 1,
      point: p
    };
  };
  brief(us, { x: 0, z: -gap / 2 + objectiveDist });
  if (gap < 400)
    brief(
      H.addSquad(root, battle, {
        id: 'ge-0',
        faction: 'ge',
        x: 0,
        z: gap / 2,
        objective: { x: 0, z: -gap / 2 },
        facing: Math.PI,
        seed: SEED + 1
      }),
      { x: 0, z: -gap / 2 }
    );
  H.startBattle(root, battle);
  const out = { samples: 0, close: 0, min: Infinity, pairs: {} };
  H.run(root, battle, 40, () => {
    forms[us.formation] = 1;
    if (battle.time > 2) sampleGaps(root, us, out);
  });
  const rate = out.samples ? out.close / out.samples : 0;
  check(
    name + ': fireteams stay ' + MIN_GAP + ' m apart',
    out.samples > 0 && rate <= 0.02,
    (100 * rate).toFixed(1) +
      '% of ' +
      out.samples +
      ' pair samples closer, min ' +
      out.min.toFixed(1) +
      ' m ' +
      JSON.stringify(out.pairs)
  );
}
console.log('\n== each fireteam holds its own ground (seed ' + SEED + ') ==');
scenario('march to a distant objective', 1000, 160);
scenario('deploy near the objective', 1000, 40);
scenario('firefight at 120 m', 120, 120);
check(
  'the scenarios covered more than one formation',
  Object.keys(forms).length >= 2,
  Object.keys(forms).join(',')
);
if (failures) {
  console.log('\n' + failures + ' fireteam frontage checks FAILED');
  process.exit(1);
}
console.log('\nAll fireteam frontage checks passed.');
