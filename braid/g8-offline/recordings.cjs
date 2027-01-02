// Offline intake only. Point at a trusted checkout of #1175 (b7f528c8).
// node braid/g8-offline/recordings.cjs /path/to/study.cjs manifest.json pairs.json
// manifest = {build, lock, pictures}, pairs = {build, lock, records}.
// Each record is {battle, fork, control, treatment}. Each branch adds
// recording (an independent evidence reference) to #1175's usual fields.
// A matching reference is not proof of provenance. Kit reviews the originals.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const label = x => typeof x === 'string' && x.trim().length > 0 && x === x.trim();

function readStudy(file) {
  const full = path.resolve(file);
  const blob = execFileSync('git', ['hash-object', '--no-filters', '--', full], { encoding: 'utf8' }).trim();
  if (blob !== '1dd4bbb698d376d214f20d606acd53b61cde7c1b') throw Error('Expected #1175 observer at b7f528c8');
  return require(full);
}

function report(observer, manifest, loadPairs) {
  const { build, lock, pictures } = manifest;
  if (!/^[a-f0-9]{40}$/.test(build) || !label(lock) || !Array.isArray(pictures))
    throw Error('Missing build, lock or opportunity list');
  const frozen = observer.freeze(pictures);
  const eligible = new Map(frozen.map(p => [p.fork, p.battle]));
  if (eligible.size !== pictures.length) throw Error('Repeated fork');
  // Validate the denominator before opening the outcomes.
  const input = loadPairs();
  if (input.build !== build || input.lock !== lock || !Array.isArray(input.records))
    throw Error('Wrong build, lock or record list');
  const records = new Map(),
    files = new Set(),
    received = new Set();
  for (const row of input.records) {
    if (!eligible.has(row.fork) || eligible.get(row.fork) !== row.battle) throw Error('Unmatched recording');
    if (received.has(row.fork)) throw Error('Repeated recording pair');
    received.add(row.fork);
    let complete = true;
    for (const branch of [row.control, row.treatment]) {
      if (!branch || !label(branch.recording)) {
        complete = false;
        continue;
      }
      if (branch.fork !== row.fork) throw Error('Recording fork mismatch');
      if (files.has(branch.recording)) throw Error('Recording reused');
      files.add(branch.recording);
    }
    if (complete) records.set(row.fork, { control: row.control, treatment: row.treatment });
  }
  const result = observer.study(frozen, records);
  const missing = frozen.filter((_, i) => !result.rows[i]).map(p => p.battle);
  return { build, lock, received: received.size, missing, ...result };
}
module.exports = { report, readStudy };
if (require.main === module) {
  const [source, manifest, pairs] = process.argv.slice(2);
  const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
  const result = report(readStudy(source), read(manifest), () => read(pairs));
  console.log(JSON.stringify(result, null, 2));
}
