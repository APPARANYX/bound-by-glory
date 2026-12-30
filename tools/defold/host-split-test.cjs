// Verify the generated ordinary and campaign factories, including desktop
// output ownership even on machines without a compiled QuickJS tree.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const campaign = require('./road/field/build.cjs');
module.exports = function check(web, desktop) {
  for (const source of [web, campaign(web)]) {
    assert.doesNotMatch(source, /\b(?:__cv|createCanvasHost|canvas_ity)\b/);
    assert.match(source, /function workerCanvasHost\(/);
    assert.match(source, /function webCanvasHost\(/);
  }
  for (const source of [desktop, campaign(desktop)]) {
    assert.match(source, /createCanvasHost\(__cv\)/);
    assert.match(source, /function webCanvasHost\(/);
    new vm.Script(source);
  }
  const events = [];
  const bridge = {
    image: () => null,
    create(w, h) {
      events.push([w, h]);
      return 41;
    },
    output(id) {
      events.push(['output', id]);
    },
    free(id) {
      events.push(['free', id]);
    }
  };
  const marker = 'return startBattle(options);';
  assert.equal(desktop.split(marker).length, 2);
  const make = vm.runInNewContext(desktop.replace(marker, 'return __host;'), { __cv: bridge });
  const host = make('{}');
  assert(host.needs().length > 0);
  assert.equal(host.ready(), false);
  const c = host.document.createElement('canvas');
  host.output(c);
  assert.equal(c.__id, 0);
  assert.deepEqual(events.slice(-3), [
    [300, 150],
    ['output', 41],
    ['free', 41]
  ]);
  console.log('HTML5 factories omit the native adapter. Desktop bridge output and release passed.');
};

// Optional cross-revision comparison using matched plain Meeting 7 factories.
if (require.main === module) {
  const control = require('node:fs').readFileSync(process.argv[2], 'utf8');
  const web = require('./live.cjs').bundle({
    scenario: 'meeting',
    seed: 7,
    squads: 2,
    enemySquads: 2,
    perSquad: 8
  });
  const before = vm.runInNewContext(control)('{"destruction":true,"trueFlight":true}');
  let reads = 0;
  const after = vm.runInNewContext(web, {
    get __cv() {
      reads++;
      return undefined;
    }
  })('{"destruction":true,"trueFlight":true}');
  for (let tick = 0; tick < 120; tick++) {
    const input = JSON.stringify({ pl: { now: tick / 60 }, views: tick % 10 ? 0 : 2 });
    assert(before(input) === after(input), 'Changed frame ' + tick);
  }
  assert.equal(reads, 0);
  console.log(
    '120 identical frames, zero bridge reads, factory bytes',
    Buffer.byteLength(control),
    '->',
    Buffer.byteLength(web)
  );
}
