// Locked patch controls were read from the pre-migration Defold FX atlas.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const haze = require('./haze-pixels.cjs');
const source = fs.readFileSync(path.join(__dirname, '../../braid/climate.js'), 'utf8');
for (const [weather, hash] of [
  ['mist', '81c2983cafa63505fe2d5365da6409444ad9e58a43786cd2e0e03b23b851c38a'],
  ['storm', '3dd1d28f4ec65d4571e53964444bc45753cb8bbdc90c3be7b2dfd471ae0b4177']
]) {
  const context = { location: { search: '?terrainArt=normandy&weather=' + weather }, URLSearchParams };
  vm.runInNewContext(source, context);
  const pixels = haze(context.BraidClimate);
  assert.equal(pixels.length, 320 * 160 * 4);
  assert.equal(createHash('sha256').update(pixels).digest('hex'), hash, weather);
}
console.log('Weather atlas patches match mist and storm controls');
