// ?fogGpu (S4b of the perf loop; not the gate: Sonnet's fog-mask and screen-pass harness is). fx/fogshadow.vp and
// .fp, written out here in JS shape by shape as the shaders work them out, against the fog shade battle.js sends
// today (fogShade's own steps on fog.js, repeated here), rasterised the way the render fills its mask: the fans
// counted by winding (nonzero), in a room all dark but what he sees, the short shades faded over it. Metropolitan,
// at eyes out in the open, at a door, in a room at a wall and in its middle, and behind low casters standing,
// crouched and lying: the share of the ground within 40 m that comes out differently, and where.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Fog = require('../../braid/fog.js');
const { createBattle } = require('../../braid/world.js');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

// The wiring.
const live = read('live.script');
assert.match(live, /local fogpu = require "fogpu"/);
assert.match(live, /fogGpu = FOG_GPU or nil/);
assert.match(live, /if f\.fogGeo then fogpu\.build\(f\.fogGeo, s\.ppm\) end/);
assert.match(live, /inside = fogpu\.frame\(s\.eye_x, s\.eye_z, fog and fog\.e, fog_reach\(\) \+ 40, s\.ppm, fog ~= nil\)/);
assert.match(read('live.cjs'), /'fogpu\.lua',/);
assert.match(read('project.cjs'), /\['fogv', 'fogp', 'fogt', 'fogvg', 'fogpg', 'fogtg', 'post'\]/);

const battle = createBattle({ scenario: 'metropolitan', seed: 7 });
const T = battle.terrain;
const houses = Fog.houses(T.features),
  casters = Fog.shadeCasters(T.features);

// Today's shade (battle.js fogShade): v, p as signed triangles, t as triangles with `along` at each corner.
function cpu(ex, ez, eye, reach) {
  const FAR = reach + 40,
    v = [],
    p = [],
    t = [];
  const fan = (poly, out) => {
    for (let i = 1; i + 1 < poly.length; i++) out.push([poly[0], poly[i], poly[i + 1]]);
  };
  const signed = q => q.reduce((a, P, i) => a + P[0] * q[(i + 1) % q.length][1] - q[(i + 1) % q.length][0] * P[1], 0) / 2;
  for (const B of houses) {
    if (Math.hypot(B.x - ex, B.z - ez) > reach + Math.hypot(B.hw, B.hd)) continue;
    if (Fog.inRoom(B, ex, ez)) {
      for (const q of Fog.roomView(B, ex, ez, FAR, true) || []) fan(signed(q) < 0 ? q.slice().reverse() : q, v);
    } else {
      for (const q of Fog.shadow(B, ex, ez, FAR)) fan(q, p);
      for (const q of Fog.roomSeen(B, ex, ez, true, 0.4)) fan(q, p);
    }
  }
  for (const f of casters) {
    if (Math.hypot(f.x - ex, f.z - ez) > reach + (f.hw != null ? Math.hypot(f.hw, f.hd) : f.r)) continue;
    const sh = Fog.shade(f, ex, ez, FAR, eye);
    if (!sh) continue;
    if (!sh.tail) {
      fan(sh, p);
      continue;
    }
    const [a, z] = sh.tail,
      dx = z[0] - a[0],
      dz = z[1] - a[1],
      L2 = dx * dx + dz * dz || 1;
    const along = q => [q[0], q[1], ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / L2];
    for (let i = 1; i + 1 < sh.length; i++) t.push([along(sh[0]), along(sh[i]), along(sh[i + 1])]);
  }
  return { v, p, t, seen: [] };
}

// fx/fogshadow.vp in JS: the same shapes, the far points 10 km out along the lines (the shader: a million units).
const INSET = 0.6,
  POST_REACH = 1.2,
  POST_SPAN = +(process.env.FOGPU_SPAN || 1.6), // (FOGPU_SPAN: a wrong number here, to see the check fail)
  SHADE_LOW = 0.5,
  FAR_OUT = 1e4;
const turned = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
function wedge(a, b, e) {
  const ab = [b[0] - a[0], b[1] - a[1]],
    ae = [e[0] - a[0], e[1] - a[1]];
  if (ab[0] * ae[1] - ab[1] * ae[0] > 0) [a, b] = [b, a];
  const far = m => {
    const d = [m[0] - e[0], m[1] - e[1]],
      l = Math.hypot(d[0], d[1]) || 1;
    return [e[0] + (d[0] / l) * FAR_OUT, e[1] + (d[1] / l) * FAR_OUT];
  };
  return [[a, b, far(b)], [a, far(b), far(a)]];
}
const rect = (h, positive) => {
  const c = [[-1, -1], positive ? [1, -1] : [-1, 1], [1, 1], [-1, -1], [1, 1], positive ? [-1, 1] : [1, -1]].map(q => [q[0] * h[0], q[1] * h[1]]);
  return [c.slice(0, 3), c.slice(3)];
};
function gpu(ex, ez, eh, reach) {
  const F = reach + 40,
    e = [ex, ez],
    v = [],
    p = [],
    t = [],
    seen = []; // kind 2: [triangles, its fragment test]
  for (const B of houses) {
    const c0 = [B.x, B.z],
      A = B.a || 0,
      hw = B.hw,
      hd = B.hd,
      Tw = B.t || 0.55;
    const P = turned([ex - B.x, ez - B.z], -A);
    const inRoom = Math.abs(P[0]) <= hw - INSET && Math.abs(P[1]) <= hd - INSET,
      inFoot = Math.abs(P[0]) <= hw + Tw && Math.abs(P[1]) <= hd + Tw;
    const ihw = hw - INSET,
      ihd = hd - INSET;
    const W = l => add(c0, turned(l, A));
    if (!inRoom) {
      const cs = [[-ihw, -ihd], [ihw, -ihd], [ihw, ihd], [-ihw, ihd]];
      for (let k = 0; k < 4; k++) p.push(...wedge(W(cs[k]), W(cs[(k + 1) % 4]), e));
      if (inFoot) p.push(...rect([ihw, ihd], false).map(tri => tri.map(W)));
      else
        for (let f = 0; f < 4; f++) {
          const ax = f === 0 ? 1 : f === 1 ? -1 : 0,
            az = f === 2 ? 1 : f === 3 ? -1 : 0;
          const h1 = f < 2 ? hw : hd,
            h2 = f < 2 ? hd : hw;
          const fX = h1 - Tw,
            fZ = h2 - Tw,
            ihX = h1 - INSET;
          const PX = ax * P[0] + az * P[1],
            PZ = -az * P[0] + ax * P[1],
            D = PX - fX;
          let lo = fX - ihX,
            hi = Math.min(POST_REACH, fX + ihX);
          const far0 = 2 * fX - POST_REACH,
            one = far0 <= hi;
          if (one) hi = fX + ihX;
          if (!(D > 1e-9)) continue;
          for (const sp of one ? [[lo, hi]] : [[lo, hi], [far0, fX + ihX]]) {
            // fx/fogshadow.fp at a point in the house's frame
            const test = l => {
              const X = ax * l[0] + az * l[1],
                Z = -az * l[0] + ax * l[1],
                d = fX - X,
                c = (Z * D + d * PZ) / (D + d);
              return !(d < sp[0] - 1e-6 || d > sp[1] + 1e-6 || Math.abs(c) > fZ || d * Math.abs(c - PZ) > POST_SPAN * D);
            };
            seen.push({ tris: rect([ihw, ihd], false).map(tri => tri.map(W)), test: (x, z) => test(turned([x - B.x, z - B.z], -A)) });
          }
        }
    } else {
      v.push(...rect([hw + Tw, hd + Tw], true).map(tri => tri.map(W)));
      const fx = hw - Tw,
        fz = hd - Tw;
      const faces = [
        [fx - Math.abs(P[0]), [fx, Math.max(-fz, P[1] - POST_SPAN)], [fx, Math.min(fz, P[1] + POST_SPAN)]],
        [fx - Math.abs(P[0]), [-fx, Math.max(-fz, P[1] - POST_SPAN)], [-fx, Math.min(fz, P[1] + POST_SPAN)]],
        [fz - Math.abs(P[1]), [Math.max(-fx, P[0] - POST_SPAN), fz], [Math.min(fx, P[0] + POST_SPAN), fz]],
        [fz - Math.abs(P[1]), [Math.max(-fx, P[0] - POST_SPAN), -fz], [Math.min(fx, P[0] + POST_SPAN), -fz]]
      ];
      for (const [n, a, b] of faces) if (n <= POST_REACH) v.push(...wedge(W(a), W(b), e));
    }
  }
  for (const f of casters) {
    const B = [f.x, f.z],
      A = f.a || 0,
      round = f.hw == null,
      R = round ? f.r * (f.type === 'hedge' ? 0.82 : 0.9) : 0,
      h = f.h > 0 ? f.h : -1;
    const l = turned([ex - f.x, ez - f.z], -A);
    let inside;
    if (round) {
      const ang = Math.atan2(l[1], l[0]),
        k = Math.floor(ang / (Math.PI / 8));
      inside = Math.hypot(l[0], l[1]) < (R * Math.cos(Math.PI / 16)) / Math.cos(ang - (k + 0.5) * (Math.PI / 8));
    } else inside = Math.abs(l[0]) < f.hw && Math.abs(l[1]) < f.hd;
    if (inside) continue;
    let m0, m1;
    if (round) {
      const dd = [f.x - ex, f.z - ez],
        dl = Math.hypot(dd[0], dd[1]) || 1,
        q = [(-dd[1] / dl) * R, (dd[0] / dl) * R];
      m0 = [B[0] - q[0], B[1] - q[1]];
      m1 = add(B, q);
    } else if (f.hw >= f.hd) {
      m0 = add(B, turned([-f.hw, 0], A));
      m1 = add(B, turned([f.hw, 0], A));
    } else {
      m0 = add(B, turned([0, -f.hd], A));
      m1 = add(B, turned([0, f.hd], A));
    }
    const low = h > 0 && eh > h + 1e-6;
    if (!low) p.push(...wedge(m0, m1, e));
    else {
      const k = Math.max(1, (eh - SHADE_LOW) / (eh - h));
      const out = m => {
        const s = Math.min(k, F / Math.max(Math.hypot(m[0] - ex, m[1] - ez), 1e-9));
        return [ex + (m[0] - ex) * s, ez + (m[1] - ez) * s];
      };
      const ta = [(m0[0] + m1[0]) / 2, (m0[1] + m1[1]) / 2],
        tz = out(ta),
        tl = [tz[0] - ta[0], tz[1] - ta[1]];
      const al = q => [q[0], q[1], ((q[0] - ta[0]) * tl[0] + (q[1] - ta[1]) * tl[1]) / Math.max(tl[0] * tl[0] + tl[1] * tl[1], 1e-12)];
      const q = [m0, m1, out(m1), out(m0)].map(al);
      t.push([q[0], q[1], q[2]], [q[0], q[2], q[3]]);
    }
  }
  return { v, p, t, seen };
}

// The render's mask (braid.render_script) on a grid: inside a room all 1 but where the v fans count; where the p fans
// (and the seen parts, against them) count not 0, 1; the short shades' fade over it.
function mask(sh, ex, ez, inside, R, step) {
  const N = Math.round((2 * R) / step),
    x0 = ex - R,
    z0 = ez - R;
  const cv = new Int16Array(N * N),
    cp = new Int16Array(N * N),
    ft = new Float32Array(N * N);
  function raster(tri, f) {
    const xs = tri.map(q => q[0]),
      zs = tri.map(q => q[1]);
    const i0 = Math.max(0, Math.floor((Math.min(...xs) - x0) / step)),
      i1 = Math.min(N - 1, Math.ceil((Math.max(...xs) - x0) / step));
    const j0 = Math.max(0, Math.floor((Math.min(...zs) - z0) / step)),
      j1 = Math.min(N - 1, Math.ceil((Math.max(...zs) - z0) / step));
    const [a, b, c] = tri,
      area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (area === 0) return;
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const x = x0 + (i + 0.5) * step,
          z = z0 + (j + 0.5) * step;
        const w0 = ((b[0] - x) * (c[1] - z) - (c[0] - x) * (b[1] - z)) / area,
          w1 = ((c[0] - x) * (a[1] - z) - (a[0] - x) * (c[1] - z)) / area,
          w2 = 1 - w0 - w1;
        if (w0 >= 0 && w1 >= 0 && w2 >= 0) f(j * N + i, Math.sign(area), w0, w1, w2, x, z);
      }
  }
  for (const tri of sh.v) raster(tri, (k, s) => (cv[k] += s));
  for (const tri of sh.p) raster(tri, (k, s) => (cp[k] += s));
  for (const S of sh.seen) for (const tri of S.tris) raster(tri, (k, s, w0, w1, w2, x, z) => S.test(x, z) && (cp[k] += s));
  for (const tri of sh.t)
    raster(tri, (k, s, w0, w1, w2) => {
      const al = w0 * tri[0][2] + w1 * tri[1][2] + w2 * tri[2][2];
      const a = Math.min(1, Math.max(0, 1 - (al - 0.33) / 0.67));
      ft[k] = ft[k] + a * (1 - ft[k]);
    });
  const out = new Float32Array(N * N);
  for (let k = 0; k < N * N; k++) {
    let m = inside ? (cv[k] !== 0 ? 0 : 1) : 0;
    if (cp[k] !== 0) m = 1;
    out[k] = m + ft[k] * (1 - m);
  }
  return out;
}

// The eyes: by houses with a door (fog.js houses), by low casters.
const eyes = [];
const B0 = houses.find(B => B.hw > 4 && B.hd > 4) || houses[0];
const at = (B, lx, lz) => add([B.x, B.z], turned([lx, lz], B.a || 0));
eyes.push(['out in the open, 6 m off a house', at(B0, B0.hw + 6, 1.3), 1.65]);
eyes.push(['outside, at a corner', at(B0, B0.hw + 2.5, B0.hd + 2), 1.65]);
const door = B0.doors && B0.doors[0];
if (door) eyes.push(['in its doorway', [door.x, door.z], 1.65]);
eyes.push(['in its room, posted at a wall', at(B0, B0.hw - 0.9, 0.4), 1.65]);
eyes.push(['in its room, in the middle', at(B0, 0.2, -0.3), 1.65]);
const low = casters.find(f => f.h > 0 && f.h < 1.5 && f.hw != null && Math.max(f.hw, f.hd) > 2);
if (low)
  for (const [name, h] of [['standing', 1.65], ['crouched', 1.05], ['lying', 0.45]])
    eyes.push([`3 m behind a ${low.h.toFixed(2)} m ${low.type}, ${name}`, at(low, 0, -(low.hd + 3)), h]);
const REACH = 106,
  R = +(process.env.FOGPU_R || 40),
  STEP = +(process.env.FOGPU_STEP || 0.25);
let worst = 0;
for (const [name, [ex, ez], eh] of eyes) {
  const inside = houses.some(B => Fog.inRoom(B, ex, ez));
  const cs = cpu(ex, ez, eh, REACH),
    gs = gpu(ex, ez, eh, REACH);
  const a = mask(cs, ex, ez, inside, R, STEP),
    b = mask(gs, ex, ez, inside, R, STEP);
  const shaded = m => (100 * m.reduce((n, x) => n + (x > 0.5 ? 1 : 0), 0)) / m.length;
  let diff = 0,
    soft = 0;
  for (let k = 0; k < a.length; k++) {
    const d = Math.abs(a[k] - b[k]);
    if (d > 0.5) diff++;
    else if (d > 0.02) soft++;
  }
  const share = (100 * diff) / a.length;
  worst = Math.max(worst, share);
  console.log(`${name} [${cs.p.length}/${cs.v.length}/${cs.t.length} vs ${gs.p.length}/${gs.v.length}/${gs.t.length}+${gs.seen.length} seen; shaded ${shaded(a).toFixed(1)}% vs ${shaded(b).toFixed(1)}%]: ${share.toFixed(3)}% of the ground within ${R} m comes out the other way, ${((100 * soft) / a.length).toFixed(3)}% fades differently`);
}
assert.ok(worst < 0.05, "the GPU shade is the CPU one but along roomSeen's sampled curves");

// The bundle: with fogGpu the moments carry the eye's height and his hole, the geometry goes once; the tick's text.
const vm = require('node:vm');
const { bundle, roleBooks } = require('./live.cjs');
const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlases[book].factions[side].clips)) sheets.push({ book, file: c.file, clip: c });
}
for (const [scenario, man] of [['metropolitan', 'us-s2-m1'], ['meeting', 'us-s0-m1']]) {
  const arm = fogGpu => {
    const opts = { ...require('./export.cjs').labOptions(), scenario, seed: 7, destruction: true, trueFlight: true };
    const tick = vm.runInNewContext(bundle(opts, { sheets, atlases }))('{}');
    const out = [];
    for (let i = 0; i < 10; i++) {
      const pl = { now: i * 100, next: i === 0, id: i === 0 ? man : undefined, mz: i > 2 ? 1 : 0, turn: i % 3 ? 0 : 0.2 };
      const raw = tick(JSON.stringify({ pl, views: 6, fogReuse: true, fog: 111, fogEach: true, fogGpu: fogGpu || undefined }));
      out.push({ f: JSON.parse(raw), kb: raw.length / 1024 });
    }
    return out;
  };
  const before = arm(false),
    after = arm(true);
  const geo = after.filter(t => t.f.fogGeo);
  assert.equal(geo.length, 1, `${scenario}: the geometry goes once`);
  assert.ok(before.every(t => !t.f.fogGeo));
  for (const t of after)
    for (const v of t.f.views || []) assert.ok(v.f == null || v.f === 1 || (v.f.g === 1 && !v.f.p && !v.f.v && !v.f.t), 'a light moment');
  const avg = (list, f) => list.slice(1).reduce((a, t) => a + f(t), 0) / (list.length - 1);
  const fogKb = t => (t.f.views || []).reduce((a, v) => a + JSON.stringify(v.f === undefined ? null : v.f).length, 0) / 1024;
  console.log(
    `${scenario} (${man}): fog in the moments ${avg(before, fogKb).toFixed(1)} -> ${avg(after, fogKb).toFixed(2)} KB a tick, ` +
      `the tick ${avg(before, t => t.kb).toFixed(1)} -> ${avg(after, t => t.kb).toFixed(1)} KB; the geometry once: ` +
      `${(JSON.stringify(geo[0].f.fogGeo).length / 1024).toFixed(1)} KB (${geo[0].f.fogGeo.h.length} houses, ${geo[0].f.fogGeo.c.length} casters)`
  );
}

// fogpu.lua (Fengari): the meshes' corners from the geometry, each frame's uniforms and whether he is in a room.
{
  const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const run = text => {
    if (lauxlib.luaL_dostring(L, to_luastring(text))) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
    return lua.lua_gettop(L) ? to_jsstring(lua.lua_tostring(L, -1)) : '';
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
FOGPU.init({p = "p", t = "t", v = "v"})`);
  const g = JSON.stringify({ h: houses.slice(0, 3).map(B => [B.x, B.z, B.a || 0, B.hw, B.hd, B.t || 0.55]), c: [[0, 10, 10, 0, 3, 0.3, 1.3], [1, 20, 20, 0, 2, -1, -1]] });
  const B = houses[0],
    inside = at(B, 0.2, -0.3),
    out = [B.x + 1000, B.z]; // (no house there)
  const got = run(`
local g = ${g.replace(/\[/g, '{').replace(/\]/g, '}').replace(/"(\w+)":/g, '$1=')}
FOGPU.build(g, 2.048)
local a = FOGPU.frame(${inside[0]}, ${inside[1]}, 1.65, 146, 2.048, true)
local e = SET["pu_eye"]
local b = FOGPU.frame(${out[0]}, ${out[1]}, 1.65, 146, 2.048, true)
local c = FOGPU.frame(${inside[0]}, ${inside[1]}, 1.65, 146, 2.048, false)
local built = {MESH.p.n, MESH.t.n, MESH.v.n, MESH.p.s.geo2[3], MESH.p.s.geo2[4], MESH.p.s.geo2[24 * 4 + 3],
    tostring(a), tostring(b), tostring(c), e[3], e[4], SET["pu_fog"][1]}
FOGPU.build(nil, 2.048)
built[#built + 1] = MESH.p.n
built[#built + 1] = MESH.p.s.geo2[3]
return table.concat(built, " ")`).split(' ');
  assert.deepEqual(got.slice(0, 3).map(Number), [3 * 13 * 6 + 2 * 6, 2 * 6, 3 * 5 * 6], 'corners a mesh');
  assert.deepEqual(got.slice(3, 6).map(Number), [0, 0, 1], 'a house: its edges, then its whole room');
  assert.deepEqual(got.slice(6, 9), ['true', 'false', 'false'], 'in a room, out of it, the shade off');
  assert.deepEqual(got.slice(9, 12).map(Number), [1.65, 146, 0], 'the eye height and far, and off after the last');
  assert.deepEqual(got.slice(12).map(Number), [3, 7], 'none: one triangle of no shape');
  console.log('fogpu.lua: the meshes from the geometry, the uniforms, in a room or not');
}
console.log('fogpu-test: ok');
