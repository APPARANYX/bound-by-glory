const fs = require('fs'),
  assert = require('node:assert/strict');
const { createSight } = require('../world.js');
const { combat, hull, position, casualty, advance, fireAt } = Function(
  'createSight',
  fs.readFileSync(__dirname + '/transport.js', 'utf8') +
    ';return {combat,hull,position,casualty,advance,fireAt}'
)(createSight);
for (let i = 0; i < 360; i++) assert(hull(0, 0, 80 * Math.sin(i), 80 * Math.cos(i), false));
assert.equal(hull(0, 1, 0, 90, true), null);
assert(hull(0, 1, 90, 1, true));
assert(hull(0, 0, 20, 30, true));
assert(hull(0, 0, 0, -90, true));
let s = combat(false);
s.t = 2;
for (let i = 0; i < 200; i++) advance(s, 0.05);
assert.equal(s.hits, 0);
assert(s.blocked > 20);
let m = s.crew[0];
casualty(s, m, position(s, m));
const q = position(s, m);
s.t = 12;
assert.deepEqual(position(s, m), q);
assert.equal(s.focus, 1);
let a = createSight(() => 0.91);
function sample(t, n = 2) {
  return a.shot(n, t, 220, 105, 0, 0);
}
let f = sample(0);
f.observe(true);
assert.equal(sample(0.1).revision, 0);
let b = sample(0.8);
assert.equal(b.revision, 1);
assert(Math.abs(b.vertical) < Math.abs(f.vertical));
assert(Math.abs(b.lateral) < Math.abs(f.lateral));
assert.equal(sample(1, 3).revision, 0);
let j = combat(true);
j.t = 5.9;
fireAt(j, { a: 0, b: 30 }, j.crew[0]);
assert(!j.feedback);
for (let air of [false, true]) {
  let s = combat(air);
  for (let i = 0; i < (air ? 800 : 245); i++) {
    s.t = i * 0.05;
    advance(s, 0.05);
  }
  console.log({ air, hits: s.hits, lost: s.lost, blocked: s.blocked, plane: s.plane });
  assert(s.hits > 0);
}
for (const stance of ['stand', 'crouch', 'prone']) {
  let s = combat(false),
    m = s.crew[0];
  m.stance = stance;
  const g = { a: -0.54, b: 89, sight: createSight(() => 0.5) };
  s.t = 5.8;
  fireAt(s, g, m);
  assert.equal(m.hp, 100);
  s.t = 6.2;
  fireAt(s, g, m);
  assert.equal(m.hp, 46);
  g.a = 97;
  g.b = 1;
  fireAt(s, g, m);
  assert.equal(m.hp, 46);
  g.a = -0.54;
  g.b = 89;
  fireAt(s, g, m);
  assert(m.dead);
  assert.equal(s.focus, 1);
  let p = position(s, m);
  s.t = 14;
  assert.deepEqual(position(s, m), p);
}
const track = createSight(() => 0.85);
track.shot(1, 0, 100, 30, 0, 0).observe(false);
assert.equal(track.shot(1, 1, 100, 30, 0, 0).revision, 0);
track.shot(1, 2, 100, 30, 0, 0).observe(true);
assert.equal(track.shot(1, 3, 100, 30, 0, 0, false).revision, 0);
assert.equal(track.shot(1, 7, 100, 30, 0, 0).revision, 0);
console.log(
  'Closed hull, ramp aperture, stances, casualties, angular limits and delayed corrections passed.'
);
