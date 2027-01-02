// Exercise the real handoff with a worker that can fail before or after
// accepting a request. No images or native raster library are needed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const start = vm.runInNewContext;
const script =
  '(' + fs.readFileSync(path.join(__dirname, 'page-paint.js'), 'utf8').trim().replace(/;$/, '') + ')("{}")';
for (const failure of ['probe', 'init', 'request', 'decode', 'encode', 'url', 'reset']) {
  const replay = [],
    urls = new Set();
  let worker,
    serial = 0,
    live = 0;
  const window = {
    __braid_factory: () => ({
      paint: q => {
        replay.push(JSON.parse(q));
        return '{}';
      },
      blobs: () => '[]'
    })
  };
  const result = start(script, {
    window,
    console: { warn() {} },
    document: { baseURI: 'https://game.example/' },
    Blob: class {},
    URL: {
      createObjectURL(blob) {
        if (blob.picture && failure === 'url') throw Error('image URL unavailable');
        const url = 'blob:fixture-' + ++serial;
        urls.add(url);
        return url;
      },
      revokeObjectURL: url => urls.delete(url)
    },
    createImageBitmap() {},
    OffscreenCanvas: class {
      convertToBlob() {}
      getContext() {
        if (failure === 'probe') throw Error('offscreen context denied');
        return {};
      }
    },
    Worker: class {
      constructor() {
        worker = this;
        live++;
      }
      postMessage(message) {
        if ((message.opts && failure === 'init') || (message.id === -2 && failure === 'request'))
          throw Error('post denied');
      }
      terminate() {
        if (!this.stopped) live--;
        this.stopped = true;
      }
    }
  });
  assert.equal(urls.size, 0);
  if (failure === 'probe' || failure === 'init') {
    assert.equal(result, 'page');
    assert.equal(live, 0);
    continue;
  }
  assert.equal(result, 'worker');
  const paint = window.__paint;
  const update = { impacts: [[11, 12]] };
  const first = JSON.parse(paint.paint('{"layer":"over","overview":2}'));
  const second = JSON.parse(paint.paint(JSON.stringify(update)));
  if (failure === 'decode') worker.onmessageerror();
  if (failure === 'encode') worker.onmessage({ data: { id: first.blob, out: { blob: 1 }, png: null } });
  if (failure === 'url' || failure === 'reset') {
    const message = { data: { id: first.blob, out: { rev: 3 }, png: { picture: true } } };
    worker.onmessage(message);
    if (failure === 'reset') {
      worker.onmessage(message);
      assert.equal(urls.size, 1, 'one URL per request');
      paint.stop();
      assert.equal(urls.size, 0);
      assert.equal(live, 0);
      continue;
    }
  }
  assert.equal(live, 0);
  assert.deepEqual(replay, [update], 'replay the edit exactly once');
  assert.deepEqual(JSON.parse(paint.blobs()), [
    [first.blob, ''],
    [second.blob, '']
  ]);
  assert.deepEqual(JSON.parse(paint.blobs()), []);
  paint.paint('{"layer":"over"}');
  assert.deepEqual(replay[1], { layer: 'over' });
  assert.equal(urls.size, 0);
}
console.log('Worker handoff passed probe, init, send, message decode, encoding, URL and reset failures');
