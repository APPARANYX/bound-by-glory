// Exact-size sheets only. Resampling and composition belong to separate packers.
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { png } = require('../terrain-bake/png.js');
const readback = require('./pixel-readback.cjs');
let unavailable = false;

function decode(file) {
  if (unavailable) return null;
  const proc = spawnSync('python3', [path.join(__dirname, 'decode-webp.py'), file], {
    maxBuffer: 128 * 1024 * 1024
  });
  if (proc.error?.code === 'ENOENT' || proc.status === 78) {
    unavailable = true;
    return null;
  }
  if (proc.error) throw proc.error;
  if (proc.status !== 0) throw Error('WebP decode failed for ' + file + ': ' + proc.stderr);
  const width = proc.stdout.readUInt32LE(0),
    height = proc.stdout.readUInt32LE(4);
  const rgba = proc.stdout.subarray(8);
  if (!width || !height || rgba.length !== width * height * 4) throw Error('Invalid WebP size: ' + file);
  return { width, height, rgba };
}

module.exports = function webpSheet(file) {
  const image = decode(file);
  if (!image) return null;
  const { width, height, rgba } = image;
  const samples = readback({ rgba }, { webp: true });
  return { width, height, bytes: png(width, height, samples, 4, { average: true }) };
};
module.exports.decode = decode;
