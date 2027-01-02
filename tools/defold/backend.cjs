// R1 operates on an isolated, fully installed live export. No flags on the ordinary exporter.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
function insert(file, anchor, addition) {
  const source = fs.readFileSync(file, 'utf8');
  assert.equal(source.split(anchor).length, 2, 'Expected one anchor in ' + file);
  fs.writeFileSync(
    file,
    source.replace(anchor, () => anchor + addition)
  );
}

// Bob splits samplers for WGSL at uniform reads, but cannot pass a split texture
// to a sampler2D parameter. Specialize only the dual export, keeping every tap and LOD.
function specializeBlur(file, helpers) {
  let fp = fs.readFileSync(file, 'utf8');
  for (const [fn, samplers] of Object.entries(helpers)) {
    const signature = 'mediump vec4 ' + fn + '(mediump sampler2D t, ';
    const start = fp.indexOf(signature);
    const end = fp.indexOf('\n}', start);
    assert(start >= 0 && end > start, 'Missing ' + fn + ' in ' + file);
    const body = fp.slice(start, end + 2);
    const versions = samplers.map(sampler => {
      const name = fn + '_' + sampler;
      const call = fn + '(' + sampler + ', ';
      assert(fp.includes(call), 'Missing ' + call);
      fp = fp.replaceAll(call, name + '(');
      return body.replace(signature, 'mediump vec4 ' + name + '(').replace(/\bt\b/g, sampler);
    });
    fp = fp.replace(body, () => versions.join('\n\n'));
  }
  assert(!/\bblur(?:Lod)?\(/.test(fp), 'Unhandled blur sampler in ' + file);
  fs.writeFileSync(file, fp);
}

function prepare(dir, graphicsPreset, sha) {
  assert(['webgl', 'dual'].includes(graphicsPreset));
  assert.match(sha, /^[0-9a-f]{40}$/);
  const file = name => path.join(dir, name);
  for (const name of ['data/ktx-index.json', 'ktx.lua'])
    assert(!fs.existsSync(file(name)), 'R1 excludes KTX2 in both arms');
  const inputs = ['world.json', 'battle.js', 'road-battle.js', 'sheets.json'];
  const scene = digest(JSON.stringify(inputs.map(name => digest(fs.readFileSync(file('data/' + name))))));
  const world = JSON.parse(fs.readFileSync(file('data/world.json')));
  assert.equal(world.scenario, 'meeting');
  assert.equal(world.seed, 7);
  const manifest = require('./project.cjs').manifest;
  assert.equal(fs.readFileSync(file('braid.appmanifest'), 'utf8'), manifest('webgl'));
  fs.writeFileSync(file('braid.appmanifest'), manifest(graphicsPreset));
  if (graphicsPreset === 'dual') {
    // 1.14.2 ShaderUtil pairs texture() and textureLod() but skips textureSize().
    // Reconstruct the same sampler Bob generates for the four neighboring reads.
    const down = file('fx/down.fp');
    const source = fs.readFileSync(down, 'utf8');
    assert.equal(source.split('textureSize(scene, 0)').length, 2);
    fs.writeFileSync(
      down,
      source.replace('textureSize(scene, 0)', 'textureSize(sampler2D(scene, scene_separated), 0)')
    );
    specializeBlur(file('fx/composite.fp'), { blur: ['small'], blurLod: ['small'] });
    specializeBlur(file('fx/shade.fp'), { blur: ['small', 'mask'] });
  }
  const view = file('view.script');
  assert.equal(fs.readFileSync(view, 'utf8').match(/function\s+on_message\s*\(/g)?.length, 1);
  insert(
    view,
    'function init(self)',
    `
    if html5.run("typeof window.braidGraphicsInit === 'function' ? 1 : 0") == "1" then
        local adapter, engine = graphics.get_adapter_info(), sys.get_engine_info()
        local report = {family = adapter.family, major = adapter.version_major, minor = adapter.version_minor,
            adapters = graphics.get_engine_adapters(), version = engine.version,
            variant = engine.is_debug and "debug" or "release", sha = "${sha}", preset = "${graphicsPreset}"}
        html5.run("window.braidGraphicsInit(" .. json.encode(report) .. ");void 0")
        msg.post("@render:", "braid_observe_draw")
    end`
  );
  // Acknowledge after the render script submitted the world, composite and HUD. Kit checks visible pixels.
  insert(
    file('fx/braid.render_script'),
    'function on_message(self, message_id, message)',
    `
    if message_id == hash("braid_observe_draw") then self.report_draw = true end`
  );
  insert(
    file('fx/braid.render_script'),
    '    render.draw(self.text)',
    `
    if self.report_draw and not fx.lost and w > 0 and h > 0 then
        self.report_draw = false
        msg.post("main:/view#view", "braid_first_draw")
    end`
  );
  // Extend the live handler. Appending a second definition loses the Explorer acknowledgement.
  insert(
    view,
    'function on_message(self, message_id, message)',
    `
    if message_id == hash("braid_redrawn") then
        html5.run("window.braidMemoryDraw(" .. message.token .. ");void 0")
    end
    if message_id == hash("braid_first_draw") then html5.run("window.braidGraphicsFrame();void 0") end`
  );
  return {
    sha,
    graphicsPreset,
    scene,
    textureMode: 'decoded',
    defold: '1.14.2',
    manifest: digest(manifest(graphicsPreset))
  };
}

function stamp(out, meta, variant) {
  assert(['release', 'debug'].includes(variant));
  const file = name => path.join(out, name);
  const loader = fs.readFileSync(file('dmloader.js'), 'utf8');
  assert(
    loader.length && loader.includes('probeWebGPUSupport') === (meta.graphicsPreset === 'dual'),
    'Wrong Defold loader'
  );
  const engines = fs.readdirSync(out).filter(x => x.endsWith('.wasm'));
  assert.equal(engines.length, 1);
  const wasm = fs.readFileSync(file(engines[0]));
  assert(WebAssembly.validate(wasm), 'Invalid engine');
  const build = { ...meta, variant, wasm: digest(wasm), loader: digest(loader) };
  const observer = fs.readFileSync(path.join(__dirname, 'backend.js'), 'utf8');
  insert(
    file('index.html'),
    '<script src="dmloader.js"></script>',
    `\n<script>(${observer})(${JSON.stringify(build)});</script>`
  );
  fs.writeFileSync(
    file('build.json'),
    JSON.stringify({ ...build, ref: process.env.GITHUB_REF_NAME, builtAt: new Date().toISOString() }) + '\n'
  );
  return build;
}
module.exports = { prepare, stamp };
if (require.main === module) {
  const [, , command, dir, value, meta] = process.argv;
  if (command === 'prepare')
    fs.writeFileSync(meta, JSON.stringify(prepare(dir, value, process.env.GITHUB_SHA)));
  else if (command === 'stamp') console.log(stamp(dir, JSON.parse(fs.readFileSync(meta)), value));
  else throw Error('Expected prepare or stamp');
}
