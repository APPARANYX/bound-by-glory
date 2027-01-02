// ?coneSkip (fx/composite.fp cone, S2 of the perf loop): the player view's screen pass skips the blurs and the
// cone's banks where they cannot change the pixel. Checks: (1) the wiring (flag -> braid_fx -> u_aa.w -> the
// three paths); (2) the skip rule against the shader's own arithmetic in 32-bit floats over every pixel of three
// windows and banks from 0 to their full reach: wherever a pixel is skipped, the old soft is exactly what the skip
// gives it; (3) what it saves: texture reads and noise octaves a frame, by window (printed; the GPU's ms are
// Kit's and Ivan's gates). The picture itself is checked on a GPU with ?coneSkip=check (red wherever the two
// paths differ by an 8-bit step).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

// (1) The wiring.
const fp = read('fx/composite.fp'),
  rs = read('fx/braid.render_script'),
  live = read('live.script');
assert.match(live, /CONE_SKIP = s\.option\("coneSkip"\) == "check" and 2 or s\.flag\("coneSkip", true\) and 1 or 0/);
assert.equal((live.match(/cone_skip = CONE_SKIP/g) || []).length, 2, 'both braid_fx messages carry the skip');
assert.match(rs, /cb\.u_aa = vmath\.vector4\([^\n]*fx\.cone_skip or 1\)/);
assert.match(fp, /if \(u_aa\.w < 0\.5\) out_fragColor = vec4\(felt\(cone\(c, px, uv, false\), px\), 1\.0\);/);
assert.match(fp, /else if \(u_aa\.w < 1\.5\) out_fragColor = vec4\(felt\(cone\(c, px, uv, true\), px\), 1\.0\);/);
assert.match(fp, /if \(skip && d <= -reach\) soft = 0\.0;/);
assert.match(fp, /else if \(skip && d >= 2\.002 \* fr\) soft = 1\.0;/);
// The old order (skip false) still works out both blurs for every pixel with texture(), as before.
const body = fp.slice(fp.indexOf('mediump vec3 cone('));
assert.match(body, /if \(!skip\) \{\n\s+heavy = film\(blur\(small, uv, 3\.0 \* ppm\)\.rgb\);\n\s+light = film\(blur\(small, uv, max\(4\.0, 0\.25 \* u_eye\.w\)\)\.rgb\);/);
assert.match(body, /if \(dug\) heavy = film\(blurLod\(/);
assert.match(body, /if \(soft > 0\.0\) light = film\(blurLod\(/);

// (2) and (3): the cone as live.script sends it (send_fx) and composite.fp works it out, in 32-bit floats.
const f = Math.fround;
const H80 = f(Math.acos(f(Math.cos((80 * Math.PI) / 180))));
function smoothstep(e0, e1, x) {
  const t = Math.min(1, Math.max(0, f(f(x - e0) / f(e1 - e0))));
  return f(f(t * t) * f(3 - f(2 * t)));
}
// A window W x H px in the player view, `ahead` metres up the screen (live.script draw and send_fx).
function frame(W, H, ahead) {
  const fz = Math.min(W, H) / 1024,
    vh = H / fz;
  const vp = (vh * 0.8) / ahead,
    ppm = f(vp * fz);
  return {
    W,
    H,
    eye: [f(W / 2), f(0.2 * H)],
    ppm,
    fr: f(Math.min(56, Math.max(18, 4 * vp)) * fz),
    sight: f(112 * ppm),
    own: f(2.5 * ppm)
  };
}
function d_at(F, x, y) {
  const vx = f(x - F.eye[0]),
    vy = f(y - F.eye[1]);
  const r = f(Math.hypot(vx, vy));
  const cosT = r > 0 ? f(vy / r) : 1;
  const th = f(Math.acos(Math.min(1, Math.max(-1, cosT))));
  const dc =
    th <= H80 ? f(-r * f(Math.sin(f(H80 - th)))) : f(th - H80) < 1.5707963 ? f(r * f(Math.sin(f(th - H80)))) : r;
  return f(Math.min(Math.max(dc, f(r - F.sight)), f(r - F.own)));
}
const windows = [
  ['desktop 1440x900, 75 m', frame(1440, 900, 75)],
  ["Ivan's 3440x1440, 75 m", frame(3440, 1440, 75)],
  ['phone 831x1798 (iPhone 13 at the 1.5 M px budget), 40 m upright', frame(831, 1798, 40)]
];
const BANKS = [0, 1e-7, 0.25, 0.5, 0.999999, 1];
for (const [name, F] of windows) {
  const reach = f(Math.min(F.fr, 2 * F.ppm));
  let clear = 0,
    full = 0,
    band = 0;
  for (let y = 0.5; y < F.H; y += 1)
    for (let x = 0.5; x < F.W; x += 1) {
      const d = d_at(F, x, y);
      if (d <= -reach) {
        clear++;
        for (const b of BANKS) assert.equal(smoothstep(0, f(2 * F.fr), f(d + f(f(b) * reach))), 0, `${name} ${x},${y}`);
      } else if (d >= f(2.002 * F.fr)) {
        full++;
        for (const b of BANKS) assert.equal(smoothstep(0, f(2 * F.fr), f(d + f(f(b) * reach))), 1, `${name} ${x},${y}`);
      } else band++;
    }
  const n = F.W * F.H;
  // Reads of `small` for the two cone blurs (13 each; FXAA's reads of the scene are the same either way), and
  // the banks' octaves (5 each), with him out of a hole: before every pixel took both; now the light blur only
  // where the cone is not clear (the band and past it: soft may be > 0) and the banks only in the band.
  const before = { reads: 26 * n, octaves: 5 * n },
    after = { reads: 13 * (band + full), octaves: 5 * band };
  console.log(
    `${name}: ${(n / 1e6).toFixed(2)} M px; clear ${((100 * clear) / n).toFixed(1)}%, edge band ${((100 * band) / n).toFixed(1)}%, ` +
      `blurred ${((100 * full) / n).toFixed(1)}%; cone blur reads ${(before.reads / 1e6).toFixed(1)} M -> ${(after.reads / 1e6).toFixed(1)} M a frame ` +
      `(-${(100 - (100 * after.reads) / before.reads).toFixed(0)}%), bank octaves ${(before.octaves / 1e6).toFixed(1)} M -> ${(after.octaves / 1e6).toFixed(2)} M`
  );
  assert.ok(clear > band + full, `${name}: most of his view is clear`);
}
console.log('cone-skip-test: ok');
