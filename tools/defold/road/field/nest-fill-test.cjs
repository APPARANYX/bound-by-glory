// An authored map with an isolated objective. No player orders, movement or task injection.
'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const globals = {};
const source = require('./shared.cjs')().concat(
  fs.readFileSync(require.resolve('./studio/engine.js'), 'utf8')
);
vm.compileFunction(source.join('\n;\n'), ['module', 'globalThis', 'window'])(undefined, globals, globals);
const E = globals.MissionEngine;
const map = {
  format: 'braid-mission',
  version: 1,
  size: 500,
  seed: 7,
  duration: 300,
  victory: 'us',
  perSquad: 8,
  objects: [
    { type: 'us', x: 65, z: 60 },
    { type: 'ge', x: 435, z: 462 },
    { type: 'objective', x: 410, z: 415, initial: 'ge' },
    { type: 'nest', x: 82, z: 185, angle: 0, side: 0, autoFill: true }
  ]
};
const b = E.start(map);
const [post] = b.nests.guns;
const target = globals.BraidNests.at(post, post.a, globals.BraidNests.PLACE.gunner);
const gap = m => Math.hypot(target.x - m.x, target.z - m.z);
const nearest = () =>
  b
    .fightingList(0)
    .filter(m => m.role !== 4 && m.hp >= 60 && m.idx !== b.rt.player)
    .sort((a, d) => gap(a) - gap(d))[0];
const first = nearest();
assert(gap(first) > 100);
b.step();
assert.equal(post.relief, first.id, 'nearest available soldier even beyond the local search');
assert(!first.gun && !post.men.gunner);
assert.equal(b.nests.assignment(first.id).x, target.x);
while (!post.men.gunner && b.time < 115 && !b.ended) b.step();
assert.equal(post.men.gunner, first.id, 'walks to the actual seat');
assert(!post.relief);
assert.equal(b.nests.assignment(first.id).z, target.z);
console.log('Auto-fill arrival', b.time, first.id);
const lose = m => {
  Object.assign(m, { hp: 0.025, bleedMajor: 0.2 });
  b.step();
  b.step();
  assert.equal(m.alive, false);
  b.step();
};
lose(first);
const next = b.bodies[post.relief];
assert(next && next !== first && next.side === 0 && !next.gun);
assert.equal(post.men.gunner, null);
const initial = gap(next);
for (let i = 0; i < 30; i++) b.step();
assert.equal(post.relief, next.id);
assert(gap(next) < initial);
lose(next);
const replacement = b.bodies[post.relief];
assert(replacement && replacement !== next);
const until = b.time + 150;
while (!post.men.gunner && b.time < until && !b.ended) b.step();
assert.equal(post.men.gunner, replacement.id, 'replace a casualty en route');
console.log('Replacement arrived', b.time, replacement.id);

// Duplicate vacancies, eligibility changes and the original off behavior.
const second = { ...map.objects[3], x: 116 };
const pair = E.start({ ...map, objects: [...map.objects, second] });
const [left, right] = pair.nests.guns;
const team = pair
  .fightingList(0)
  .filter(m => m.role !== 4)
  .sort((a, d) => gap(a) - gap(d));
assert(pair.rt.possess(team[0].idx));
team[1].aboard = 'transport';
team[2].downed = true;
team[3].hp = 50;
pair.nests.step();
assert.equal(left.relief, team[4].id);
assert(right.relief && right.relief !== left.relief);
assert.equal(pair.bodies[right.relief].side, 0);
assert.notEqual(pair.bodies[right.relief].role, 4);
const walker = team[4];
const task = { x: 410, z: 415 };
const request = () => pair.nests.gunFor(walker, task, null);
assert.equal(request().role, 'gunner');
assert.equal(request().x, target.x);
assert.equal(request().z, target.z);
assert.equal(pair.nests.gunFor(walker, task, { x: walker.x, z: walker.z + 4, d: 4 }), null);
assert.equal(pair.nests.gunFor(walker, task, { x: left.x, z: left.z, d: gap(walker) }), null);
pair.nests.step();
assert.equal(request().id, left.id, 'same assignment resumes after contact');
pair.nests.blast(left.x, left.z, 1);
pair.nests.step();
assert(!left.relief && !request());
for (const m of pair.fightingList(0)) m.aboard = 'transport';
pair.nests.step();
assert(!right.relief, 'empty until a candidate becomes available');
walker.aboard = null;
pair.nests.step();
assert.equal(right.relief, walker.id);
walker.sectorBounds = { allowed: () => false };
pair.nests.step();
assert(!right.relief, 'do not reserve an unreachable seat outside the assigned sector');
const opts = E.battleOptions(map);
const off = globals.BraidWorld.createBattle({ ...opts, nestAutoFill: false });
off.step();
assert(!off.nests.guns[0].relief);
assert.equal(off.nests.gunFor(off.bodies[first.id], task, null), null);
assert.throws(() => E.sanitize({ ...map, objects: [{ ...second, autoFill: 'false' }] }), /auto-fill/);
assert.throws(() => E.sanitize({ ...map, objects: [{ ...second, side: 0.5 }] }), /side/);
console.log('Unique reservations, interruptions, losses, eligibility and rollback passed.');
