// Compile the existing Fieldworks poses into the live actor loader's square
// cells. Keep the four deduplicated sheets and their original frame indices.
// Never change a stock sheet index or preload these sheets for Quick Play.
'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const poses = require('./units/traverse/traverse.json');
const { w, h, cols, steps, roles } = poses;
const frames = {};
const sheets = Object.entries(roles).map(([id, role]) => {
  const [side, seat] = id.split('-');
  const file = side + '/' + seat + '.webp';
  const ids = new Set();
  for (const [clip, angles] of Object.entries(role.frames)) {
    assert.equal(angles.length, steps);
    for (const sequence of angles) {
      assert.equal(sequence.length, /-(hold|wait)$/.test(clip) ? 1 : 12);
      for (const k of sequence) {
        assert(Number.isInteger(k) && k >= 0);
        ids.add(k);
      }
    }
    frames[side + '/' + clip + '.webp'] = { file, angles };
  }
  assert.equal(Math.max(...ids) + 1, ids.size, 'Non-contiguous traverse frames for ' + id);
  return {
    book: 'traverse',
    file,
    png: '/data/sheets/traverse/' + id + '.png',
    frames: ids.size,
    cell: h / 2,
    cols: Math.ceil(Math.sqrt(ids.size)),
    texel: 2,
    px: 80
  };
});

async function pack(write) {
  const { decode } = require('../../webp-sheet.cjs');
  const half = require('../../half-sheet.cjs');
  for (const sheet of sheets) {
    const { cell } = sheet;
    const filename = path.join(__dirname, 'units/traverse', path.basename(sheet.png, '.png') + '.webp');
    const source = decode(filename);
    if (source) {
      assert.equal(source.width, cols * w);
      assert.equal(source.height, Math.ceil(sheet.frames / cols) * h);
      const frames = Array.from({ length: sheet.frames }, (_, k) => [
        (k % cols) * w,
        Math.floor(k / cols) * h,
        w,
        h
      ]);
      write(sheet.png.slice(1), half(source, frames, cell, sheet.cols));
      continue;
    }
    // Keep existing Node-only builds usable without Pillow.
    const { createCanvas, loadImage } = require('@napi-rs/canvas');
    const image = await loadImage(fs.readFileSync(filename));
    assert.equal(image.width, cols * w);
    assert.equal(image.height, Math.ceil(sheet.frames / cols) * h);
    const canvas = createCanvas(sheet.cols * cell, Math.ceil(sheet.frames / sheet.cols) * cell);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    // The rectangular source is a centered crop of a 192 px square at
    // 80 px/m. Pad the sides to restore its pivot before the 2:1 reduction.
    for (let k = 0; k < sheet.frames; k++) {
      ctx.drawImage(
        image,
        (k % cols) * w,
        Math.floor(k / cols) * h,
        w,
        h,
        (k % sheet.cols) * cell + (h - w) / 4,
        Math.floor(k / sheet.cols) * cell,
        w / 2,
        cell
      );
    }
    write(sheet.png.slice(1), canvas.toBuffer('image/png'));
    canvas.width = canvas.height = 1;
  }
}

// Copied into the campaign factory. The normal Atlas and controller own
// firing, timing and eligibility. Only the visible crew member's pose changes.
function roadCrewPose(frame, seat, lookup, nests) {
  if (!frame || frame.book !== 'rifleman' || !Number.isFinite(seat.baseHeading)) return;
  const clip = lookup[frame.file];
  if (!clip) return;
  const yaw = frame.facing - seat.baseHeading;
  const turn = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  const aim = Math.max(-1, Math.min(1, turn / nests.ARC));
  const column = Math.round((aim + 1) * 0.5 * (clip.angles.length - 1));
  frame.k = clip.angles[column][frame.k];
  frame.book = 'traverse';
  frame.file = clip.file;
  if (frame.muzzle && seat.role === 'gunner') {
    const pivot = nests.PLACE.gunner[1];
    const reach = -frame.muzzle[1] - pivot;
    frame.muzzle = [reach * Math.sin(turn), -pivot - reach * Math.cos(turn)];
    frame.flashHeading = frame.facing;
  }
  frame.facing = seat.baseHeading;
}

function crew(source) {
  if (source.includes('const SHEETS=null;')) return source; // Headless simulations without art.
  const slots = source.match(/const SHEETS=(\[[^\n]+?\]);/);
  assert(slots, 'Expected the native worker sheet table');
  const keys = JSON.parse(slots[1]);
  for (const file of Object.keys(frames))
    assert(keys.includes('rifleman/' + file), 'Missing stock gun clip ' + file);
  for (const sheet of sheets) {
    const key = sheet.book + '/' + sheet.file;
    assert(!keys.includes(key), 'Campaign sheets already appended');
    keys.push(key);
  }
  function replace(needle, code) {
    assert(
      source.includes(needle) && source.indexOf(needle) === source.lastIndexOf(needle),
      'Expected one campaign crew hook at ' + needle
    );
    source = source.replace(needle, () => code);
  }
  replace(
    slots[0],
    'const SHEETS=' +
      JSON.stringify(keys) +
      ';\nconst roadCrewFrames=' +
      JSON.stringify(frames) +
      ';\n' +
      roadCrewPose.toString()
  );
  const gate = 'if (fr && !(ps.flash > 0)) fr.muzzle = null;';
  replace(
    gate,
    gate + '\n        if (!lying && ps.gun) roadCrewPose(fr, ps.gun, roadCrewFrames, globalThis.BraidNests);'
  );
  const tail = '        alpha,\n        shadow\n      ])\n    );';
  replace(tail, tail + '\n    if (fr.flashHeading != null) out[out.length - 1].push(fr.flashHeading);');
  return source;
}

module.exports = Object.assign(crew, { pack, sheets });
