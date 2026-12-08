#!/usr/bin/env node
'use strict';
/* Objective presentation contract:
   - capture points use a waving flag instead of the old bright continuous ring;
   - the flag moves vertically with capture / neutralization progress;
   - sandbags mark the boundary in short, widely separated clusters so infantry still has open approaches.
   This is a source-level presentation regression; objective gameplay remains covered by objective-nav-check.js. */
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  H = require('./harness');
const { loadModule } = require('./module-loader');
const src = fs.readFileSync(path.join(H.REPO, 'battle/modules/01-capture-zone.js'), 'utf8');

assert.match(src, /CreateRibbon\(\s*'objective-flag-'/, 'objective marker must render an actual cloth flag');
assert.match(
  src,
  /flag\.updateVerticesData\(BABYLON\.VertexBuffer\.PositionKind/,
  'objective flag must animate its cloth vertices'
);
assert.match(
  src,
  /flag\._targetY = flagTargetY\(marker, st\)/,
  'objective state must drive flag raise/lower height'
);
assert.match(
  src,
  /st\.phase === 'neutralizing'[\s\S]*return high - \(high - low\) \* pct/,
  'neutralization progress must lower the owned flag'
);
assert.match(
  src,
  /st && st\.phase === 'capturing'[\s\S]*return low \+ \(high - low\) \* pct/,
  'capture progress must raise a neutral flag'
);
assert.match(src, /SANDBAG_CLUSTERS = 6/, 'objective boundary must use sparse sandbag clusters');
assert.match(src, /SANDBAGS_PER_CLUSTER = 3/, 'each boundary cluster must stay short');
assert.match(
  src,
  /boundary = Math\.max\(7, radius \* 0\.9\)/,
  'sandbags must sit near the actual capture-zone boundary'
);
assert.doesNotMatch(src, /CreateLines\('objective-ring-/, 'old continuous objective ring must stay removed');

function markerFixture(skillsLab, drill) {
  const created = [];
  function mesh(name) {
    created.push(name);
    return {
      position: { set() {} },
      rotation: {},
      getVerticesData: () => [0, 0, 0],
      bakeCurrentTransformIntoVertices() {}
    };
  }
  let system;
  const root = {
    SKILLS_LAB: skillsLab,
    GTLog() {},
    GTMath: { clamp: (v, a, b) => Math.max(a, Math.min(b, v)) },
    BattleModules: {
      registerObjectiveType() {},
      registerSystem(_id, api) {
        system = api;
      }
    }
  };
  const BABYLON = {
    Color3: class {
      static Black() {}
      scale() {
        return this;
      }
    },
    Vector3: class {},
    StandardMaterial: class {},
    VertexBuffer: { PositionKind: 'position' },
    Mesh: { MergeMeshes: () => ({}) },
    MeshBuilder: { CreateBox: mesh, CreateCylinder: mesh, CreateRibbon: mesh }
  };
  loadModule(root, 'battle/modules/01-capture-zone.js', { BABYLON });
  const sim = {
    scene: {
      metadata: { battleScenario: { id: 'range', soldierLab: drill && { drill } } },
      onBeforeRenderObservable: { add() {} }
    },
    _objectives: [{ id: 'obj-1', type: 'capture-zone', def: { x: 0, z: 0, radius: 30 } }],
    factions: { us: { squads: [] }, ge: { squads: [] } },
    heightAt: () => 0,
    obstacles: []
  };
  system.onBattleStart(sim);
  system.onBattleRestart(sim);
  assert.ok(created.includes('objective-flag-obj-1'));
  assert.equal(sim.obstacles.length, 0, 'the marker does not publish collision geometry');
  return created.filter(name => name.startsWith('objective-sandbag-part-')).length;
}

assert.equal(markerFixture(false), 18, 'normal battle markers retain their decorative sandbags');
assert.equal(markerFixture(true), 18, 'the squad range retains its marker');
assert.equal(markerFixture(true, 'own-cover'), 0, 'no decorative cover in the single-soldier wall drill');
assert.equal(markerFixture(true, 'open-ground'), 0, 'no decorative cover in the open-ground control');
console.log('PASS objective flag and sandbag presentation in battles, squad range and both soldier drills');
