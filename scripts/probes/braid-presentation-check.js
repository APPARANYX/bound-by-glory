/* Offline BRAID regression checks. Optional art contact sheet:
 * BRAID_CANVAS_MODULE=/absolute/path/to/@napi-rs/canvas BRAID_ART_OUTPUT=/tmp/braid.png node scripts/probes/braid-presentation-check.js
 * BRAID_WORLD_SOURCE=/tmp/baseline-world.js runs the movement fixture against a control. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const World = require('../../braid/world.js');
const Presentation = require('../../braid/presentation.js');
const source = fs.readFileSync(process.env.BRAID_WORLD_SOURCE || path.join(root, 'braid/world.js'), 'utf8');
// Execute the owning world's actual movement function with explicit physical premises.
const movement = source.slice(
  source.indexOf('    function moveBody('),
  source.indexOf('    function fireBody(')
);
function move(body, intent, neighbours = [], free = () => true) {
  const context = {
    // Open ground: no door route, no wall across the line, nothing to path around.
    terrain: { moveCost: () => 1, route: () => null, segmentBlocked: () => false, path: () => null },
    rt: { f: { stress: [0] } },
    bodyList: () => [body, ...neighbours],
    free,
    settleBody: () => {},
    canStep: (ax, az, bx, bz) => free(bx, bz),
    friendlyGrenadeSafe: () => true,
    angleDiff: (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)),
    wrapAngle: a => Math.atan2(Math.sin(a), Math.cos(a)),
    ACCEL: 14,
    SPACE: 4.5,
    time: 0,
    navBudget: 0,
    dist: (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz)
  };
  vm.createContext(context);
  vm.runInContext(movement + '\nthis.move = moveBody;', context);
  context.move(body, intent, 0.1);
}
const intent = { move: true, x: 0, z: 100, stance: 'stand', mode: 'walk' };
function neighbourBoundary(x) {
  const body = { x: 0, z: 0, idx: 0, side: 0 };
  move(body, intent, [{ x, z: 0 }]);
  return body;
}
assert.ok(
  Math.abs(neighbourBoundary(4.499).x - neighbourBoundary(4.501).x) < 0.001,
  'personal-space force must approach zero continuously at its 4.5m boundary'
);
const idle = { x: 0, z: 0, idx: 0, heading: 1 };
move(idle, { ...intent, move: false });
assert.equal(idle.moving, false);
assert.equal(idle.heading, 1);
const blocked = { x: 0, z: 0, idx: 0, heading: 1 };
move(blocked, intent, [], () => false);
assert.equal(blocked.moving, false);
assert.equal(blocked.x, 0);
assert.equal(blocked.z, 0);
const obstacle = { x: 0, z: 0, idx: 0, avoidSide: -1 };
move(obstacle, intent, [], x => Math.abs(x) > 0.02);
assert.ok(obstacle.x < 0, 'retain previously selected obstacle passing side');
assert.equal(obstacle.avoidSide, -1);
const body = {
  x: 10,
  z: 20,
  heading: -Math.PI + 0.1,
  aimHeading: 0,
  travel: 4,
  previous: { x: 0, z: 10, heading: Math.PI - 0.1, aimHeading: -0.2, travel: 2 }
};
const snapshot = JSON.stringify(body),
  pose = Presentation.pose(body, 0.5);
assert.equal(pose.x, 5);
assert.equal(pose.z, 15);
assert.equal(pose.travel, 3);
assert.ok(Math.abs(pose.heading - Math.PI) < 1e-10, 'interpolate across angle wrap without full rotation');
assert.ok(Math.abs(Presentation.pose(body, 1).aimHeading) < 1e-10, 'north is a valid aim heading');
assert.equal(JSON.stringify(body), snapshot, 'presentation cannot mutate world state');
assert.equal(Presentation.pose(body, -1).x, 0);
assert.equal(Presentation.pose(body, 2).x, 10);
const html = fs.readFileSync(path.join(root, 'braid/lab.html'), 'utf8');
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
assert.equal(new Set(ids).size, ids.length, 'lab element IDs are unique');
const stageAt = html.indexOf('<section class="stage">'),
  scrimAt = html.indexOf('id="drawerScrim"'),
  panelsAt = html.indexOf('id="labPanels"');
assert.ok(
  stageAt >= 0 && scrimAt > stageAt && panelsAt > scrimAt,
  'mobile scrim shares the stage stacking context'
);
assert.ok(
  !/html\.mobile \.map-viewport\s*\{[^}]*width:\s*100vw/s.test(html),
  'mobile map does not force layout-viewport width'
);
for (const file of ['lab.html', 'index.html']) {
  const h = fs.readFileSync(path.join(root, 'braid', file), 'utf8');
  for (const m of h.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(m[1]);
  for (const m of h.matchAll(/<script src="([^"]+)"/g)) {
    const scriptPath = m[1].split('?')[0];
    assert.ok(fs.existsSync(path.join(root, 'braid', scriptPath)), 'script exists: ' + scriptPath);
  }
}
// One fixed-seed replay, not a benchmark or multi-seed balance arm.
function replay(render) {
  const b = World.createBattle({ seed: 7, duration: 120, scenario: 'trench', squads: 2, enemySquads: 2 });
  while (!b.ended) {
    b.step();
    for (const id of b.order) {
      const body = b.bodies[id];
      assert.ok(Number.isFinite(body.x) && Number.isFinite(body.z));
      if (!body.alive || !body.previous) continue;
      const displacement = Math.hypot(body.x - body.previous.x, body.z - body.previous.z);
      // His own top speed: 4.7 m/s, times his sprint multiplier when he is quicker (variety).
      assert.ok(
        displacement <= 4.7 * Math.max(1, body.dashMul || 1) * b.dt + 1e-9,
        'physical displacement stays within speed bound'
      );
      // An idle man never walks: his gait distance is unchanged. He may be shoved off
      // another man's ground by body separation, but never farther than one body gap.
      if (!body.moving) {
        assert.equal(body.travel, body.previous.travel, 'idle never advances his gait');
        assert.ok(displacement <= 0.9, 'idle displacement is only separation from a neighbour');
      }
      if (render) for (const alpha of [0, 0.25, 0.5, 0.75, 1]) Presentation.pose(body, alpha);
    }
  }
  return JSON.stringify(b.summary());
}
assert.equal(replay(false), replay(true), 'render cadence has no effect on seeded outcome');
console.log(
  'PASS: separation continuity, obstacle side, idle/blocked motion, angle wrap, read-only interpolation, unique DOM IDs, HTML scripts, speed bounds, fixed-seed replay'
);
if (process.env.BRAID_CANVAS_MODULE) {
  const { createCanvas } = require(process.env.BRAID_CANVAS_MODULE);
  global.document = { createElement: () => createCanvas(1, 1) };
  const Sprites = require('../../braid/sprites.js');
  const b = World.createBattle({ seed: 7, scenario: 'trench', squads: 2, enemySquads: 2 });
  const c = createCanvas(1200, 800),
    g = c.getContext('2d');
  b.terrain.draw(g, (x, z) => [x * 1.6, (500 - z) * 1.6], 1.6);
  for (const id of b.order) {
    const p = b.bodies[id];
    Sprites.draw(g, p, p.x * 1.6, (500 - p.z) * 1.6, 1.6, false);
  }
  g.fillStyle = '#222a22';
  g.fillRect(800, 0, 400, 800);
  g.fillStyle = '#e0d7ba';
  g.font = '18px sans-serif';
  g.fillText('Overhead pose / gait contact sheet', 815, 30);
  let y = 80;
  for (const side of [0, 1])
    for (const stance of ['stand', 'crouch', 'prone']) {
      g.fillStyle = '#e0d7ba';
      g.fillText((side ? 'GE ' : 'US ') + stance, 815, y);
      for (let frame = 0; frame < 4; frame++) {
        g.drawImage(Sprites.make(side, stance, 0, frame * 6), 815 + frame * 92, y + 10, 90, 90);
      }
      y += 120;
    }
  fs.writeFileSync(process.env.BRAID_ART_OUTPUT || '/tmp/braid-art.png', c.toBuffer('image/png'));
  console.log('Wrote offline canvas contact sheet (not browser QA).');
}
