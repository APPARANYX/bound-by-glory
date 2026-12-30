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
  // Resolve two dependent requests on consecutive polls. The callback
  // queues a new sheet while an earlier request is still outstanding.
  const sheets = new Map();
  const source =
    require('node:fs').readFileSync(require('node:path').join(__dirname, 'canvas.js'), 'utf8') +
    '\ncreateCanvasHost';
  const factory = vm.runInNewContext(source);
  const pending = factory({
    ...bridge,
    image: key => sheets.get(key),
    output() {
      throw Error('output unavailable');
    }
  });
  const loaded = [];
  function request(name, next) {
    const image = new pending.Image();
    image.onload = () => {
      loaded.push(name);
      if (next) request(next);
    };
    image.src = 'sprites/terrain/' + name + '.webp';
  }
  request('first', 'next');
  request('late');
  sheets.set('first', [1, 16, 16]);
  pending.poll();
  assert.deepEqual([...pending.needs()], ['late', 'next']);
  assert.equal(pending.ready(), false);
  sheets.set('late', [2, 32, 32]);
  sheets.set('next', [3, 24, 24]);
  pending.poll();
  pending.poll();
  assert.deepEqual(loaded, ['first', 'late', 'next']);
  assert.equal(pending.ready(), true);
  // Reassignment cancels both queued and already resolved requests.
  // Flush callbacks explicitly so duplicate completion cannot hide after exit.
  const callbacks = [];
  const makeHost = vm.runInNewContext(source, {
    Promise: { resolve: () => ({ then: fn => callbacks.push(fn) }) }
  });
  const swap = makeHost({ image: name => sheets.get(name) });
  const pic = new swap.Image();
  const ids = [];
  pic.onload = () => ids.push(pic.__id);
  const path = name => 'sprites/terrain/' + name + '.webp';
  pic.src = path('discard');
  pic.src = path('replacement');
  sheets.set('replacement', [7, 29, 18]);
  swap.poll();
  assert.deepEqual(ids, [7]);
  assert.equal(swap.ready(), true);
  pic.src = path('first');
  pic.src = 'actor.png';
  pic.src = path('missing');
  assert.equal(pic.complete, false);
  assert.deepEqual([pic.__id, pic.naturalWidth, pic.naturalHeight], [0, 0, 0]);
  callbacks.splice(0).forEach(fn => fn());
  assert.deepEqual(ids, [7]);
  assert.equal(swap.ready(), false);
  // Replace a later entry while polling. Its new callback belongs to
  // the next batch, even if its pixels arrive before this poll ends.
  const later = new swap.Image();
  later.onload = () => ids.push(later.__id);
  later.src = path('later');
  pic.onload = () => {
    later.src = path('last');
    sheets.set('last', [9, 19, 10]);
  };
  sheets.set('missing', [8, 12, 10]);
  swap.poll();
  assert.deepEqual(ids, [7]);
  assert.deepEqual([...swap.needs()], ['last']);
  swap.poll();
  assert.deepEqual(ids, [7, 9]);
  later.src = path('first');
  later.src = path('first');
  callbacks.splice(0).forEach(fn => fn());
  assert.deepEqual(ids, [7, 9, 1]);
  later.src = path('cancel');
  later.src = 'actor.png';
  assert.equal(swap.ready(), true);
  assert.deepEqual([...swap.needs()], []);
  callbacks.splice(0).forEach(fn => fn());
  assert.deepEqual(ids, [7, 9, 1, 0]);
  const failed = pending.document.createElement('canvas');
  assert.throws(() => pending.output(failed), /output unavailable/);
  assert.equal(failed.__id, 0);
  assert.deepEqual(events.at(-1), ['free', 41]);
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
