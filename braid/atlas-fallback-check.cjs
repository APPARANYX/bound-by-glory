'use strict';
// Real sheet selection and texture cache, with a deterministic Pixi loader and no browser.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
const book = require('./sprites/rifleman/atlas.json');
const source = name => fs.readFileSync(require.resolve('./' + name), 'utf8');

for (const half of [0, 1]) {
  test('WebP only for missing ' + (half ? 'mobile' : 'full') + ' KTX2 sheets', async () => {
    const location = { href: 'https://example.invalid/braid/lab.html', search: '?webgl=1&webglHalf=' + half };
    const loads = [],
      failures = [],
      images = [];
    const suffix = half ? '.m.ktx2' : '.ktx2';
    class Image {
      set src(url) {
        this.url = new URL(url, location.href).href;
        images.push(this.url);
      }
      get src() {
        return this.url;
      }
    }
    const pixi = {
      Assets: {
        async load(url) {
          loads.push(url);
          const path = new URL(url).pathname.slice('/braid/'.length);
          assert(path.endsWith(suffix));
          // Also reject one existing texture to cover a transient failure after the backfill.
          if (loads.length === 1 || !fs.existsSync(__dirname + '/' + path)) {
            failures.push(url.replace(suffix, '.webp'));
            throw new Error('missing sheet');
          }
          return { source: { pixelWidth: 16, pixelHeight: 16, format: 'rgba8' } };
        }
      },
      TextureSource: { from: im => ({ resource: im, style: {} }) },
      Texture: class {
        constructor({ source }) {
          this.source = source;
        }
      }
    };
    const ctx = vm.createContext({
      location,
      URL,
      Image,
      HTMLImageElement: Image,
      HTMLCanvasElement: class {},
      pixi
    });
    vm.runInContext(
      source('gl-layer.js')
        .replace('var P = null,', 'var P = pixi,')
        .replace('ON: ON,', 'ON: ON, entryFor: entryFor,'),
      ctx
    );
    ctx.BraidGL.active = () => true;
    vm.runInContext(source('atlas.js'), ctx);
    ctx.BraidAtlas.adopt('rifleman', book);
    const list = () => ctx.BraidAtlas.warmList({ all: true });
    const initial = list();
    assert.equal(loads.length, initial.length);
    list();
    assert.equal(images.length, 0, 'no WebP while the first request is pending');
    await Promise.resolve();
    assert(failures.length > 0 && failures.length < initial.length);
    const after = list();
    assert.deepEqual(images.slice().sort(), failures.slice().sort());
    for (const im of after) {
      if (im.__glSheet) {
        assert(ctx.BraidGL.ready(im));
      } else {
        assert.equal(ctx.BraidGL.entryFor(im), null, 'wait for decoding');
        Object.assign(im, { complete: true, naturalWidth: 32, naturalHeight: 32 });
        assert.equal(ctx.BraidGL.entryFor(im).tex.source.resource, im);
      }
    }
    list();
    assert.equal(images.length, failures.length, 'reuse the WebP on subsequent frames');
    assert.equal(loads.length, initial.length, 'no compressed retry loop');
  });
}
