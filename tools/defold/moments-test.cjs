// Determinism and the seven render moments, as a guard for performance work (opt-in: npm run test:perf-guards).
//
// The bundle (live.cjs, the same JS the game runs in QuickJS or a Web Worker) prepares, with each tick, the
// draw lists of seven render moments (views = 6: moments 0..6 at k/6 of the tick, one a frame at 60 Hz).
// An optimization of the transfer, the effects or the views must change none of what they say. This checks,
// on every scenario named by SCENARIOS (default: meeting, metropolitan), over TICKS ticks (default 60):
//
//  1. Determinism: two bundles given the same inputs answer byte for byte the same text, every tick.
//  2. Observer only: what the game asks for to draw (views 0, 2 or 6, the effects' view, ?perf=1's timings,
//     the fog options) never changes the battle: time, shots, explosions, destruction revision, every man's
//     row, objectives, squads, line and the rest of the frame are the same text with or without it.
//  3. Seven moments: views = 6 gives seven draw lists. The last is the tick's own end state, the first the
//     end of the tick before, the ones between steps from one to the other. Fewer views (?views=2, 4) are a
//     measurement lever, not a saving: their moments equal the same moments of the seven.
//     Every request carries packet: 2, as the game's (live.script), and the packet 2 frame is checked against
//     packet 1: the same draw lists, effects and counters, and each man's x, z and state.
//  4. Played, the fog shade is at the middle and last moments, and at every moment with fogEach.
//
// MOMENT_DIGEST=path writes a digest of each scenario's frames (sha-256 of the draw lists, of the rest of
// the frame, of the effects) so two heads can be compared (see tick-bench.cjs for the same run timed).
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const vm = require('node:vm');
const { bundle, roleBooks } = require('./live.cjs');

// name or name@tick: the battle is played to that tick with nothing asked for, then checked, so the window can
// be one with fire, explosions and destruction (trench@250), not only men walking in.
const SCENARIOS = (process.env.SCENARIOS || 'meeting,metropolitan,trench@250').split(',');
const TICKS = Number(process.env.TICKS || 60);
const SEED = Number(process.env.SEED || 7);

// The Lab's options plus the game's (as live-test.cjs builds the battle), at the Lab's scenario sizes.
function options(scenario) {
  return {
    ...require('./export.cjs').labOptions(),
    // The shipping general, pinned: this guards rendering moments in a known battle with fire in its
    // window. The new general's default is asserted in live-test.cjs; his timing moves the window.
    ...Object.fromEntries(
    'axisLedger evidenceAge ownForceReports defendObserve pullBackObserve terrainIntel routeCover footExposure shiftAccess footEta shiftTies etaSources reportedPower singleAssault courseChoice reactionConfidence jointRendezvous holderRelease mutualSupport selectiveCommitment assemblyIntel boundedProbe openingCommitment measuredProximity recoveryBarrage coordinatedAssault haltedCourse contactAssault resumedAssault nextObjective clearObjective approachBarrage freeMarch tankEffort'.split(' ').map(k => [k, false])
  ),
    scenario,
    seed: SEED,
    squads: 3,
    enemySquads: 3,
    perSquad: 8,
    destruction: true,
    trueFlight: true
  };
}
const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlases[book].factions[side].clips))
      sheets.push({ book, file: c.file, clip: c });
}
// The effects' view as live.script's fx_view builds it for the map at the first zoom, in a 1280 x 800 window.
const FX_VIEW = {
  cx: 100,
  cz: 100,
  s: 4,
  rot: 0,
  ax: 640,
  ay: 400,
  x0: 0,
  y0: 0,
  x1: 1280,
  y1: 800,
  reach: 200,
  pack: true,
  keepTraces: 2,
  keepCrowns: true,
  keepWoods: 2,
  keepSame: true,
  turnBeam: true,
  grenadeArt: true,
  gore: true,
  airGpu: true, // live.script fx_view: the chimneys' smoke is drawn by the game from the battle time (#1104)
  dustGpu: true // and the desert's dust (fx/dust.vp)
};
const sha = text => crypto.createHash('sha256').update(text).digest('hex').slice(0, 16);

// Every tick's answer (text) of one fresh bundle; request(i) is the tick's input beyond the controls.
function play(script, request, ticks = TICKS, skip = 0) {
  const tick = vm.runInNewContext(script)('{}');
  for (let i = 0; i < skip; i++) tick(JSON.stringify({ pl: { now: i * 100 }, views: 0 }));
  const out = [];
  for (let i = 0; i < ticks; i++)
    out.push(tick(JSON.stringify({ pl: { now: (skip + i) * 100 }, packet: 2, ...request(i) })));
  return out;
}
// The same frames without what only drawing asks for.
const without = (texts, ...keys) =>
  texts.map(t => {
    const f = JSON.parse(t);
    for (const k of keys) delete f[k];
    return JSON.stringify(f);
  });
function sameAll(a, b, what) {
  assert.equal(a.length, b.length);
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) assert.fail(what + ': first difference at tick ' + i);
}
const digest = {};

for (const spec of SCENARIOS) {
  const [scenario, at] = spec.split('@');
  const skip = Number(at || 0);
  const script = bundle(options(scenario), { sheets, atlases });
  const go = request => play(script, request, TICKS, skip);
  const full = { views: 6, fog: 0, fogReuse: true, fogEach: true, fogGpu: true, view: FX_VIEW }; // as live.script asks
  const base = go(() => full);
  const frames = base.map(t => JSON.parse(t));

  // 1. Determinism.
  sameAll(
    base,
    go(() => full),
    scenario + ' repeat'
  );

  // 2. Observer only.
  const battle = texts => without(texts, 'views', 'fx', 'ms', 'sec');
  sameAll(battle(base), battle(go(() => ({ views: 0, fog: 0 }))), scenario + ' views 0, no effects');
  sameAll(battle(base), battle(go(() => ({ views: 2, fog: 0, view: FX_VIEW }))), scenario + ' views 2');
  sameAll(battle(base), battle(go(() => ({ views: 4, fog: 0, view: FX_VIEW }))), scenario + ' views 4');
  sameAll(
    without(base, 'ms', 'sec'),
    without(
      go(() => ({ ...full, perf: 1 })),
      'ms',
      'sec'
    ),
    scenario + ' perf on'
  );
  // The packet the game asks for (live.script: request.packet = 2) is the legacy one less its duplicate records:
  // what it keeps must be the same bytes. Draw lists, effects, the battle's counters and the men's x, z and state.
  {
    const v1 = go(() => ({ ...full, packet: 1 }));
    const same = texts => without(texts, 'ms', 'sec', 'men', 'effects', 'objectives', 'hud');
    sameAll(same(base), same(v1), scenario + ' packet 2 against packet 1');
    for (const [i, t] of base.entries()) {
      const a = JSON.parse(t).men,
        b = JSON.parse(v1[i]).men;
      assert.equal(a.length, b.length);
      for (const [j, row] of a.entries()) {
        if (!row) assert.equal(b[j], false, scenario + ' hidden man ' + j);
        else assert.deepEqual(row, [b[j][0], b[j][1], b[j][6]], scenario + ' man ' + j + ' tick ' + i);
      }
    }
  }
  // The smoke on the graphics card (view.airGpu, as the game asks) changes what is drawn the effects' way, never the
  // battle or the men's draw lists: the same text with it off, bar the effects (smoke leaves 'x', the rest is 'j').
  sameAll(
    battle(base),
    battle(go(() => ({ ...full, view: { ...FX_VIEW, airGpu: undefined } }))),
    scenario + ' airGpu off'
  );
  const turned = go(i => ({
    ...full,
    view: { ...FX_VIEW, rot: i * 0.05, s: 2 + (i % 5), reach: 80 }
  }));
  sameAll(battle(base), battle(turned), scenario + ' effects view moved');
  sameAll(
    battle(base),
    battle(go(() => ({ ...full, fogEach: true, fogReuse: true }))),
    scenario + ' fogEach'
  );

  // A window named with @ is meant to hold fire, a blast and damage to the ground.
  const last = frames[frames.length - 1];
  if (at)
    assert.ok(
      last.shots > 0 && last.explosions > 0,
      spec + ': no combat in the window (' + last.shots + ' shots, ' + last.explosions + ' explosions)'
    );

  // 3. Seven moments.
  let moving = 0; // men-moments that really moved, so the interpolation check cannot pass on a standing crowd
  for (const [i, f] of frames.entries()) {
    assert.equal(f.views.length, 7, scenario + ' tick ' + i + ': seven moments');
    const ids = f.views.map(v => v.m.map(e => e[0]).join());
    assert.ok(
      ids.every(x => x === ids[0]),
      scenario + ' the same men at each moment'
    );
    if (i === 0) continue;
    // The first moment is where the tick before ended, the last where this one does.
    const was = new Map(frames[i - 1].views[6].m.map(e => [e[0], e]));
    const end = new Map(f.views[6].m.map(e => [e[0], e]));
    const first = new Map(f.views[0].m.map(e => [e[0], e]));
    for (const [id, e] of first)
      assert.deepEqual(e.slice(2, 4), was.get(id).slice(2, 4), 'moment 0 is the last end');
    // Each man in f.men is the moment 6 row, and (alive or not) moves from one to the other in a line.
    for (const [j, m] of f.men.entries()) {
      if (!m) continue;
      const e = end.get(j + 1);
      if (!e) continue;
      assert.equal(e[2], m[0], 'moment 6 is the tick end');
      assert.equal(e[3], m[1]);
    }
    for (const [id, e] of end) {
      const a = first.get(id),
        step = [(e[2] - a[2]) / 6, (e[3] - a[3]) / 6];
      for (let k = 1; k < 6; k++) {
        const row = f.views[k].m.find(r => r[0] === id);
        // A man moved by the tick (not teleported by a respawn or a death) is spaced evenly between.
        if (Math.hypot(step[0], step[1]) < 5) {
          if (Math.hypot(step[0], step[1]) > 1e-3) moving++;
          assert.ok(Math.abs(row[2] - (a[2] + step[0] * k)) < 1e-6, 'moment ' + k + ' of man ' + id);
          assert.ok(Math.abs(row[3] - (a[3] + step[1] * k)) < 1e-6, 'moment ' + k + ' of man ' + id);
        }
      }
    }
  }
  assert.ok(moving > TICKS * 5, scenario + ': only ' + moving + ' moving men-moments checked; raise TICKS');
  // Fewer views are the same moments of the seven: 2 -> 0, 3, 6 and 4 -> 0, 1.5 (none), 3, 4.5 (none), 6.
  const two = go(() => ({ views: 2, fog: 0, view: FX_VIEW })).map(t => JSON.parse(t));
  for (const [i, f] of two.entries()) {
    assert.equal(f.views.length, 3);
    for (const [k, from] of [
      [0, 0],
      [1, 3],
      [2, 6]
    ])
      assert.deepEqual(
        f.views[k].m,
        frames[i].views[from].m,
        scenario + ' views=2 moment ' + k + ' tick ' + i
      );
  }

  const m = frames.reduce((n, f) => n + f.views.reduce((c, v) => c + v.m.length, 0), 0);
  const kb = base.reduce((n, t) => n + t.length, 0) / 1024 / base.length;
  digest[spec] = {
    seed: SEED,
    from: skip,
    ticks: TICKS,
    battleSeconds: frames[frames.length - 1].time,
    shots: last.shots,
    explosions: last.explosions,
    kbPerTick: Math.round(kb * 10) / 10,
    frame: sha(base.join('\n')),
    battle: sha(battle(base).join('\n')),
    views: sha(frames.map(f => JSON.stringify(f.views)).join('\n')),
    fx: sha(frames.map(f => JSON.stringify(f.fx || null)).join('\n'))
  };
  console.log(
    'moments:',
    spec,
    '-',
    TICKS,
    'ticks, repeat identical; views 0/2/4, effects view, perf, fogEach change nothing; 7 moments,',
    m,
    'man-draws; digest',
    digest[spec].frame
  );
}

// 4. Played, fog at the middle and last moments, or at every one with fogEach.
{
  const script = bundle(options('meeting'), { sheets, atlases });
  const played = (extra, i) => ({
    pl: { now: i * 100, ...(i === 0 ? { next: true, id: 'us-s0-m1' } : {}) },
    ...extra
  });
  const run = extra => {
    const tick = vm.runInNewContext(script)('{}');
    const out = [];
    for (let i = 0; i < 12; i++)
      out.push(JSON.parse(tick(JSON.stringify({ ...played(extra, i), views: 6, fog: 120, packet: 2 }))));
    return out;
  };
  let mid = 0,
    each = 0;
  for (const f of run({}).slice(1)) {
    const at = f.views.map(v => !!v.f);
    assert.deepEqual(
      at,
      [false, false, false, true, false, false, true],
      'fog at the middle and last moments'
    );
    mid++;
  }
  for (const f of run({ fogEach: true, fogReuse: false }).slice(1)) {
    assert.ok(
      f.views.every(v => v.f && v.f.p),
      'fogEach: a shade at every moment'
    );
    each++;
  }
  console.log(
    'moments: fog shade at moments 3 and 6 (' + mid + ' ticks), at all seven with fogEach (' + each + ')'
  );
}

if (process.env.MOMENT_DIGEST) {
  fs.writeFileSync(process.env.MOMENT_DIGEST, JSON.stringify(digest, null, 2) + '\n');
  console.log('moments: digest written to', process.env.MOMENT_DIGEST);
}
