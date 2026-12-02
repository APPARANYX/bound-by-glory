#!/usr/bin/env node
'use strict';
/* Phase E flag classes (spec 002 FR-013, T003). Every `controller*` URL flag in battle/ must be named in exactly one
   class in spec 002: legacy-selecting (removed by the slice that removes its legacy branch) or controller-variant
   (stays). A new flag that nobody classified would otherwise be deleted, or kept, by accident in a retirement
   slice. The spec is the one home of the classes; this check reads it and lists each flag with its modules. */
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const REPO = path.resolve(__dirname, '../..');
const SPEC = path.join(REPO, 'specs/002-phase-e-legacy-retirement/spec.md');

function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? files(p) : /\.(js|html)$/.test(e.name) ? [p] : [];
  });
}
/* A URL flag is read as `controllerX=` in a pattern, or named as a string value in a flag table (`SKILL_FLAGS`,
   which held 16's per-skill rollbacks until Phase E E1 deleted them). */
function flagsInCode() {
  const found = new Map();
  for (const f of files(path.join(REPO, 'battle'))) {
    const src = fs.readFileSync(f, 'utf8'),
      rel = path.relative(REPO, f),
      names = new Set();
    for (const m of src.matchAll(/\b(controller[A-Z]\w*)=/g)) names.add(m[1]);
    for (const t of src.matchAll(/SKILL_FLAGS\s*=\s*\{([^}]*)\}/g))
      for (const m of t[1].matchAll(/'(controller[A-Z]\w*)'/g)) names.add(m[1]);
    for (const n of names) found.set(n, (found.get(n) || []).concat(rel));
  }
  return found;
}
function classesInSpec() {
  const text = fs.readFileSync(SPEC, 'utf8'),
    line = label => {
      const l = text.split('\n').find(x => x.startsWith('- **' + label));
      assert.ok(l, 'spec 002 has no "' + label + '" line');
      return new Set([...l.matchAll(/`(controller[A-Z]\w*)`/g)].map(m => m[1]));
    };
  return { legacy: line('Legacy-selecting flags'), variant: line('Controller-variant flags') };
}

const code = flagsInCode(),
  cls = classesInSpec();
let n = 0;
function test(name, fn) {
  fn();
  n++;
  console.log('PASS ' + name);
}
test('the scan finds the known flag tables', () => {
  assert.ok(code.has('controllerMissionHold'), 'battle/modules not read');
  assert.ok(!code.has('controllerDefault'), 'Phase E E3c deleted the default switch');
  assert.ok(code.size >= 30, 'only ' + code.size + ' flags found'); // scan-sanity floor: 30 after Phase E E1 (7 Meso), E2 (4 Macro), E3a (4 Micro) and E3c (the switch) deleted theirs
});
test('the flags Phase E deleted are read nowhere in battle code', () => {
  for (const f of ['controllerStance', 'controllerSoldierFire', 'controllerReactions', 'controllerDrill'])
    assert.ok(!code.has(f), f + ' (E3a) is still read in ' + (code.get(f) || []).join(', '));
});
test('no flag is in both classes', () => {
  const both = [...cls.legacy].filter(f => cls.variant.has(f));
  assert.deepEqual(both, []);
});
test('every controller flag in battle/ is classified in spec 002', () => {
  const missing = [...code.keys()].filter(f => !cls.legacy.has(f) && !cls.variant.has(f)).sort();
  assert.deepEqual(
    missing,
    [],
    'unclassified: ' + missing.map(f => f + ' (' + code.get(f).join(', ') + ')').join('; ')
  );
});
test('every classified flag still exists in battle/', () => {
  const stale = [...cls.legacy, ...cls.variant].filter(f => !code.has(f)).sort();
  assert.deepEqual(
    stale,
    [],
    'classified but not in code (remove it from spec 002 when its slice deletes it)'
  );
});

for (const [label, set] of [
  ['legacy-selecting', cls.legacy],
  ['controller-variant', cls.variant]
])
  for (const f of [...set].sort()) console.log('  ' + label + ' ' + f + ' ' + (code.get(f) || []).join(' '));
console.log(n + ' controller flag class checks passed');
