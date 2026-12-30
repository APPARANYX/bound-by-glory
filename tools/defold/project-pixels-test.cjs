const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const readPng = require('./read-png.cjs');
const files = {};
require('./project-pixels.cjs')((path, bytes) => (files[path] = readPng(bytes)));
const flash = files['flash.png'],
  blank = files['blank.png'];
assert.deepEqual([blank.width, blank.height], [2, 2]);
assert.deepEqual(blank.rgba, Buffer.alloc(16));
assert.deepEqual([flash.width, flash.height], [8, 32]);
// Decoded RGBA from the R4e control, including the translucent edges.
assert.equal(
  createHash('sha256').update(flash.rgba).digest('hex'),
  '300ad8687ac5b4ec2a173fc3b4265f6253aef74179f84fecfbb42037f77de3be'
);
console.log('Project textures match the 8×32 and 2×2 controls');
