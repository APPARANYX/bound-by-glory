const assert = require('node:assert/strict');
const { createCanvas } = require('@napi-rs/canvas');
const traces = require('./field-traces.js');
const sheet = createCanvas(640, 480);
const g = sheet.getContext('2d');
const view = { x0: 0, z1: 12, ppm: 40, w: 640, h: 480 };
const xy = (x, z) => [40 * x, (12 - z) * 40];
const a = { x: 3, z: 3, alive: true, id: 'a' };
const b = { x: 10, z: 3, alive: true, id: 'b' };
let material = 'land';
const battle = {
  time: 0, order: ['a', 'b'], bodies: { a, b },
  terrain: { buildingAtPoint: () => null, onRoad: () => false, watercourse: { surface: () => material } }
};
function frame(history, t) {
  g.clearRect(0, 0, 640, 480);
  history.paint(g, xy, view, t);
  return Buffer.from(sheet.data());
}
const marks = traces({ season: 'winter' }, false);
const clear = frame(marks, 0);
function advance(viewer, left, right, steps = 10) {
  for (let i = 0; i < steps; i++) {
    battle.time += 0.1;
    a.z += left;
    b.z += right;
    marks.sample(battle, viewer);
  }
}
marks.sample(battle, a);
advance(a, 0, 0.3);
assert.ok(frame(marks, battle.time).equals(clear), 'hidden movement never stamped');
advance(a, 0.33, 0);
const snow = frame(marks, battle.time);
assert.ok(!snow.equals(clear));
marks.sample(battle, a);
assert.ok(frame(marks, battle.time).equals(snow));
assert.ok(frame(marks, battle.time + 36).equals(clear));
marks.sample(battle, null);
assert.ok(frame(marks, battle.time).equals(clear));
advance(null, 0, 0.2);
assert.ok(!frame(marks, battle.time).equals(clear));
marks.sample(battle, b);
assert.ok(frame(marks, battle.time).equals(clear), 'no map history in player view');
b.x = 4;
advance(b, 0, 0, 1);
assert.ok(frame(marks, battle.time).equals(clear), 'teleport');
material = 'deck';
advance(b, 0, -0.25);
assert.ok(frame(marks, battle.time).equals(clear));
material = 'ford';
advance(b, 0, -0.25);
const water = frame(marks, battle.time);
assert.ok(!water.equals(clear) && !frame(marks, battle.time + 0.5).equals(water));
assert.ok(frame(marks, battle.time + 2).equals(clear));
battle.time = 0;
marks.sample(battle, b);
assert.ok(frame(marks, 0).equals(clear));
console.log('Hidden movement, player/map switches, pause, fading, teleport, bridge, ripples and rewind passed');

// Startle is local to the same viewer and clock as footprints.
function flight(still) {
  const local = traces({season:'summer'}, still);
  const player = {id:'self', alive:true, x:5, z:5};
  const other = {id:'other', alive:true, x:6, z:6};
  const world = {time:0, order:['self','other'], bodies:{self:player,other},
    terrain:{...battle.terrain,features:[{type:'hedge', x:5,z:6,h:6,r:2}]}};
  function snapshot(t) {
    g.clearRect(0,0,640,480);
    local.birds(g,xy,view,t);
    return Buffer.from(sheet.data());
  }
  local.sample(world,player);
  world.time = 0.2;
  other.z += 0.7;
  local.sample(world,player);
  assert.ok(snapshot(0.31).equals(clear));
  player.z += 0.6;
  world.time = 0.4;
  local.sample(world,player);
  const takeoff = snapshot(0.6);
  assert.equal(takeoff.equals(clear),still);
  assert.ok(takeoff.equals(snapshot(0.6)));
  assert.ok(snapshot(5).equals(clear));
  local.sample(world,other);
  assert.ok(snapshot(0.6).equals(clear));
}
flight(true);
flight(false);
console.log('Bird reactions, hidden movement, pause, expiry, reduced motion and observer change passed');
