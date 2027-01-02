// Offline only. Exercise the real generator and loader callbacks with synthetic engine reports.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const hash = b => require('node:crypto').createHash('sha256').update(b).digest('hex');
const sha = 'a'.repeat(40);
const world = { scenario: 'meeting', seed: 7, pixels: 1024 };
const original = {};
require('./project.cjs')(
  (file, data) => {
    original[file] = Buffer.from(data);
  },
  world,
  [],
  true
);
// Captured before R1 from #905 32a27dec. Neither preset is a new ordinary default.
assert.equal(
  hash(original['game.project']),
  '9cdbcab37bf70f94a3874a81cebdd7a165a67b678e84c3c28057e6b813240512'
);
assert.equal(
  hash(original['braid.appmanifest']),
  '45760026faf4b55c86afd98c9f66b992c24a059486d575913ec27dc35238796d'
);
assert(!original['page.html'].includes('braidGraphics'));
assert(!original['view.script'].includes('get_adapter_info'));
const { prepare, stamp } = require('./backend.cjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'braid-backend-'));
try {
  for (const [name, data] of Object.entries({
    ...original,
    'data/world.json': JSON.stringify(world),
    'data/battle.js': 'battle',
    'data/road-battle.js': 'road',
    'data/sheets.json': '[]'
  })) {
    const file = path.join(tmp, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
  }
  const read = name => fs.readFileSync(path.join(tmp, name), 'utf8');
  const write = (name, bytes) => fs.writeFileSync(path.join(tmp, name), bytes);
  assert.throws(() => prepare(tmp, 'typo', sha));
  const control = prepare(tmp, 'webgl', sha);
  function checkDraws() {
    const view = read('view.script');
    assert.equal(view.match(/function\s+on_message\s*\(/g)?.length, 1);
    for (const name of ['braid_redrawn', 'braid_first_draw', 'braid_presented']) {
      assert.equal(view.split('hash("' + name + '")').length, 2, name);
      assert(read('fx/braid.render_script').includes('"' + name + '"') || name === 'braid_redrawn');
    }
  }
  checkDraws();
  assert.equal(read('braid.appmanifest'), String(original['braid.appmanifest']));
  for (const name of ['view.script', 'fx/braid.render_script']) write(name, original[name]);
  const shaders = ['fx/composite.fp', 'fx/shade.fp'];
  for (const name of shaders) assert.equal(read(name), String(original[name]));
  assert.equal(read('fx/down.fp'), String(original['fx/down.fp']));
  const dual = prepare(tmp, 'dual', sha);
  checkDraws();
  assert.equal(
    read('fx/down.fp').replace('sampler2D(scene, scene_separated)', 'scene'),
    String(original['fx/down.fp'])
  );
  assert.match(read('fx/down.fp'), /textureSize\(sampler2D\(scene, scene_separated\), 0\)/);
  for (const name of shaders) {
    const fp = read(name);
    assert.doesNotMatch(fp, /sampler2D t,|blur(?:Lod)?\(/);
    for (const call of String(original[name]).matchAll(/(blur(?:Lod)?)\((small|mask), ([^;]+)/g)) {
      const [, fn, sampler, args] = call;
      assert(fp.includes(fn + '_' + sampler + '(' + args));
      assert(fp.includes((fn === 'blur' ? 'texture' : 'textureLod') + '(' + sampler + ', uv + DISC[i] * s'));
    }
  }
  assert.equal(control.scene, dual.scene);
  assert.equal(read('game.project'), String(original['game.project']));
  const manifest = read('braid.appmanifest');
  assert.equal(manifest.match(/GraphicsAdapterWebGPU/g).length, 1);
  assert.match(
    manifest,
    /  wasm-web:\n    context:\n      symbols: \[AudioDecoderOpus, ResourceTypeOpus, GraphicsAdapterWebGPU\]/
  );
  assert.match(manifest, /libs: \[decoder_opus, opus, graphics_webgpu\]/);
  for (const flag of [
    'USE_WEBGPU=1',
    'GL_WORKAROUND_SAFARI_GETCONTEXT_BUG=0',
    'ASYNCIFY_IGNORE_INDIRECT=1',
    'requestDeviceCallback(*)',
    'WebGPUCreateSwapchain(*)'
  ])
    assert(manifest.includes(flag));
  assert(!manifest.includes('exclude'));
  assert.match(read('view.script'), /graphics.get_adapter_info\(\)/);
  assert.match(read('view.script'), /graphics.get_engine_adapters\(\)/);
  assert(
    read('fx/braid.render_script').indexOf('braid_first_draw') >
      read('fx/braid.render_script').indexOf('render.draw(self.text)')
  );
  const { lua, lauxlib, to_luastring, to_jsstring } = require('fengari');
  for (const name of ['view.script', 'fx/braid.render_script']) {
    const state = lauxlib.luaL_newstate();
    if (lauxlib.luaL_loadstring(state, to_luastring(read(name))) !== lua.LUA_OK)
      throw Error(name + ': ' + to_jsstring(lua.lua_tostring(state, -1)));
    lua.lua_close(state);
  }
  for (const variant of ['release', 'debug']) {
    const page = '<canvas></canvas><script src="dmloader.js"></script>';
    write('index.html', page);
    write('dmloader.js', 'probeWebGPUSupport');
    write('engine.wasm', Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]));
    const build = stamp(tmp, dual, variant);
    assert.equal(build.variant, variant);
    assert(read('index.html').includes(sha));
    assert.equal(JSON.parse(read('build.json')).graphicsPreset, 'dual');
    write('index.html', page);
    write('dmloader.js', '');
    assert.throws(() => stamp(tmp, dual, variant), /loader/);
  }
  write('data/ktx-index.json', '{}');
  assert.throws(() => prepare(tmp, 'webgl', sha), /KTX/);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

function run({
  flags = '?perf=1',
  gpu = true,
  requested = 'auto',
  preset = 'dual',
  stats = 1,
  surface
} = {}) {
  const canvas = { getContext: type => surface || { type } },
    card = { style: {} },
    params = { engine_arguments: [] };
  const window = {};
  let timeout;
  const build = {
    sha,
    variant: 'release',
    graphicsPreset: preset,
    textureMode: surface ? 'astc4x4+png' : 'decoded'
  };
  vm.runInNewContext(
    '(' + fs.readFileSync(require.resolve('./backend.js'), 'utf8') + ')(' + JSON.stringify(build) + ')',
    {
      window,
      document: { getElementById: () => canvas, createElement: () => card, body: { appendChild() {} } },
      Module: { hasWebGPUSupport: () => gpu },
      CUSTOM_PARAMETERS: params,
      URLSearchParams,
      location: { search: flags + '&graphicsAdapter=' + requested + '&graphicsStats=' + stats },
      setTimeout(fn) {
        timeout = fn;
      },
      clearTimeout() {
        timeout = null;
      },
      console: { info() {} }
    }
  );
  params.start_success?.();
  function init(family, context, extra = {}) {
    if (context) canvas.getContext(context);
    window.braidGraphicsInit({
      family,
      adapters: preset === 'dual' ? ['opengl', 'webgpu'] : ['opengl'],
      sha,
      version: '1.14.2',
      variant: 'release',
      preset,
      ...extra
    });
  }
  return { init, params, card, window, record: window.braidGraphics, expire: () => timeout() };
}
let t = run();
assert.equal(t.record.actual, null);
t.init('webgpu', 'webgpu');
assert.equal(t.record.actual, 'webgpu');
assert.equal(t.record.firstFrame, false);
t.window.braidGraphicsFrame();
assert.equal(t.record.firstFrame, true);
assert.equal(t.record.fallbackReason, null);
t = run({ preset: 'webgl' });
t.init('opengl', 'webgl2');
assert.equal(t.record.actual, 'webgl2');
assert.equal(t.record.fallbackReason, null);
for (const gpu of [true, false]) {
  t = run({ gpu });
  t.init('opengl', 'webgl2');
  assert.equal(t.record.actual, 'webgl2');
  assert.equal(t.record.fallbackReason, gpu ? 'webgpu-probed-but-not-selected' : 'webgpu-unavailable');
  assert.deepEqual([...t.params.engine_arguments], []);
}
t = run({ requested: 'webgpu' });
assert.deepEqual([...t.params.engine_arguments], ['--graphics-adapter=webgpu']);
t.params.start_error(Error('failed'));
assert.match(t.record.error, /failed/);
assert.equal(t.record.fallbackReason, null);
assert(t.card.textContent);
for (const [family, ctx, extra] of [
  ['opengl', 'webgl'],
  ['webgpu', 'webgl2'],
  ['none', null],
  ['webgpu', 'webgpu', { sha: 'old' }],
  ['webgpu', 'webgpu', { variant: 'debug' }],
  ['webgpu', 'webgpu', { adapters: ['opengl'] }]
]) {
  t = run();
  t.init(family, ctx, extra);
  t.window.braidGraphicsFrame();
  assert(t.record.error);
  assert.equal(t.record.firstFrame, false);
}
t = run({ requested: 'opengl' });
t.init('webgpu', 'webgpu');
assert(t.record.error);
t = run();
t.params.unsupported_webgl_callback();
assert(t.card.textContent);
t = run();
t.expire();
assert(t.record.error);
t = run({ stats: 0 });
assert.equal(t.record, undefined);
console.log(
  'R1 ordinary settings, matched snapshot, dual manifest, bundle stamps, selection, failure and first draw passed'
);

// R2 must count actual API writes independently of the number of created resources.
const calls = [];
const queue = {
  writeTexture(d) {
    calls.push(d);
    return 42;
  }
};
const gpuSurface = { configure() {} };
t = run({ surface: gpuSurface });
t.init('webgpu', 'webgpu');
const device = { queue, features: new Set(['texture-compression-astc']) };
gpuSurface.configure({ device });
gpuSurface.configure({ device });
for (const format of ['rgba8unorm', 'astc-4x4-unorm'])
  assert.equal(queue.writeTexture({ texture: { format } }), 42);
t.window.braidTextureStats('webgpu', 'ASTC', 9, 3, 'block-edge', 60);
assert.equal(t.record.deviceASTC, true);
assert.equal(t.record.textures.astcWrites, 1);
assert.equal(t.record.textures.packed, 9);
assert.equal(calls.length, 2);
assert.match(t.card.textContent, /WebGPU · 60 FPS · aaaaaaaa\nASTC writes 1 · PNG 3 · block-edge/);
const replacement = { queue: { writeTexture() {} }, features: device.features };
gpuSurface.configure({ device: replacement });
queue.writeTexture({ texture: { format: 'astc-4x4-unorm' } });
t.window.braidTextureStats('webgpu', 'ASTC', 9, 3, '', 60);
assert.equal(t.record.textures.astcWrites, 0);
replacement.queue.writeTexture({ texture: { format: 'astc-4x4-unorm' } });
t.window.braidTextureStats('webgpu', 'ASTC', 9, 3, '', 60);
assert.equal(t.record.textures.astcWrites, 1);
const glSurface = { compressedTexImage2D() {} };
t = run({ surface: glSurface, gpu: false });
t.init('opengl', 'webgl2');
glSurface.compressedTexImage2D(0, 0, 0x93b0);
glSurface.compressedTexImage2D(0, 0, 0x93b1);
t.window.braidTextureStats('opengl', 'ASTC', 1, 0, '', 57);
assert.equal(t.record.textures.astcWrites, 1);
assert.match(t.card.textContent, /WebGL 2 · 57 FPS/);
t = run({ surface: Object.freeze({ configure() {} }) });
t.init('webgpu', 'webgpu');
t.window.braidTextureStats('webgpu', 'off', 0, 6, 'off', 55);
assert.equal(t.record.textures.astcWrites, null);
assert.match(t.card.textContent, /ASTC writes [\?] · PNG 6 · off/);
t = run({ surface: gpuSurface, stats: 0 });
assert.equal(t.window.braidTextureStats, undefined);
console.log('R2 upload counters, unreadable counters, stats off and phone readout passed');

// Release assertions may contain a path much wider than the phone. Preserve
// the original for QA and keep the useful part above any long function signature.
const phone = { compressedTexImage2D() {} };
t = run({ requested: 'opengl', surface: phone });
t.init('opengl', 'webgl2');
t.window.braidGraphicsFrame();
for (let i = 0; i < 422; i++) phone.compressedTexImage2D(0, 0, 0x93b0);
t.window.braidTextureStats('opengl', 'ASTC', 422, 0, '', 60);
const abort =
  'Error: Engine aborted: Assertion failed: info != 0, at: ' +
  '/home/runner/work/defold/defold/engine/gamesys/src/gamesys/components/comp_mesh.cpp,820,RenderBatchLocalVS';
t.params.start_error(abort);
assert.equal(t.record.error, abort);
assert.match(t.card.textContent, /Runtime error/);
assert.match(t.card.textContent, /comp_mesh\.cpp,820,RenderBatchLocalVS/);
assert.doesNotMatch(t.card.textContent, /home\/runner|Try the WebGL control/);
assert.match(t.card.textContent, /webgl2.*dual.*opengl/);
assert.match(t.card.textContent, /ASTC writes 422.*PNG 0/);
assert.match(t.card.style.cssText, /overflow-wrap:anywhere/);
assert.match(t.card.style.cssText, /overflow:auto/);
const originalError = t.card.textContent;
t.params.start_error('secondary error');
assert.equal(t.card.textContent, originalError);
t = run({ stats: 0 });
t.params.start_error('No supported graphics adapter.');
assert.match(t.card.textContent, /No supported graphics adapter/);
assert.doesNotMatch(t.card.textContent, /Runtime error/);
console.log('Mobile runtime errors retain the source site, adapter, first error and texture counts');

const timingSurface = { configure() {} };
const originalConfigure = timingSurface.configure;
t = run({ stats: 0, flags: '?graphicsIdentity=1&mem=0&perf=0', surface: timingSurface });
t.init('webgpu', 'webgpu');
t.window.braidGraphicsFrame();
assert.equal(t.record.actual, 'webgpu');
assert.equal(t.record.firstFrame, true);
assert.equal(t.record.observations, 'identity');
assert.equal(t.record.standardTextures, true);
assert.equal(timingSurface.configure, originalConfigure);
assert.equal(t.window.braidTextureStats, undefined);
t = run({ stats: 0, flags: '?graphicsIdentity=1&perf=1' });
assert.equal(t.record.observations, 'mixed');
t = run({ flags: '?mem=1' });
assert.equal(t.record.observations, 'resources');
assert.equal(t.record.standardTextures, true);
t = run({ flags: '?mem=1&ktx2=0' });
assert.equal(t.record.standardTextures, false);
console.log('R4 adapter identity without upload hooks, mixed-mode and resource tags passed');
