// node scripts/probes/braid-view-edge.cjs
// Exercise the Lab's actual camera without starting a browser or a battle.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const src = require('node:fs').readFileSync(require.resolve('../../braid/lab.js'), 'utf8');
const constants = ['FPS_ANCHOR', 'FPS_AHEAD', 'FPS_ADS', 'MAX_PPM'].map((key) => {
  const line = src.split('\n').find((s) => s.trimStart().startsWith(key + ' = '));
  assert.ok(line, 'Missing ' + key);
  return 'const ' + line.split('//')[0].trim().replace(/,$/, ';');
});
const camera = src.match(/^  function playerCamera\(b\) \{[\s\S]*?^  \}/m);
assert.ok(camera, 'Missing playerCamera');
const b = { rt: { player: 0, ext: [0] }, bodies: [{ alive: true }] };
const state = { a: b, view: 'A', playerView: {} };
const context = vm.createContext({ state, PLAYER_CAM: true, BraidPresentation: { pose: (m) => m } });
vm.runInContext([...constants, camera[0], 'state.ahead = FPS_AHEAD.length - 1;'].join('\n'), context);
for (const [width, height] of [[1440, 900], [390, 844], [844, 390]]) {
  context.VW = width;
  context.VH = height;
  for (const steady of [false, true]) {
    state.playerView.long = steady;
    for (const heading of [0, Math.PI / 3, Math.PI]) {
      b.bodies[0].heading = heading;
      const { ay, ppm, ahead } = context.playerCamera(b);
      const edge = ay / ppm;
      assert.equal(ahead, 180);
      assert.ok(Math.abs(edge - (steady ? 112.5 : 180)) < 1e-8, 'Forward edge changed: ' + edge);
      if (!heading) console.log(width + 'x' + height, steady ? 'steady' : 'normal', edge.toFixed(1), 'm');
    }
  }
}
