'use strict';
// blendkorper (Ivan 2026-12-31): "The 2h if walked into should blind for at least 45 seconds, instant fog of war for the
// game, tanks should stop completely and commander goes under the hatch, soldiers fall and stop firing".
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const { battleOptions } = require('./battle-setup.js');
const { ROLE } = require('./tactics/core/tactics.js');

const setup = search => battleOptions({ scenario: 'meeting', seed: 4, search }).blendkorper;
assert.equal(setup(''), true);
for (const v of ['0', 'false', 'off']) assert.equal(setup('?blendkorper=' + v), false);

const battle = (more = {}) =>
  createBattle({ scenario: 'meeting', seed: 4, squads: 5, blendkorper: true, ...more });
const men = (b, side) => Object.values(b.bodies).filter(m => m.side === side);

// Who carries it: the German sergeant and scout, one each.
{
  const b = battle(),
    has = m => b.rt.f.bottles[m.idx];
  for (const m of men(b, 0)) assert.equal(has(m), 0);
  for (const m of men(b, 1)) assert.equal(has(m), [ROLE.sergeant, ROLE.scout].includes(m.role) ? 1 : 0, m.id);
  const off = battle({ blendkorper: false });
  assert.ok(men(off, 1).every(m => !off.rt.f.bottles[m.idx]));
}

// Everybody stands where he is put, and a German sergeant throws it 20 m.
function range(more) {
  const b = battle(more),
    { rt } = b,
    think = rt.think;
  rt.think = () => {};
  while (b.time < 1) b.step();
  const thrower = men(b, 1).find(m => m.role === ROLE.sergeant),
    at = { x: thrower.x, z: thrower.z + 20 };
  const put = (m, x, z) => {
    m.x = rt.f.x[m.idx] = x;
    m.z = rt.f.z[m.idx] = z;
  };
  for (const m of Object.values(b.bodies)) if (m !== thrower) put(m, m.x, m.z + (m.side ? -60 : 60));
  const toss = () => {
    rt.f.throwAt[thrower.idx] = 0;
    rt.bottleIntents[thrower.idx] = at;
    const from = b.time;
    while (!b.smokes.length && b.time < from + 5) b.step();
    return b.smokes[0];
  };
  return { b, rt, think, thrower, put, toss, at };
}
const near = (x, a, b, what) => assert.ok(x >= a && x <= b, `${what}: ${x}, not ${a} to ${b}`);

{
  const { b, rt, thrower, put, toss, at } = range(),
    [hit, late, kin] = [men(b, 0)[0], men(b, 0)[1], men(b, 1).find(m => m !== thrower && m.role === 0)];
  put(hit, at.x, at.z);
  const cloud = toss(),
    broke = b.time;
  assert.ok(cloud, 'it broke');
  assert.equal(rt.f.bottles[thrower.idx], 0);
  for (let k = 0; k < 5; k++) b.step();
  // At once: down, seeing nobody, firing nothing, staying where he fell.
  near(b.blindLeft(hit), 44, 45, 'blind, s');
  assert.equal(hit.stance, 'prone');
  const fell = { x: hit.x, z: hit.z };
  rt.move(hit.idx, at.x + 40, at.z, 'dash');
  rt.i.fire[hit.idx] = 1;
  for (let k = 0; k < 20; k++) b.step();
  assert.equal(rt.intent(hit.idx).fire, 0);
  near(Math.hypot(hit.x - fell.x, hit.z - fell.z), 0, 1.3, 'he crawls nowhere');
  assert.equal(hit.visible.size, 0);
  // His own side does not walk into it. An enemy does, and gets his own 45 s.
  put(kin, cloud.x - 9, cloud.z);
  rt.move(kin.idx, cloud.x + 9, cloud.z, 'walk');
  put(late, cloud.x, cloud.z + 9);
  rt.move(late.idx, cloud.x, cloud.z - 9, 'walk');
  while (b.time < broke + 10) b.step();
  assert.equal(b.blindLeft(kin), 0);
  near(b.blindLeft(late), 36, 45, 'walked in later');
  while (b.smokes.length) b.step();
  near(b.time - broke, 14.9, 20.2, 'the cloud hangs, s');
  while (b.blindLeft(hit)) b.step();
  near(b.time - broke, 45, 45.5, 'he sees again');
  assert.equal(rt.intent(hit.idx).fire, 1, 'and does as he is told again');
}

// The man you play lies there too, whatever you press.
{
  const { b, rt, put, toss, at } = range(),
    me = men(b, 0)[0];
  put(me, at.x, at.z);
  rt.possess(me.idx);
  toss();
  for (let k = 0; k < 5; k++) b.step();
  rt.playerInput({ move: { x: at.x + 40, z: at.z, mode: 'dash' }, aim: 1, stance: 0, fire: 3 });
  b.step();
  const it = rt.intent(me.idx);
  assert.deepEqual([it.move, it.stance, it.fire, it.aim], [false, 'prone', 0, null]);
  assert.equal(me.stance, 'prone');
}

// After his 45 s a man of the AI's decides again, and his squad hears nothing from him before that.
{
  const { b, rt, think, put, toss, at } = range(),
    hit = men(b, 0)[0];
  put(hit, at.x, at.z);
  toss();
  for (let k = 0; k < 5; k++) b.step();
  assert.equal(rt.actionName[hit.idx], 'blinded');
  rt.think = think;
  for (const m of Object.values(b.bodies)) {
    rt.f.thinkAt[m.idx] = Infinity; // (the stubbed think never took its turn off the clock)
    rt.schedule(m.idx, b.time + 0.1);
  }
  let said = 0;
  const send = rt.send;
  rt.send = function (i) {
    if (i === hit.idx) said++;
    return send.apply(this, arguments);
  };
  while (hit.alive && !hit.downed && b.blindLeft(hit)) {
    b.step();
    if (b.blindLeft(hit)) assert.equal(rt.actionName[hit.idx], 'blinded');
  }
  assert.equal(said, 0);
  for (let k = 0; k < 20; k++) b.step();
  if (hit.alive && !hit.downed) assert.notEqual(rt.actionName[hit.idx], 'blinded');
}

// A tank: it stops dead, the commander goes under the hatch, and no gun fires until the 45 s are over.
{
  const { b, thrower } = range({ armor: 1 }),
    tank = b.armor.tanks.find(k => k.side === 0),
    until = b.time + 45;
  tank.v = 3;
  tank.crew.exposed = true;
  b.armor.blind(tank.x + 5, tank.z, 6, until, {});
  assert.equal(tank.blindUntil, until);
  assert.ok(thrower.alive);
  for (let k = 0; k < 15; k++) b.step();
  const stood = [tank.x, tank.z, tank.heading, tank.turret],
    shells = JSON.stringify(tank.rounds);
  assert.equal(tank.v, 0);
  while (b.time < until - 0.2) {
    b.step();
    assert.equal(tank.crew.exposed, false);
    assert.equal(tank.crew.firing, false);
  }
  assert.deepEqual([tank.x, tank.z, tank.heading, tank.turret], stood);
  assert.equal(JSON.stringify(tank.rounds), shells);
  for (let k = 0; k < 100 && !tank.crew.exposed; k++) b.step();
  assert.equal(tank.crew.exposed, true, 'he looks out again');
}
console.log('blendkorper: ok');
