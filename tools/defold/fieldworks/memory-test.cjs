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
expect('Textures 0.0  peak 0.0');
console.log('Memory HUD allocation, peak, counters, reset and opt-out checks passed');

function surfaceTest() {
  const events = {},
    view = { braidGraphics: {} },
    screen = { style: {} };
  const surface = { configure() {} };
  const canvas = { addEventListener: listenLater, getContext: () => surface };
  function listenLater(n, f) {
    events[n] = f;
  }
  const listen = (n, f) => {
    events[n] = f;
  };
  vm.runInNewContext(script, {
    URLSearchParams,
    location: { search: '?mem=1' },
    window: view,
    document: {
      addEventListener: listen,
      getElementById: () => canvas,
      createElement: () => screen,
      body: { appendChild: noop }
    },
    setInterval: noop,
    addEventListener: listen
  });
  canvas.getContext('webgpu');
  return { events, view, surface, screen };
}
vm.runInNewContext(script, { URLSearchParams, location: { search: '?mem=1&graphicsStats=0' } });
const exposed = window.braidMemorySnapshot;
assert.equal(exposed().peakBytes, 0);
assert.equal(exposed().residentTiles, 12);
gl.bindTexture(2, a);
gl.texImage2D(2, 0, 3, 64, 64, 0, 3, 4, null);
assert.equal(exposed().liveBytes, 0, 'stale GL texture ignored');
assert.equal(exposed().recoveries, 0);
window.braidMemoryDraw(window.braidMemoryPoll());
assert.equal(exposed().recoveries, 1);
const { view, surface, events: gpuEvents, screen } = surfaceTest();
const read = view.braidMemorySnapshot;
assert.equal(read().liveBytes, null);
assert.equal(read().pendingBytes, null);
function makeDevice() {
  let lose;
  return {
    lost: {
      then(f) {
        lose = f;
      }
    },
    lose() {
      lose();
    },
    createTexture(d) {
      return { ...d, destroy() {} };
    }
  };
}
const first = makeDevice(),
  second = makeDevice();
surface.configure({ device: first });
assert.equal(read().backend, 'webgpu');
const descriptor = { format: 'astc-4x4-unorm', width: 12, height: 8, mipLevelCount: 2 };
const old = first.createTexture(descriptor);
assert.equal(read().liveBytes, 128);
surface.configure({ device: first });
assert.equal(read().liveBytes, 128);
view.braidMemory(30, 99, 10, 64, 1024, 5, 9, 32, 2);
assert.equal(read().residentTiles, 10);
assert.equal(read().pendingBytes, 32);
assert.equal(read().queueDepth, 2);
first.lose();
assert.equal(read().liveBytes, null);
assert.equal(read().residentTiles, null);
assert.ok(view.braidMemoryPoll() < 0);
surface.configure({ device: second });
assert.equal(read().peakBytes, 0);
const stamp = view.braidMemoryPoll();
assert.ok(stamp > 0);
view.braidMemoryDraw(stamp - 1);
assert.equal(read().recoveries, 0);
view.braidMemoryDraw(stamp);
view.braidMemoryDraw(stamp);
assert.equal(read().recoveries, 1);
for (let i = 0; i < 100; i++) {
  let tex = second.createTexture({ format: 'rgba8unorm', width: 8, height: 8, sampleCount: 4 });
  old.destroy();
  first.createTexture(descriptor);
  assert.equal(read().liveBytes, 1024);
  tex.destroy();
  tex.destroy();
  assert.equal(read().liveBytes, 0);
  assert.equal(read().handles, 0);
}
gpuEvents.pageshow({ persisted: true });
assert.ok(view.braidMemoryPoll() > 0);
view.braidMemoryDraw(view.braidMemoryPoll());
assert.equal(read().resumes, 1);
second.createTexture({ format: 'unknown', width: 7, height: 9 });
assert.equal(read().liveBytes, null);
assert.equal(read().peakBytes, null);
assert.match(screen.textContent, /unavailable/);
console.log('WebGPU block sizes, 100 releases, loss, redraw, resume and stale generations passed');
