// Exercise the local Lab cache independently of the Defold playback suite.
'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const presentation = require('./presentation.js');
const env = {
  Image: class {
    constructor() {
      this.complete = true;
      this.naturalWidth = 1;
    }
  }
};
vm.runInNewContext(fs.readFileSync(require.resolve('./atlas.js'), 'utf8'), env);
const atlas = env.BraidAtlas;
atlas.adopt('rifleman', require('./sprites/rifleman/atlas.json'));
const unit = { idx: 0, x: 0, z: 0, alive: true, heading: 0, steady: false };

// At three seconds a long fall is still moving. Check when the Lab first
// requests a tile, without creating a canvas or touching permanent assets.
const request = require('./pose-cache.js');
let attempts = 0;
const bake = (tiles, fall, now) =>
  request(tiles, fall, now, atlas, presentation.smooth, () => {
    attempts++;
    return false;
  });
const fall = {
  ...unit,
  id: 'fall',
  side: 0,
  role: 0,
  alive: false,
  deathStance: 'stand',
  diedAt: 4,
  fallRoom: 1
};
for (let i = 0; i < 100; i++) {
  fall.look = i / 100;
  if (atlas.corpse(fall, 7).file.endsWith('death-front-head-knees.webp')) break;
}
assert.equal(atlas.corpse(fall, 7).k, 16);
const tiles = { done: new Set(), budget: 1 };
bake(tiles, fall, 7);
assert.equal(attempts, 0);
bake(tiles, fall, 8.5);
assert.equal(attempts, 1);
assert.equal(
  request({ ...tiles, budget: 0 }, fall, 9, atlas, true, () => assert.fail()),
  false
);
assert.equal(
  request(tiles, fall, 9, { on: true, ready: () => false }, true, () => assert.fail()),
  false
);
assert.equal(
  request(tiles, fall, 6.9, null, false, () => assert.fail()),
  false
);
assert.equal(
  request(tiles, fall, 7, null, false, () => true),
  true
);
console.log('Lab waits for the last fall pose before caching.');
