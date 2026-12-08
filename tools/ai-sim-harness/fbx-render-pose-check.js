#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const dir = path.join(__dirname, '../../battle/modules');
const code = fs.readFileSync(path.join(dir, '52-fbx-render-pose.js'), 'utf8');
const backend = fs.readFileSync(path.join(dir, '53-fbx-soldier-backend.js'), 'utf8');
assert.match(backend, /!root\.BattleFbxRenderPose\s*\|\|/);
assert.match(backend, /applyPose = RENDER_POSE\.applyPose/);
assert.doesNotMatch(backend, /function applyPose\(/);
assert.doesNotMatch(code, /Math\.random|\bsoldier\.weapon\s*=/);
// Pin the pose algorithm, including the torso-relative sling exercised below.
// Formatter may wrap the return across lines; use the last return-object boundary instead.
const end = code.lastIndexOf('      return {');
const normalized = code
  .slice(code.indexOf('/* ---- render-side pose writing'), end)
  .replace('deps.lodOn()', 'LOD.on')
  .replace(/\s+/g, '');
assert.equal(
  crypto.createHash('sha256').update(normalized).digest('hex'),
  '349d54899888c3280b7c4acd7aab185686a88b9e363b8481cbc0c647f57497dd'
);
class Vec {
  constructor(x = 0, y = 0, z = 0) {
    Object.assign(this, { x, y, z });
  }
  set(x, y, z) {
    Object.assign(this, { x, y, z });
  }
}
class Quat {
  static RotationYawPitchRollToRef(y, x, z, out) {
    Object.assign(out, { x, y, z });
  }
  static FromEulerAnglesToRef(x, y, z, out) {
    Object.assign(out, { x, y, z });
  }
}
class Matrix {
  constructor() {
    this.offset = 0;
  }
  copyFrom(m) {
    this.offset = m.offset;
  }
  multiplyToRef(m, out) {
    out.offset = this.offset + m.offset;
  }
  static ComposeToRef(scale, q, pos, out) {
    out.offset = pos.x;
  }
}
const ctx = { globalThis: {} };
vm.runInNewContext(code, ctx);
const factory = ctx.globalThis.BattleFbxRenderPose;
vm.runInNewContext(code, ctx);
assert.equal(ctx.globalThis.BattleFbxRenderPose, factory);
let lod = false;
const deps = { Q: Quat, V3: Vec, MX: Matrix, lodOn: () => lod };
const pose = factory.create(deps);
const sling = { position: new Vec(), rotationQuaternion: new Quat() };
pose.slingRifle(sling, new Vec(0, 1, 0), new Vec(0, 1.5, 0));
assert.deepEqual(sling.position, new Vec(-0.16, 1.25, -0.15));
assert.equal(sling.rotationQuaternion.x, -Math.PI / 2);
pose.slingRifle(sling, new Vec(1, 0.5, 0), new Vec(1, 0.8, 0.4));
assert.ok(Math.abs(sling.position.x - 0.84) < 1e-9, 'the sling follows the torso sideways');
assert.ok(Math.abs(sling.position.y - 0.77) < 1e-9, 'the sling follows the crouched torso height');
assert.ok(Math.abs(sling.position.z - 0.11) < 1e-9, 'the sling stays behind the leaning torso');
assert.ok(Math.abs(sling.rotationQuaternion.x + Math.atan2(0.3, 0.4)) < 1e-9);
const other = factory.create(deps);
assert.notEqual(pose.dialQuat([1, 2, 3]), other.dialQuat([1, 2, 3]), 'scratch belongs to each instance');
const dial = pose.dialQuat([90, 180, 45], 0.5);
assert.equal(dial.x, Math.PI / 4);
assert.equal(dial.y, Math.PI / 2);
assert.equal(dial.z, Math.PI / 8);
const nodes = [1, 2, 4].map(x => ({ position: { x }, scaling: {}, rotationQuaternion: {} }));
const chain = nodes.map(() => new Matrix());
pose.handChain(nodes, chain, 0);
assert.deepEqual(
  chain.map(m => m.offset),
  [1, 3, 7]
);
nodes[1].position.x = 5;
pose.handChain(nodes, chain, 1);
assert.deepEqual(
  chain.map(m => m.offset),
  [1, 6, 10],
  'partial chain retains ancestor matrix'
);
assert.equal(pose.cupEnvelopeWeight(null, 1), 1);
assert.equal(pose.cupEnvelopeWeight({ onset: null }, 1), 1);
const env = { onset: 0.1, settle: 0.8, duration: 1.2 };
assert.equal(pose.cupEnvelopeWeight(env, 0), 1);
assert.equal(pose.cupEnvelopeWeight(env, 0.5), 0);
assert.equal(pose.cupEnvelopeWeight(env, 1.2), 1);
const fx = {
  death: true,
  _poseDt: 0.2,
  holder: { getScene: () => ({ getEngine: () => ({ getDeltaTime: () => 16 }) }) }
};
pose.cupReleaseWeight(fx);
assert.ok(fx.cupW > 0 && fx.cupW < 1);
lod = true;
pose.cupReleaseWeight(fx);
assert.ok(fx.cupRamp < 0.2, 'LOD uses time since last pose');
fx.death = false;
for (let i = 0; i < 5; i++) pose.cupReleaseWeight(fx);
assert.equal(fx.cupW, 1, 'support recaptures after release');
assert.equal(pose.applyPistolCup({ lib: {}, path: [], pathL: [] }, null, 1), null);
console.log(
  'PASS torso sling, pose algorithm SHA, private scratch, hand chains, support recapture and live LOD timing'
);
