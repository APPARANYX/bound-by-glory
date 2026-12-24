// PROBE ONLY (kiro/braid-defold-fog-lifecycle-probe, not for merge): observed evidence for Sol's #1109 damage/reset
// completeness condition (#1109 8020611071) on the shipped head. The battle is the game's own bundle (live.cjs), with
// one line added to this probe's copy so the probe can reach its terrain and damage houses through terrain.impact,
// the call a grenade's burst makes (world.js explodeGrenade). fogpu.lua runs in Fengari with Defold's buffer calls
// stubbed, built in the order live.script builds it (started: build(nil); advance: take the tick, then build its
// fogGeo, then draw). Arms, the same inputs and damage each:
//   on   - fogGpu every tick, as the game asks;
//   even - fogGpu on even ticks only, odd - on odd ticks only: switching it on makes battle.js send a full geometry
//          from scratch, so between them every tick has a freshly generated geometry to compare a send with;
//   off  - fogGpu=0, the battle's own triangles, as before.
// Usage: node scripts/probes/braid-defold-fog-lifecycle.cjs
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const D = path.join(__dirname, '../../tools/defold');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require(
  require.resolve('fengari', { paths: [D] })
);
const read = f => fs.readFileSync(path.join(D, f), 'utf8');
const { bundle, roleBooks } = require(path.join(D, 'live.cjs'));
const { labOptions } = require(path.join(D, 'export.cjs'));
const Fog = require('../../braid/fog.js');
const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlases[book].factions[side].clips))
      sheets.push({ book, file: c.file, clip: c });
}
const failures = [];
const check = (ok, what) => {
  if (!ok) failures.push(what);
  return ok;
};

// The order live.script builds and draws in (as fogpu-test reads the wiring).
const live = read('live.script');
const started = live.slice(live.indexOf('started = function(self, frame)'));
const startedBody = started.slice(0, started.indexOf('\nend\n'));
check(
  /fogpu\.build\(nil, s\.ppm\)[\s\S]*take_frame\(self, frame\)/.test(startedBody),
  'started: build(nil) before the first frame is taken'
);
const adv = live.slice(live.indexOf('local function advance(self)'));
const advBody = adv.slice(0, adv.indexOf('\nend\n'));
check(
  /take_frame\(self, f\)\s*\n\s*s\.frame = f\s*\n\s*if f\.fogGeo then fogpu\.build\(f\.fogGeo, s\.ppm\) end/.test(
    advBody
  ),
  'advance: the tick taken, then its geometry built'
);
const upd = live.slice(live.indexOf('function update(self, dt)'));
check(/advance\(self\)[\s\S]*draw\(self,/.test(upd), 'update: advance before draw');
check(/submit\(self, \{peek = true\}\)/.test(live), 'a battle starts with a peek');

// A battle of the game's bundle; b: its world (the probe's hook).
const HOOK = 'const b = BraidWorld.createBattle(options);';
function battle(scenario) {
  const code = bundle(
    { ...labOptions(), scenario, seed: 7, destruction: true, trueFlight: true },
    { sheets, atlases }
  );
  assert.equal(code.split(HOOK).length, 2, 'the hook line, once');
  const holder = {};
  const ctx = vm.createContext({ __probeSet: x => (holder.b = x) });
  // player.js takes the next man (P, while playing) by Math.random: the same sequence in every arm.
  vm.runInContext(
    '(() => { let s = 7; Math.random = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; })()',
    ctx
  );
  const tick = vm.runInContext(code.replace(HOOK, HOOK + ' __probeSet(b);'), ctx)('{}');
  return { b: holder.b, tick: q => JSON.parse(tick(JSON.stringify(q))) };
}
const gpuOn = (arm, i) =>
  arm === 'on' ? true : arm === 'even' ? i % 2 === 0 : arm === 'odd' ? i % 2 === 1 : false;
const digest = f =>
  crypto
    .createHash('sha1')
    .update(JSON.stringify([f.time, f.revision, f.explosions, f.living, f.player, f.men]))
    .digest('hex')
    .slice(0, 12);
const fogDrawn = f => (f.views || []).some(v => v.f != null);
const wallPoint = h => [h.x + Math.cos(h.a || 0) * (h.hw + 0.3), h.z + Math.sin(h.a || 0) * (h.hw + 0.3)];

// One battle on one arm: plan(i) gives the tick's {pl, fog, hit}; hit: houses (by index in b.covers) to burst at.
function play(scenario, arm, ticks, plan, onTick) {
  const { b, tick } = battle(scenario);
  const out = [];
  for (let i = 0; i < ticks; i++) {
    const p = plan(i);
    for (const k of p.hit || []) {
      const [x, z] = wallPoint(b.covers[k]);
      b.terrain.impact(x, z, b.time);
    }
    const q = { pl: { now: i * 100, ...p.pl }, views: 6, fogReuse: true, fog: p.fog, fogEach: true };
    if (gpuOn(arm, i)) q.fogGpu = true;
    const f = tick(q);
    const t = {
      i,
      rev: f.revision,
      player: f.player,
      geo: f.fogGeo || null,
      drawn: fogDrawn(f),
      digest: digest(f)
    };
    out.push(t);
    if (onTick) onTick(i, b, f);
  }
  return { b, out };
}

// fogpu.lua in Fengari (as fogpu-test's stand-in): MESH[url] is the last buffer set on each mesh.
function lua_state() {
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const run = text => {
    if (lauxlib.luaL_dostring(L, to_luastring(text))) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
    const r = lua.lua_gettop(L) ? to_jsstring(lua.lua_tostring(L, -1)) : '';
    lua.lua_settop(L, 0);
    return r;
  };
  run(`
hash = function(k) return k end
vmath = {vector4 = function() return {x = 0, y = 0, z = 0, w = 0} end}
buffer = {VALUE_TYPE_FLOAT32 = 1}
function buffer.create(n, streams)
    local b = {n = n, s = {}}
    for _, st in ipairs(streams) do b.s[st.name] = {} end
    return b
end
function buffer.get_stream(b, name) return b.s[name] end
MESH, SET = {}, {}
resource = {set_buffer = function(url, b) MESH[url] = b end}
go = {get = function(url) return url end, set = function(url, k, v) SET[url .. k] = {v.x, v.y, v.z, v.w} end}
FOGPU = (function() ${read('fogpu.lua')} end)()
FOGPU.init({p = "p", t = "t", v = "v"})
function MESHES()
    local out = {}
    for _, k in ipairs({"p", "t", "v"}) do
        local m = MESH[k]
        out[#out + 1] = k .. ":" .. m.n .. ":" .. table.concat(m.s.position, ",") .. ";" .. table.concat(m.s.geo, ",") .. ";" .. table.concat(m.s.geo2, ",")
    end
    return table.concat(out, "|")
end
function EMPTY()
    for _, k in ipairs({"p", "t", "v"}) do
        local m = MESH[k]
        if m.n ~= 3 then return "no: " .. k .. " has " .. m.n end
        for c = 0, 2 do if m.s.geo2[c * 4 + 3] ~= 7 then return "no: " .. k .. " corner " .. c end end
    end
    return "yes"
end`);
  const luaTable = v =>
    Array.isArray(v)
      ? '{' + v.map(luaTable).join(',') + '}'
      : v === null
        ? 'nil'
        : typeof v === 'object'
          ? '{' +
            Object.entries(v)
              .map(([k, x]) => `${k}=${luaTable(x)}`)
              .join(',') +
            '}'
          : String(v);
  return {
    build: geo => {
      run(`FOGPU.build(${geo ? luaTable(geo) : 'nil'}, 2.048)`);
      return crypto.createHash('sha1').update(run('return MESHES()')).digest('hex').slice(0, 12);
    },
    empty: () => run('return EMPTY()'),
    inside: (x, z) => run(`return tostring(FOGPU.frame(${x}, ${z}, 1.65, 146, 2.048, true))`) === 'true'
  };
}
const freshBuild = geo => lua_state().build(geo);

// fogpu-test's own shaders-in-JS and mask (its cpu, gpu and mask, read from the shipped test), on a terrain as it
// stands now: the GPU shade from the damaged geometry against today's shade from the same terrain.
const ft = fs.readFileSync(path.join(D, 'fogpu-test.cjs'), 'utf8');
const shapes = new Function(
  'T',
  'houses',
  'casters',
  'Fog',
  ft.slice(ft.indexOf("// Today's shade"), ft.indexOf('// The eyes:')) + '\nreturn { cpu, gpu, mask };'
);
function masks(T, eyes) {
  const houses = Fog.houses(T.features),
    casters = Fog.shadeCasters(T.features);
  const { cpu, gpu, mask } = shapes(T, houses, casters, Fog);
  return eyes.map(([name, ex, ez, eh]) => {
    const inside = houses.some(B => Fog.inRoom(B, ex, ez));
    const a = mask(cpu(ex, ez, eh, 106), ex, ez, inside, 40, 0.25),
      g = mask(gpu(ex, ez, eh, 106), ex, ez, inside, 40, 0.25);
    let diff = 0;
    for (let k = 0; k < a.length; k++) if (Math.abs(a[k] - g[k]) > 0.5) diff++;
    const shaded = m => (100 * m.reduce((n, x) => n + (x > 0.5 ? 1 : 0), 0)) / m.length;
    return { name, share: (100 * diff) / a.length, inside, shaded: [shaded(a), shaded(g)] };
  });
}

// 1-2. Metropolitan, us-s2-m1: houses burst while he plays; he leaves (map view: fog 0) while one more is hit and
// comes back; leaves and comes back with nothing hit; leaves, one is hit, and takes another man; takes the next man
// while playing, nothing hit.
const SC = 'metropolitan',
  MAN = 'us-s2-m1',
  OTHER = 'us-s2-m2';
const scout = battle(SC);
const f0 = scout.tick({ pl: { now: 0, next: true, id: MAN }, views: 0 });
const me = scout.b.bodyList()[f0.player - 1];
const near = scout.b.covers
  .map((c, k) => [c, k])
  .filter(([c]) => c.type === 'building')
  .sort((a, z) => Math.hypot(a[0].x - me.x, a[0].z - me.z) - Math.hypot(z[0].x - me.x, z[0].z - me.z))
  .map(([, k]) => k);
const [H1, H2, H3] = near;
const away = new Set();
for (const [a, z] of [
  [24, 31],
  [40, 44],
  [52, 55]
])
  for (let i = a; i <= z; i++) away.add(i);
const plan = i => {
  const p = { pl: {}, fog: away.has(i) ? 0 : 110, hit: [] };
  if (i === 0) p.pl = { next: true, id: MAN };
  if ([3, 5, 7, 9, 11, 13].includes(i)) p.hit.push(H1); // breach, and on to its collapse
  if (i === 24 || i === 40 || i === 52) p.pl = { exit: true };
  if (i === 26 || i === 28) p.hit.push(H2); // unseen
  if (i === 32 || i === 45) p.pl = { next: true, id: MAN };
  if (i === 54) p.hit.push(H3); // unseen, then another man
  if (i === 56) p.pl = { next: true, id: OTHER };
  if (i === 60) p.pl = { next: true }; // the next man, while playing
  return p;
};
const TICKS = 64;
const maskAt = {};
const arms = {};
for (const arm of ['on', 'even', 'odd', 'off'])
  arms[arm] = play(SC, arm, TICKS, plan, (i, b) => {
    if (arm === 'on' && (i === 3 || i === 13)) {
      const h = b.covers[H1],
        [wx, wz] = wallPoint(h);
      const eyes = [
        ['at the burst wall, 3 m out', wx + Math.cos(h.a || 0) * 3, wz + Math.sin(h.a || 0) * 3, 1.65],
        ['in the house', h.x, h.z, 1.65],
        ['his eye', b.bodyList()[f0.player - 1].x, b.bodyList()[f0.player - 1].z, 1.65]
      ];
      maskAt[i] = { breached: !!h.breached, collapsed: !!h.collapsed, eyes: masks(b.terrain, eyes) };
    }
  }).out;
const A = arms.on;

// Determinism: the four arms are one battle.
for (const arm of ['even', 'odd', 'off'])
  check(
    arms[arm].every((t, i) => t.digest === A[i].digest && t.rev === A[i].rev),
    `${arm}: the same battle and revisions as on, tick by tick`
  );
check(
  arms.off.every(t => !t.geo),
  'off: no geometry ever'
);

// Sends: exactly when the revision differs from the last one sent while he plays with fog; none else; each at
// that tick's revision, and every fog draw on geometry at the tick's revision.
let sent = null;
const rows = [];
for (const t of A) {
  const playing = t.player > 0 && !away.has(t.i);
  const want = playing && t.rev !== sent;
  check(
    !!t.geo === want,
    `tick ${t.i}: geometry ${want ? 'due' : 'not due'} (rev ${t.rev}, last sent ${sent})`
  );
  if (t.geo) {
    check(t.geo.rev === t.rev, `tick ${t.i}: sent at its revision`);
    sent = t.geo.rev;
    const fresh = (t.i % 2 === 0 ? arms.even : arms.odd)[t.i].geo;
    check(
      !!fresh && JSON.stringify(fresh) === JSON.stringify(t.geo),
      `tick ${t.i}: the send is the fresh full geometry`
    );
    rows.push(`${t.i}:r${t.rev} h${t.geo.h.length} c${t.geo.c.length}`);
  }
  if (t.drawn)
    check(sent === t.rev, `tick ${t.i}: fog drawn on geometry at revision ${t.rev}, built ${sent}`);
}
const revs = [...new Set(A.map(t => t.rev))];

// The Lua side: one fogpu (the game's) through the run against a fresh one built from the fresh geometry.
const S = lua_state();
S.build(null);
check(S.empty() === 'yes', 'start: the meshes are empty');
let builds = 0;
for (const t of A)
  if (t.geo) {
    builds++;
    const fresh = (t.i % 2 === 0 ? arms.even : arms.odd)[t.i].geo;
    check(S.build(t.geo) === freshBuild(fresh), `tick ${t.i}: the game's meshes are a fresh build's`);
  }

// 3. One page, metropolitan -> meeting -> trench -> metropolitan: started's build(nil), then the battle's ticks.
// The first metropolitan has a house burst at tick 2; the last one must start from the undamaged geometry.
const seq = [
  ['metropolitan', 'us-s2-m1'],
  ['meeting', 'us-s0-m1'],
  ['trench', 'us-s0-m1'],
  ['metropolitan', 'us-s2-m1']
];
const resetRows = [];
let lastHouses = null,
  firstMetro = null;
const R = lua_state();
for (const [n, [sc, man]] of seq.entries()) {
  R.build(null);
  check(R.empty() === 'yes', `${sc} #${n}: old meshes empty before the first view`);
  const newHouses = Fog.houses(battle(sc).b.terrain.features);
  const oldIn = lastHouses && lastHouses.find(([x, z]) => !newHouses.some(B => Fog.inRoom(B, x, z)));
  if (oldIn)
    check(
      !R.inside(oldIn[0], oldIn[1]),
      `${sc} #${n}: no room left of the last battle, before the first view`
    );
  const p = i => ({
    pl: i === 0 ? { next: true, id: man } : {},
    fog: 110,
    hit: n === 0 && i === 2 ? [near[0]] : []
  });
  const on = play(sc, 'on', 6, p).out,
    off = play(sc, 'off', 6, p).out;
  check(
    on.every((t, i) => t.digest === off[i].digest),
    `${sc} #${n}: fogGpu=0 the same battle`
  );
  const sends = on.filter(t => t.geo);
  check(
    sends.length >= 1 && sends[0].i === on.findIndex(t => t.player > 0),
    `${sc} #${n}: geometry at the first played tick`
  );
  for (const t of sends)
    check(R.build(t.geo) === freshBuild(t.geo), `${sc} #${n} tick ${t.i}: meshes a fresh build's`);
  const first = sends[0].geo;
  if (sc === 'metropolitan' && n === 0) firstMetro = first;
  if (sc === 'metropolitan' && n === 3)
    check(
      JSON.stringify(first) === JSON.stringify(firstMetro),
      'metropolitan again: the undamaged geometry, not the burst one'
    );
  const roomHouse = first.h[0];
  if (roomHouse) check(R.inside(roomHouse[0], roomHouse[1]), `${sc} #${n}: in its own room`);
  if (oldIn)
    check(
      !R.inside(oldIn[0], oldIn[1]),
      `${sc} #${n}: no room left of the last battle, after its own geometry`
    );
  lastHouses = first.h.map(h => [h[0], h[1]]);
  resetRows.push(
    `${sc} ${man}: sends ${sends.map(t => `${t.i}:r${t.rev}`).join(' ')} (h${first.h.length} c${first.c.length}); ` +
      (oldIn
        ? `a room of the last battle checked at ${oldIn.map(v => v.toFixed(1)).join(', ')}`
        : n
          ? 'every room of the last battle is a room here too'
          : 'first battle')
  );
}

// Report.
console.log(
  `metropolitan ${MAN}, ${TICKS} ticks, revisions ${revs.join(', ')}; houses burst ${H1} (breach, collapse), ${H2} unseen, ${H3} unseen then ${OTHER}`
);
console.log(`sends (tick:revision houses casters): ${rows.join(', ')}`);
console.log(
  `played man by tick: ${[0, 23, 24, 31, 32, 45, 55, 56, 59, 60].map(i => `${i}:${A[i].player}`).join(' ')}`
);
console.log(
  `ticks drawn with fog ${A.filter(t => t.drawn).length}, away ${away.size}; fogpu builds ${builds}, each a fresh build's meshes`
);
for (const [i, m] of Object.entries(maskAt))
  console.log(
    `tick ${i} (house ${m.breached ? 'breached' : 'whole'}${m.collapsed ? ', collapsed' : ''}): GPU against today's shade, ground within 40 m the other way: ` +
      m.eyes
        .map(
          e =>
            `${e.name}${e.inside ? ' (room)' : ''} ${e.share.toFixed(3)}% (shaded ${e.shaded[0].toFixed(1)}% vs ${e.shaded[1].toFixed(1)}%)`
        )
        .join(', ')
  );
for (const r of resetRows) console.log(`reset: ${r}`);
const worstMask = Math.max(...Object.values(maskAt).flatMap(m => m.eyes.map(e => e.share)));
check(worstMask < 0.05, `masks: worst ${worstMask.toFixed(3)}% (fogpu-test's rule: under 0.05%)`);
if (failures.length) {
  console.log(`FAILED ${failures.length}:\n- ` + failures.join('\n- '));
  process.exit(1);
}
console.log('fog lifecycle probe: ok');
