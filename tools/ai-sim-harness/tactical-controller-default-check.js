#!/usr/bin/env node
/* Phase E E3c: the tactical controller is the only tactical AI. No battle script reads
   ?tacticalController or ?controllerDefault any more, and the page's first script (battle/battle_sim.html,
   id tactical-controller-default) only warns when an old link asks for legacy; it never rewrites the URL. */
'use strict';
const assert = require('node:assert/strict'),
  fs = require('fs'),
  path = require('path');
const REPO = path.resolve(__dirname, '../..');
const html = fs.readFileSync(path.join(REPO, 'battle/battle_sim.html'), 'utf8');
const m = html.match(/<script id="tactical-controller-default">([\s\S]*?)<\/script>/);
assert.ok(m, 'battle_sim.html carries the tactical-controller-default script');

function run(search) {
  const loc = { pathname: '/battle_sim.php', search, hash: '' },
    warned = [],
    calls = [];
  const history = { state: null, replaceState: () => calls.push(1) };
  const console = { warn: msg => warned.push(msg) };
  new Function('location', 'history', 'URLSearchParams', 'console', m[1])(
    loc,
    history,
    URLSearchParams,
    console
  );
  return { search: loc.search, warned, calls };
}
for (const q of ['', '?seed=a', '?tacticalController=new']) {
  const r = run(q);
  assert.equal(r.calls.length, 0, q);
  assert.equal(r.warned.length, 0, q);
  assert.equal(r.search, q);
}
for (const q of ['?tacticalController=legacy', '?seed=a&tacticalController=0', '?controllerDefault=0']) {
  const r = run(q);
  assert.equal(r.calls.length, 0, q + ' leaves the URL alone');
  assert.equal(r.warned.length, 1, q + ' says legacy is gone');
}

// No runtime script decides anything on the removed switch.
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.js$/.test(e.name)) files.push(p);
  }
})(path.join(REPO, 'battle'));
const readers = files.filter(f =>
  /tacticalController=new\(\?:|get\('tacticalController'\)|controllerDefault/.test(
    fs
      .readFileSync(f, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '')
  )
);
assert.deepEqual(
  readers.map(f => path.relative(REPO, f)),
  [],
  'scripts still reading the removed switch'
);

console.log('tactical-controller-default-check: ok');
