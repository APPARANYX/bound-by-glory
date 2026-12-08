#!/usr/bin/env node
'use strict';
/* Presentation muzzle contract: gameplay may keep a deterministic semantic muzzle for headless
   ballistics, but visible tracers must begin at the calibrated rendered weapon muzzle whenever the
   weapon mesh exists. This covers every issued weapon kind and player-controlled fire because all
   discharge paths feed the same onShot presentation hook. */
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  H = require('./harness');
const { loadModule } = require('./module-loader');
const fx = fs.readFileSync(path.join(H.REPO, 'battle/modules/13-combat-fx-consistency.js'), 'utf8');
const ballistics = fs.readFileSync(path.join(H.REPO, 'battle/modules/14-z-ballistic-raycast.js'), 'utf8');

assert.match(
  fx,
  /from\s*=\s*renderedFrom\s*\|\|\s*ballisticFrom/,
  'rendered muzzle must win over the semantic ballistic origin'
);
assert.doesNotMatch(
  fx,
  /from=ballisticFrom\|\|muzzleWorld\(shooter\)/,
  'semantic head/bore origin must not visually override the weapon muzzle'
);
assert.match(
  fx,
  /showTracer\(scene, name, from, to, color, alpha, lifetime, 0\)/,
  'world tracers must render in group 0 so buildings and hedgerows can occlude them'
);
assert.doesNotMatch(
  fx,
  /showTracer\(scene, name, from, to, color, alpha, lifetime, 3\)/,
  'tracers must not use the overlay rendering group'
);
assert.match(
  fx,
  /styles = \[\s*\['tracer-hit',[\s\S]*?0\.5, 0\],\s*\['tracer-miss',[\s\S]*?0\.15, 0\]/,
  'prewarmed hit and miss tracer pools must also start in the world depth group'
);
assert.match(
  ballistics,
  /function muzzleOrigin\(shooter, target, battle\)/,
  'gameplay must retain its deterministic semantic muzzle'
);
assert.match(
  ballistics,
  /origin:\s*shot\.origin/,
  'ballistic result must continue reporting its simulation origin'
);

class Vector3 {
  constructor(x, y, z) {
    Object.assign(this, { x, y, z });
  }
  static FromArray(point) {
    return new Vector3(...point);
  }
  static TransformCoordinates(point, translation) {
    return new Vector3(point.x + translation.x, point.y + translation.y, point.z + translation.z);
  }
}
const lines = [],
  callbacks = [],
  delayed = [];
const sim = {
  scene: {},
  onShot: (...args) => callbacks.push(args),
  presentAfter: (delay, draw) => delayed.push({ delay, draw })
};
const root = { BattleSim: { start: () => sim }, GTLog() {} };
loadModule(root, 'battle/modules/13-combat-fx-consistency.js', {
  location: { search: '?tracerPool=0&fxPrewarm=0' },
  setTimeout() {},
  BABYLON: {
    Vector3,
    Quaternion: class {},
    Color3: class {},
    MeshBuilder: {
      CreateLines(name, opts) {
        lines.push({ name, points: opts.points });
        return {};
      }
    }
  }
});
root.BattleSim.start();

const target = { id: 2, root: { position: { x: 0, y: 0, z: 35 } } };
let pose = new Vector3(0, 0, 0);
const shooter = { id: 1, weapon: { muzzleLocal: [0, 0.3, 1], mesh: { getWorldMatrix: () => pose } } };
const origin = new Vector3(0, 0.42, 0.78);
const wall = new Vector3(0, 0.4, 4);
const flightMiss = { mode: 'flight-raycast', origin, impact: wall, stoppedBy: 'environment' };
sim.onProjectileLaunch?.(shooter, origin);
pose = new Vector3(4, 0, 8);
sim.onShot(shooter, target, false, 4, flightMiss);
assert.deepEqual(
  lines.pop(),
  { name: 'tracer-miss', points: [new Vector3(0, 0.3, 1), wall] },
  'a flight miss draws from the captured barrel to the actual wall impact'
);
assert.equal(callbacks[0][4], flightMiss, 'forward the same result to the other shot consumers');
assert.equal(flightMiss.tracerDrawn, true, 'the core skips the fallback tracer');

const flightHit = {
  mode: 'flight-raycast',
  origin: new Vector3(0, 0.42, 0.78),
  impact: new Vector3(0, 0.6, 35)
};
sim.onProjectileLaunch(shooter, flightHit.origin);
pose = new Vector3(6, 0, 10);
sim.onShot(shooter, target, true, 35, flightHit);
assert.deepEqual(lines.pop(), { name: 'tracer-hit', points: [new Vector3(4, 0.3, 9), flightHit.impact] });

const missingMesh = { mode: 'flight-raycast', origin: new Vector3(0, 0.42, 0.78), impact: wall };
sim.onProjectileLaunch({ weapon: null }, missingMesh.origin);
sim.onShot(shooter, target, false, 4, missingMesh);
assert.deepEqual(
  lines.pop().points,
  [missingMesh.origin, wall],
  'keep the simulation origin when launch has no mesh'
);

sim.onShot(shooter, target, true, 35, { mode: 'raycast', origin, impact: wall, delay: 0.1 });
assert.equal(lines.length, 0, 'hitscan burst still waits for its discharge time');
assert.equal(delayed[0].delay, 0.1);
pose = new Vector3(0, 0, 2);
delayed[0].draw();
assert.deepEqual(lines.pop().points, [new Vector3(0, 0.3, 3), wall]);
assert.equal(callbacks.length, 4);
console.log(
  'PASS: flight hits and wall impacts use the captured barrel, with simulation fallback and delayed hitscan'
);
