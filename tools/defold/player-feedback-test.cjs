// What the game is told of the player's feedback (battle.js, fx.js, player-view.js) against the Lab's own code
// and the world: the rounds that shake and mark his view, the elevation dial, the fog shade sent only as it
// changes, the blank screen when he goes down, the medic's range, the squads' symbols and the lighthouse's beam.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const { bundle } = require('./live.cjs');
const exported = require('./export.cjs');
const { createBattle } = require('../../braid/world.js');
const Weapons = require('../../braid/weapons.js');

const options = scenario => ({
  ...exported.labOptions('?general=off'),
  // The shipping general, pinned: this guards the player's feedback in a known battle where he is hit
  // and goes down. The new general's default is asserted in live-test.cjs; his timing moves those ticks.
  ...exported.scenarios().get(scenario),
  scenario,
  seed: 7,
  destruction: true,
  trueFlight: true,
  // Pinned for the same reason: rounds into a beaten zone that can wound (#1406) move when he goes down.
  areaFire: false,
  // Pinned for the same reason: the logic review's second round (12-31) changes when he goes down.
  fleeSilence: false,
  deathSight: false,
  seenFriends: false,
  friendSight: false,
  trackMotion: false,
  squadReports: false,
  // Pinned for the same reason: a squad's radio is its sergeant's, and one message in twenty is lost (radioMan).
  radioMan: false,
  // Pinned for the same reason: point-blank fire and blows with the butt (closeQuarters).
  closeQuarters: false,
  // Pinned for the same reason: the glass smoke grenade, the phosphorus and the fuller smokes (smokeCraft).
  blendkorper: false,
  m15Weapon: false,
  smokeCraft: false
});
const start = (scenario, more) => {
  const tick = vm.runInNewContext(bundle({ ...options(scenario), ...more }))('{}');
  return input => JSON.parse(tick(JSON.stringify(input)));
};

// 1. A man walking at the enemy in the open, beside the same battle stepped by the Lab's own controls.
{
  const world = createBattle(options('open-cover')),
    ctx = { BraidRunGesture: require('../../braid/run-gesture.js'), Math };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'player.js'), 'utf8'), ctx);
  const controls = ctx.createPlayer(world);
  const all = start('open-cover'),
    half = start('open-cover');
  let near = 0,
    hit = 0,
    lost = 0,
    dials = 0,
    same = 0,
    shades = 0,
    hitAt,
    who = -1,
    held = null;
  for (let i = 0; i < 520; i++) {
    const pl = { now: i * 100, mz: 1, reach: i === 5 || i === 30 ? 1 : 0 };
    if (i === 0) Object.assign(pl, { next: true, id: 'us-s0-m1' });
    controls.step(JSON.parse(JSON.stringify(pl)), world.dt);
    world.step();
    const f = all({ pl, views: 6, fog: 95, fogEach: true }),
      g = half({ pl, views: 6, fog: 95 });
    const m = world.rt.player >= 0 ? world.bodies[world.rt.ext[world.rt.player]] : null;
    if (world.rt.player !== who) {
      who = world.rt.player;
      hitAt = m && m.hitAt;
    }
    const on = m && m.alive && !m.downed;

    // Hit since the last tick, or an enemy round within 3 m of him: the Lab's two kicks, and nothing else.
    const struck = !!m && m.hitAt != null && m.hitAt !== hitAt;
    if (m) hitAt = m.hitAt;
    const crack =
      on &&
      world.effects.some(e => {
        if (e.kind !== 'shot' || e.side === m.side) return false;
        const dx = e.tx - e.x,
          dz = e.tz - e.z,
          t = Math.max(0, Math.min(1, ((m.x - e.x) * dx + (m.z - e.z) * dz) / (dx * dx + dz * dz || 1e-9)));
        return Math.hypot(e.x + dx * t - m.x, e.z + dz * t - m.z) <= 3;
      });
    if (on) {
      const kicks = f.feel ? f.feel.k : [];
      assert.deepEqual(kicks, struck ? [[0.9, 0.85]] : crack ? [[0.4, 0.45]] : [], 'kick, tick ' + i);
      if (struck) hit++;
      else if (crack) near++;
      // Each mark points from him back to where a round that struck him came from.
      for (const [dx, dz] of (f.feel && f.feel.m) || []) {
        const from = world.effects.filter(e => e.kind === 'shot' && e.side !== m.side);
        assert.ok(
          from.some(e => {
            const L = Math.hypot(e.x - m.x, e.z - m.z);
            return ((e.x - m.x) * dx + (e.z - m.z) * dz) / L > 0.95;
          }),
          'mark toward a shooter, tick ' + i
        );
      }
    } else assert.equal(f.feel, undefined);

    // Between his going down and the next man the game is told to show nothing.
    assert.equal(f.lost === 1, !on && controls.playing(), 'lost, tick ' + i);
    // The next man is picked at random, so the battles part once he has one.
    if (f.lost && ++lost > 10) break;

    if (f.dial) {
      dials++;
      const model = (m.sidearm && m.sidearm.w.model) || m.weapon.model,
        st = m.stance === 'prone' || m.stance === 'crouch' ? m.stance : 'stand';
      assert.ok(Math.abs(f.dial[0] - (world.rt.playerElev * 180) / Math.PI) < 1e-9);
      assert.ok(Math.abs(f.dial[1] - Weapons.reach(model, st, world.rt.playerElev)) < 0.06);
      assert.equal(f.dial[4], i === 5 || i === 30 ? 1 : 0);
    }

    // The fog shade at every moment, the unchanged ones left out: at the middle and end as it was before.
    for (const [k, v] of f.views.entries()) {
      if (!v.c) {
        assert.equal(v.f, null);
        continue;
      }
      if (v.f === 1) same++;
      else {
        held = v.f;
        shades++;
      }
      assert.ok(held, 'a shade to keep, tick ' + i);
      if (k === 3 || k === 6) assert.deepEqual(held, g.views[k].f, 'fog shade, tick ' + i + ' moment ' + k);
    }
  }
  assert.ok(near > 5 && hit > 0 && lost > 10 && dials > 20 && same > 0 && shades > 0);
  console.log('Player feedback:', { near, hit, lost, dials, shades, same });
}

// 2. The medic's range edge: the world's own measure, while he is the man played.
{
  const f = start('meeting');
  const o = createBattle(options('meeting'));
  const medic = o.bodyList().find(m => m.protectedMedic && m.side === 0);
  let seen = 0,
    out = 0;
  for (let i = 0; i < 260; i++) {
    const r = f({ pl: { now: i * 100, next: i === 0, id: medic.id, mz: i ? 1 : 0, turn: i === 1 ? 3 : 0 } });
    if (r.pv && r.pv.medic) {
      seen++;
      assert.ok(r.pv.medic[0] >= 0);
      if (r.pv.medic[1]) out++;
      else assert.ok(r.pv.medic[0] <= 50, 'protected past 50 m');
    }
  }
  assert.ok(seen > 0);
  console.log('Medic range: told on', seen, 'ticks, out of range on', out);
}

// 3. The squads' symbols on the map, and the Lab's own spreading of them.
{
  const f = start('meeting')({ peek: true });
  const o = createBattle(options('meeting'));
  assert.equal(f.squads.length, new Set(o.bodyList().map(m => m.squad)).size);
  for (const [squad, , side, x, z] of f.squads) {
    const men = o.bodyList().filter(m => String(m.squad) === squad);
    assert.equal(men[0].side, side);
    assert.ok(Math.abs(men.reduce((n, m) => n + m.x, 0) / men.length - x) < 0.01);
    assert.ok(Math.abs(men.reduce((n, m) => n + m.z, 0) / men.length - z) < 0.01);
  }
  assert.equal(f.symbols.length, 2);
  for (const [, records] of f.symbols) assert.ok(records.length && records.every(r => r[0] === 0));

  const { spreadIcons } = require('../../braid/squad-symbols.js');
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const run = (text, name, results = 0) => {
    if (
      lauxlib.luaL_loadbuffer(L, to_luastring(text), null, to_luastring(name)) ||
      lua.lua_pcall(L, 0, results, 0)
    )
      throw Error(to_jsstring(lua.lua_tostring(L, -1)));
  };
  run(
    'hash=function(k) return k end buffer={} graphics={} for _,m in ipairs({"state","actors","ground","perf"}) do package.preload[m]=function() return {} end end',
    'host'
  );
  run(fs.readFileSync(path.join(__dirname, 'fx.lua'), 'utf8'), 'fx.lua', 1);
  lua.lua_setglobal(L, to_luastring('FXL'));
  let seed = 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 40; n++) {
    const pts = Array.from({ length: 2 + (n % 12) }, () => ({ p: [rnd() * 120, rnd() * 120] }));
    if (n % 5 === 0) pts[1].p = pts[0].p.slice();
    run(
      `P={${pts.map(q => `{x=${q.p[0]},y=${q.p[1]}}`)}} FXL.spread(P) local o={} for i,p in ipairs(P) do o[i]=string.format("%.9f,%.9f",p.x,p.y) end RESULT=table.concat(o,";")`,
      'spread'
    );
    spreadIcons(pts, 30);
    lua.lua_getglobal(L, to_luastring('RESULT'));
    const got = to_jsstring(lua.lua_tostring(L, -1)).split(';');
    lua.lua_settop(L, 0);
    got.forEach((t, i) =>
      t.split(',').forEach((x, k) => assert.ok(Math.abs(x - pts[i].p[k]) < 1e-6, 'spread ' + n))
    );
  }
  console.log('Squad symbols:', f.squads.length, 'squads, spread as the Lab does');
}

// 4. The lighthouse's beam, turned by the game (fx.lua M.over), lies where the Lab draws it at any time.
{
  const f = start('port', { scenery: { light: 'night' } }),
    lab = start('port', { scenery: { light: 'night' } });
  const view = {
    cx: 250,
    cz: 60,
    s: 4,
    rot: 0,
    ax: 512,
    ay: 512,
    x0: 0,
    y0: 0,
    x1: 1024,
    y1: 1024,
    reach: 400
  };
  f({ peek: true });
  lab({ peek: true });
  // The vertices of every triangle with an area (cutting at a gradient's ends leaves slivers).
  const flat = records => {
    const out = [];
    for (const r of records)
      if (r[0] === 0)
        for (let i = 1; i < r.length; i += 24) {
          const [a, b, c] = [0, 8, 16].map(k => r.slice(i + k, i + k + 8));
          if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) > 0.05)
            out.push(a, b, c);
        }
    return out;
  };
  let beam = null,
    checked = 0;
  for (let i = 0; i < 40; i++) {
    const a = f({ view: { ...view, turnBeam: true } }),
      b = lab({ view });
    if (a.fx.hb) {
      assert.equal(beam, null, 'sent once');
      beam = a.fx.hb;
      assert.equal(beam[0].length, 1, 'one retained beam mesh');
      assert.equal(beam[0][0].length, 1 + 12 * 6 * 8, 'two triangles per band without clipping slivers');
    }
    assert.ok(beam, 'a beam at night');
    // What the Lab draws and the game's list leaves out is the beam: turned back to rest, each of its corners is
    // a corner of the beam the game keeps, in its colour, and each of those is drawn.
    const [records, x, z, rate, from] = beam,
      t = rate * a.time + from,
      kept = new Set(flat(a.fx.y).map(String)),
      drawn = flat(b.fx.y).filter(v => !kept.has(String(v)));
    const close = (v, w) =>
      Math.hypot(v[0] - w[0], v[1] - w[1]) < 0.05 && [4, 5, 6, 7].every(c => Math.abs(v[c] - w[c]) < 0.003);
    const rest = flat(records),
      back = drawn.map(v => {
        const dx = v[0] - x,
          dz = v[1] - z;
        return [
          x + dx * Math.cos(t) - dz * Math.sin(t),
          z + dx * Math.sin(t) + dz * Math.cos(t),
          ...v.slice(2)
        ];
      });
    assert.ok(back.length >= 72);
    // (Or on its clear far edge, 56 m out, where the gradient's end may cut it anywhere.)
    const farEdge = v => v[7] < 0.003 && Math.abs(v[0] - x - 56) < 0.05;
    for (const v of back)
      assert.ok(farEdge(v) || rest.some(w => close(v, w)), 'the beam as the Lab draws it, tick ' + i);
    for (const w of rest)
      assert.ok(
        back.some(v => close(v, w)),
        'all of the beam, tick ' + i
      );
    checked += back.length;
  }
  console.log('Lighthouse beam:', checked, 'vertices where the Lab draws them');
}

// 5. Heard from where he stands (lab.js clampCam and listener): every near miss cracks past him.
(async () => {
  const f = start('open-cover');
  const manifest = fs.readFileSync(path.join(__dirname, '../../Assets/audio/manifest.json'), 'utf8');
  let loaded = [],
    ended = [],
    near = 0;
  for (let i = 0; i < 480; i++) {
    const r = f({
      pl: { now: i * 100, next: i === 0, id: 'us-s0-m3', mz: 1 },
      // The game's listener is the screen's centre: far off here, so only his own place can crack.
      sound: {
        at: i / 10,
        on: true,
        manifest: i ? undefined : manifest,
        loaded,
        ended,
        onHim: true,
        x: -900,
        z: -900,
        alt: 12
      }
    });
    // audio.js loads its clips through promises.
    for (let k = 0; k < 6; k++) await new Promise(done => setImmediate(done));
    const { need = [], play = [] } = r.sound;
    loaded = need.map(url => [url, true]);
    ended = play.map(p => p[0]);
    if (!r.feel || r.feel.k.every(k => k[0] > 0.5)) continue;
    near++;
    assert.ok(
      play.some(p => p[1].includes('/flyby/')),
      'a near miss with no crack, tick ' + i
    );
  }
  assert.ok(near >= 5, 'near misses to hear: ' + near);
  console.log('Heard from him:', near, 'near misses, each with its crack');
})().catch(e => {
  console.error(e);
  process.exit(1);
});
