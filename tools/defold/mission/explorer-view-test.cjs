'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { createCanvas, loadImage, DOMMatrix, Path2D } = require('@napi-rs/canvas');
const files = {};
require('./hinterland-export.cjs')((name, data) => (files[name.slice('bundle/web/'.length)] = data));
const host = {
  URLSearchParams,
  Path2D,
  DOMMatrix,
  console,
  structuredClone,
  Image: require('./game-pixels.cjs').workerImage(),
  document: { createElement: () => createCanvas(1, 1) }
};
host.window = host;
vm.createContext(host);
let executed = 0;
for (const [, src, body] of files['hinterland-preview.html'].matchAll(
  /<script(?: src="([^"]+)")?>([\s\S]*?)<\/script>/g
)) {
  if (src === 'hinterland-preview.js') break;
  const code = src ? files[src].toString() : body;
  vm.runInContext(code, host);
  executed++;
}
assert.equal(executed, 5);
async function compare() {
  const view = await host.openExplorerView(false);
  assert.equal(view.revision, require('./game-view.cjs').data.revision);
  const H = host.BraidHinterland,
    P = host.BraidHinterlandPaint;
  const assets = {};
  for (const name of Object.keys(P.sheetFrames)) {
    const file = host.BraidScenery.sheetUrl(name).split('?')[0];
    assets[name] = await loadImage(files[file] || path.resolve(__dirname, '../../../braid', file));
    assert(P.validSheet(name, assets[name]), name);
  }
  let trees = 0,
    roofs = 0;
  const instrumented = {
    begin(...args) {
      const pass = view.begin(...args);
      return {
        ...pass,
        tree(...a) {
          trees++;
          pass.tree(...a);
        },
        roof(...a) {
          roofs++;
          pass.roof(...a);
        }
      };
    }
  };
  for (const [i, layout] of H.choices.layout.entries()) {
    const map = H.create(107, { layout, size: (i + 1) * 1000, bases: 'both' });
    const saved = JSON.stringify(H.snapshot(map));
    const target = P.scenery(map).sites.find(s => s.buildings.length)?.buildings[0] || map.markers[0];
    const render = (renderer, overview, sheets = assets) => {
      const c = createCanvas(384, 300),
        g = c.getContext('2d');
      const v = {
        width: 384,
        height: 300,
        overview,
        terrainOnly: true,
        x: overview ? map.size / 2 : target.x,
        y: overview ? map.size / 2 : target.y,
        scale: overview ? 300 / map.size : 2
      };
      P.draw(g, map, { ...v, renderer }, sheets, createCanvas, DOMMatrix);
      return c.toBuffer('image/png');
    };
    const result = render(instrumented, false);
    assert(result.length > 1500);
    if (i === 0) {
      assert(trees && roofs);
      // A landscape request may fail before the game atlas loads successfully.
      // Exercise both fallback paths with the same open renderer and draft.
      const partial = { ...assets };
      delete partial['terrain-normandy'];
      delete partial['normandy-village'];
      const priorTrees = trees, priorRoofs = roofs;
      assert(render(instrumented, false, partial).length > 1500);
      assert(trees > priorTrees && roofs > priorRoofs);
      assert(render(view, true, partial).length > 1500);
      assert(result.equals(render(view, false)));
    }
    // Compare lossless output within this process. Hosted Defold uploads
    // and physical display quality require separate, matched captures.
    const overview = render(view, true);
    assert(overview.length > 1500);
    assert(result.equals(render(undefined, false)), layout + ' detail differs from Hinterland');
    assert(overview.equals(render(undefined, true)), layout + ' overview differs from Hinterland');
    assert.equal(JSON.stringify(H.snapshot(map)), saved);
    console.log(layout, map.size, 'overview, detail, draft bytes passed');
  }
  assert(trees > 0 && roofs > 0);
  console.log('Shared terrain calls', { trees, roofs });
}
compare().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
