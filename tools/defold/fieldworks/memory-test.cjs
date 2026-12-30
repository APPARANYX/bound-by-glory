// Synthetic allocation trace. No browser or GPU required.
const fs = require('node:fs'),
  vm = require('node:vm'),
  assert = require('node:assert/strict');
const script = fs.readFileSync(__dirname + '/memory.js', 'utf8');
vm.runInNewContext(script, { URLSearchParams, location: { search: '?perf=1' } });
const card = { style: {} },
  events = {},
  noop = () => {};
const gl = { TEXTURE0: 1, TEXTURE_2D: 2, RGBA: 3, UNSIGNED_BYTE: 4, RGBA8: 5, RGB: 6 };
for (const fn of [
  'bindTexture',
  'activeTexture',
  'texImage2D',
  'texStorage2D',
  'generateMipmap',
  'compressedTexImage2D',
  'deleteTexture'
])
  gl[fn] = noop;
const canvas = { getContext: () => gl, addEventListener: (n, f) => (events[n] = f) };
const window = {};
vm.runInNewContext(script, {
  URLSearchParams,
  location: { search: '?mem=1' },
  window,
  document: { getElementById: () => canvas, createElement: () => card, body: { appendChild: noop } },
  setInterval: noop,
  addEventListener: noop
});
assert.equal(canvas.getContext('webgl2'), gl);
const a = {},
  b = {};
function expect(line) {
  window.braidMemory(64 * 1048576, 160 * 1048576, 12, 64, 2048, 16 * 1048576, 524288);
  assert.ok(card.textContent.includes(line), card.textContent);
}
gl.bindTexture(2, a);
gl.texImage2D(2, 0, 3, 2048, 2048, 0, 3, 4, null);
expect('Textures 16.0  peak 16.0');
gl.texImage2D(2, 0, 3, 3, 4, { width: 1024, height: 1024 });
expect('Textures 4.0  peak 16.0');
gl.activeTexture(2);
gl.bindTexture(2, b);
gl.texStorage2D(2, 2, 5, 2048, 2048);
expect('Textures 24.0  peak 24.0');
gl.generateMipmap(2);
gl.deleteTexture(b);
gl.deleteTexture(b);
expect('Textures 4.0  peak 24.0');
gl.activeTexture(1);
gl.generateMipmap(2);
gl.generateMipmap(2);
expect('Textures 5.3  peak 24.0');
gl.deleteTexture(a);
expect('Textures 0.0  peak 24.0');
expect('Actors (RGBA) 64.0/160  Tiles 12/64');
expect('Payload MiB: actors 16.0  tiles 0.5');
expect('Lua 2.0  peak 2.0');
gl.bindTexture(2, {});
gl.compressedTexImage2D(2, 0, 123, 1024, 1024, 0, { byteLength: 1048576 });
expect('Textures 1.0  peak 24.0');
events.webglcontextlost();
expect('Textures unavailable');
events.webglcontextrestored();
expect('Textures 0.0  peak 24.0');
console.log('Memory HUD allocation, peak, counters, reset and opt-out checks passed');
