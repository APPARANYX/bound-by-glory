// Offline, single-seed equivalence. Exercise actual grenade geometry, AI
// control, commands, shot accounting, release and fog in the exported code.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');
const { bundle, roleBooks } = require('./live.cjs');
const { createBattle } = require('../../braid/world.js');
const opts = {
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
const tick = vm.runInNewContext(script);
const men = source.bodyList();
const aim = Math.atan2(19, 14),
  range = Math.hypot(19, 14);
const controls = [],
  snapshots = [];
let breach = false;
const drawn = new Set();
for (let i = 0; i < 120; i++) {
  const input = {
    next: i === 0,
    map: i === 65,
    aim,
    range,
    throw: i === 2,
    stance: 0,
    views: i % 10 ? 0 : 2
  };
  controls.push(input);
  if (input.next) source.rt.possess(men[0].idx);
  if (input.map) source.rt.release();
  if (source.rt.player >= 0)
    source.rt.playerInput({
      aim,
      stance: 0,
      fire: 0,
      throwAt: input.throw
        ? { x: men[0].x + range * Math.sin(aim), z: men[0].z + range * Math.cos(aim) }
        : null
    });
  source.step();
  const f = JSON.parse(tick(JSON.stringify(input)));
  snapshots.push(f);
  assert.equal(f.time, source.time);
  assert.equal(f.shots, source.stats.shots);
  assert.equal(f.revision, source.terrain.damage.revision);
  if (f.scars?.some(m => m[4])) breach = true;
  // The draw lists: every man drawn has a baked sheet and a frame inside it (atlas.js picks both).
  if (input.views) {
    assert.equal(f.views.length, 3);
    for (const list of f.views)
      for (const e of list) {
        const sh = sheets[e[4] - 1];
        assert.ok(sh, 'no sheet for man ' + e[0] + ' tick ' + i);
        assert.ok(Number.isInteger(e[5]) && e[5] >= 0 && e[5] < sh.clip.frames, 'frame out of range');
        assert.equal(sh.book, roleBooks[men[e[0] - 1].role]);
        assert.ok(sh.file.startsWith(['us', 'ge'][men[e[0] - 1].side] + '/'));
        drawn.add(sh.file.split('/')[1].replace('.webp', ''));
      }
    delete f.views;
  }
  if (i === 0) {
    assert.equal(f.fog.bits.length, 576);
    assert.ok(f.men.some(m => m === false));
  }
  for (const [j, m] of f.men.entries()) {
    const u = men[j];
    if (!m) {
      assert.ok(u.side && f.player);
      continue;
    }
    assert.deepEqual([m[0], m[1], m[2], m[3], m[9], m[10]], [u.x, u.z, u.heading, u.stance, u.hp, u.ammo]);
  }
}
assert.ok(source.terrain.damage.revision && breach && source.covers.some(f => f.type === 'breach'));
assert.ok(source.stats.shots > 0 && source.stats.explosions > 0);
assert.ok(drawn.size >= 4 && drawn.has('aim'), 'clips drawn: ' + [...drawn]);
console.log('Draw lists: every man on a baked sheet, clips', [...drawn].sort().join(' '));
console.log(
  'Source vs exported JS: 120 matching ticks,',
  source.stats.shots,
  'AI shots,',
  source.stats.explosions,
  'explosions, revision',
  source.terrain.damage.revision
);
if (process.env.QJS) {
  const stdin =
    'const tick=' +
    script +
    '; for(const input of ' +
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
