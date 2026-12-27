// The real player and seven render moments, without the browser or any sprite export.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { bundle, roleBooks } = require('./live.cjs');
const options = {
  ...require('./export.cjs').labOptions(),
  scenario: 'trench',
  seed: 7,
  squads: 2,
  enemySquads: 2,
  perSquad: 8,
  destruction: true,
  trueFlight: true
};
const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const clip of Object.values(atlases[book].factions[side].clips))
      sheets.push({ book, file: clip.file, clip });
}
const script = bundle(options, { sheets, atlases });
function run(smooth, right = false) {
  const tick = vm.runInNewContext(script)(smooth ? '{}' : '{"scenery":{"smoothPoses":0}}');
  const battle = [],
    poses = [];
  for (let i = 0; i < 72; i++) {
    const pl = { now: i * 100 };
    if (!i) Object.assign(pl, { next: true, id: 'us-s0-m1' });
    if (i === 4 || i === 11) pl.crouch = true;
    if (i === 17 || i === 47) pl.prone = true;
    if (i === 27) pl[right ? 'rollRight' : 'rollLeft'] = true;
    if (i > 55 && i < 65) pl.mz = 1;
    if (i === 68) pl.firing = true;
    const { views, ...state } = JSON.parse(tick(JSON.stringify({ pl, packet: 2, views: 6 })));
    // Compare all non-view state plus the position of every man in every moment.
    battle.push(JSON.stringify([state, views.map(v => v.m.map(e => e.slice(0, 4)))]));
    for (const v of views.slice(0, 6)) {
      const e = v.m.find(row => row[0] === state.player);
      poses.push({ clip: sheets[e[4] - 1].file.slice(3, -5), k: e[5], flash: e[12] != null });
    }
  }
  return { battle, poses };
}
const samples = (run, tick, n) => run.poses.slice(6 * tick, 6 * tick + n);
const count = seq => new Set(seq.map(p => p.clip + '/' + p.k)).size;
const now = run(true);
const crouch = samples(now, 4, 18),
  drop = samples(now, 17, 39);
assert.equal(count(crouch), 18, 'crouch at 60 Hz');
assert.equal(count(drop), 39, 'stand to prone at 60 Hz');
assert.ok(crouch.every(p => p.clip === 'stand-to-crouch'));
assert.ok(drop.every((p, i) => p.clip === (i < 20 ? 'stand-to-crouch' : 'crouch-to-prone')));
assert.equal(now.poses[17 * 6 + 39].clip, 'prone-idle');
for (const [runResult, side] of [
  [now, 'left'],
  [run(true, true), 'right']
]) {
  const roll = samples(runResult, 27, 60);
  assert.ok(roll.every(p => p.clip === 'prone-roll-' + side));
  assert.deepEqual(
    [...new Set(roll.map(p => p.k))],
    Array.from({ length: 24 }, (_, i) => i)
  );
  assert.equal(runResult.poses[37 * 6].clip, 'prone-idle');
}
const old = run(false);
assert.ok(samples(now, 24, 18).every(p => p.clip === 'prone-idle'), 'no false pivot after going prone');
assert.deepEqual(new Set(now.poses.map(p => p.clip)), new Set(old.poses.map(p => p.clip)), 'same sheets');
assert.equal(count(samples(old, 4, 18)), 3);
assert.deepEqual(
  samples(old, 4, 18)
    .filter((_, i) => i % 6 === 0)
    .map(p => p.k),
  [0, 7, 15]
);
assert.equal(count(samples(old, 17, 39)), 7);
assert.equal(count(samples(old, 27, 60).filter(p => p.clip === 'prone-roll-left')), 9);
for (const [i, row] of now.battle.entries())
  assert.ok(row === old.battle[i], 'battle state or position changed on tick ' + i);
assert.deepEqual(samples(now, 56, 54), samples(old, 56, 54), 'distance-driven walk');
const fire = samples(now, 68, 18);
assert.ok(count(fire.filter(p => p.clip === 'fire')) >= 12, 'stationary recoil');
assert.deepEqual(
  fire.map(p => p.flash),
  samples(old, 68, 18).map(p => p.flash),
  'flash window'
);
assert.equal(fire.at(-1).clip, 'idle');
console.log('Crouch 3 -> 18, drop 7 -> 39, rolls 24/24. State and travel unchanged across 72 ticks.');

// Exercise the Lab's shared animation selector with ready images. No game timer
// is written by drawing a pose or redrawing it for a second layer.
const fs = require('node:fs');
const weapons = require('../../braid/weapons.js');
const presentation = require('../../braid/presentation.js');
const env = {
  Image: class {
    constructor() {
      this.complete = true;
      this.naturalWidth = 1;
    }
  }
};
vm.runInNewContext(fs.readFileSync(require.resolve('../../braid/atlas.js'), 'utf8'), env);
const atlas = env.BraidAtlas;
for (const book of roleBooks) atlas.adopt(book, atlases[book]);
function sample(body, time, alpha, firedAt = 0) {
  const b = { time, dt: 0.1, rt: { f: { lastFiredAt: [firedAt] } } };
  const ps = presentation.soldier(b, body, alpha);
  const at = presentation.actionTime(b, alpha);
  const frame = atlas.frame(ps, at);
  assert.deepEqual(atlas.frame(ps, at), frame, 'shadow and body match');
  return frame;
}
const unit = { idx: 0, x: 0, z: 0, alive: true, heading: 0, steady: false };
for (const side of [0, 1]) {
  for (const role of [0, 1, 2, 3, 4]) {
    const weapon = weapons.issue(side, role);
    const sidearm = weapon ? null : { w: weapons.sidearm(side) };
    const { model, reloadTime } = weapon || sidearm.w;
    for (const stance of ['stand', 'crouch', 'prone']) {
      const actor = { ...unit, side, role, id: model + stance, stance, weapon, sidearm };
      const cells = new Set();
      for (let i = 0; i < Math.round(60 * reloadTime); i++) {
        const tick = Math.floor(i / 6);
        const body = Object.freeze({ ...actor, reload: reloadTime - tick / 10 });
        const fr = sample(body, 8 + tick / 10, (i % 6) / 6);
        assert.ok(fr.file.endsWith('reload.webp'));
        assert.equal(fr.k, Math.floor((i * 24) / (60 * reloadTime)), model + ' reload at ' + i);
        cells.add(fr.k);
      }
      assert.equal(cells.size, 24);
      assert.ok(!sample(actor, 20, 0).file.includes('reload'), 'reload clears');
      const frames = [];
      for (let i = 0; i < 15; i++)
        frames.push(
          sample({ ...actor, flash: i < 6 ? 0.08 : 0 }, 21 + Math.floor(i / 6) / 10, (i % 6) / 6, 21)
        );
      assert.ok(frames.every(fr => fr.file.endsWith('fire.webp')));
      assert.equal(new Set(frames.map(fr => fr.k)).size, 15);
      assert.equal(sample(actor, 22, 0.5, 22).k, 6, 'first recoil advances');
      assert.equal(sample(actor, 22.1, 0, 22.1).k, 2, 'second shot restarts recoil');
      assert.ok(
        !sample({ ...actor, moving: true, vx: 0, vz: 1 }, 22, 0.5, 22).file.includes('fire'),
        'moving keeps gait'
      );
    }
  }
}
const man = Object.freeze({
  ...unit,
  side: 0,
  role: 0,
  id: 'test',
  stance: 'crouch',
  stanceAt: 8,
  stanceFrom: 'stand'
});
assert.equal(sample(man, 8, -1).k, 0);
assert.deepEqual(sample(man, 8, 1), sample(man, 8, 2), 'clamp late sample');
assert.equal(sample(man, 8.2, 1).file, 'us/crouch-idle.webp', 'exit exactly at duration');
console.log(
  'Both factions, five roles, three stances. Every reload 0–23, recoil 15 samples, draw layers match.'
);

// The Lab polls input between ticks, including during the last interval of a roll.
// Run its own marker logic and endRoll, without a DOM or an input controller stub.
const mobile = fs.readFileSync(require.resolve('../../braid/mobile.js'), 'utf8');
const rollCode = mobile.slice(
  mobile.indexOf('var bt = P.battle.time;'),
  mobile.indexOf('var rolling = !!pl.roll;')
);
const endRoll = mobile.slice(mobile.indexOf('function endRoll(m)'), mobile.indexOf('function endRise(m)'));
const input = vm.runInNewContext('(function(pl,m,P,inp){' + endRoll + rollCode + '})', {
  BraidPresentation: presentation,
  PRONE_ROLL: true,
  ROLL: { left: { dur: 1 } }
});
const player = { stance: 2 },
  prone = { ...unit, side: 0, role: 1, id: 'lab', stance: 'prone' };
function poll(time, press) {
  input(player, prone, { battle: { time, dt: 0.1 } }, { rollLeft: press, rollRight: false });
}
poll(2.7, true);
assert.equal(player.roll.at, 2.7);
assert.equal(sample(prone, 2.7, 0.95).file, 'us/prone-idle.webp', 'no premature roll before travel');
const roll = [];
for (let tick = 0; tick < 10; tick++) {
  const time = (28 + tick) / 10;
  poll(time, false);
  assert.equal(!!player.roll, tick < 9, 'controls release on time');
  for (let i = 0; i < 6; i++) {
    const frame = sample(prone, time, i / 6);
    assert.equal(frame.file, 'us/prone-roll-left.webp');
    roll.push(frame.k);
  }
}
assert.deepEqual(
  [...new Set(roll)],
  Array.from({ length: 24 }, (_, i) => i)
);
poll(3.8, false);
assert.equal(prone.rollAt, undefined);
poll(4, true);
prone.stance = 'stand';
poll(4.1, false);
assert.equal(player.roll, null);
assert.equal(prone.rollAt, undefined);
console.log('Lab roll spans all 24 cells, releases input on time and clears on interruption.');

// Turning follows the interpolated arc while the history is tick-owned.
const pivot = { ...unit, side: 0, role: 0, id: 'pivot', stance: 'prone', previous: { ...unit } };
sample(pivot, 1, 0);
pivot.previous.heading = 0.5;
pivot.heading = 1;
const arc = Array.from({ length: 7 }, (_, i) => sample(pivot, 1.1, i / 6));
assert.ok(new Set(arc.map(p => p.k)).size > 1);
assert.ok(
  arc.every((p, i) => !i || (p.facing > arc[i - 1].facing && p.facing - arc[i - 1].facing <= 0.075001))
);

// At three seconds a long fall is still moving. Check when the Lab first
// requests a tile, without creating a canvas or touching permanent assets.
const lab = fs.readFileSync(require.resolve('../../braid/lab.js'), 'utf8');
let attempts = 0;
const bake = vm.runInNewContext(
  '(' + lab.slice(lab.indexOf('function bakeDead('), lab.indexOf('function drawMarks(')) + ')',
  {
    BAKE_DEAD_AGE: 3,
    BraidAtlas: atlas,
    BraidPresentation: presentation,
    bakeSlot: () => {
      attempts++;
      return false;
    }
  }
);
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
console.log('Prone pivot sampled between ticks. Lab waits for the last fall pose before caching.');
