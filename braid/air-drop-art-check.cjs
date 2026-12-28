'use strict';
const assert = require('node:assert/strict');
const manifest = require('./sprites/air/air.json');
const { sampleBattle, sampleDrop } = require('./air-art');
const { createBattle } = require('./world');
const empty = { planes: [], falling: [], blasts: [] };
const bare = { shadow: [], flight: [], blast: [] };
assert.deepEqual(sampleBattle(manifest, empty), bare);
const near = (a, b, e = 0.00005) => assert.ok(Math.abs(a - b) <= e, a + ' differs from ' + b);
const along = ([x, z, angle], distance) => [x + distance * Math.cos(angle), z - distance * Math.sin(angle)];
function samePoint([x, z], [u, v]) {
  near(x, u);
  near(z, v);
}
function cell(row) {
  const { width, cell } = manifest.atlases.parachutes;
  const [x, y, w, h] = row.slice(6);
  assert.deepEqual([x % cell, y % cell, w, h], [0, 0, cell, cell]);
  return (y / cell) * (width / cell) + x / cell;
}

// Real moving doors in both directions. The rendered line should connect
// the pack to the aircraft, then leave the jumper as the silk inflates.
const b = createBattle({
  seed: 4,
  squads: 1,
  perSquad: 1,
  respawn: true,
  airSupport: true,
  airDrop: true,
  airDemo: true,
  airDropPlayer: true
});
const frames = new Map();
while (b.time < 41.9) {
  b.step();
  if (b.time >= 4.8) frames.set(b.time, b.stats.airSupport);
}
const first = frames.get(4.8);
const transports = sampleBattle(manifest, first);
for (const [side, key] of ['us-c47', 'ge-ju52'].entries()) {
  const p = first.planes[side];
  const { rect } = manifest.aircraft[key];
  const dims = side === 0 ? [30.8, 23.45] : [30.95, 24.28];
  assert.deepEqual(transports.flight[side], [p.x, p.z + 12, p.heading, ...dims, 1, ...rect]);
  assert.deepEqual(transports.shadow[side], [p.x, p.z, p.heading, ...dims, 0.29, ...rect]);
  const d = manifest.drop[side === 0 ? 'us' : 'ge'];
  const dir = side === 0 ? 1 : -1;
  let last;
  for (let tick = 0; tick <= 20; tick++) {
    const state = frames.get((48 + tick) / 10);
    const plane = state.planes[side],
      j = state.jumpers[side];
    const before = JSON.stringify(state);
    const art = sampleBattle(manifest, { ...state, jumpers: [j] });
    assert.equal(JSON.stringify(state), before);
    const pos = [j.x, j.z + 12 * j.h];
    const line = art.straps[0],
      dome = art.canopy[0];
    if (tick === 20) {
      assert.equal(j.phase, 'descent');
      samePoint(dome, pos);
      assert.ok(Math.hypot(last[0] - pos[0], last[1] - pos[1]) < 0.6);
      break;
    }
    const door = [j.doorX, j.doorZ + 12 * plane.altitude];
    if (!tick) samePoint(pos, door);
    // Coordinates stay fixed on the aft fuselage as the transport moves.
    near(plane.x - j.doorX, p.x - first.jumpers[side].doorX);
    near(plane.z - j.doorZ, p.z - first.jumpers[side].doorZ);
    assert.ok((plane.x - j.doorX) * dir > 3 && (plane.x - j.doorX) * dir < 6);
    assert.ok(Math.abs(plane.z - j.doorZ) < 2);
    const frame = tick - 4;
    const i = d.soldierRects.findIndex(r => r[0] === art.soldier[0][6] && r[1] === art.soldier[0][7]);
    const [px, py] = d.anchorsPx[i].pack;
    const scale = (dir * art.soldier[0][3]) / 192;
    const t = Math.min(1, Math.max(0, j.progress / 0.38));
    const attached = frame < 0 ? 1 : 1 - t * t * (3 - 2 * t);
    const origin = [pos[0] - (py - 96) * scale * attached, pos[1] - (px - 96) * scale * attached];
    let vent = origin;
    if (frame < 0) {
      assert.ok(!dome && !art.chuteShadow.length);
    } else {
      assert.equal(cell(dome), d.opening.first + frame);
      assert.deepEqual(dome.slice(3, 6), [7.65, 7.65, 0.5]);
      const shadow = art.chuteShadow[0];
      near(shadow[1], dome[1] - 12 * j.h);
      assert.deepEqual(shadow.slice(2), [...dome.slice(2, 5), 0.24, ...dome.slice(6)]);
      // The cell centre is half way along the extracted length.
      const length = 2 * Math.hypot(dome[0] - origin[0], dome[1] - origin[1]);
      samePoint(along(dome, -length / 2), origin);
      vent = along(dome, length / 2);
      near(dome[2], Math.atan2(origin[1] - door[1], door[0] - origin[0]));
      if (frame === 0) near(length, 0.26);
      if (frame === 5) assert.ok(length > 4.9);
      if (frame === 15) assert.ok(length < 0.13);
      last = dome;
    }
    if (frame < 4) {
      assert.deepEqual(line.slice(4), [0.074, 1, ...manifest.atlases.parachutes.tape]);
      samePoint(along(line, -line[3] / 2), vent);
      samePoint(along(line, line[3] / 2), door);
    } else {
      assert.equal(cell(line), d.opening.first + d.opening.frames + frame);
      assert.deepEqual(line.slice(0, 6), [...dome.slice(0, 5), 1]);
    }
  }
}

// Every soldier pose keeps the same anchor, regardless of how far the crown moves.
for (const [side, name] of ['us', 'ge'].entries()) {
  const d = manifest.drop[name];
  const j = { x: 90, z: 50, heading: side ? -Math.PI / 2 : Math.PI / 2, side };
  for (const [phase, clip] of Object.entries(d.clips)) {
    for (let i = 0; i < clip.length; i++) {
      const progress = (i + 0.5) / clip.length;
      const h = phase === 'touchdown' ? 0 : 0.85;
      const row = { ...j, phase, progress, h };
      const before = JSON.stringify(row);
      const art = sampleBattle(manifest, { ...empty, jumpers: [row] });
      assert.equal(JSON.stringify(row), before);
      assert.deepEqual(art.soldier[0], [
        j.x,
        j.z + 12 * h,
        j.heading,
        2.12,
        2.12,
        1,
        ...d.soldierRects[clip[i].soldier]
      ]);
      if (phase !== 'descent') continue;
      for (const a of [0, 0.25, 0.5, 0.85]) {
        const pose = { ...row, h: a };
        const layers = sampleDrop(manifest, name, phase, progress, a);
        const packet = sampleBattle(manifest, { ...empty, jumpers: [pose] });
        const geometry = [j.x, j.z + 12 * a, j.heading, 7.24, 7.24];
        assert.deepEqual(packet.straps[0], [...geometry, 1, ...layers.straps.rect]);
        assert.deepEqual(packet.canopy[0], [...geometry, Math.max(0.5, 1 - a), ...layers.canopy.rect]);
        assert.deepEqual(packet.chuteShadow[0], [
          j.x,
          j.z,
          ...geometry.slice(2),
          0.24,
          ...layers.canopy.rect
        ]);
      }
    }
  }

  const landing = progress =>
    sampleBattle(manifest, { ...empty, jumpers: [{ ...j, phase: 'touchdown', progress, h: 0 }] });
  const loose = (progress, sees) => sampleBattle(manifest, { ...empty, silks: [{ ...j, progress }] }, sees);
  assert.deepEqual(landing(1).canopy, loose(0).canopy);
  assert.deepEqual(landing(1).chuteShadow, loose(0).chuteShadow);
  assert.equal(landing(0).straps.length, 1);
  assert.equal(landing(1).straps.length, 0);

  // The vent's baked displacement from centre reaches 2.62 m by cell 12.
  // Check the actual crown path across cell boundaries and roster transfer,
  // not the shifting centre of the texture rectangle.
  const crown = [0, 0, 0, 0.06742, 0.26579, 0.56239, 0.92426, 1.31841, 1.71186, 2.07164, 2.36478, 2.55828];
  let prev,
    opacity = 1;
  for (let frame = 0; frame < 34; frame++) {
    const t = (frame * 3.8) / 34;
    const art = t < 0.6 ? landing(t / 0.6) : loose((t - 0.6) / 3.2);
    if (t < 0.6) assert.deepEqual(art.soldier[0].slice(0, 3), [j.x, j.z, j.heading]);
    else assert.ok(!art.soldier && !art.straps);
    const row = art.canopy[0],
      shadow = art.chuteShadow[0];
    assert.equal(cell(row), d.folding.first + frame);
    near(row[2], -Math.atan(0.35));
    assert.deepEqual(row.slice(3, 5), [8.55, 8.55]);
    assert.deepEqual(shadow.slice(0, 5), row.slice(0, 5));
    assert.deepEqual(shadow.slice(6), row.slice(6));
    near(shadow[5], 0.24 * row[5]);
    const [x, z] = along(row, crown[frame] ?? 2.62);
    near(z - j.z, (x - j.x) * 0.35);
    if (!frame) samePoint(row, [j.x, j.z]);
    else assert.ok(x > prev && x - prev < 0.7);
    prev = x;
    assert.ok(row[5] > 0 && row[5] <= opacity);
    if (t <= 2.52) assert.equal(row[5], 1);
    opacity = row[5];
  }
  assert.ok(prev > j.x + 8.6 && opacity < 0.04);
  for (const hidden of [loose(1), loose(0.5, x => x > j.x), loose(0.5, x => x === j.x)])
    assert.deepEqual(hidden, bare);
}
assert.equal(sampleBattle(manifest, frames.get(41.8)).canopy.length, 2);
assert.deepEqual(sampleBattle(manifest, frames.get(41.9)), bare);
const occluded = { side: 1, x: 51, z: 40, h: 0.1, heading: 0, phase: 'descent', progress: 0.1 };
const clear = { ...occluded, x: 12 };
const high = { ...occluded, x: 78, h: 0.8 };
const fog = sampleBattle(manifest, { ...empty, jumpers: [occluded, clear, high] }, x => x < 50);
for (const layer of ['soldier', 'straps', 'canopy'])
  assert.deepEqual(
    fog[layer].map(r => r[0]),
    [12, 78]
  );
assert.deepEqual(
  fog.chuteShadow.map(r => r[0]),
  [12]
);
console.log(
  'A3: aircraft scale, moving door and static line, extracted canopy, exact-size jumper, crown-led folding, fade and fog passed.'
);
