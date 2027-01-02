// Called inside the generated game, after battle.js's helpers exist. No timers, DOM or Node dependencies.
/* The Lab's battle effects (lab.js drawFrame: marks, pools, scars, objectives, effects, tracers, grenades,
   smokes, strikes, debris), drawn by the Lab's own code onto a recording canvas that turns every fill, stroke
   and picture into triangles for the game's meshes. The Lab draws them in its map frame (xy: east right,
   north up the screen, `scale` px a metre); here that frame's origin is the map's (0, 0), so a point's metres
   are (X / scale, -Y / scale). The game draws each layer at its place among the tiles and the men:
     u  under the 'over' tiles: ground strikes, marks, blood pools and drag trails
     e  over them, under the men: scars, objectives' rings, effects, grenades
     s  over the men: smokes (smokeOver)
     w  over the tops (the render's roof pass): wall strikes, flying debris
     a  added light (the canvas's 'lighter'): none of the above today, kept for the Lab's combat-art tracer
   A layer is a list of records: triangles (with the fx atlas's u, v), discs and rings (see vert, disc, ring),
   in metres and colours 0-1. Tracers fly per frame in the game (lab.js drawTracers), from the descriptors
   launchTracer makes here. */

/* The fx atlas (live.cjs fxAtlas): the combat decals (1024 square) at the top, the damage fragments (720
   square) under them, the same fragments regraded for winter beside those, climate.js's two hazes (320 x 160:
   its mist's, its other weathers'), grenades, debris and a white sample for flat colour. The game loads it bottom-up
   (flip_vertically), so v counts up from the image's last row. */
const FX_ATLAS = {
  w: 1024 + 720,
  h: 2048,
  decals: [0, 0],
  damage: [0, 1024],
  winter: [720, 1024],
  grenades: [1064, 352],
  sites: [0, 1744],
  debris: [1448, 1032],
  burst: [1024, 720],
  satchel: [1040, 880],
  wisp: [1264, 880],
  haze: { mist: [1024, 0], other: [1024, 160] }
};
FX_ATLAS.white = [1024 + 360, 512]; // between the grenade columns (live.cjs)

function fxColor(css) {
  if (typeof css !== 'string') return [0, 0, 0, 1];
  css = css.trim();
  if (css[0] === '#') {
    let h = css.slice(1);
    if (h.length === 3 || h.length === 4)
      h = h
        .split('')
        .map(c => c + c)
        .join('');
    const n = k => parseInt(h.slice(k, k + 2), 16) / 255;
    return [n(0), n(2), n(4), h.length >= 8 ? n(6) : 1];
  }
  const m = /rgba?\(([^)]*)\)/.exec(css);
  if (!m) return [0, 0, 0, 1];
  const p = m[1].split(',').map(Number);
  return [p[0] / 255, p[1] / 255, p[2] / 255, p.length > 3 ? p[3] : 1];
}

// An atlas rectangle is two triangles in the target Defold mesh.
// Keep the same corner order, quantization and adjacent record batching
// for direct sprites and the remaining recorded artwork.
function fxQuad(list, scale, pack, alpha, origin, sx, sy, w, h, points, tint) {
  // The tiny crew frames need sub-texel UVs. Retain the original precision for every other record.
  const precision = tint ? 100000 : 1000;
  const round = v => Math.round(v * precision) / precision;
  const u0 = round((origin[0] + sx) / FX_ATLAS.w),
    u1 = round((origin[0] + sx + w) / FX_ATLAS.w);
  const v0 = round(1 - (origin[1] + sy) / FX_ATLAS.h),
    v1 = round(1 - (origin[1] + sy + h) / FX_ATLAS.h);
  const opacity = round(alpha);
  if (pack && origin === FX_ATLAS.grenades) {
    const quad = [8, u0, v0, u1, v1, opacity];
    for (const [x, y] of points) quad.push(Math.round((x / scale) * 100), Math.round((-y / scale) * 100));
    list.push(quad);
    return;
  }
  let record = list[list.length - 1];
  if (!record || record[0] !== 0) list.push((record = [0]));
  for (const i of [0, 1, 2, 0, 2, 3]) {
    const [x, y] = points[i];
    record.push(
      Math.round((x / scale) * 100) / 100,
      Math.round((-y / scale) * 100) / 100,
      i === 1 || i === 2 ? u1 : u0,
      i < 2 ? v0 : v1,
      tint ? tint[0] : 1,
      tint ? tint[1] : 1,
      tint ? tint[2] : 1,
      opacity
    );
  }
}

// Flat quads use the solid atlas texel. Packed frames leave its UV to fx.lua.
function fxSolidQuad(list, scale, pack, color, opacity, points) {
  const type = pack ? 4 : 0;
  let record = list[list.length - 1];
  if (!record || record[0] !== type) list.push((record = [type]));
  const a = Math.round(opacity * 1000) / 1000;
  for (const i of [0, 1, 2, 0, 2, 3]) {
    const [x, y] = points[i];
    record.push(Math.round((x / scale) * 100) / 100, Math.round((-y / scale) * 100) / 100);
    if (!pack) record.push(FX_ATLAS.white[0] / FX_ATLAS.w, 1 - FX_ATLAS.white[1] / FX_ATLAS.h);
    record.push(color[0], color[1], color[2], a);
  }
}

function fxRgb(css) {
  return fxColor(css)
    .slice(0, 3)
    .map(c => Math.round(c * 1000) / 1000);
}

// The retained light has one linear ramp and two triangles per band.
// Its coordinates are already in metres. No view transform or clipping
// at the coincident colour stops is needed.
function fxBeam({ x, z, length, halfWidth, start, end, bands }) {
  const record = [0],
    near = fxColor(start),
    far = fxColor(end),
    u = FX_ATLAS.white[0] / FX_ATLAS.w,
    v = 1 - FX_ATLAS.white[1] / FX_ATLAS.h;
  const r2 = n => Math.round(n * 100) / 100,
    r3 = n => Math.round(n * 1000) / 1000;
  function vertex(a, b, c, alpha) {
    record.push(r2(a), r2(b), u, v, r3(c[0]), r3(c[1]), r3(c[2]), r3(c[3] * alpha));
  }
  for (const { spread, alpha } of bands) {
    vertex(x, z + halfWidth, near, alpha);
    vertex(x + length, z + spread, far, alpha);
    vertex(x + length, z - spread, far, alpha);
    vertex(x, z + halfWidth, near, alpha);
    vertex(x + length, z - spread, far, alpha);
    vertex(x, z - halfWidth, near, alpha);
  }
  return [record];
}

// Defold ring command in world metres, independent of the path recorder.
function fxRing(x, z, radius, width, color, alpha) {
  const round = v => Math.round(v * 1000) / 1000;
  return [
    2,
    Math.round(x * 100) / 100,
    Math.round(z * 100) / 100,
    round(radius),
    round(width),
    round(color[0]),
    round(color[1]),
    round(color[2]),
    round(color[3] * alpha)
  ];
}

// One record per hand cloud. Untyped effects and ?smokeArt=0 keep the seven gradients.
function smokeEase(t) {
  const u = Math.max(0, Math.min(t, 1));
  return u * u * (3 - 2 * u);
}

function fxSmoke(list, smokes, scale, art, wind = 0) {
  if (!smokes.length) return;
  const round = v => Math.round(v * 1000) / 1000;
  const core = [214, 217, 208].map(v => round(v / 255));
  const middle = [196, 200, 190].map(v => round(v / 255));
  const edge = [190, 195, 185].map(v => round(v / 255));
  for (let si = 0; si < smokes.length; si++) {
    const sm = smokes[si];
    if (art && (sm.still || sm.look)) {
      const kind = sm.still ? 3 : sm.look === 'M15' ? 1 : sm.look === 'AN-M8' ? 2 : 4;
      // The comparison film's visual half-extents, in world units. Never change the simulation radius.
      const age = sm.age || 0,
        duration = sm.max || age + sm.life;
      let rx,
        rz,
        opacity,
        growth,
        x = sm.x,
        z = sm.z,
        angle = 0;
      if (kind === 1) {
        growth = 1 - Math.exp(-5.7 * age);
        rx = 10.65 * growth * (1 + 0.095 * smokeEase(age / 10));
        rz = rx * 0.93;
        x += 0.7 * Math.sin(age * 0.25);
        z += 1.75 * smokeEase(age / 8);
        opacity = (0.99 - 0.45 * smokeEase((age - 2) / 15)) * smokeEase(sm.life / (duration * 0.6));
      } else if (kind === 3) {
        growth = 1 - Math.exp(-8.5 * age);
        rx = 6.55 * growth;
        rz = 6 * growth;
        opacity = smokeEase(sm.life / (duration * 0.67));
      } else {
        const slow = kind === 4,
          knee = 1 - Math.exp(-age / 2.6);
        growth = smokeEase(age / (slow ? 29 : 25));
        rx = 2.22 * knee + growth * (slow ? 12.85 : 17.4);
        rz = 1.8 * knee + growth * (slow ? 5.6 : 6.65);
        angle = wind;
        // Offset downwind from the existing cloud. Its anchor already includes the battle drift.
        x += rx * 0.6 * Math.cos(angle);
        z += rx * 0.6 * Math.sin(angle);
        opacity = (0.33 + 0.65 * smokeEase(age / (slow ? 10 : 8))) * smokeEase(sm.life / 22);
      }
      const phase = (duration * 2.39996) % 6.283;
      list.push([
        10,
        round(x),
        round(z),
        round(rx),
        kind,
        round(age),
        // A negative phase tags smokeCraft's dense rim without another vertex attribute.
        sm.full ? -1 - round(phase) : round(phase),
        round(opacity),
        round(rz),
        round(angle)
      ]);
      continue;
    }
    const sp = [sm.x * scale, -sm.z * scale],
      build = Math.min(1, (sm.age || 99) / (sm.grow || 6.5)),
      fade = Math.min(1, sm.life / (sm.still ? 3 : 8)),
      alpha = (sm.alpha || 0.62) * Math.min(1, 0.35 + build) * fade,
      R = sm.r * scale;
    for (let pf = 0; pf < 7; pf++) {
      const ang = pf * 2.39996 + si,
        rr = pf === 0 ? 0 : R * (0.35 + 0.08 * (pf % 3)),
        px = sp[0] + Math.cos(ang + (sm.age || 0) * 0.05) * rr,
        py = sp[1] + Math.sin(ang + (sm.age || 0) * 0.05) * rr,
        // An AN-M8's cloud is one full body to its rim (smokeCraft); any other thins out from its middle.
        body = pf === 0 && sm.full,
        pr = R * (body ? 1.05 : pf === 0 ? 0.75 : 0.55);
      // Concentric smoke is already a Defold disc. Preserve stop positions
      // and the original three-decimal CSS alpha quantization.
      const inner = pr * 0.1,
        outer = Math.max(1, pr),
        stop = t => round((inner + t * (outer - inner)) / scale);
      const radius = round(outer / scale);
      list.push([
        1,
        Math.round((px / scale) * 100) / 100,
        Math.round((-py / scale) * 100) / 100,
        radius,
        radius,
        0,
        stop(0),
        ...core,
        Number(alpha.toFixed(3)),
        stop(0.7),
        ...middle,
        Number((alpha * (body ? 1 : 0.7)).toFixed(3)),
        stop(1),
        ...edge,
        0
      ]);
    }
  }
}

// Shared tessellation for the remaining paths and direct wing meshes.
function fxStrokeQuad(p, q, hw) {
  const dx = q[0] - p[0],
    dy = q[1] - p[1],
    L = Math.hypot(dx, dy);
  if (L < 1e-6) return null;
  // A small overlap at the joins, so a curve's segments leave no gaps.
  const ux = dx / L,
    uy = dy / L,
    ex = ux * Math.min(hw, L) * 0.5,
    ey = uy * Math.min(hw, L) * 0.5,
    nx = -uy * hw,
    ny = ux * hw;
  const a = [p[0] - ex + nx, p[1] - ey + ny],
    b = [p[0] - ex - nx, p[1] - ey - ny],
    c = [q[0] + ex - nx, q[1] + ey - ny],
    d = [q[0] + ex + nx, q[1] + ey + ny];
  return [a, b, c, d];
}

function fxCurve(pts, m, scale, T, qx, qy, x, y) {
  // The control and end points in user space; the start is the last point, back from the screen.
  const det = m[0] * m[3] - m[1] * m[2] || 1,
    last = pts[pts.length - 1],
    lx = last[0] - m[4],
    ly = last[1] - m[5],
    sx = (m[3] * lx - m[2] * ly) / det,
    sy = (-m[1] * lx + m[0] * ly) / det,
    n = Math.max(4, Math.min(24, Math.ceil((Math.hypot(x - sx, y - sy) * scale) / 3)));
  for (let i = 1; i <= n; i++) {
    const t = i / n,
      u = 1 - t;
    pts.push(T(u * u * sx + 2 * u * t * qx + t * t * x, u * u * sy + 2 * u * t * qy + t * t * y));
  }
}

// The first sky layer is a pair of curved wings per visible bird.
// Preserve the adaptive subdivision, edge overlap and flat UV batching.
function fxBirds(list, traces, xy, view, time, pack) {
  const s = view.ppm;
  traces.eachBird(xy, view, time, ([x, y], angle, alpha, wing) => {
    const c = s * Math.cos(angle),
      d = s * Math.sin(angle);
    const m = [c, d, -d, c, x, y];
    const unit = Math.sqrt(c * c + d * d);
    const point = (a, b) => [c * a - d * b + x, d * a + c * b + y];
    const { span, bend, rise } = traces.birdStyle;
    const pts = [point(-span, wing)];
    fxCurve(pts, m, unit, point, -bend, rise, 0, 0);
    fxCurve(pts, m, unit, point, bend, rise, span, wing);
    const hw = (traces.birdStyle.width * unit) / 2;
    const color = fxRgb(traces.birdStyle.color);
    for (let i = 1; i < pts.length; i++) {
      const quad = fxStrokeQuad(pts[i - 1], pts[i], hw);
      if (quad) fxSolidQuad(list, s, pack, color, alpha, quad);
    }
  });
}

/* A canvas that records. Supports what the effects use: the transform stack, globalAlpha and 'lighter',
   paths of lines, arcs, ellipses and rects (convex, as these are), fills and strokes in a colour or a linear
   or radial gradient, fillRect / strokeRect, and drawImage from the atlas's sheets, the Lab's sprite sheets
   (artCanvasHost: [3, key, then the vertices as in 0], key the sheet and its grade) and pictures (canvases
   the Lab's modules made: their own records, placed). fine: a picture's own recorder (only triangles, its
   images in a grid of them, so that a later 'destination-in' gradient can mask them vertex by vertex). */
function createRecorder(fine, pack) {
  const lists = { u: [], e: [], s: [], w: [], a: [], x: [], j: [], y: [] };
  let layer = 'u',
    st = { m: [1, 0, 0, 1, 0, 0], alpha: 1, op: 'source-over', fill: '#000', stroke: '#000', lw: 1 };
  const stack = [];
  let subs = [],
    cur = null;
  const out = () => lists[st.op === 'lighter' ? 'a' : layer];
  const T = (x, y) => {
    const m = st.m;
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  };
  const unitScale = () => Math.sqrt(Math.abs(st.m[0] * st.m[3] - st.m[1] * st.m[2])) || 1;
  // Screen point to the game's vertex: metres (x, z), the atlas's white block, a colour.
  let S = 1;
  const r3 = v => Math.round(v * 1000) / 1000;
  // Consecutive triangles go into one record: [0, then x, z, u, v, r, g, b, a a vertex]; on a sprite sheet,
  // [3, its key, then the same]. pack (the game's frame, battle.js view.pack): flat colour on the white block
  // as [4, then x, z, r, g, b, a a vertex], the white block's u, v left to the game (fx.lua), and other u, v
  // to 1/100000 (under a 50th of an fx atlas px), so the tick's text is shorter.
  function vert(list, p, uv, c, key) {
    let rec = list[list.length - 1];
    if (pack && !key && uv[0] === WHITE[0] && uv[1] === WHITE[1]) {
      if (!rec || rec[0] !== 4) list.push((rec = [4]));
      rec.push(
        Math.round((p[0] / S) * 100) / 100,
        Math.round((-p[1] / S) * 100) / 100,
        r3(c[0]),
        r3(c[1]),
        r3(c[2]),
        r3(c[3] * st.alpha)
      );
      return;
    }
    if (pack) uv = [Math.round(uv[0] * 1e5) / 1e5, Math.round(uv[1] * 1e5) / 1e5];
    if (key) {
      if (!rec || rec[0] !== 3 || rec[1] !== key) list.push((rec = [3, key]));
    } else if (!rec || rec[0] !== 0) list.push((rec = [0]));
    rec.push(
      Math.round((p[0] / S) * 100) / 100,
      Math.round((-p[1] / S) * 100) / 100,
      uv[0],
      uv[1],
      r3(c[0]),
      r3(c[1]),
      r3(c[2]),
      r3(c[3] * st.alpha)
    );
  }
  const WHITE = [FX_ATLAS.white[0] / FX_ATLAS.w, 1 - FX_ATLAS.white[1] / FX_ATLAS.h];
  // A gradient: its colour at a screen point (its coordinates are in the user space it is filled in).
  function paintAt(style, p) {
    if (!style || typeof style === 'string') return style ? style.__c || fxColor(style) : [0, 0, 0, 1];
    const g = style,
      m = st.m,
      det = m[0] * m[3] - m[1] * m[2] || 1,
      px = p[0] - m[4],
      py = p[1] - m[5],
      x = (m[3] * px - m[2] * py) / det,
      y = (-m[1] * px + m[0] * py) / det;
    let t;
    if (g.type === 'linear') {
      const dx = g.x1 - g.x0,
        dy = g.y1 - g.y0,
        L = dx * dx + dy * dy || 1;
      t = ((x - g.x0) * dx + (y - g.y0) * dy) / L;
    } else {
      // Concentric, as every radial gradient here is (the outer centre is the inner's).
      const d = Math.hypot(x - g.x1, y - g.y1);
      t = (d - g.r0) / (g.r1 - g.r0 || 1);
    }
    const s = g.stops;
    if (!s.length) return [0, 0, 0, 0];
    if (t <= s[0][0]) return s[0][1];
    for (let i = 1; i < s.length; i++)
      if (t <= s[i][0]) {
        const a = s[i - 1],
          b = s[i],
          k = (t - a[0]) / (b[0] - a[0] || 1);
        return a[1].map((v, j) => v + (b[1][j] - v) * k);
      }
    return s[s.length - 1][1];
  }
  function gradient(type, a) {
    const g =
      type === 'linear'
        ? { type, x0: a[0], y0: a[1], x1: a[2], y1: a[3], stops: [] }
        : { type, x0: a[0], y0: a[1], r0: a[2], x1: a[3], y1: a[4], r1: a[5], stops: [] };
    g.addColorStop = (o, c) => {
      g.stops.push([o, fxColor(c)]);
      g.stops.sort((p, q) => p[0] - q[0]);
    };
    return g;
  }
  // A convex polygon (screen points) filled: a fan, in rings where a gradient needs its stops kept.
  function fillPoly(poly, style) {
    if (poly.length < 3) return;
    const list = out();
    if (typeof style === 'string' || !style) {
      const c = paintAt(style, poly[0]);
      for (let i = 1; i + 1 < poly.length; i++)
        for (const p of [poly[0], poly[i], poly[i + 1]]) vert(list, p, WHITE, c);
      return;
    }
    if (style.type === 'linear') return linearPoly(poly, style, list);
    let cx = 0,
      cy = 0;
    for (const p of poly) {
      cx += p[0];
      cy += p[1];
    }
    cx /= poly.length;
    cy /= poly.length;
    // Ring fractions: the stops' distances for a radial gradient about this centre, else quarters.
    let rings = [0.25, 0.5, 0.75];
    if (style.type === 'radial') {
      const c = T(style.x1, style.y1),
        R = Math.max(...poly.map(p => Math.hypot(p[0] - cx, p[1] - cy))) || 1,
        k = unitScale();
      if (Math.hypot(c[0] - cx, c[1] - cy) < 0.05 * R) {
        cx = c[0];
        cy = c[1];
        rings = style.stops
          .map(s => ((style.r0 + s[0] * (style.r1 - style.r0)) * k) / R)
          .concat([(style.r0 * k) / R]);
      }
    }
    rings = [...new Set(rings.filter(f => f > 0.001 && f < 0.999).map(f => Math.round(f * 1e4) / 1e4))].sort(
      (p, q) => p - q
    );
    rings.push(1);
    const at = (p, f) => [cx + (p[0] - cx) * f, cy + (p[1] - cy) * f];
    const centre = [cx, cy];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i],
        q = poly[(i + 1) % poly.length];
      let f0 = 0;
      for (const f of rings) {
        const a0 = at(p, f0),
          b0 = at(q, f0),
          a1 = at(p, f),
          b1 = at(q, f);
        if (f0 === 0) for (const v of [centre, a1, b1]) vert(list, v, WHITE, paintAt(style, v));
        else for (const v of [a0, a1, b1, a0, b1, b0]) vert(list, v, WHITE, paintAt(style, v));
        f0 = f;
      }
    }
  }
  /* A convex polygon in a linear gradient, exactly: cut into bands at the stops (between two the colour is
     linear in the plane, as the triangles' own), each filled as a fan. */
  function linearPoly(poly, style, list) {
    const m = st.m,
      det = m[0] * m[3] - m[1] * m[2] || 1,
      dx = style.x1 - style.x0,
      dy = style.y1 - style.y0,
      L = dx * dx + dy * dy || 1;
    // The gradient's t at a screen point, through the user space it is in (affine, so linear in the plane).
    const tAt = q => {
      const px = q[0] - m[4],
        py = q[1] - m[5],
        x = (m[3] * px - m[2] * py) / det,
        y = (-m[1] * px + m[0] * py) / det;
      return ((x - style.x0) * dx + (y - style.y0) * dy) / L;
    };
    const cuts = [-Infinity, ...style.stops.map(s => s[0]), Infinity];
    const clip = (pts, keep) => {
      const res = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i],
          b = pts[(i + 1) % pts.length],
          ka = keep(a),
          kb = keep(b);
        if (ka >= 0) res.push(a);
        if (ka >= 0 !== kb >= 0) {
          const f = ka / (ka - kb);
          res.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
        }
      }
      return res;
    };
    for (let i = 0; i + 1 < cuts.length; i++) {
      let band = poly;
      if (cuts[i] > -Infinity) band = clip(band, q => tAt(q) - cuts[i]);
      if (cuts[i + 1] < Infinity && band.length) band = clip(band, q => cuts[i + 1] - tAt(q));
      if (band.length < 3) continue;
      for (let k = 1; k + 1 < band.length; k++)
        for (const q of [band[0], band[k], band[k + 1]]) vert(list, q, WHITE, paintAt(style, q));
    }
  }
  function strokePoly(poly, closed, style) {
    const list = out(),
      hw = (st.lw * unitScale()) / 2,
      n = poly.length;
    for (let i = 0; i + 1 < n + (closed ? 1 : 0); i++) {
      const quad = fxStrokeQuad(poly[i], poly[(i + 1) % n], hw);
      if (!quad) continue;
      const [a, b, c, d] = quad;
      for (const v of [a, b, c, a, c, d]) vert(list, v, WHITE, paintAt(style, v));
    }
  }
  /* [1, x, z, rx, ry, turn, then radius, r, g, b, a a stop]: an ellipse filled in a colour, or in a radial
     gradient about its centre (stops at their radii, metres; past the last, its colour). */
  function disc(e, style) {
    const m = e.m,
      k = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1,
      c = [m[0] * e.x + m[2] * e.y + m[4], m[1] * e.x + m[3] * e.y + m[5]],
      R = Math.max(e.rx, e.ry) * k;
    const stops = [];
    const r2 = v => Math.round(v * 1000) / 1000;
    if (!style || typeof style === 'string') {
      const col = paintAt(style, c);
      stops.push(0, r3(col[0]), r3(col[1]), r3(col[2]), r3(col[3] * st.alpha));
    } else if (style.type === 'radial' && e.rx === e.ry) {
      const gc = T(style.x1, style.y1),
        gk = unitScale();
      if (Math.hypot(gc[0] - c[0], gc[1] - c[1]) > 0.05 * R + 0.01) return false;
      for (const [o, col] of style.stops)
        stops.push(
          r2(((style.r0 + o * (style.r1 - style.r0)) * gk) / S),
          r3(col[0]),
          r3(col[1]),
          r3(col[2]),
          r3(col[3] * st.alpha)
        );
    } else return false;
    out().push(
      [
        1,
        Math.round((c[0] / S) * 100) / 100,
        Math.round((-c[1] / S) * 100) / 100,
        r2((e.rx * k) / S),
        r2((e.ry * k) / S),
        r2(-(Math.atan2(m[1], m[0]) + e.rot))
      ].concat(stops)
    );
    return true;
  }
  // [2, x, z, radius, width, r, g, b, a]: a circle stroked in a colour (metres).
  function ring(e, style) {
    if (e.rx !== e.ry || (style && typeof style !== 'string')) return false;
    const m = e.m,
      k = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1,
      c = [m[0] * e.x + m[2] * e.y + m[4], m[1] * e.x + m[3] * e.y + m[5]],
      col = paintAt(style, c);
    out().push(fxRing(c[0] / S, -c[1] / S, (e.rx * k) / S, (st.lw * k) / S, col, st.alpha));
    return true;
  }
  function arcPoints(x, y, rx, ry, rot, a0, a1, ccw) {
    let sweep = a1 - a0;
    if (ccw) {
      if (sweep > 0) sweep = (sweep % (2 * Math.PI)) - 2 * Math.PI;
      if (sweep === 0 && a1 !== a0) sweep = -2 * Math.PI;
    } else if (sweep < 0) sweep = (sweep % (2 * Math.PI)) + 2 * Math.PI;
    sweep = Math.max(-2 * Math.PI, Math.min(2 * Math.PI, sweep));
    const rs = Math.max(rx, ry) * unitScale(),
      n = Math.max(6, Math.min(72, Math.ceil((Math.abs(sweep) * Math.sqrt(Math.max(1, rs))) / 0.5)));
    const cr = Math.cos(rot),
      sr = Math.sin(rot),
      pts = [];
    for (let i = 0; i <= n; i++) {
      const a = a0 + (sweep * i) / n,
        ex = Math.cos(a) * rx,
        ey = Math.sin(a) * ry;
      pts.push(T(x + ex * cr - ey * sr, y + ex * sr + ey * cr));
    }
    if (Math.abs(Math.abs(sweep) - 2 * Math.PI) < 1e-9) pts.pop();
    return pts;
  }
  // A sprite sheet's part (its pixels rows bottom-up in the game: v up from its last row), in a grid of
  // triangles in a picture.
  function artImage(img, sx, sy, sw, sh, dx, dy, dw, dh) {
    const W = img.width,
      H = img.height,
      key = img.__art.key,
      list = out(),
      c = [1, 1, 1, 1],
      n = fine ? 8 : 1,
      r5 = v => Math.round(v * 1e5) / 1e5;
    const at = (i, j) => [
      T(dx + (dw * i) / n, dy + (dh * j) / n),
      [r5((sx + (sw * i) / n) / W), r5(1 - (sy + (sh * j) / n) / H)]
    ];
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const a = at(i, j),
          b = at(i + 1, j),
          d = at(i + 1, j + 1),
          e = at(i, j + 1);
        for (const [p, uv] of [a, b, d, a, d, e]) vert(list, p, uv, c, key);
      }
  }
  // A picture's mask: every vertex so far keeps the gradient's (or colour's) alpha there.
  function mask(style) {
    for (const k of Object.keys(lists))
      for (const rec of lists[k]) {
        if (rec[0] !== 0 && rec[0] !== 3) continue;
        for (let i = rec[0] === 3 ? 2 : 1; i < rec.length; i += 8) {
          const p = [rec[i] * S, -rec[i + 1] * S];
          rec[i + 7] = r3(rec[i + 7] * paintAt(style, p)[3] * st.alpha);
        }
      }
  }
  /* A picture placed: its part (sx, sy, sw, sh, its px) over the rect (dx, dy, dw, dh), its records' triangles
     carried over in this canvas's transform and alpha. */
  function placePicture(pic, sx, sy, sw, sh, dx, dy, dw, dh) {
    const rec = pic.__picture,
      kx = dw / (sw || 1),
      ky = dh / (sh || 1);
    for (const k of Object.keys(rec.lists))
      for (const r of rec.lists[k]) {
        if (r[0] !== 0 && r[0] !== 3) continue;
        const key = r[0] === 3 ? r[1] : null,
          list = lists[k === 'a' || st.op === 'lighter' ? 'a' : layer];
        for (let i = key ? 2 : 1; i < r.length; i += 8) {
          // Its records are in its px with y down as (x, -y).
          const p = T(dx + (r[i] - sx) * kx, dy + (-r[i + 1] - sy) * ky);
          vert(list, p, [r[i + 2], r[i + 3]], [r[i + 4], r[i + 5], r[i + 6], r[i + 7]], key);
        }
      }
  }
  const g = {
    lists,
    get layer() {
      return layer;
    },
    set layer(v) {
      layer = v;
    },
    set metre(v) {
      S = v;
    },
    get globalAlpha() {
      return st.alpha;
    },
    set globalAlpha(v) {
      st.alpha = v;
    },
    get globalCompositeOperation() {
      return st.op;
    },
    set globalCompositeOperation(v) {
      st.op = v;
    },
    get fillStyle() {
      return st.fill;
    },
    set fillStyle(v) {
      st.fill = v;
    },
    get strokeStyle() {
      return st.stroke;
    },
    set strokeStyle(v) {
      st.stroke = v;
    },
    get lineWidth() {
      return st.lw;
    },
    set lineWidth(v) {
      st.lw = v;
    },
    lineCap: 'butt',
    font: '',
    imageSmoothingEnabled: true,
    setLineDash() {},
    save() {
      stack.push(Object.assign({}, st, { m: st.m.slice() }));
    },
    restore() {
      if (stack.length) st = stack.pop();
    },
    setTransform(a, b, c, d, e, f) {
      st.m = [a, b, c, d, e, f];
    },
    transform(a, b, c, d, e, f) {
      const m = st.m;
      st.m = [
        m[0] * a + m[2] * b,
        m[1] * a + m[3] * b,
        m[0] * c + m[2] * d,
        m[1] * c + m[3] * d,
        m[0] * e + m[2] * f + m[4],
        m[1] * e + m[3] * f + m[5]
      ];
    },
    translate(x, y) {
      g.transform(1, 0, 0, 1, x, y);
    },
    rotate(a) {
      const c = Math.cos(a),
        s = Math.sin(a);
      g.transform(c, s, -s, c, 0, 0);
    },
    scale(x, y) {
      g.transform(x, 0, 0, y, 0, 0);
    },
    createLinearGradient(...a) {
      return gradient('linear', a);
    },
    createRadialGradient(...a) {
      return gradient('radial', a);
    },
    beginPath() {
      subs = [];
      cur = null;
    },
    moveTo(x, y) {
      cur = { pts: [T(x, y)], closed: false, ell: null };
      subs.push(cur);
    },
    lineTo(x, y) {
      if (!cur) return g.moveTo(x, y);
      cur.ell = null;
      cur.pts.push(T(x, y));
    },
    closePath() {
      if (cur) cur.closed = true;
    },
    quadraticCurveTo(qx, qy, x, y) {
      if (!cur) g.moveTo(qx, qy);
      cur.ell = null;
      fxCurve(cur.pts, st.m, unitScale(), T, qx, qy, x, y);
    },
    arc(x, y, r, a0, a1, ccw) {
      g.ellipse(x, y, r, r, 0, a0, a1, ccw);
    },
    ellipse(x, y, rx, ry, rot, a0, a1, ccw) {
      const pts = arcPoints(x, y, rx, ry, rot, a0, a1, ccw);
      if (!cur) {
        cur = { pts: [], closed: false };
        subs.push(cur);
      }
      // A whole ellipse alone in its subpath: the game draws it as a disc or a ring (fewer numbers).
      cur.ell =
        !cur.pts.length && Math.abs(Math.abs(a1 - a0) - 2 * Math.PI) < 1e-6
          ? { x, y, rx, ry, rot, m: st.m.slice() }
          : null;
      cur.pts.push(...pts);
    },
    rect(x, y, w, h) {
      g.moveTo(x, y);
      g.lineTo(x + w, y);
      g.lineTo(x + w, y + h);
      g.lineTo(x, y + h);
      g.closePath();
    },
    fill() {
      for (const p of subs) if (!(p.ell && !fine && disc(p.ell, st.fill))) fillPoly(p.pts, st.fill);
    },
    stroke() {
      for (const p of subs)
        if (!(p.ell && !fine && ring(p.ell, st.stroke))) strokePoly(p.pts, p.closed, st.stroke);
    },
    fillRect(x, y, w, h) {
      const poly = [T(x, y), T(x + w, y), T(x + w, y + h), T(x, y + h)];
      // 'destination-in' (a picture's mask): what is there already keeps the fill's alpha, vertex by vertex.
      if (fine && st.op === 'destination-in') return mask(st.fill);
      fillPoly(poly, st.fill);
    },
    clearRect() {},
    createPattern() {
      return null;
    },
    getImageData(x, y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(0, w * h * 4)) };
    },
    putImageData() {},
    strokeRect(x, y, w, h) {
      strokePoly([T(x, y), T(x + w, y), T(x + w, y + h), T(x, y + h)], true, st.stroke);
    },
    fillText() {},
    // A picture from one of the atlas's sheets (image.__sheet: its place in the atlas), a sprite sheet
    // (image.__art) or a picture (image.__picture).
    drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh) {
      if (!img || !(img.__sheet || img.__art || img.__picture)) return;
      if (dx === undefined) {
        dx = sx;
        dy = sy;
        dw = sw === undefined ? img.width : sw;
        dh = sh === undefined ? img.height : sh;
        sx = sy = 0;
        sw = img.width;
        sh = img.height;
      }
      if (img.__picture) return placePicture(img, sx, sy, sw, sh, dx, dy, dw, dh);
      if (img.__art) return artImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
      fxQuad(out(), S, pack, st.alpha, img.__sheet, sx, sy, sw, sh, [
        T(dx, dy),
        T(dx + dw, dy),
        T(dx + dw, dy + dh),
        T(dx, dy + dh)
      ]);
    }
  };
  return g;
}

/* A squad's tactical symbol (lab.js squadIcons, squad-symbols.js) as triangles, x and y in the Lab's screen px
   about its middle with y up, at SQUAD_ICON_PX wide. */
const SQUAD_ICON_PX = 30;
function squadSymbol(id, side) {
  const one = createRecorder(true);
  one.metre = 1;
  one.layer = 'u';
  globalThis.BraidSquadSymbols.draw(one, id, 0, 0, SQUAD_ICON_PX, side, 1);
  return one.lists.u;
}

/* Where the battle runs (natively: no canvas; the browser: a page of its own), the Lab's modules draw their
   sprites onto fx.js's recorder: their sheets (sprites/terrain, sizes from the export) are there at once as
   names, graded copies (climate.js seasonalProps and foliage, patched in live.cjs to call artGraded) as names
   and grades the painter makes (battle.js paint q.art), and their canvases as pictures (recorders). */
function artCanvasHost(sizes) {
  class ArtImage {
    constructor() {
      this.width = this.height = this.naturalWidth = this.naturalHeight = 0;
      this.complete = false;
      this.onload = this.onerror = null;
      this.__art = null;
    }
    set src(url) {
      this._src = String(url);
      const m = /sprites\/terrain\/([\w-]+)\.webp/.exec(this._src),
        size = m && sizes[m[1]];
      if (!m) {
        // Any other picture (atlas.js's men): loaded, as far as the bundle cares; the game draws it.
        this.width = this.height = this.naturalWidth = this.naturalHeight = 1;
        this.complete = true;
        Promise.resolve().then(() => this.onload && this.onload());
        return;
      }
      if (!size) {
        if (this.onerror) this.onerror();
        return;
      }
      this.width = this.naturalWidth = size[0];
      this.height = this.naturalHeight = size[1];
      this.complete = true;
      this.__art = { name: m[1], key: m[1] };
      if (this.onload) this.onload();
    }
    get src() {
      return this._src;
    }
  }
  function canvas() {
    const c = {
      width: 1,
      height: 1,
      __picture: null,
      getContext() {
        if (!c.__picture) {
          c.__picture = createRecorder(true);
          c.__picture.metre = 1;
        }
        return c.__picture;
      }
    };
    return c;
  }
  return { document: { createElement: canvas }, Image: ArtImage, ready: () => true };
}
// A graded copy of a sprite sheet (climate.js seasonalProps or foliage with its arguments), by name.
function artGraded(image, grade, args) {
  const art = image.__art,
    key = art.name + '|' + grade + '|' + args.map(a => (a ? 1 : 0)).join('');
  return {
    width: image.width,
    height: image.height,
    naturalWidth: image.width,
    naturalHeight: image.height,
    complete: true,
    __art: { name: art.name, grade, args: args.map(a => !!a), key }
  };
}

// An Image the Lab's modules load: one of the atlas's sheets, there at once.
function fxImage(sheet, size) {
  return class {
    constructor() {
      this.naturalWidth = this.naturalHeight = this.width = this.height = size;
      this.__sheet = sheet;
      this.onload = null;
    }
    set src(v) {
      this._src = v;
      if (this.onload) this.onload();
    }
    get src() {
      return this._src;
    }
  };
}

/* The effects of one battle. look: the player view's rules from battle.js (viewer, sees, seesEffect). Each
   tick, frame(cam) draws what the Lab draws for the battle's state now. cam: the view centre (cx, cz,
   metres), px a metre (s), the metres from the centre to the screen's far corner (reach), and for the
   tracers' screen (lab.js toScreen) the anchor (ax, ay), turn (rot) and the screen's rect (x0, y0, x1, y1),
   all in the game's px with y up. */
function createFx(b, look, climate) {
  const rt = b.rt;
  const combatArt =
    typeof BraidCombatArt === 'function' ? BraidCombatArt(new URLSearchParams(''), false, false) : null;
  const winter = !!(climate && climate.options && climate.options.season === 'winter');
  const wet = !!(climate && climate.options && ['rain', 'storm'].includes(climate.options.weather));
  const storm = !!(climate && climate.options && climate.options.weather === 'storm');
  // lab.js's scenery helpers (Normandy art, as the game always paints): footprints, startled birds.
  const traces =
    climate && climate.enabled && typeof BraidFieldTraces === 'function'
      ? BraidFieldTraces(climate.options, climate.still)
      : null;
  // ... and its sprite scenery (lab.js woodland, streetLife), on the art host's sheets.
  const woodland =
    climate && climate.enabled && typeof BraidWoodland === 'function' ? BraidWoodland(climate) : null;
  const streetLife =
    climate && climate.enabled && climate.options.life === 'on' && typeof BraidStreetLife === 'function'
      ? BraidStreetLife(climate)
      : null;
  // Request the same sheets as the tile painter for benches and other street scenery.
  if (climate && climate.enabled && b.terrain.scenery) climate.prepareDistrict(b.terrain.scenery);
  // terrain-art.js's damage fragments (normandy-damage.webp, 720 square; regraded in winter).
  // The destruction kit's debris and grenade bursts (live.cjs fxAtlas).
  const debrisKeys = [
    'scrap',
    'shards',
    'brick',
    'timber',
    'concrete',
    'sandbags',
    'stump',
    'felled',
    'hedge',
    'fence',
    'kit_us',
    'kit_ge',
    'track_us',
    'track_ge',
    'spatter',
    'tread',
    'cloth_us',
    'cloth_ge'
  ];
  const fragments = winter ? FX_ATLAS.winter : FX_ATLAS.damage;
  const HOLE_DUST = 0.6,
    TRUE_TRACER_MAX = 3.5;
  let g, scale, cam, fps;
  const xy = (x, z) => [x * scale, -z * scale];
  function toScreen(x, z) {
    const dx = (x - cam.cx) * scale,
      dz = (z - cam.cz) * scale,
      c = Math.cos(cam.rot || 0),
      s = Math.sin(cam.rot || 0);
    return [cam.ax + dx * c - dz * s, cam.ay + dx * s + dz * c];
  }
  function offView(x, z, rm) {
    return Math.hypot(x - cam.cx, z - cam.cz) > cam.reach + (40 + rm * scale) / scale;
  }
  const fpsSees = (x, z, st) => look.sees(fps, x, z, st);
  // lab.js fogMemory's numbers (battle.js: the Lab's own).
  const { MEM_ALPHA, MEM_RECHECK, MEM_MARKS } = look.memory;
  // lab.js seenOnceSees: the still things he has seen stay seen; he looks once a tick otherwise.
  let seenOnce = null;
  function seenOnceSees(o, x, z, stance) {
    if (!seenOnce || seenOnce.who !== fps.id) seenOnce = { who: fps.id, at: new WeakMap() };
    const v = seenOnce.at.get(o);
    if (v === true) return true;
    if (v === b.time) return false;
    const yes = fpsSees(x, z, stance);
    seenOnce.at.set(o, yes ? true : b.time);
    return yes;
  }
  function fpsNoticed(gr) {
    if (gr.kind === 'smoke' || gr.kind === 'bottle') return false;
    const own = gr.side === fps.side,
      d = Math.hypot(gr.tx - fps.x, gr.tz - fps.z);
    if (gr.t < (own ? 0.3 : gr.flight + 0.35) || d >= 16) return false;
    return own || d <= 7 || b.los(fps.x, fps.z, gr.tx, gr.tz, fps.stance, 'prone');
  }

  // lab.js drawMark: blood spatter, drips and a grenade's scorch.
  function drawMark(m, age) {
    if (m.kind !== 'scorch' && !cam.gore) return;
    globalThis.BraidGroundMarks.drawMark(g, combatArt, scale, xy(m.x, m.z), m, age);
  }
  // Per battle, a bounded transparent atlas independent of the terrain painter.
  // The world appends immutable marks in time order and evicts from the front.
  // Only the settled prefix can go below the live layer. Drips have vanished at 90s.
  let baked = null;
  function settledTiles(marks) {
    if (!look.decalTiles || fps || !combatArt || scale < 1 || scale > 254 / 32 || marks.length < 8) {
      const clear = baked && baked.tiles.size ? { clear: true } : undefined;
      baked = null;
      return clear;
    }
    // Find the first live record without walking the entire settled history.
    let n = 0,
      hi = marks.length;
    while (n < hi) {
      const mid = (n + hi) >> 1;
      if (b.time - marks[mid].t >= 90) n = mid + 1;
      else hi = mid;
    }
    // At >=5 px/m the minimum screen sizes no longer enlarge the game's art.
    const size = Math.min(5, scale);
    const prev = baked;
    if (
      prev &&
      prev.size === size &&
      prev.gore === cam.gore &&
      prev.n === n &&
      prev.first === marks[0] &&
      prev.end === marks[n - 1]
    )
      return;

    const tiles = new Map(),
      skip = new Set(),
      groups = new Map(),
      entries = [];
    baked = { n, first: marks[0], end: marks[n - 1], gore: cam.gore, size, tiles, live: [] };
    for (let i = 0; i < n; i++) {
      const m = marks[i];
      if (m.kind === 'drip' || (!cam.gore && m.kind !== 'scorch')) continue;
      // Include rotated corners, coordinate rounding and the one-texel gutter.
      const r =
        0.15 + (m.kind === 'scorch' ? Math.max(m.r, 4 / size) : 0.625 * Math.max(2.1 * m.s, 6 / size));
      const cells = [];
      for (let x = Math.floor((m.x - r) / 32); x <= Math.floor((m.x + r) / 32); x++)
        for (let z = Math.floor((m.z - r) / 32); z <= Math.floor((m.z + r) / 32); z++) {
          const id = x + ',' + z;
          if (!groups.has(id)) groups.set(id, { id, x, z, count: 0, items: [] });
          const tile = groups.get(id);
          tile.count++;
          cells.push(tile);
        }
      entries.push({ m, cells });
    }
    // Prefer dense sites. Never split a mark between the live and cached paths.
    // An older uncached mark blocks later paint on the same cells (blend order).
    const candidates = Array.from(groups.values()).sort((a, b) => b.count - a.count);
    const chosen = new Set(candidates.slice(0, 16));
    for (const { m, cells } of entries) {
      if (!cells.every(t => chosen.has(t))) {
        for (const t of cells) chosen.delete(t);
        continue;
      }
      skip.add(m);
      for (const t of cells) t.items.push(m);
    }
    for (const t of candidates) if (t.items.length) tiles.set(t.id, t);
    // Do not allocate a target to trade one scattered stamp for one quad.
    if (skip.size < 8 || skip.size < 2 * tiles.size) {
      skip.clear();
      tiles.clear();
    }
    for (const { m } of entries) if (!skip.has(m)) baked.live.push(m);
    if (!tiles.size) return prev && prev.tiles.size ? { clear: true } : undefined;

    const free = new Set(Array.from({ length: 16 }, (_, i) => i));
    let moved = !prev || prev.tiles.size !== tiles.size;
    for (const t of tiles.values()) {
      const old = prev && prev.tiles.get(t.id);
      if (old) {
        t.slot = old.slot;
        free.delete(t.slot);
      } else moved = true;
    }
    const paint = [],
      layout = [];
    for (const t of tiles.values()) {
      if (t.slot === undefined) {
        t.slot = free.values().next().value;
        free.delete(t.slot);
      }
      const loc = [t.slot, t.x * 32, t.z * 32];
      layout.push(loc);
      const old = prev && prev.tiles.get(t.id);
      // An intact prefix can stay on the GPU. Eviction or a size change
      // replaces just this cell, so old marks cannot outlive the world cap.
      const keep =
        old &&
        prev.size === size &&
        old.items.length <= t.items.length &&
        old.items.every((m, i) => m === t.items[i])
          ? old.items.length
          : 0;
      if (keep === t.items.length) continue;
      const one = createRecorder(false, !!cam.pack);
      one.metre = scale;
      for (const m of t.items.slice(keep))
        globalThis.BraidGroundMarks.drawMark(one, combatArt, scale, xy(m.x, m.z), m, b.time - m.t);
      paint.push([...loc, one.lists.u, keep > 0]);
    }
    return paint.length || moved ? { paint, layout: moved ? layout : undefined } : undefined;
  }
  /* lab.js drawMarks (markCull; seenOnce in his view). fogMemory (look.memo: battle.js's, the Lab's own): the
     marks he has seen stay as he last saw them, dimmed while he cannot see them, also after the world has
     dropped them, until he looks at the spot again and they are not there. */
  function drawMarks() {
    const marks = b.marks || [],
      mem = fps ? look.memo() : null;
    g.globalAlpha = 1;
    // Uncached old marks, then the still changing tail of the world list.
    const start = baked ? baked.n : 0;
    const count = baked ? baked.live.length : 0;
    for (let i = 0; i < count + marks.length - start; i++) {
      const m = i < count ? baked.live[i] : marks[start + i - count];
      const e = mem ? mem.marks.get(m) : null;
      if (e) e.live = mem.frame;
      if (m.kind === 'drip' && b.time - m.t >= 90) continue;
      if (offView(m.x, m.z, Math.max(m.r || 0, 3 * (m.s || 1)))) continue;
      const mst = m.kind === 'scorch' ? 'crouch' : 'prone';
      if (fps && !seenOnceSees(m, m.x, m.z, mst)) continue;
      if (mem) {
        const s = e || {};
        if (!e) mem.marks.set(m, s);
        s.seenT = b.time;
        s.live = s.inSight = mem.frame;
      }
      drawMark(m, b.time - m.t);
    }
    if (!mem) return;
    g.globalAlpha = MEM_ALPHA;
    mem.marks.forEach((e, m) => {
      if (e.inSight === mem.frame) return;
      const gone = e.live !== mem.frame;
      if (gone && !e.dropped) {
        e.dropped = true;
        mem.dropped.push(m);
      }
      // Off his screen: not drawn, and not looked at again until it is on it.
      if (offView(m.x, m.z, m.r || 1)) return;
      if (gone && !(e.checkAt > b.time)) {
        e.checkAt = b.time + MEM_RECHECK;
        if (fpsSees(m.x, m.z, m.kind === 'scorch' ? 'crouch' : 'prone')) {
          mem.marks.delete(m); // he looks, and it is gone
          return;
        }
      }
      drawMark(m, e.seenT - m.t);
    });
    // Bounded as the world's marks are: past MEM_MARKS dropped ones, the oldest are forgotten.
    while (mem.dropped.length > MEM_MARKS) mem.marks.delete(mem.dropped.shift());
    g.globalAlpha = 1;
  }
  function drawPool(dn, now) {
    globalThis.BraidGroundMarks.drawPool(g, combatArt, scale, xy(dn.x, dn.z), dn, now);
  }
  function drawPools(known) {
    if (!cam.gore) return;
    const all = b.rt?.flags?.g8Visibility && known ? [...known].filter(u => u.alive) : b.bodyList(null, true);
    if (combatArt) combatArt.drag(g, b, all, xy, scale, fps, fps ? fpsSees : null);
    for (const dn of all) {
      if (!dn.downed) continue;
      if (fps && !fpsSees(dn.x, dn.z, 'prone')) continue;
      drawPool(dn, b.time);
    }
    // fogMemory: the pool under a man he saw lie, as it was when he last saw it, dimmed; and under the old
    // pictures left where a man was dragged from, as it was then.
    const mem = fps ? look.memo() : null;
    if (!mem) return;
    g.globalAlpha = MEM_ALPHA;
    for (const id in mem.bodies) {
      const r = mem.bodies[id];
      if (!r.inSight && r.downed && r.alive) drawPool(r, r.seenT);
    }
    for (const r of mem.stale) if (r.downed && r.alive) drawPool(r, r.seenT);
    g.globalAlpha = 1;
  }
  // Damage cells have local metre offsets. Preserve successive rotations,
  // including their rounding at half-centimetre vertex boundaries.
  function fragment(list, k, x, y, c, s, offset, size, alpha) {
    const left = offset - size / 2,
      top = -size / 2;
    const point = (u, v) => [c * u - s * v + x, s * u + c * v + y];
    fxQuad(list, scale, cam.pack, alpha, fragments, (k % 3) * 240, Math.floor(k / 3) * 240, 240, 240, [
      point(left, top),
      point(left + size, top),
      point(left + size, top + size),
      point(left, top + size)
    ]);
  }
  function paintScar(m, x, y) {
    let c = scale * Math.cos(-m.a),
      s = scale * Math.sin(-m.a);
    const alpha = wet ? 0.76 : 0.94;
    fragment(g.lists.e, m.art, x, y, c, s, 0, m.size, alpha);
    if (!m.broken) return;
    const cos = Math.cos(2.4),
      sin = Math.sin(2.4);
    for (let j = 0; j < 5; j++) {
      [c, s] = [c * cos - s * sin, s * cos + c * sin];
      fragment(g.lists.e, m.art, x, y, c, s, 0.32 * m.size + j * 0.21, 0.3 + 0.1 * j, alpha);
    }
  }
  const plumeLight = fxRgb('#b5a58c'),
    plumeDark = fxRgb('#5b544b'),
    plumeEdge = fxRgb('#645f56'),
    spark = fxRgb('#ffc16e');
  function wreckage(state, time, air, visible) {
    const s = scale;
    if (air && s < 3) return;
    const list = air ? state.bursts : state.scars;
    for (const m of list || []) {
      const age = time - m.time;
      if (age < 0 || offView(m.x, m.z, 12)) continue;
      if (air && (age > 9 || (visible && !visible(m.x, m.z, 'crouch')))) continue;
      const [x, y] = xy(m.x, m.z);
      if (!air) paintScar(m, x, y);
      else {
        const wind = storm ? 1.25 : 0.46;
        for (let j = 0; j < 10; j++) {
          const a = m.x * 0.6 + m.z + 2.4 * j;
          const t = Math.min(1, age / (0.6 + 0.055 * j));
          const dx = Math.cos(a) * t * (1.4 + j * 0.34),
            dy = Math.sin(a) * t * 2.8;
          if (t < 1) {
            const turn = a + t * 6;
            fragment(
              g.lists.w,
              j % 2 ? 0 : 3,
              x + dx * s,
              y + (dy - 4 * t * (1 - t)) * s,
              s * Math.cos(turn),
              s * Math.sin(turn),
              0,
              0.52,
              1
            );
          }
          const radius = 0.8 + age * 0.46;
          const px = dx * 0.52 + age * wind,
            py = dy * 0.5 - age * 0.42;
          const r = Math.round(((radius * s) / s) * 1000) / 1000;
          const opacity = (wet ? 0.13 : 0.26) * (1 - age / 9);
          g.lists.w.push([
            1,
            Math.round(((px * s + x) / s) * 100) / 100,
            Math.round((-(py * s + y) / s) * 100) / 100,
            r,
            r,
            0,
            0,
            ...(age < 1 ? plumeLight : plumeDark),
            Math.round(opacity * 1000) / 1000,
            r,
            ...plumeEdge,
            0
          ]);
          if (!wet && age < 2) {
            const top = py - age * (j % 3);
            const point = (u, v) => [u * s + x, v * s + y];
            fxSolidQuad(g.lists.w, s, cam.pack, spark, 0.8 * (1 - age / 2), [
              point(px, top),
              point(px + 0.045, top),
              point(px + 0.045, top + 0.09),
              point(px, top + 0.09)
            ]);
          }
        }
      }
    }
  }
  // lab.js: each objective's ring, in his view the owner his chain of command last heard of.
  function objectives(labels) {
    for (const ob of b.objectives) {
      let owner = ob.owner;
      if (fps) {
        owner = null;
        for (let oi = fps.idx, hops = 0; oi >= 0 && hops < 4; oi = rt.i.parent[oi], hops++) {
          const obl = rt.objBelief[oi] && rt.objBelief[oi][ob.id];
          if (obl) {
            owner = obl.owner;
            break;
          }
        }
      }
      const oc = owner === 'us' ? '#73afff' : owner === 'ge' ? '#ff7869' : '#8a8f88';
      // Keep the original projection round trip at half-centimetre boundaries.
      const p = xy(ob.x, ob.z);
      g.lists.e.push(fxRing(p[0] / scale, -p[1] / scale, (ob.r * scale) / scale, 2 / scale, fxColor(oc), 1));
      let held = '';
      if (!fps) {
        const ro = rt.objective(ob.id);
        if (ro && ro.garrison >= 0 && rt.i.alive[ro.garrison]) held = 'held ' + rt.ext[ro.garrison];
      }
      labels.push([ob.id, Math.round(ob.x * 100) / 100, Math.round(ob.z * 100) / 100, oc, held]);
    }
  }
  /* lab.js launchTracer (tracerFly): each round once, as a flight for the game to draw (drawTracers):
     from, to (metres), the part of it on the screen (u0, u1), its time (T), side, where it lands (0 on the
     screen's edge, 1 ground, 2 wall, 3 a man) and, for the played man's round (trueFlight), its height
     factor at 11 points along the way. */
  const seen = new WeakSet();
  function clipFrac(a, c) {
    const x0 = cam.x0 - 24,
      y0 = cam.y0 - 24,
      x1 = cam.x1 + 24,
      y1 = cam.y1 + 24,
      dx = c[0] - a[0],
      dy = c[1] - a[1],
      P = [-dx, dx, -dy, dy],
      Q = [a[0] - x0, x1 - a[0], a[1] - y0, y1 - a[1]];
    let u0 = 0,
      u1 = 1;
    for (let k = 0; k < 4; k++) {
      if (P[k] === 0) {
        if (Q[k] < 0) return null;
        continue;
      }
      const r = Q[k] / P[k];
      if (P[k] < 0) u0 = Math.max(u0, r);
      else u1 = Math.min(u1, r);
      if (u0 > u1) return null;
    }
    return [u0, u1];
  }
  function launchTracer(fx, out) {
    if (seen.has(fx)) return;
    seen.add(fx);
    let ex = fx.tx,
      ez = fx.tz,
      land = fx.player || fx.air ? (fx.hit ? 'hit' : fx.ground ? 'ground' : 'wall') : fx.hit ? 'hit' : null;
    if (!fx.player && !fx.air && !fx.hit && typeof BraidWeapons !== 'undefined') {
      const d = Math.hypot(fx.tx - fx.x, fx.tz - fx.z) || 1,
        ux = (fx.tx - fx.x) / d,
        uz = (fx.tz - fx.z) / d,
        D = BraidWeapons.groundHit(fx.model, fx.stance || 'stand', 0),
        st = fx.stance || 'stand';
      land = 'ground';
      if (D > d + 1) {
        const n = Math.min(16, Math.ceil((D - d) / 12));
        let reach = D;
        for (let q = 1; q <= n; q++) {
          const r = d + ((D - d) * q) / n;
          if (!b.los(fx.x, fx.z, fx.x + ux * r, fx.z + uz * r, st, 'prone')) {
            reach = d + ((D - d) * (q - 1)) / n;
            land = 'wall';
            break;
          }
        }
        ex = fx.x + ux * reach;
        ez = fx.z + uz * reach;
      }
    }
    const a = toScreen(fx.x, fx.z),
      c = toScreen(ex, ez),
      u = clipFrac(a, c);
    if (!u) return;
    const px = Math.hypot(c[0] - a[0], c[1] - a[1]) * (u[1] - u[0]),
      lenM = Math.hypot(ex - fx.x, ez - fx.z);
    let arc = null;
    if (fx.arc && typeof BraidWeapons !== 'undefined') {
      arc = [];
      for (let k = 0; k <= 10; k++) {
        const hM = BraidWeapons.roundHeight(
          fx.arc.model,
          fx.arc.st,
          fx.arc.elev,
          fx.arc.bore,
          (k / 10) * lenM
        );
        arc.push(
          Math.round(Math.min(TRUE_TRACER_MAX, 1 + 0.8 * Math.log1p(Math.max(0, hM) / 10)) * 1000) / 1000
        );
      }
    }
    const r2 = v => Math.round(v * 100) / 100;
    out.push([
      r2(fx.x),
      r2(fx.z),
      r2(ex),
      r2(ez),
      Math.round(u[0] * 1e4) / 1e4,
      Math.round(u[1] * 1e4) / 1e4,
      Math.round(Math.max(0.1, Math.min(0.45, 0.06 + px / 2400)) * 1000) / 1000,
      fx.side,
      u[1] > 0.999 ? { ground: 1, wall: 2, hit: 3 }[land] || 0 : 0,
      arc,
      // Optional field 11. Bit 0 lights the tracer, bit 1 marks a cannon shell.
      ...(fx.gun == null ? [] : [(fx.tracer ? 1 : 0) + (fx.cannon ? 2 : 0)])
    ]);
  }
  // lab.js holeLook: stepping into or out of a foxhole or crater (his figure low in it, and dust off its lip).
  let holes = null;
  function holeLook(who, ps) {
    if (!holes) holes = { in: Object.create(null), climb: Object.create(null), dust: [], t: -1 };
    if (who.inTrench || !b.terrain.featureAt) return;
    const f = b.terrain.featureAt(who.x, who.z),
      inH = !!(f && (f.type === 'foxhole' || f.type === 'crater')),
      was = holes.in[who.id];
    if (was != null && was !== inH) {
      holes.climb[who.id] = { dir: inH ? 'in' : 'out', from: b.time, until: b.time + (inH ? 0.6 : 1.0) };
      holes.dust.push({ x: who.x, z: who.z, t: b.time });
    }
    holes.in[who.id] = inH;
    if (inH) ps.inTrench = true;
    const c = holes.climb[who.id];
    if (c && b.time < c.until) ps.climb = c;
  }
  /* What tanks did to men and ground (braid/armor.js), from its outcomes: for a man struck by a shell or run over,
     his torn cloth and scattered kit where he fell, and the ground's stain only with cam.gore (the viewer's choice,
     asked each frame); for good, the stumps, trunks and rubble. The body itself is the battle's, as any other. */
  const OUTCOME_S = 20;
  function outcomes() {
    if (!b.armor) return;
    for (const q of b.armor.debris) aftermath(q.art, q.x, q.z, q.heading, q.size, 1);
    for (const e of b.armor.events) {
      const age = b.time - e.t;
      if ((e.kind !== 'direct' && e.kind !== 'runover') || age > OUTCOME_S) continue;
      if (fps && !look.sees(fps, e.x, e.z, 'prone')) continue;
      const track = e.kind === 'runover',
        fade = Math.min(1, (OUTCOME_S - age) * 2);
      if (cam.gore) aftermath(track ? 'tread' : 'spatter', e.x, e.z, e.heading, track ? 2.2 : 1.7, fade);
      aftermath((track ? 'track_' : 'cloth_') + e.side, e.x, e.z, e.heading, 1.7, fade);
      aftermath(
        'kit_' + e.side,
        e.x + 0.79 * Math.cos(e.heading),
        e.z - 0.79 * Math.sin(e.heading),
        e.heading,
        0.85,
        fade
      );
    }
  }
  // Centre and turn the atlas cell directly in the requested layer.
  function stamp(list, origin, col, row, cell, [x, y], size, angle, alpha) {
    const c = Math.cos(angle),
      s = Math.sin(angle),
      r = size / 2;
    const point = (u, v) => [c * u - s * v + x, s * u + c * v + y];
    fxQuad(list, scale, cam.pack, alpha, origin, col * cell, row * cell, cell, cell, [
      point(-r, -r),
      point(r, -r),
      point(r, r),
      point(-r, r)
    ]);
  }
  function aftermath(art, x, z, heading, metres, alpha) {
    const i = debrisKeys.indexOf(art);
    if (i < 0) return;
    stamp(
      g.lists.e,
      FX_ATLAS.debris,
      i % 3,
      Math.floor(i / 3),
      96,
      xy(x, z),
      scale * metres,
      heading || 0,
      alpha
    );
  }
  // The effects layer uses untransformed screen circles. Preserve the two-decimal
  // metre coordinates, three-decimal radius and CSS opacity from the old paths.
  function puff(px, py, radius, rgb, alpha, layer = g.lists.e, vertical = radius) {
    const r = Math.round((radius / scale) * 1000) / 1000;
    layer.push([
      1,
      Math.round((px / scale) * 100) / 100,
      Math.round((-py / scale) * 100) / 100,
      r,
      Math.round((vertical / scale) * 1000) / 1000,
      0,
      0,
      ...rgb,
      Number(alpha.toFixed(3))
    ]);
  }
  const hitColor = fxRgb('#961212');
  const smokeColor = [220, 220, 210].map(c => Math.round((c / 255) * 1000) / 1000);
  const dustColor = [150, 128, 90].map(c => Math.round((c / 255) * 1000) / 1000);
  const flashColor = [255, 150, 60].map(c => Math.round((c / 255) * 1000) / 1000);
  const rimColor = [60 / 255, 50 / 255, 40 / 255, 1];
  function dustPuff(x, z, t) {
    const p = xy(x, z);
    puff(p[0], p[1], Math.max(3, (0.6 + t * 1.2) * scale), dustColor, 0.45 * (1 - t));
  }
  function effects(tracers) {
    outcomes();
    if (!fps && b.supportScene && globalThis.BraidMortar)
      globalThis.BraidMortar.prop(g, xy(b.size * 0.5, b.size * 0.5), scale);
    for (const fx of b.effects) {
      if (fx.mortar || fx.demolition) continue; // Sampled above the scenery by the blast mesh.
      if (fps && !look.seesEffect(fps, fx)) continue;
      if (fx.kind === 'shot') launchTracer(fx, tracers);
      else if (fx.kind === 'smokePuff') {
        // The initial bloom now lives on the same quad as its cloud.
        if (look.smokeArt && fx.handCloud) continue;
        const ep = xy(fx.x, fx.z);
        puff(ep[0], ep[1], 10 * scale, smokeColor, 0.35 * (fx.life / fx.max));
      } else if (fx.kind === 'explosion' && fx.r === 11 && cam.grenadeArt) {
        const ep = xy(fx.x, fx.z);
        const p = Math.max(0, Math.min(1, 1 - fx.life / (fx.max || 0.7)));
        const frame = p < 0.09 ? 0 : p < 0.27 ? 1 : p < 0.55 ? 2 : 3;
        const size = (2.2 + 4.5 * Math.sqrt(p)) * scale;
        // Preserve the order of the original sub-pixel additions.
        const x = ep[0] - size / 2,
          y = ep[1] - size / 2;
        fxQuad(
          g.lists.e,
          scale,
          cam.pack,
          Math.min(1, 2 * (1 - p)),
          FX_ATLAS.burst,
          frame * 144,
          0,
          144,
          144,
          [
            [x, y],
            [x + size, y],
            [x + size, y + size],
            [x, y + size]
          ]
        );
      } else if (fx.kind === 'explosion') {
        const ep = xy(fx.x, fx.z),
          progress = 1 - fx.life / (fx.max || 0.7);
        puff(ep[0], ep[1], fx.r * scale * (0.35 + progress * 0.65), flashColor, 0.45 * (1 - progress));
        g.lists.e.push(
          fxRing(
            ep[0] / scale,
            -ep[1] / scale,
            (fx.r * scale * (0.5 + progress * 0.7)) / scale,
            2 / scale,
            rimColor,
            Number((0.6 * (1 - progress)).toFixed(3))
          )
        );
      } else if (fx.kind === 'dust') {
        dustPuff(fx.x, fx.z, 1 - fx.life / (fx.max || 0.6));
      } else if (fx.kind === 'hit' && cam.gore) {
        if (combatArt && combatArt.hit(g, fx, xy(fx.x, fx.z), scale)) continue;
        const ep = xy(fx.x, fx.z),
          pr = 1 - fx.life / (fx.max || 0.3),
          ang = fx.ang || 0,
          sx = Math.sin(ang),
          sy = -Math.cos(ang),
          reach = Math.max(6, 1.2 * scale) * (0.4 + pr),
          big = fx.part === 'head' || fx.part === 'torso';
        const opacity = 0.75 * (1 - pr);
        for (let dp = 0; dp < (big ? 7 : 4); dp++) {
          const spread = ((dp * 0.618) % 1) - 0.5,
            along = reach * (0.35 + ((dp * 0.37) % 0.65)),
            px = ep[0] + sx * along - sy * spread * reach * 0.6,
            py = ep[1] + sy * along + sx * spread * reach * 0.6;
          puff(px, py, Math.max(1, (big ? 0.16 : 0.11) * scale), hitColor, opacity);
        }
      }
    }
    if (holes) {
      holes.dust = holes.dust.filter(d => b.time - d.t < HOLE_DUST);
      for (const du of holes.dust) dustPuff(du.x, du.z, (b.time - du.t) / HOLE_DUST);
    }
    for (const gr of b.grenades) {
      if (gr.kind === 'satchel') continue; // drawSatchels
      if (fps && gr.from !== fps.id && !fpsSees(gr.x, gr.z, 'prone') && !fpsNoticed(gr)) continue;
      const gp = xy(gr.x, gr.z);
      for (const part of globalThis.BraidGrenadeArt.plan(cam.grenadeArt, gr, gp[0], gp[1], scale))
        handMarker(part);
    }
  }
  function handMarker(p) {
    const list = g.lists.e;
    if (p.type === 'sprite') {
      const c = Math.cos(p.angle),
        s = Math.sin(p.angle),
        right = p.left + p.w,
        bottom = p.top + p.h;
      const point = (u, v) => [c * u - s * v + p.x, s * u + c * v + p.y];
      fxQuad(list, scale, cam.pack, p.alpha, FX_ATLAS.grenades, p.sx, p.sy, p.width, p.height, [
        point(p.left, p.top),
        point(right, p.top),
        point(right, bottom),
        point(p.left, bottom)
      ]);
      return;
    }
    const color = fxColor(p.color);
    if (p.type === 'ring') {
      list.push(fxRing(p.x / scale, -p.y / scale, p.radius / scale, p.width / scale, color, 1));
      return;
    }
    const rgb = color.slice(0, 3).map(c => Math.round(c * 1000) / 1000);
    if (p.type === 'box') {
      const { x, y, w, h } = p;
      fxSolidQuad(list, scale, cam.pack, rgb, color[3], [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h]
      ]);
    } else {
      puff(p.x, p.y, p.radius ?? p.rx, rgb, color[3], list, p.radius ?? p.ry);
    }
  }
  const canvasTint = [1, 1, 1],
    oliveTint = [0.79, 0.95, 1],
    bagShadow = [0.06, 0.04, 0.02],
    bagRing = fxColor('#eb4628');
  /* The satchel charges (world.js), over men and tanks, as one may lie on a tank's deck: the bag tumbling through
     the air, then lying with its fuse smoking, ringed red as a grenade is. */
  function drawSatchels() {
    for (const gr of b.grenades) {
      if (gr.kind !== 'satchel') continue;
      if (fps && gr.from !== fps.id && !fpsSees(gr.x, gr.z, 'prone') && !fpsNoticed(gr)) continue;
      drawBag(gr);
    }
    // The live layer sits above retained teeth, even while zoom tiles swap.
    for (const site of b.engineers?.sites || []) {
      const bag = site.charge;
      if (!bag || site.armedUntil == null || offView(bag.x, bag.z, 4)) continue;
      drawBag({
        x: bag.x,
        z: bag.z,
        a: bag.heading,
        landed: true,
        placed: true,
        t: b.time - bag.at,
        objective: true,
        fuse: site.armedUntil - bag.at
      });
    }
  }
  function drawBag(gr) {
    const p = xy(gr.x, gr.z),
      lift = (gr.landed ? 0 : gr.h || 0) * scale * 0.55,
      // Keep the straps readable at normal zoom. The footprint is visual only.
      half = Math.max(4, (gr.objective ? 0.4 : gr.placed ? 0.32 : 0.4) * scale),
      turn = (gr.placed ? gr.a : Math.min(gr.t, gr.flight) * 5) + (gr.on ? gr.on.heading - gr.lie[2] : 0),
      c = Math.cos(turn),
      s = Math.sin(turn);
    function sprite(x, y, hw, tint, alpha) {
      const hd = hw * (128 / 208);
      const point = (u, v) => [x + u * c - v * s, y + u * s + v * c];
      fxQuad(
        g.lists.s,
        scale,
        cam.pack,
        alpha,
        FX_ATLAS.satchel,
        0,
        0,
        208,
        128,
        [point(-hw, -hd), point(hw, -hd), point(hw, hd), point(-hw, hd)],
        tint
      );
    }
    if (gr.landed) {
      const left = Math.max(0, gr.fuse - gr.t);
      // The mission marker pulses on each audible beat. Keep the ordinary
      // warning ring's five-unit progression even with a longer countdown.
      const dial = left * (5 / gr.fuse);
      const pulse = gr.objective ? Math.cos(gr.t * Math.PI * 2) : Math.sin(gr.t * (8 + (5 - dial) * 4));
      const radius = gr.objective ? 0.65 + left * 0.11 : 1 + dial * 0.5;
      const opacity = Number((0.6 + 0.35 * pulse).toFixed(2));
      g.lists.s.push(
        fxRing(
          p[0] / scale,
          -p[1] / scale,
          Math.max(7, radius * scale) / scale,
          1.5 / scale,
          bagRing,
          opacity
        )
      );
    }
    // Project the same silhouette onto the ground while the bag is airborne.
    sprite(p[0] + lift * 0.3 + half * 0.11, p[1] + half * 0.15, half * 1.04, bagShadow, 0.52);
    sprite(p[0], p[1] - lift, half, !gr.placed && gr.side === 1 ? oliveTint : canvasTint, 1);
    // The first wisp starts at the fabric edge. Fade in before drifting away.
    for (let k = 0; k < 3; k++) {
      const phase = (gr.t * 1.25 + k / 3) % 1;
      const x = p[0] + half * (0.14 + phase * (1.12 + 0.29 * Math.sin(gr.t * 2 + k)));
      const y = p[1] - lift - half * (0.54 + 1.65 * phase);
      stamp(
        g.lists.s,
        FX_ATLAS.wisp,
        0,
        0,
        128,
        [x, y],
        half * (0.54 + 1.22 * phase),
        -0.9 + k * 1.8 + phase,
        Math.min(1, phase * 8) * (1 - phase) * 0.86
      );
    }
  }
  /* lab.js drawManMarks, for the game to draw at each man's place as he moves: [man number, treat progress
     (-1 none), dressed, blink on, health fraction (-1 none)]. */
  function manMarks(number, known, out) {
    for (const i of b.order) {
      const body = b.bodies[i];
      if (!body.alive || (known && !known.has(body))) continue;
      const hpBar = body.hp < 70 && !(fps && body.side !== fps.side);
      if (!body.downed && !hpBar) continue;
      out.push([
        number(body),
        body.downed && !body.stabilized && body.treatT > 0
          ? Math.round(Math.min(1, body.treatT / 8) * 1000) / 1000
          : -1,
        body.downed && body.stabilized ? 1 : 0,
        body.downed && !body.stabilized && Math.floor(b.time * 2) % 2 === 0 ? 1 : 0,
        hpBar ? Math.round(Math.max(0, body.hp / (body.maxHp || 100)) * 1000) / 1000 : -1
      ]);
    }
  }
  function frame(view, known, number) {
    cam = view;
    scale = view.s;
    fps = look.viewer();
    g = createRecorder(false, !!view.pack);
    keptOut = crownsOut = woodsOut = beamOut = null;
    g.metre = scale;
    const labels = [],
      tracers = [],
      marks = [];
    g.layer = 'u';
    // lab.js drawFrame's scenery stage: street life; the trails (sampled for the man he plays, or everyone
    // on the map), the woodland floor they bend.
    if (streetLife) streetLife.paint(g, xy, labView(), b.terrain, b.time);
    if (traces) traces.sample(b, fps || null);
    if (woodland && cam.keepWoods && woodland.plantRest) keptWoods();
    else if (woodland) woodland.paint(g, xy, labView(), b.terrain, b.time, traces);
    if (traces && view.keepTraces) keptTraces();
    else if (traces) traces.paint(g, xy, labView(), b.time);
    if (b.aaSites)
      for (const site of b.aaSites()) {
        if (offView(site.x, site.z, 6) || (fps && !fpsSees(site.x, site.z, 'prone'))) continue;
        if (view.crewArt && site.stage === 0) {
          // The four AA rows alternate appearances within each of the two live sides.
          drawCrew(
            g.lists.u,
            scale,
            xy(site.x, site.z),
            b.time + site.row,
            site.angle,
            site.row < 2 ? 1 : 0,
            [1, 3, 2, 0][site.row],
            false
          );
          continue;
        }
        stamp(
          g.lists.u,
          FX_ATLAS.sites,
          (site.row % 2) * 4 + site.stage,
          Math.floor(site.row / 2),
          152,
          xy(site.x, site.z),
          10 * scale,
          site.angle,
          1
        );
      }
    if (combatArt) combatArt.strikes(g, b, xy, labView(), fps ? fpsSees : null, false);
    const decals = settledTiles(b.marks || []);
    if (baked && baked.tiles.size) g.lists.u.push([11]); // split after strikes, before live marks
    drawMarks();
    drawPools(known);
    g.layer = 'e';
    if (b.terrain.damage) wreckage(b.terrain.damage, b.time, false, null);
    if (!fps && view.crewDemo) {
      drawCrewGallery(g.lists.w, scale, xy, offView, b.terrain.size / 2, b.time, view.crewDemo);
    }
    // The crowns moving in the wind over the 'over' layer (terrain-art.js breeze).
    const Art = globalThis.BraidTerrainArt;
    if (traces && climate && !climate.still && Art && Art.breeze) {
      if (!crownsKnown) {
        Art.prepareCrowns(b.terrain);
        crownsKnown = true;
      }
      if (cam.keepCrowns && Art.crownRest) keptCrowns(Art);
      else Art.breeze(g, xy, labView(), b.terrain, b.time);
    }
    objectives(labels);
    effects(tracers);
    g.layer = 's';
    drawSatchels();
    fxSmoke(g.lists.s, b.smokes, scale, look.smokeArt, b.smokeAngle);
    g.layer = 'w';
    if (b.terrain.damage) wreckage(b.terrain.damage, b.time, true, fps ? fpsSees : null);
    if (combatArt) combatArt.strikes(g, b, xy, labView(), fps ? fpsSees : null, true);
    manMarks(number, known, marks);
    /* The sky over it all (lab.js after the tops; daylight's cloud shadows and the screen's atmosphere and
       finish are the game's own passes): birds and climate.js's air (x), then its lit panes and harbour
       lights (y), over the atmosphere. */
    let dustOut;
    if (climate && climate.enabled) {
      const view = labView();
      g.layer = 'x';
      if (traces) fxBirds(g.lists.x, traces, xy, view, b.time, cam.pack);
      if (cam.airGpu) {
        /* air in the Lab's order round the chimneys' smoke the game draws (fxz): what air draws before the smoke
           (dust, the fountain) here in 'x', after the birds; what after it (the hedges' sun rays, glints and
           pollen) in 'j', which the game draws over the smoke. With view.dustGpu the game draws the desert's
           dust too (fxi, over 'x' and under the smoke), where it is the last of that part (no fountain after it);
           on other maps nothing changes. */
        const S = b.terrain.scenery;
        const gpuDust = !!(cam.dustGpu && S && S.region === 'desert' && !S.urban && !S.city);
        const parts = airParts(b.terrain, gpuDust);
        climate.air(g, xy, view, parts.before, b.time);
        if (gpuDust) dustOut = dustCells(view);
        if (parts.after) {
          g.layer = 'j';
          climate.air(g, xy, view, parts.after, b.time);
        }
      } else climate.air(g, xy, view, b.terrain, b.time);
      g.layer = 'y';
      climate.panes(g, xy, view, b.terrain, b.time);
      if (b.terrain.scenery && b.terrain.scenery.port) {
        climate.harborLights(g, xy, view, b.terrain, b.time, !!cam.turnBeam);
        if (cam.turnBeam && !beamSent) beamOut = harborBeam();
      }
    }
    const same = view.keepSame ? sameLayers(g.lists) : null;
    return {
      u: g.lists.u,
      e: g.lists.e,
      s: g.lists.s,
      w: g.lists.w,
      a: g.lists.a,
      x: g.lists.x,
      j: g.lists.j,
      y: g.lists.y,
      ...same,
      tr: tracers,
      ob: labels,
      mm: marks,
      decals,
      ft: keptOut || undefined,
      fc: crownsOut || undefined,
      fw: woodsOut || undefined,
      hb: beamOut || undefined,
      zc: cam.airGpu && climate && climate.enabled ? chimneys() : undefined,
      dd: dustOut
    };
  }
  /* The chimneys' smoke the game draws itself (view.airGpu; fx/smoke.vp from the battle time every frame, as the Lab
     draws it; ?airGpu=0: in the 'x' layer here, as before). climate.js air runs here on the map without its
     chimneys (airParts), and the game gets them once, [x, z, ember] each (ember 1 where air puts a spark in its
     puffs), and again whenever the list changes (a chimney's building fell: air leaves it out). */
  let chimneysSent = null,
    split = null;
  /* The map air draws from, without its chimneys, in two: before (no hedges: air's last part is theirs) and after
     (no desert dust and no fountain: its parts before the smoke). air keeps no state between calls (its moving
     parts are its time's), so the two draw what it draws in one, in its order. noDust (view.dustGpu): before
     without the desert's dust too (its region, which air reads for nothing else), the game's to draw. */
  function airParts(T, noDust) {
    const S = T.scenery,
      F = T.features;
    // A map with no scenery (the countryside's, the meeting's): air draws nothing on it, and nor does this (Sol's
    // review of #1104: a scenery made up here would have drawn its hedges' rays and pollen).
    if (!S) return { before: T, after: null };
    if (
      !split ||
      split.scenery !== S ||
      split.features !== F ||
      split.n !== F.length ||
      split.noDust !== noDust
    ) {
      const over = o =>
        Object.create(T, Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }])));
      split = {
        scenery: S,
        features: F,
        n: F.length,
        noDust,
        before: over({
          scenery: Object.assign({}, S, { smoke: [] }, noDust ? { region: null } : {}),
          features: F.filter(f => f.type !== 'hedge')
        }),
        after: over({
          scenery: Object.assign({}, S, { smoke: [], region: null, urban: false, city: false }),
          features: F
        })
      };
    }
    return split;
  }
  function chimneys() {
    const T = b.terrain,
      list = ((T.scenery && T.scenery.smoke) || [])
        .filter(([x, z]) => !(T.damage && T.buildingAt(x, z)?.collapsed))
        .map(([x, z]) => [x, z, !wet && !winter && x !== 192 && x > 100 && x !== 297 ? 1 : 0]);
    const text = JSON.stringify(list);
    if (text === chimneysSent) return undefined;
    chimneysSent = text;
    return list;
  }
  /* The desert's dust the game draws itself (view.dustGpu; fx/dust.vp from the battle time every frame, as climate.js
     air draws it; ?dustGpu=0: in the 'x' layer here, as before): the cells air draws for this view, [lo, hi, jlo,
     jhi] (its own loop's bounds: cell i, j is one puff), or 0 where it draws none (not the desert, reduced motion,
     rain or a storm, winter or snow, or under 2 view units a metre, 5 at the phone's detail), when they change. */
  let dustSent = null;
  function dustCells(view) {
    const S = b.terrain.scenery,
      s = view.ppm,
      weather = climate.options && climate.options.weather;
    const on =
      S &&
      S.region === 'desert' &&
      !climate.still &&
      !wet &&
      !winter &&
      weather !== 'snow' &&
      s >= (climate.mobile ? 5 : 2);
    const cells = on
      ? [
          Math.floor((view.x0 - 25) / 32),
          Math.ceil((view.x0 + view.w / s) / 32),
          Math.floor((view.z1 - view.h / s) / 16) - 1,
          Math.floor(view.z1 / 16)
        ]
      : 0;
    const text = JSON.stringify(cells);
    if (text === dustSent) return undefined;
    dustSent = text;
    return cells;
  }
  /* The lighthouse's beam (battle.js view.turnBeam; ?beamTurn=0 off), once: its triangles at rest and how it
     turns, [records, x, z, radians a second, radians at time 0], for the game to turn every frame. */
  let beamSent = false,
    beamOut = null;
  function harborBeam() {
    beamSent = true;
    const beam = climate.harborBeam(b.terrain);
    if (!beam) return null;
    return [fxBeam(beam), beam.x, beam.z, beam.rate, beam.from];
  }
  /* The layers that hold exactly what they held last tick (battle.js view.keepSame; ?fxSame=0 off): the
     objectives' rings alone fill one in most ticks. The game keeps their meshes, so they are not sent again:
     {sm: {layer: 1}, and each of those layers left out}; null when every layer changed. */
  let lastLists = null;
  const equal = (p, q) =>
    p === q ||
    (Array.isArray(p) && Array.isArray(q) && p.length === q.length && p.every((v, i) => equal(v, q[i])));
  function sameLayers(lists) {
    const out = { sm: {} };
    for (const k of ['u', 'e', 's', 'w', 'a', 'x', 'j', 'y'])
      if (lastLists && equal(lists[k], lastLists[k])) {
        out.sm[k] = 1;
        out[k] = undefined;
      }
    lastLists = lists;
    return Object.keys(out.sm).length ? out : null;
  }
  // The Lab's tile view for combat-art strikes: the screen's box in metres (x0 left, z1 top), its px.
  let crownsKnown = false;
  /* The footprints the game keeps (battle.js view.keepTraces; ?fxTraces=0 off): a footprint or grass mark
     changes only by fading (field-traces.js), so each goes to the game once, drawn new (paintMark), and the
     game fades it by its age (fx.lua) for as long as the Lab draws it; water rings, which grow, are drawn
     every tick as before. Here a [5] record in the ground layer marks their place among its drawings, and
     frame's ft: {n: [[id, stamp, life, fade (0: 1 - k², 1: 1 - k), records]...], g: [ids gone], reset}. */
  const kept = new Map();
  let keptId = 0,
    keptFine = null,
    keptOut = null;
  function keptTraces() {
    const view = labView(),
      fine = view.ppm >= 23,
      live = new Set(),
      out = { n: [], g: [] };
    // field-traces.js draws the finer footprints from 23 px a metre: kept ones are drawn again past it.
    if (fine !== keptFine) {
      if (keptFine !== null) out.reset = true;
      kept.clear();
      keptFine = fine;
    }
    traces.paint(g, xy, view, b.time, m => {
      if (m.type === 'water') return true;
      live.add(m);
      let id = kept.get(m);
      if (id === undefined) {
        const one = createRecorder(false, !!cam.pack);
        one.metre = scale;
        traces.paintMark(one, xy, view, m);
        const recs = one.lists.u;
        // Every footprint has round parts (discs, [1]); the game keeps those too with keepTraces 2 (?fxFade=0:
        // 1, footprints with discs drawn every tick as before, grass marks kept).
        const keeps = r => r[0] === 0 || r[0] === 4 || (r[0] === 1 && cam.keepTraces === 2);
        id = one.lists.a.length || !recs.every(keeps) ? -1 : ++keptId;
        kept.set(m, id);
        if (id > 0) out.n.push([id, m.stamp, m.life, m.type === 'grass' ? 1 : 0, recs]);
      }
      return id < 0;
    });
    for (const [m, id] of kept)
      if (!live.has(m)) {
        kept.delete(m);
        if (id > 0) out.g.push(id);
      }
    g.lists.u.push([5]);
    keptOut = out.n.length || out.g.length || out.reset ? out : null;
  }
  /* The crowns the game keeps and sways (battle.js view.keepCrowns; ?fxBreeze=0 off): terrain-art.js breeze
     redraws every crown in view every tick as it moves in the wind, the most of a tick's text. Here each crown
     goes to the game once: its picture at rest (crownRest) and its sway's numbers (crownSway), and the game's
     shader (fx/breeze.vp) moves it every frame as breeze does; a [6] record in the 'e' layer marks its place
     there. fc: {n: [[id, x, z, radius, leaf clusters, wind, light rgb, dark rgb, records]...], g: [gone]}. */
  const crowns = new Map();
  let crownId = 0,
    crownsOut = null;
  function keptCrowns(Art) {
    const view = labView(),
      live = new Set(),
      out = { n: [], g: [] };
    Art.breeze(g, xy, view, b.terrain, b.time, f => {
      live.add(f);
      if (!crowns.has(f)) {
        const one = createRecorder(false, !!cam.pack);
        one.metre = scale;
        Art.crownRest(one, xy, view, f);
        const sw = Art.crownSway(f),
          id = ++crownId;
        crowns.set(f, id);
        out.n.push([
          id,
          f.x,
          f.z,
          f.r,
          sw.leaves,
          sw.wind,
          fxColor(sw.light).slice(0, 3),
          fxColor(sw.dark).slice(0, 3),
          one.lists.u
        ]);
      }
      return false;
    });
    for (const [f, id] of crowns)
      if (!live.has(f)) {
        crowns.delete(f);
        out.g.push(id);
      }
    g.lists.e.push([6]);
    crownsOut = out.n.length || out.g.length ? out : null;
  }
  /* The woodland floor's plants the game keeps (battle.js view.keepWoods; ?fxWoods=0 off): woodland.js draws
     every plant in view every tick as it sways and bends under footsteps, megabytes a tick in a forest. Here
     each plant goes to the game once, its litter, plant and glow at rest (plantRest), and the game's shader
     (fx/breeze.vp) sways and bends it as woodland.js does, from the bends sent each tick they change.
     fw: {n: [[id, x, z, turn, plant, sway, breeze on, [litter, plant, glow records]]...], g: [gone],
     b: [[cell x, cell z, bend]...] (the strongest BENDS)}. The game draws them under the rest of the ground
     layer (fxv). */
  const woods = new Map(),
    BENDS = 16;
  let woodId = 0,
    woodsOut = null,
    bendsSent = '[]';
  function keptWoods() {
    const view = labView(),
      live = new Set(),
      out = { n: [], g: [] };
    woodland.paint(g, xy, view, b.terrain, b.time, traces, p => {
      live.add(p);
      if (!woods.has(p)) {
        const parts = [0, 1, 2].map(part => {
          const one = createRecorder(false, !!cam.pack);
          one.metre = scale;
          woodland.plantRest(one, xy, view, p, part);
          return part === 0 && cam.keepWoods === 2 ? litterQuad(one.lists.u) : one.lists.u;
        });
        const sw = woodland.plantSway(p),
          id = ++woodId;
        woods.set(p, id);
        out.n.push([id, p.x, p.z, p.a, sw.plant ? 1 : 0, sw.amp, sw.still ? 0 : 1, parts]);
      }
      return false;
    });
    for (const [p, id] of woods)
      if (!live.has(p)) {
        woods.delete(p);
        out.g.push(id);
      }
    const bends = [...woodland.pressure()]
      .sort((p, q) => q[1] - p[1])
      .slice(0, BENDS)
      .map(([key, w]) => {
        const cz = key % 65536;
        return [(key - cz) / 65536, cz, Math.round(w * 1000) / 1000];
      });
    const text = JSON.stringify(bends);
    if (text !== bendsSent) {
      out.b = bends;
      bendsSent = text;
    }
    woodsOut = out.n.length || out.g.length || out.b ? out : null;
  }
  /* A plant's litter is a picture feathered to its edge (woodland.js feather), which the recorder draws as a
     grid of 8 by 8 cells to carry the fade: 384 of a plant's 390 vertices, megabytes a tick as he zooms out
     over a forest. Sent as its four corners instead, [7, sheet, x, z, u, v a corner in turn, alpha], and
     feathered in fx/breeze.fp (keepWoods 2; ?fxLitter=0: 1, the grid). Any other shape goes as it is. */
  function litterQuad(recs) {
    const r = recs[0],
      N = 8;
    if (recs.length !== 1 || r[0] !== 3 || r.length !== 2 + N * N * 6 * 8) return recs;
    const at = (cell, v) => 2 + (cell * 6 + v) * 8,
      corners = [at(0, 0), at(N - 1, 1), at(N * N - 1, 2), at(N * (N - 1), 5)];
    return [[7, r[1], ...corners.flatMap(i => r.slice(i, i + 4)), r[at((N / 2) * N + N / 2, 0) + 7]]];
  }
  function labView() {
    const r = cam.reach;
    return { x0: cam.cx - r, z1: cam.cz + r, w: 2 * r * scale, h: 2 * r * scale, ppm: scale };
  }
  return { frame, holeLook };
}
