// The battle's own tanks on their way to the game (opts.armor, braid/armor.js; its rules are armor-check.cjs's):
// nothing sent without them; battle.js's records read back by tank_battle.lua (run in Fengari) as the tanks stood;
// each round's end told once, however the frames fall; only what he may see shown to him; blood only if he wants it.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const { bundle } = require('./live.cjs');
const exported = require('./export.cjs');
const { createBattle } = require('../../braid/world.js');

// (Seed 4 has both a tank lost and a man hit outright by its 48th second.)
const options = more => ({
  ...exported.labOptions('?general=off'),
  ...exported.scenarios().get('crossing'),
  scenario: 'crossing',
  seed: 16,
  destruction: true,
  trueFlight: true,
  // What is read back is tried here, not the tactics (braid/armor-check.cjs): without them these seeds fight soon.
  // The shipping general, pinned for the same reason; his default is asserted in live-test.cjs.
  tankScreen: false,
  tankFallback: false,
  tankAngles: false,
  tankInside: false,
  roofGun: false,
  hedgerows: false,
  // Pinned for the same reason: rounds into a beaten zone that can wound (#1406) change who meets the tanks here.
  areaFire: false,
  // Pinned for the same reason: men shaken by a comrade's fall (#1408) change who meets the tanks on these seeds.
  lossShock: false,
  // Pinned for the same reason: the logic review's second round (12-31) changes who meets the tanks on these seeds.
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
  // Pinned for the same reason: a smoke for every rifleman's retreat, and each army's own (retreatSmoke, smokeTypes).
  retreatSmoke: false,
  smokeTypes: false,
  blendkorper: false,
  m15Weapon: false,
  ...more
});
const start = more => {
  const tick = vm.runInNewContext(bundle(options(more)))('{}');
  return input => JSON.parse(tick(JSON.stringify(input || {})));
};
const literal = v =>
  Array.isArray(v) ? '{' + v.map(literal).join(',') + '}' : v === null ? 'nil' : JSON.stringify(v);

const L = lauxlib.luaL_newstate();
lualib.luaL_openlibs(L);
function run(text) {
  if (lauxlib.luaL_dostring(L, to_luastring(text))) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
  const out = lua.lua_tostring(L, -1);
  return out ? to_jsstring(out) : '';
}
run(`math.atan2 = math.atan2 or math.atan
  B = (function() ${fs.readFileSync(path.join(__dirname, 'tank_battle.lua'), 'utf8')} end)()
  function show(list) -- each: id, kind, place, headings, tracks, counts, crew
    local out = {}
    for _, k in ipairs(list) do
      out[#out + 1] = table.concat({k.id, k.kind, k.x, k.z, k.heading, k.turret, k.left, k.right, k.cannon, k.strikes,
        tostring(k.wreck), k.loss, k.mg, k.crew.crew, tostring(k.crew.exposed), k.crew.role, tostring(k.crew.down),
        k.crew.look, k.crew.aim, k.crew.shots}, "|")
    end
    return table.concat(out, "\\n")
  end`);
const take = a =>
  run(
    `B.take(${a ? `{t = ${literal(a.t)}, e = ${literal(a.e || [])}, n = ${literal(a.n || null)}}` : 'nil'})`
  );

// 1. Without tanks there is nothing of them in a frame.
{
  const tick = start();
  for (let i = 0; i < 20; i++) assert.ok(!('armor' in tick()), 'no tanks, no word of them');
  take(null);
  assert.equal(run('return tostring(B.on) .. #select(2, B.states(1)) .. #select(2, B.hits())'), 'false00');
}

// 2. The whole field, beside the same battle in the world itself: the tanks as they stand, every round's end once.
let blood = 0;
{
  const world = createBattle(options({ armor: 3, seed: 4 })),
    clean = start({ armor: 3, seed: 4 }),
    gory = start({ armor: 3, seed: 4 }),
    told = [];
  const done = [];
  for (let i = 0; i < 480; i++) {
    world.step();
    const fell = world.armor.events.find(
        e => (e.kind === 'direct' || e.kind === 'runover') && e.t > world.time - 0.05
      ),
      view = {
        cx: fell ? fell.x : 0,
        cz: fell ? fell.z : 0,
        s: 13.6,
        rot: 0,
        ax: 512,
        ay: 512,
        x0: 0,
        y0: 0,
        x1: 1024,
        y1: 1024,
        reach: 90
      };
    const f = clean(fell && { view }),
      g = gory(fell && { view: { ...view, gore: true } });
    if (fell) {
      assert.notDeepEqual(f.fx, g.fx, 'the ground is stained only for who asks');
      assert.ok(JSON.stringify(f.fx).length < JSON.stringify(g.fx).length);
      blood++;
    }
    assert.deepEqual(f.armor, g.armor, 'and nothing else hears of it');
    take(f.armor);
    done.push(...world.armor.events.filter(e => e.kind === 'shell' && !done.some(q => q.n === e.n)));
    // Read at the frame rate's mercy: now every tick, now one in seven.
    if (i % 100 < 50 || i % 7 === 0)
      told.push(
        ...run(`local out = {} for _, h in ipairs((select(2, B.hits()))) do
          out[#out + 1] = h.n .. "|" .. h.kind .. "|" .. h.on end return table.concat(out, "\\n")`)
          .split('\n')
          .filter(Boolean)
      );
    if (i % 20) continue;
    const lines = run('return show((select(2, B.states(1))))').split('\n');
    assert.equal(lines.length, 6);
    world.armor.tanks.forEach((k, j) => {
      const q = lines[j].split('|'),
        c = k.crew,
        same = (a, b, what) =>
          assert.ok(Math.abs(Math.sin((a - b) / 2)) < 2e-3, `${k.id} ${what}: ${a}, not ${b}`);
      assert.deepEqual([q[0], q[1]], [k.id, k.kind]);
      assert.ok(Math.abs(q[2] - k.x) < 2e-3 && Math.abs(q[3] - k.z) < 2e-3, 'where it stands');
      same(q[4], k.heading, 'heading');
      same(q[5], k.turret, 'turret');
      assert.ok(Math.abs(q[6] - k.left) < 2e-3 && Math.abs(q[7] - k.right) < 2e-3, 'its tracks');
      assert.deepEqual([+q[8], +q[9], q[10], q[11]], [k.cannon, k.strikes, String(!!k.wreck), k.loss || '']);
      assert.deepEqual(
        [+q[12], +q[13], q[14], q[15], q[16]],
        [k.mg, c.crew, String(!!c.exposed), c.role, String(!!c.down)]
      );
      same(q[17], c.look, 'look');
      same(q[18], c.aim, 'aim');
      assert.equal(+q[19], c.shots);
    });
  }
  told.push(
    ...run(`local out = {} for _, h in ipairs((select(2, B.hits()))) do
      out[#out + 1] = h.n .. "|" .. h.kind .. "|" .. h.on end return table.concat(out, "\\n")`)
      .split('\n')
      .filter(Boolean)
  );
  assert.ok(done.length > 4, 'they fight');
  assert.ok(
    world.armor.tanks.some(k => k.wreck),
    'and one is lost'
  );
  assert.deepEqual(
    told,
    done.map(e => `${e.n}|${e.ammo}|${e.on}`),
    'each round’s end once, in order'
  );
  assert.ok(blood > 0, 'somebody was hit outright');
}

// 3. Halfway between two ticks, the short way round; a new battle has none of the last one's.
{
  const rec = (x, heading, turret, look) => [
    't',
    'Tiger I',
    x,
    10,
    heading,
    turret,
    0,
    0,
    0,
    0,
    0,
    '',
    0,
    1,
    0,
    0,
    1,
    1,
    'scan',
    0,
    look,
    0,
    0,
    0,
    1
  ];
  run('B.reset()');
  take({ t: [rec(0, 3.1, 0, -3)] });
  take({ t: [rec(2, -3.1, 1, 3)] });
  const [x, h, t, l] = run(`local k = B.states(.5)[1]
    return table.concat({k.x, math.abs(math.sin(k.heading)), k.turret, math.abs(math.sin(k.crew.look))}, "|")`)
    .split('|')
    .map(Number);
  assert.ok(Math.abs(x - 1) < 1e-9 && h < 1e-6 && Math.abs(t - 0.5) < 1e-9 && l < 1e-6, [x, h, t, l].join());
  assert.equal(
    run('B.reset() return tostring(B.on) .. #select(2, B.states(1)) .. #select(2, B.hits())'),
    'false00'
  );
}

// 4. Seen by one man: his own side's tank near him, not an enemy's across the field; a hidden one is still sent, to
// be heard, and is not among those drawn.
{
  const tick = start({ armor: 3 });
  let f;
  for (let i = 0; i < 30; i++)
    f = tick({ pl: { now: i * 100, ...(i === 0 && { next: true, id: 'us-s2-m1' }) }, fog: 95 });
  const seen = side => f.armor.t.filter(r => r[0].startsWith(side)).map(r => r[24]);
  assert.ok(seen('us').includes(1), 'the one beside him');
  assert.deepEqual(seen('ge'), [0, 0, 0], 'not across the field');
  run('B.reset()');
  take(f.armor);
  assert.equal(run('local a, b = B.states(1) return #b'), '6');
  assert.equal(run('local a, b = B.states(1) return #a'), String(f.armor.t.filter(r => r[24]).length));
}

// 4a. An enemy tank he saw and lost: where and as he last saw it, dim and fading, drawn but not heard; nothing of it
// on the map view, nor with ?tankGhosts=0. (He walks up the field; whoever he meets there.)
{
  const tick = start({ armor: 3 }),
    last = {};
  let dim = null,
    met = 0;
  for (let i = 0; i < 900 && met < 12; i++) {
    const f = tick({
      pl: { now: i * 100, mz: 1, ...(i === 0 && { next: true, id: 'us-s1-m4' }) },
      fog: 95
    });
    for (const g of f.armor.g || []) {
      const was = last[g[0]];
      assert.ok(was && g[0].startsWith('ge') && f.armor.t.find(r => r[0] === g[0])[24] === 0);
      [1, 2, 3, 4, 5].forEach(j => assert.ok(Math.abs(g[j] - was[j]) < 0.006 || g[j] === was[j]));
      if (dim) assert.ok(g[6] <= dim, 'fading');
      dim = g[6];
      met++;
      const ask = (on, what) => {
        run(`B.reset() B.ghosts = ${on} B.take({t = ${literal(f.armor.t)}, g = ${literal(f.armor.g)}})`);
        return +run(`local a, b = B.states(1) return tostring(#${what})`);
      };
      assert.equal(ask(true, 'a'), ask(false, 'a') + f.armor.g.length);
      assert.equal(ask(true, 'b'), 6);
    }
    for (const r of f.armor.t) if (r[24]) last[r[0]] = r;
  }
  assert.ok(met >= 12 && dim > 0 && dim <= 0.45, 'one is lost sight of: ' + met);
  run('B.reset() B.ghosts = true');
}

// 4b. For their tracers, every shell's way through each tick, end to end, at the time it was there; the shock ring of a
// burst starts as its shell arrives; and the ground shakes under a man by how near, fast and heavy a tank passes.
{
  const world = createBattle(options({ armor: 3 })),
    tick = start({ armor: 3 }),
    ends = [];
  run('B.reset()');
  let pieces = 0,
    bursts = 0;
  for (let i = 0; i < 480; i++) {
    world.step();
    const f = tick(),
      s = f.armor.s || [];
    assert.equal(s.length, world.armor.paths.length, 'on the map all are seen');
    for (const p of s) {
      const len = Math.hypot(p[2] - p[0], p[3] - p[1]);
      assert.ok(p[4] >= 0 && p[4] <= p[5] && p[5] <= 1 + 1e-9);
      assert.ok(Math.abs(len - (p[5] - p[4]) * 62) < 0.2, 'at a shell’s speed');
      pieces++;
    }
    for (const e of f.armor.e || []) {
      const p = s.find(q => Math.hypot(q[2] - e[2], q[3] - e[3]) < 0.01);
      if (p) ends.push(Math.abs(e[1] - (world.armor.events.find(q => q.n === e[0]).t + p[5] * 0.1)));
      if (e[4] === 'he') bursts++;
    }
    run(`B.take({t = {}, s = ${literal(s)}, e = ${literal(f.armor.e || [])}}, ${f.time})`);
    assert.equal(run(`return tostring(#B.rounds(${f.time}) >= ${s.length})`), 'true');
    assert.equal(run(`return tostring(#B.rounds(${f.time + 1}))`), '0', 'and gone in a moment');
  }
  assert.ok(pieces > 6 && bursts > 0 && ends.length > 3 && Math.max(...ends) < 2e-3, 'they burst on arrival');

  const pass = (kind, d, v, wreck) => {
    const at = left =>
      literal([
        't',
        kind,
        d,
        0,
        0,
        0,
        left,
        left,
        0,
        0,
        wreck ? 1 : 0,
        '',
        0,
        1,
        0,
        0,
        1,
        1,
        'scan',
        0,
        0,
        0,
        0,
        0,
        0
      ]);
    run(`B.reset() B.take({t = {${at(0)}}}, 0) B.take({t = {${at(v * 0.1)}}}, .1)`);
    return +run('return tostring(B.tremor(0, 0))');
  };
  const near = [100, 75, 50, 25, 5].map(d => pass('Tiger I', d, 3));
  assert.equal(near[0], 0);
  near.slice(1).forEach((q, i) => assert.ok(Math.abs(q - [0.25, 0.5, 0.75, 0.95][i]) < 1e-9, String(near)));
  assert.equal(pass('Tiger I', 20, 0), 0, 'standing, nothing');
  assert.equal(pass('Tiger I', 20, 3, true), 0);
  assert.ok(
    pass('M5A1 Stuart', 20, 3) < pass('Tiger I', 20, 3) && pass('Tiger I', 20, 1) < pass('Tiger I', 20, 3)
  );
  run('B.reset()');
}

// 5. His satchel charge (world.js): G for a grenade, G again for the charge, fire throws it, in his own pictures; the
// bag is drawn over the tanks ('s') from his hand on. Without tanks there is none to ready.
{
  const play = more => {
    const tick = start(more);
    let n = 0;
    return pl =>
      tick({
        pl: { now: ++n * 100, ...(n === 1 && { next: true, id: 'us-s2-m5' }), ...pl },
        view: { cx: 0, cz: 0, s: 13.6, rot: 0, w: 1024, h: 1024 },
        clean: false
      });
  };
  const send = play({ armor: 3 }),
    count = f => f.line.find(r => r[0] === 'grenade')[1];
  for (let i = 0; i < 5; i++) send();
  assert.match(count(send({ grenade: true })), /satchel 1\b/);
  const ready = send({ grenade: true });
  assert.match(count(ready), /SATCHEL 1 THROW/);
  assert.equal(ready.pv.dist, 9);
  const before = (ready.fx.s || []).length;
  send({ firing: true });
  let f,
    thrown = 0;
  for (let i = 0; i < 20 && !thrown; i++) {
    f = send();
    if (!/satchel/i.test(count(f))) thrown = i;
  }
  assert.ok(thrown >= 10 && thrown <= 15, 'after the wind-up: ' + thrown);
  assert.ok(f.fx.s.length > before, 'the bag is drawn');
  // The right mouse button or Y changes between throwing it and setting it down; ?charges=0: neither does.
  for (const [more, key, dist, word] of [
    [{}, 'swap', 1.1, /SATCHEL 1 PLACE/],
    [{}, 'selector', 1.1, /SATCHEL 1 PLACE/],
    [{ charges: false }, 'swap', 9, /SATCHEL 1(?! \w)/]
  ]) {
    const set = play({ armor: 3, ...more });
    for (let i = 0; i < 5; i++) set();
    set({ grenade: true });
    set({ grenade: true });
    let g = set({ [key]: true });
    assert.equal(g.pv.dist, dist);
    assert.match(count(g), word);
    if (key !== 'swap' || more.charges === false) continue;
    set({ firing: true });
    for (let i = 0; i < 25 && /satchel/i.test(count(g)); i++) g = set();
    assert.ok(!/satchel/i.test(count(g)), 'set down');
    g = set({ grenade: true });
    assert.ok(!/PLACE/.test(count(g)));
  }
  const bare = play();
  for (let i = 0; i < 5; i++) bare();
  for (let i = 0; i < 3; i++) assert.ok(!/satchel|rifle/i.test(count(bare({ grenade: true }))));

  // 6. His rifle grenade: once more on G; the trigger is remembered while he fits it; it flies with its height told.
  const go = play({ armor: 3 });
  for (let i = 0; i < 5; i++) go();
  go({ grenade: true });
  go({ grenade: true });
  let g = go({ grenade: true });
  const left = +/RIFLE GREN (\d)$/.exec(count(g))[1];
  assert.equal(g.pv.dist, 60);
  go({ firing: true });
  const path = [];
  let at = 0;
  for (let i = 1; i < 60; i++) {
    g = go();
    if (!at && !/RIFLE/.test(count(g))) at = i;
    for (const s of g.armor.s || []) if (s[7] === 'heat') path.push(s);
  }
  assert.ok(at >= 22 && at <= 28, 'fitted first: ' + at);
  assert.equal(+(/rifle gren (\d)$/.exec(count(g)) || [0, 0])[1], left - 1);
  assert.ok(path.length >= 8 && path.every(s => s.length === 10), 'over a second in the air: ' + path.length);
  assert.ok(Math.max(...path.map(s => s[9])) > 2.5 && path[path.length - 1][9] < 1.5, 'up and down again');
  // Put away again it is not fired, and with ?rifleGrenades=0 there is none.
  const not = play({ armor: 3, rifleGrenades: false });
  for (let i = 0; i < 5; i++) not();
  for (let i = 0; i < 4; i++) assert.ok(!/rifle/i.test(count(not({ grenade: true }))));
}

// 7. The machine guns' nests (braid/nests.js): told as they stand, none with ?nests=0; F by one and he has it, a step
// away and he has his own again.
{
  const send = start({ armor: 2, scenario: 'bocage', seed: 2 }),
    world = createBattle(options({ armor: 2, scenario: 'bocage', seed: 2 }));
  for (let i = 0; i < 3; i++) {
    world.step();
    take(send().armor);
  }
  assert.deepEqual(
    run(`local out = {} for _, n in ipairs(B.nests(1)) do
      out[#out + 1] = string.format("%s|%.2f|%.2f|%.2f|%d|%.2f|%s", n.id, n.x, n.z, n.a, n.side, n.heading, tostring(n.wreck))
      end return table.concat(out, "\\n")`).split('\n'),
    world.nests.guns.map(g =>
      [g.id, ...[g.x, g.z, g.a].map(v => v.toFixed(2)), g.side, g.heading.toFixed(2), 'false'].join('|')
    )
  );
  assert.equal(start({ armor: 2, scenario: 'bocage', nests: false })().armor.n, undefined);
  take(null);
  assert.equal(run('return tostring(B.nests(1))'), 'nil');

  const ctx = { BraidRunGesture: require('../../braid/run-gesture.js'), Math };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'player.js'), 'utf8'), ctx);
  const controls = ctx.createPlayer(world),
    m = world.bodies['us-s0-m1'],
    g = world.nests.guns[7],
    own = m.weapon;
  let now = 0;
  const go = (n, pl) => {
    for (let i = 0; i < n; i++) {
      controls.step({ now: (now += 100), ...pl }, world.dt);
      world.step();
      pl = pl && { ...pl, next: false, care: false };
    }
  };
  go(1, { next: true, id: m.id });
  [m.x, m.z] = [g.x - Math.sin(g.a) * 2.4, g.z - Math.cos(g.a) * 2.4];
  [world.rt.f.x[m.idx], world.rt.f.z[m.idx]] = [m.x, m.z];
  go(1);
  assert.match(controls.toast().text, /man the machine gun/);
  go(20, { care: true });
  assert.equal(g.men.gunner, m.id);
  assert.equal(m.weapon.label, 'Browning M1919A4');
  go(10, { firing: true });
  assert.ok(g.shots >= 5, 'it fires: ' + g.shots);
  go(2, { mz: -1 });
  assert.ok(!m.gun && m.weapon === own && !g.men.gunner, 'and he has left it');
}
console.log(`Battle tanks: records match the world, rounds told once, fog and gore kept (${blood} direct)`);
