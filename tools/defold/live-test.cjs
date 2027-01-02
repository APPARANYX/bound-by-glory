// Offline, single-seed equivalence. Exercise actual grenade geometry, AI
// control, commands, shot accounting, release and fog in the exported code.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');
const { bundle, roleBooks } = require('./live.cjs');
const { createBattle } = require('../../braid/world.js');
// The exported menu owns its force objects. Keep labels out of the serialized battle options.
const { scenarios, labOptions } = require('./export.cjs');
const setup = require('../../braid/battle-setup.js');
const menu = scenarios();
assert.deepEqual([...menu.keys()], Object.keys(setup.scenarios));
for (const [id, force] of menu) {
  const { label, squads, enemySquads, perSquad } = setup.scenarios[id];
  assert.equal(force.label, label);
  assert.deepEqual(JSON.parse(JSON.stringify(force)), { squads, enemySquads, perSquad });
}
menu.get('meeting').squads = -1;
assert.equal(scenarios().get('meeting').squads, setup.scenarios.meeting.squads);
assert.ok(setup.scenarios.meeting.squads > 0);
for (const search of ['', '?general=off', '?general=g4b', '?supportPoints=0', '?radioMan=0']) {
  const { seed, scenario, squads, enemySquads, perSquad, ...defaults } = setup.battleOptions({
    scenario: 'trench',
    seed: 7,
    search
  });
  assert.deepEqual(labOptions(search), defaults);
}
// The live export turns destruction on after applying the shared defaults.
const opts = {
  ...labOptions(),
  scenario: 'trench',
  seed: 7,
  squads: 2,
  enemySquads: 2,
  perSquad: 8,
  destruction: true,
  trueFlight: true
};
const source = createBattle(opts);
// Every baked clip, as the exporter lists them, so the draw lists can be checked against the atlases.
const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlases[book].factions[side].clips))
      sheets.push({ book, file: c.file, clip: c });
}
const script = bundle(opts, { sheets, atlases });
// The factory accepts battle overrides. A default battle is led by the new general (Ivan 2026-12-28).
{
  const generals = (
    'axisLedger evidenceAge ownForceReports defendObserve pullBackObserve terrainIntel routeCover ' +
    'footExposure shiftAccess footEta shiftTies etaSources reportedPower singleAssault courseChoice ' +
    'reactionConfidence jointRendezvous holderRelease mutualSupport selectiveCommitment assemblyIntel ' +
    'boundedProbe openingCommitment measuredProximity recoveryBarrage coordinatedAssault haltedCourse ' +
    'contactAssault resumedAssault nextObjective clearObjective approachBarrage freeMarch tankEffort ' +
    'freeObjective renewedAttack objectiveSight lastOrder'
  ).split(' ');
  for (const key of generals) assert.equal(opts[key], true, key + ' must default on');
  // The game's ?general=g4b names every one of them.
  const game = require('node:fs').readFileSync(require.resolve('./live.script'), 'utf8');
  const radio = vm.runInNewContext(
    script.replace('return startBattle(options);', 'return BraidWorld.createBattle(options).rt.flags.radioMan === true;')
  );
  assert.equal(radio('{}'), true);
  assert.equal(radio('{"radioMan":false}'), false);
  const named = game.match(/local GENERAL_G4B = ([\s\S]*?)\nlocal /)[1].match(/[a-z]\w+/gi);
  assert.deepEqual(named, generals);
  const enabled = Object.fromEntries(generals.map(key => [key, true]));
  const step = vm.runInNewContext(script)(JSON.stringify(enabled));
  const frame = JSON.parse(step(JSON.stringify({ pl: { now: 0 }, views: 0 })));
  assert.equal(frame.time, source.dt);
  assert.equal(frame.men.length, source.bodyList().length);
}
// The trench replay exposed a man moving and falling within one tick.
// Force that transition in the test factory so it stays covered as the replay changes.
{
  const staged = script.replace('execute(dt);', `execute(dt);
    if (time === dt) {
      const u = bodyList()[0];
      u.x = u.previous.x + 0.125;
      u.z = u.previous.z - 0.125;
      kill(u, { side: 1 - u.side });
    }`);
  const step = vm.runInNewContext(staged)('{}');
  const start = JSON.parse(step('{"peek":true,"views":6}')).views[6].m.find(row => row[0] === 1);
  const positions = () => JSON.parse(step('{"views":6,"packet":2}')).views.map(v => {
    const row = v.m.find(r => r[0] === 1);
    assert.equal(row[1], 0);
    return row.slice(2, 4);
  });
  const fall = positions();
  for (const [k, xy] of fall.entries())
    assert.deepEqual(xy, [start[2] + 0.125 * (k / 6), start[3] - 0.125 * (k / 6)]);
  for (const xy of positions()) assert.deepEqual(xy, fall[6], 'do not replay the final step');
}
// A surrounding page may still run an unrelated renderer. A throwing VM global
// getter can be swallowed by typeof, so count all reads and compare real frames.
let rendererReads = 0;
const host = {
  get __cv() {
    rendererReads++;
    return undefined;
  },
  get BraidGL() {
    rendererReads++;
    return { ON: false };
  }
};
require('./host-split-test.cjs')(script, bundle(opts, { sheets, atlases }, undefined, { native: true }));
require('./rain-rings-test.cjs')(script);
const embedded = vm.runInNewContext(script, host)('{}');
assert.equal(rendererReads, 0, 'Defold touched the host renderer during startup');
const clean = vm.runInNewContext(script)('{}');
for (const input of ['{"peek":true}', '{"pl":{"now":0},"views":0}']) {
  assert.equal(embedded(input), clean(input), 'host globals changed the exported frame');
}
assert.equal(rendererReads, 0, 'Defold touched the host renderer during playback');
const tick = vm.runInNewContext(script)('{}');
const men = source.bodyList();
// The source side runs the same player controls (player.js, BraidRunGesture) on the source battle.
const ctx = { BraidRunGesture: require('../../braid/run-gesture.js'), Math };
vm.runInNewContext(require('node:fs').readFileSync(require.resolve('./player.js'), 'utf8'), ctx);
const sourcePlayer = ctx.createPlayer(source);
// Played: take the first man, turn toward the enemy, ready a grenade and throw it, fire, crouch, walk, exit.
function controlsAt(i) {
  const pl = { now: i * 100 };
  if (i === 0) Object.assign(pl, { next: true, id: men[0].id });
  if (i === 2) pl.grenade = true;
  if (i >= 1 && i <= 4) pl.turn = 0.12;
  if (i === 4) pl.firing = true;
  if (i >= 8 && i <= 14) pl.firing = true;
  if (i === 20) pl.crouch = true;
  if (i >= 22 && i <= 40) pl.mz = 1;
  if (i === 65) pl.exit = true;
  return pl;
}
const controls = [],
  snapshots = [];
let thrown = false;
const drawn = new Set();
let fogTriangles = 0;
for (let i = 0; i < 120; i++) {
  const input = { pl: controlsAt(i), views: i % 10 ? 0 : 2, fog: i % 10 ? 0 : 120 };
  controls.push(input);
  sourcePlayer.step(JSON.parse(JSON.stringify(input.pl)), source.dt);
  source.step();
  const f = JSON.parse(tick(JSON.stringify(input)));
  snapshots.push(f);
  assert.equal(f.time, source.time);
  assert.equal(f.shots, source.stats.shots);
  assert.equal(f.revision, source.terrain.damage.revision);
  if (f.thrown) thrown = true;
  if (i === 0) assert.equal(f.player, 1);
  if (i === 70) assert.equal(f.player, 0);
  // The draw lists: every man drawn has a baked sheet and a frame inside it (atlas.js picks both).
  if (input.views) {
    assert.equal(f.views.length, 3);
    for (const [k, v] of f.views.entries()) {
      if (i < 65) assert.ok(v.c && v.c.length === 4, 'camera on the played man');
      // The fog shade at the middle and last moments while he is played: fans of finite metres.
      if (i < 65 && k > 0) {
        assert.ok(v.f && v.f.p.length % 6 === 0 && v.f.t.length % 9 === 0, 'fog shade tick ' + i);
        assert.ok([...v.f.p, ...v.f.t].every(Number.isFinite));
        fogTriangles += v.f.p.length / 6 + v.f.t.length / 9;
      } else assert.equal(v.f, null);
      for (const e of v.m) {
        const sh = sheets[e[4] - 1];
        assert.ok(sh, 'no sheet for man ' + e[0] + ' tick ' + i);
        assert.ok(Number.isInteger(e[5]) && e[5] >= 0 && e[5] < sh.clip.frames, 'frame out of range');
        assert.equal(sh.book, roleBooks[men[e[0] - 1].role]);
        assert.ok(sh.file.startsWith(['us', 'ge'][men[e[0] - 1].side] + '/'));
        drawn.add(sh.file.split('/')[1].replace('.webp', ''));
      }
    }
    delete f.views;
  }
  for (const [j, m] of f.men.entries()) {
    const u = men[j];
    if (!m) {
      // Hidden only while played: an enemy he does not see, or a friend beyond 45 m he does not see.
      const me = men[f.player - 1];
      assert.ok(
        f.player && (u.side !== me.side || Math.hypot(u.x - me.x, u.z - me.z) >= 45),
        'hidden ' + u.id
      );
      continue;
    }
    assert.deepEqual([m[0], m[1], m[2], m[3], m[9], m[10]], [u.x, u.z, u.heading, u.stance, u.hp, u.ammo]);
  }
}
assert.ok(thrown, 'the played man threw his grenade');
assert.ok(
  snapshots.slice(1, 60).some(f => f.men.some(m => m === false)),
  'fog hid an enemy'
);
assert.ok(source.stats.grenadesThrown > 0, 'a grenade thrown');
assert.ok(source.stats.shots > 0 && source.stats.explosions > 0);
assert.ok(drawn.size >= 4 && drawn.has('aim'), 'clips drawn: ' + [...drawn]);
assert.ok(fogTriangles > 0, 'the fog shade has shapes');
console.log('Fog shade:', fogTriangles, 'triangles over the played ticks');
console.log('Draw lists: every man on a baked sheet, clips', [...drawn].sort().join(' '));
console.log(
  'Source vs exported JS: 120 matching ticks,',
  source.stats.shots,
  'AI shots,',
  source.stats.explosions,
  'explosions, revision',
  source.terrain.damage.revision
);
// Same tick only: decode the compact form just as live.script does, then compare every field.
{
  const full = vm.runInNewContext(script)('{}');
  const compact = vm.runInNewContext(script)('{}');
  let reused = 0;
  let moving = 0;
  let saved = 0;
  for (let i = 0; i < 24; i++) {
    const pl = { now: i * 100, mx: i >= 6 && i < 20 ? 1 : 0, mz: 0, exit: i === 22 };
    if (i === 0) Object.assign(pl, controlsAt(0));
    const req = { pl, views: [2, 4, 6][i % 3], fog: 120 };
    const a = full(JSON.stringify(req));
    const b = compact(JSON.stringify({ ...req, fogReuse: true }));
    const frame = JSON.parse(b);
    const mid = frame.views[req.views / 2];
    const last = frame.views[req.views];
    if (last.f === 'mid') {
      assert.ok(mid.f && mid.c[0] === last.c[0] && mid.c[1] === last.c[1]);
      last.f = mid.f;
      reused++;
      saved += a.length - b.length;
    } else if (last.f) moving++;
    assert.deepEqual(frame, JSON.parse(a));
  }
  assert.ok(reused && moving && saved > 0);
  // At every moment (fogEach): 1 for one like the moment before, or with fogReuse false every one in full.
  const each = vm.runInNewContext(script)('{}');
  const plain = vm.runInNewContext(script)('{}');
  let kept = 0;
  let before = null;
  for (let i = 0; i < 24; i++) {
    const pl = { now: i * 100, mx: i >= 6 && i < 20 ? 1 : 0, mz: 0, exit: i === 22 };
    if (i === 0) Object.assign(pl, controlsAt(0));
    const req = { pl, views: 6, fog: 120, fogEach: true };
    const frame = JSON.parse(each(JSON.stringify({ ...req, fogReuse: true })));
    const all = JSON.parse(plain(JSON.stringify({ ...req, fogReuse: false })));
    for (const v of frame.views) {
      if (v.f === 1) {
        v.f = before;
        kept++;
      }
      before = v.f;
    }
    assert.deepEqual(frame, all);
  }
  assert.ok(kept);
  console.log('Fog reuse:', reused, 'pairs;', moving, 'distinct;', saved, 'characters saved');
}

if (process.env.QJS) {
  const stdin =
    'const tick=(' +
    script +
    ')("{}"); for(const input of ' +
    JSON.stringify(controls) +
    ') print(tick(JSON.stringify(input)))';
  const fs = require('node:fs'),
    path = require('node:path');
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'braid-js-'));
  let run;
  try {
    const file = path.join(tmp, 'trace.js');
    fs.writeFileSync(file, stdin);
    run = spawnSync(process.env.QJS, [file], { encoding: 'utf8', maxBuffer: 4e6 });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  if (run.error) throw run.error;
  assert.equal(run.status, 0, run.stderr);
  const actual = run.stdout
    .trim()
    .split('\n')
    .map(x => JSON.parse(x));
  assert.equal(actual.length, 120);
  let error = 0;
  for (const [i, f] of actual.entries()) {
    const ref = snapshots[i];
    for (const key of ['time', 'player', 'shots', 'explosions', 'revision', 'thrown'])
      assert.equal(f[key], ref[key], key + ' tick ' + i);
    for (const [j, m] of f.men.entries()) {
      const expected = ref.men[j];
      assert.equal(!!m, !!expected);
      if (!m) continue;
      for (const k of [0, 1, 2, 9, 10]) error = Math.max(error, Math.abs(m[k] - expected[k]));
      assert.equal(m[3], expected[3]);
    }
  }
  assert.ok(error < 1e-6, 'max error ' + error);
  console.log('QuickJS vs exported JS: 120 ticks, max error', error);
}
