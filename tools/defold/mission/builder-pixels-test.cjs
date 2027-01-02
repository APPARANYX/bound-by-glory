// Capture the emitted Builder's ground pass before overlaid objects and UI.
// Compare with a separate play worker on precisely the same 500 m draft.
'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const render = require('./game-pixels.cjs');
const { createHash } = require('node:crypto');
const { createCanvas, Path2D, DOMMatrix } = require('@napi-rs/canvas');
async function compare() {
  let code;
  require('./export.cjs')((name, page) => {
    code = page.split('<script>')[1].split('</script>')[0];
  });
  const boot = 'boot().catch(err => {',
    capture = 'art.paintRegion(ctx, xy, L, region, features, roads, w, h, layer, terrain.scenery);';
  for (const key of [boot, capture]) assert.equal(code.split(key).length, 2, key);
  const host = {
    URLSearchParams,
    Path2D,
    DOMMatrix,
    structuredClone,
    console,
    document: { getElementById: () => createCanvas(1, 1), createElement: () => createCanvas(1, 1) },
    matchMedia: () => ({ matches: false }),
    Image: render.workerImage()
  };
  host.window = host;
  const [prefix, editor] = code.split("(() => { 'use strict';");
  const factory = editor.slice(
    editor.indexOf('async function makeBuilderView()'),
    editor.indexOf('function paintBuilder(')
  );
  assert(factory.includes(capture));
  const make = vm.runInNewContext(
    prefix +
      '\nconst E=MissionEngine,mobile=()=>false;\n' +
      factory.replace(
        capture,
        capture + "if(layer==='ground')window.pixel=ctx.canvas.toBuffer('image/png');"
      ) +
      '\nmakeBuilderView',
    host
  );
  const draw = await make();
  const sample = require('./templates.js')('bocage', 500, 107);
  const ctx = createCanvas(512, 512).getContext('2d');
  ctx.setTransform(1.024, 0, 0, 1.024, 0, 0);
  draw(ctx, sample, true);
  const actual = createHash('sha256').update(host.pixel).digest('hex');
  const script = require('../road/field/build.cjs')(
    require('../live.cjs').bundle(require('../export.cjs').labOptions())
  );
  const [expected] = await render(script, {
    scenario: 'mission',
    mission: JSON.stringify(sample),
    seed: 107,
    sharedGameView: '1',
    destruction: true,
    trueFlight: true
  });
  assert.equal(actual, expected, 'Builder versus playable ground');
  console.log('Bocage 107 Builder and play worker 512 px ground matched', actual);
}
compare().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
