// node scripts/probes/braid-view-edge.cjs
// Exercise the Lab's actual camera without starting a browser or a battle.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const src = require('node:fs').readFileSync(require.resolve('../../braid/lab.js'), 'utf8');
const constants = ['VIEW75', 'FPS_ANCHOR', 'FPS_AHEAD', 'FPS_ADS', 'ADS_OUT', 'ADS_SCALE', 'LB_AHEAD', 'LT_BASE_M', 'MAX_PPM'].map((key) => {
  const line = src.split('\n').find((s) => s.trimStart().startsWith(key + ' = '));
  assert.ok(line, 'Missing ' + key);
  return 'const ' + line.split('//')[0].trim().replace(/,$/, ';');
});
const camera = src.match(/^  function playerCamera\(b\) \{[\s\S]*?^  \}/m);
assert.ok(camera, 'Missing playerCamera');
const b = { rt: { player: 0, ext: [0] }, bodies: [{ alive: true }] };
const state = { a: b, view: 'A', playerView: {} };
const context = vm.createContext({ location: { search: '' }, state, PLAYER_CAM: true, BraidPresentation: { pose: (m) => m } });
vm.runInContext([...constants, camera[0], 'state.ahead = FPS_AHEAD.length - 1;'].join('\n'), context);
for (const [width, height] of [[1440, 900], [390, 844], [844, 390]]) {
  context.VW = width;
  context.VH = height;
  /* Forward edge in metres at the defaults: normal = the widest view step (180); LT's steady keeps the
     weapon's absolute reach (adsOut: 90 m / 0.72 for a rifle = 125); LB's steady shows 35 m (lbAhead). */
  for (const [steady, close, want] of [['normal', false, 180], ['lt', false, 125], ['lb', true, 35]]) {
    state.playerView.long = steady !== 'normal';
    state.playerView.close = close;
    for (const heading of [0, Math.PI / 3, Math.PI]) {
      b.bodies[0].heading = heading;
      const { ay, ppm, ahead } = context.playerCamera(b);
      const edge = ay / ppm;
      assert.equal(ahead, want);
      assert.ok(Math.abs(edge - want) < 1e-8, 'Forward edge changed: ' + steady + ' ' + edge);
      if (!heading) console.log(width + 'x' + height, steady, edge.toFixed(1), 'm');
    }
  }
}
