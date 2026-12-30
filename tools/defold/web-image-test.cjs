// Exercise the two generated HTML5 image hosts without rendering a browser frame.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, 'web-canvas.js'), 'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));
const sheet = id => 'sprites/terrain/' + id + '.webp';

module.exports = async function checkImages() {
  const decoded = [],
    closed = [],
    drawn = [],
    events = [];
  class Surface {
    getContext() {
      return {
        drawImage(b) {
          if (b.width === 3) throw Error('draw failed');
          drawn.push(b.width);
        }
      };
    }
  }
  const self = {
    fetch: async () => ({ ok: true, blob: async () => ({}) }),
    createImageBitmap: () =>
      new Promise(resolve =>
        decoded.push(width =>
          resolve({
            width,
            height: 2,
            close: () => closed.push(width)
          })
        )
      )
  };
  const worker = vm.runInNewContext(source + '\nwebCanvasHost("https://example.org/")', {
    self,
    URL,
    OffscreenCanvas: Surface,
    console: { warn() {} }
  });
  const image = new worker.Image();
  image.onload = () => events.push('loaded');
  image.onerror = () => events.push('failed');
  image.src = sheet(1);
  await tick();
  image.src = sheet(2);
  await tick();
  decoded[1](2);
  await tick();
  assert(worker.ready(), 'a superseded decode must not hold up the active sheet');
  decoded[0](1);
  await tick();
  assert.equal(image.naturalWidth, 2);
  image.src = sheet(3);
  await tick();
  decoded[2](3);
  await tick();
  assert.deepEqual(closed, [2, 1, 3]);
  assert.deepEqual(drawn, [2]);
  assert.deepEqual(events, ['loaded', 'failed']);
  assert(worker.ready());

  // A cached sheet assigned by onload must keep the host busy again.
  image.onload = () => {
    image.onload = null;
    image.src = sheet(5);
  };
  image.src = sheet(4);
  await tick();
  decoded[3](4);
  await tick();
  assert.equal(worker.ready(), false);
  decoded[4](5);
  await tick();
  assert(worker.ready());
  assert.deepEqual(closed, [2, 1, 3, 4, 5]);

  class PageImage extends EventTarget {
    get src() {
      return this.url;
    }
    set src(url) {
      if (url === sheet(0)) throw Error('denied');
      this.url = url;
    }
  }
  const page = vm.runInNewContext(source + '\nwebCanvasHost()', {
    self: { document: {}, Image: PageImage, HTMLImageElement: PageImage }
  });
  const picture = new page.Image();
  for (const event of ['load', 'error', 'load']) {
    picture.src = sheet(1);
    picture.src = sheet(2);
    assert.equal(page.ready(), false);
    picture.dispatchEvent(new Event(event));
    picture.dispatchEvent(new Event(event === 'load' ? 'error' : 'load'));
    assert(page.ready());
  }
  assert.throws(() => {
    picture.src = sheet(0);
  }, /denied/);
  assert(page.ready());
  console.log('Page and worker image replacement, failure and release passed');
};
if (require.main === module) module.exports();
