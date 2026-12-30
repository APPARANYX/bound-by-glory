// Non-interlaced RGB8/RGBA8 from Chromium and the Defold exporter. Return null
// for other input formats so callers can retain their existing image loader.
const { crc32, inflateSync } = require('node:zlib');
const signature = Buffer.from('89504e470d0a1a0a', 'hex');

function paeth(a, b, c) {
  const x = Math.abs(b - c),
    y = Math.abs(a - c),
    z = Math.abs(a + b - 2 * c);
  return x <= y && x <= z ? a : y <= z ? b : c;
}

module.exports = function readPng(bytes) {
  if (!bytes.subarray(0, 8).equals(signature)) return null;
  const data = [];
  let width,
    height,
    channels,
    ended = false;
  for (let i = 8; i + 12 <= bytes.length; ) {
    const size = bytes.readUInt32BE(i);
    const type = bytes.toString('latin1', i + 4, i + 8);
    const end = i + 8 + size;
    if (end + 4 > bytes.length || crc32(bytes.subarray(i + 4, end)) !== bytes.readUInt32BE(end))
      throw Error('Damaged PNG chunk: ' + type);
    const chunk = bytes.subarray(i + 8, end);
    if (type === 'IHDR') {
      if (i !== 8 || size !== 13) throw Error('Invalid PNG header');
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      channels = chunk[9] === 2 ? 3 : chunk[9] === 6 ? 4 : 0;
      if (!width || !height || width * height > 64 * 1024 * 1024) throw Error('Invalid or oversized PNG');
      if (!channels || chunk[8] !== 8 || chunk[10] || chunk[11] || chunk[12]) return null;
    } else if (!width) throw Error('Missing PNG header');
    else if (type === 'IDAT') data.push(chunk);
    else if (type === 'IEND') {
      ended = size === 0;
      break;
    } else if (
      type === 'tRNS' ||
      type === 'acTL' ||
      type === 'iCCP' ||
      (type !== 'PLTE' && !(bytes[i + 4] & 32))
    )
      return null;
    i = end + 4;
  }
  if (!ended || !data.length) throw Error('Incomplete PNG');
  const stride = width * channels + 1;
  const length = stride * height;
  const rows = inflateSync(Buffer.concat(data), { maxOutputLength: length });
  if (rows.length !== length) throw Error('Wrong PNG row count');
  const rgba = Buffer.alloc(width * height * 4, 255);
  let opaque = true;
  for (let row = 0, dst = 0; row < length; row += stride) {
    const filter = rows[row];
    if (filter > 4) throw Error('Invalid PNG filter');
    for (let x = 0; x < stride - 1; x++) {
      const i = row + 1 + x;
      const a = x >= channels ? rows[i - channels] : 0;
      const b = row ? rows[i - stride] : 0;
      const c = row && x >= channels ? rows[i - stride - channels] : 0;
      if (filter === 1) rows[i] += a;
      if (filter === 2) rows[i] += b;
      if (filter === 3) rows[i] += (a + b) >> 1;
      if (filter === 4) rows[i] += paeth(a, b, c);
      if (channels === 3 && dst % 4 === 3) dst++;
      if (dst % 4 === 3 && rows[i] !== 255) opaque = false;
      rgba[dst++] = rows[i];
    }
  }
  return { width, height, rgba, opaque };
};
