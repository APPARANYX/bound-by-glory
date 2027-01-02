// node braid/scenery-check.cjs [--json] [--hinterland /path/to/pinned-checkout]
// Counts represent references at each stage, including compiled parts and
// exports. Do not sum them as unique instances, physical shapes or memory.
'use strict';
const assert = require('node:assert/strict');
const { audit, catalog, sources } = require('./inventory.cjs');
const fixture = [{ source: 'fixture', key: 'missing', count: 1 }];
assert.deepEqual(audit(catalog, fixture).unresolved, fixture);
function reject(change, reason) {
  const bad = structuredClone(catalog);
  change(bad);
  assert.throws(() => audit(bad, fixture), reason);
}
reject(c => c.definitions.push(c.definitions[0]), /duplicate ID/);
reject(c => c.definitions.push({ id: 'tree-copy', label: 'tree', kind: 'physical' }), /duplicate picker/);
reject(c => c.aliases.push(['aa', 'bb'], ['bb', 'aa']), /cycle/);
reject(c => c.aliases.push(['tree', 'house']), /collision/);
reject(c => c.aliases.push(['oak', 'house']), /collision/);
reject(c => c.aliases.push(['bad', 'orphan']), /unknown target/);
reject(c => delete c.exclusions[0].owner, /owner/);
reject(c => (c.exclusions[0].reason = ''), /reason/);
reject(c => delete c.definitions[0].kind, /classification/);
assert.throws(() => audit(catalog, [...fixture, ...fixture]), /source collision/);
assert.throws(() => audit(catalog, [{ ...fixture[0], count: -1 }]), /invalid count/);
reject(c => c.aliases.push(['more', 'oak', 'ash']), /variant collision/);
const args = process.argv.slice(2);
const index = args.indexOf('--hinterland');
if (index >= 0) assert(args[index + 1] && !args[index + 1].startsWith('--'), 'expected #1418 checkout');
const rows = sources(index >= 0 ? args[index + 1] : null);
const report = audit(catalog, rows);
report.hinterlandRevision = require('./hinterland-pin.json').revision;
if (args.includes('--json')) console.log(JSON.stringify(report, null, 2));
else {
  console.table(report.counts);
  console.log(report.totals);
  console.log('Unresolved', report.unresolved);
}
assert.deepEqual(report.unresolved, []);
for (const [source, c] of Object.entries(report.counts)) {
  const mapped = Object.values(report.bySourceId[source] || {}).reduce((a, b) => a + b, 0);
  assert.equal(mapped + c.excluded, c.references, source);
}
const cases = require('./hinterland-sources.json').fixtures;
const coverage = new Set(cases.slice(3).map(key => key.split('/').slice(1, 4).join('/')));
for (const layout of ['country', 'city', 'port', 'beach', 'wasteland'])
  for (const size of [1000, 2000, 3000, 4000, 5000])
    for (const seed of [0, 107, 4294967295])
      assert(
        coverage.has([seed, size, layout].join('/')),
        'missing landscape fixture ' + [layout, size, seed]
      );
const keys = source => rows.filter(r => r.source === source).map(r => r.key);
for (const type of keys('hinterland.builder'))
  assert(keys('builder.tools').includes(type), 'unknown Builder type ' + type);
for (const type of keys('hinterland.library'))
  assert(
    report.picker.some(p => p.id === type),
    'missing family ' + type
  );
for (let i = 1; i <= 6; i++) assert(report.counts['campaign.m0' + i]?.keys, 'missing chapter ' + i);
for (const source of [
  'maps.features',
  'maps.woodland',
  'maps.transitions',
  'maps.stamps',
  'campaign.sites',
  'campaign.staged',
  'compiled.campaign',
  'compiled.builder',
  'builder.tools',
  'packages',
  'packet',
  'hinterland.library',
  'hinterland.variants',
  'hinterland.v1',
  'hinterland.v2',
  'hinterland.v3',
  'hinterland.v4',
  'hinterland.v5'
])
  assert(report.counts[source]?.references > 0, 'missing source ' + source);
for (const [key, id] of [
  ['terrain/hedge', 'tree'],
  ['terrain/shrub', 'shrub'],
  ['hedge', 'hedge'],
  ['street/10', 'barrels'],
  ['truck/front wheels', 'truck'],
  ['trench/bay', 'trench'],
  ['house/pillbox', 'pillbox']
])
  assert.equal(report.resolved.find(r => r.key === key)?.id, id, key);
for (const name of ['oak', 'ash', 'spruce']) {
  const row = report.resolved.find(r => r.source === 'hinterland.variants' && r.key === 'tree/' + name);
  assert.equal(row?.id, 'tree');
  assert.equal(row.variant, name);
}
assert.deepEqual(
  report.picker.filter(r => r.label === 'Tree').map(r => r.id),
  ['tree']
);
assert.equal(report.resolved.find(r => r.key === 'barrels/oak')?.id, 'barrels');
assert.ok(report.resolved.some(r => r.key === 'truck/allies' && r.id === 'truck'));
assert.ok(report.excluded.some(r => r.key === 'packet/trucks'));
if (!args.includes('--json')) console.log('M1 identity, ownership, alias and picker checks passed');
