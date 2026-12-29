// Run in Node against the exact actor export and the campaign worker. No browser or renderer stubs.
'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadImage, createCanvas } = require('@napi-rs/canvas');
const { bundle, roleBooks } = require('../../live.cjs');
const exported = require('../../export.cjs');
const crew = require('./crew.cjs');
const poses = require('./units/traverse/traverse.json');
const sheets = [],
  atlases = {};

for (const book of roleBooks) {
  const atlas = (atlases[book] = require('../../../../braid/sprites/' + book + '/atlas.json'));
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlas.factions[side].clips)) sheets.push({ book, file: c.file });
}

async function checkPack() {
  const files = new Map();
  await crew.pack((p, bytes) => files.set('/' + p, bytes));
  assert.equal(files.size, 4);
  let count = 0;
  for (const sheet of crew.sheets) {
    const img = await loadImage(files.get(sheet.png));
    const { cell, frames, cols } = sheet;
    assert.equal(img.width, cell * cols);
    assert.equal(img.height, cell * Math.ceil(frames / cols));
    assert.equal(sheet.texel * cell, poses.h);
    const g = createCanvas(img.width, img.height).getContext('2d');
    g.drawImage(img, 0, 0);
    const rgba = g.getImageData(0, 0, img.width, img.height).data;
    const pad = (poses.h - poses.w) / (2 * sheet.texel);
    for (let k = 0; k < frames; k++) {
      let pixels = 0;
      const x0 = (k % cols) * cell,
        y0 = Math.floor(k / cols) * cell;
      for (let y = 0; y < cell; y++) {
        const row = ((y0 + y) * img.width + x0) * 4 + 3;
        for (let x = 0; x < cell; x++)
          if (rgba[row + x * 4] > 8) {
            assert(x >= pad && x < cell - pad, 'Pose cropped away from pivot');
            pixels++;
          }
      }
      assert(pixels > 100, 'Empty mounted frame');
      count++;
    }
    g.canvas.width = g.canvas.height = 1;
  }
  console.log('Mounted crew export passed for', count, 'unique cells in', files.size, 'sheets');
}

function samples(source) {
  // Inspect the actual emitted angle/phase selector before starting a world.
  const fixture = source.replace(
    'return startBattle(options);',
    'return {choose:roadCrewPose, frames:roadCrewFrames, nests:globalThis.BraidNests, keys:SHEETS};'
  );
  const { choose, frames, nests, keys } = vm.runInNewContext(fixture)('{}');
  assert.deepEqual(
    Array.from(keys),
    sheets.concat(crew.sheets).map(s => s.book + '/' + s.file)
  );
  const base = Math.PI - 0.004;
  let count = 0;
  for (const [id, set] of Object.entries(poses.roles)) {
    const [side, role] = id.split('-');
    const seat = { baseHeading: base, role };
    for (const [clip, angles] of Object.entries(set.frames)) {
      const body = atlases.rifleman.factions[side].clips[clip];
      for (let aim = 0; aim < poses.steps; aim++) {
        const turn = nests.ARC * ((2 * aim) / (poses.steps - 1) - 1);
        const facing = Math.atan2(Math.sin(base + turn), Math.cos(base + turn));
        for (let k = 0; k < body.frames; k++) {
          const frame = { book: 'rifleman', file: body.file, k, facing, muzzle: body.muzzle?.[k] };
          choose(frame, seat, frames, nests);
          assert.equal(frame.book, 'traverse');
          assert.equal(frame.file, side + '/' + role + '.webp');
          assert.equal(frame.facing, base);
          assert.equal(frame.k, angles[aim][k]);
          if (role === 'gunner') {
            assert.equal(frame.flashHeading, facing);
            const pivot = nests.PLACE.gunner[1],
              reach = -body.muzzle[k][1] - pivot;
            assert(Math.abs(frame.muzzle[0] - reach * Math.sin(turn)) < 1e-6);
            assert(Math.abs(frame.muzzle[1] + pivot + reach * Math.cos(turn)) < 1e-6);
          } else assert.equal(frame.flashHeading, undefined);
          count++;
        }
      }
    }
  }
  console.log('Mounted pose lookup passed for', count, 'samples across the heading wrap');
}

function sweep(factory, road, side) {
  const tick = factory(JSON.stringify({ road }));
  const control = pl => JSON.parse(tick(JSON.stringify({ pl, packet: 2, views: 6 })));
  const id = side + '-s2-m0';
  control({ next: true, id });
  control({ care: true });
  const sheet = crew.sheets.find(s => s.file === side + '/gunner.webp');
  const index = sheets.length + crew.sheets.indexOf(sheet) + 1;
  const angles = poses.roles[side + '-gunner'].frames['gun-fire'];
  const used = new Set();
  let anchor,
    flashes = 0;
  for (let i = 0; i < 58; i++) {
    const p = control({ turn: i < 13 ? 0.19 : i < 32 ? -0.19 : 0.19, firing: i >= 10, now: i * 100 });
    for (const view of p.views) {
      const a = view.m.find(v => v[0] === p.player);
      assert(a);
      if (a[4] !== index) {
        assert(i < 6, 'Left gun during sweep');
        continue;
      }
      const angle = angles.findIndex(row => row.includes(a[5]));
      assert(angle >= 0 && angle < poses.steps);
      used.add(angle);
      const fixed = [a[2], a[3], a[6], a[7]];
      if (!anchor) anchor = fixed;
      assert.deepEqual(fixed, anchor, 'Seat anchor shifted while aiming');
      assert.equal(a[10], 2);
      assert.equal(a[14], 1);
      assert.equal(a[15], 1);
      if (a[12] != null) {
        assert(Number.isFinite(a[16]));
        assert(Math.abs(a[16] - a[6] - ((angle - 12) * 0.61) / 12) < 0.026);
        flashes++;
      }
    }
  }
  assert(used.has(0) && used.has(poses.steps - 1) && used.size >= 22);
  assert(flashes > 0);
  const after = control({ care: true });
  assert(after.views.at(-1).m.find(v => v[0] === after.player)[4] <= sheets.length);
  console.log(
    'Stationary crew',
    id,
    'passed',
    used.size,
    'aims and',
    flashes,
    'muzzle samples, then dismounted'
  );
}

async function main() {
  await checkPack();
  const source = bundle(
    {
      ...exported.labOptions(),
      ...exported.scenarios().get('meeting'),
      scenario: 'meeting',
      seed: 7,
      destruction: true,
      trueFlight: true,
      worldMesh: true,
      breakableMesh: true
    },
    { sheets, atlases }
  );
  assert(!source.includes('roadCrewPose'));
  const campaign = require('./build.cjs')(source);
  samples(campaign);
  const factory = vm.runInNewContext(campaign);
  sweep(factory, 1, 'ge');
  sweep(factory, 2, 'us');
}

main().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
