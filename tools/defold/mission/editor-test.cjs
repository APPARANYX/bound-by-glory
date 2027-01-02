// Node smoke test of the emitted editor. Run its actual script with the
// project's canvas implementation, a minimal document and a mock menu.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { Image, Path2D, DOMMatrix, createCanvas } = require('@napi-rs/canvas');

let script;
require('./export.cjs')((file, page) => {
  assert.equal(file, 'bundle/web/mission-builder.html');
  assert.doesNotMatch(page, /BraidWorld =|data:image|data:font/);
  assert.match(page, /data-do="back"/);
  assert.equal(page.split('<script>')[0].match(/data-do="play"/g).length, 2);
  script = new vm.Script(page.split('<script>')[1].split('</script>')[0]);
});

const saved = new Map();
async function editor(pending = null, blocked = false, menu, web, search = '', missing = '') {
  const events = {},
    nodes = {},
    result = {};
  const node = id =>
    (nodes[id] ??= {
      addEventListener(k, f) {
        events[id + ':' + k] = f;
      },
      select() {},
      setAttribute() {},
      classList: { toggle() {}, add() {}, remove() {} },
      dataset: {},
      style: {},
      querySelector: node,
      showModal() {
        this.open = true;
      },
      close() {
        this.open = false;
      }
    });
  const map = createCanvas(480, 400);
  nodes.map = Object.assign(map, node('map'), {
    clientWidth: 480,
    clientHeight: 400,
    setPointerCapture() {},
    addEventListener(k, f) {
      events[k] = f;
    },
    getBoundingClientRect: () => ({ left: 0, top: 0 })
  });
  // Exercise the palette created by boot(), including the real swatch painter.
  const swatches = new Map(),
    thumbnails = new Map();
  const document = {
    body: { append() {} },
    createElement: tag => (tag === 'canvas' ? createCanvas(1, 1) : { click() {}, remove() {} }),
    getElementById: node,
    addEventListener(k, f) {
      events[k] = f;
    },
    querySelector: node,
    querySelectorAll(selector) {
      if (selector === '[data-template]') {
        return Array.from(node('modal').innerHTML.matchAll(/data-template="([^"]+)"/g), ([, template]) => {
          const canvas = createCanvas(190, 136);
          thumbnails.set(template, canvas);
          return { dataset: { template }, querySelector: () => canvas };
        });
      }
      if (selector !== '#palette button') return [];
      return Array.from(node('palette').innerHTML.matchAll(/<button data-tool="([^"]+)"/g), ([, tool]) => {
        const canvas = createCanvas(160, 104);
        swatches.set(tool, canvas);
        return { dataset: { tool }, querySelector: sel => (sel === 'canvas' ? canvas : null) };
      });
    }
  };
  const localStorage = {
    get length() {
      return saved.size;
    },
    key: i => Array.from(saved.keys())[i],
    getItem: k => saved.get(k) ?? null,
    setItem(k, v) {
      if (blocked) throw Error('unavailable');
      saved.set(k, v);
    }
  };
  const braidMenu = {
    missionDraft: () => pending,
    playMission(m, side) {
      result.m = m;
      result.side = side;
      return true;
    },
    closeBuilder(m) {
      result.closed = m;
    }
  };
  let ready;
  const loaded = new Promise(resolve => {
    ready = resolve;
  });
  const context = {
    location: { search },
    URLSearchParams,
    document,
    localStorage,
    parent: { braidMenu: menu || braidMenu },
    console,
    DOMMatrix,
    Path2D,
    Blob,
    structuredClone,
    URL: {
      createObjectURL(blob) {
        result.exported = blob;
        return 'blob:file';
      }
    },
    matchMedia: () => ({ matches: false }),
    navigator: {},
    addEventListener() {},
    ResizeObserver: class {
      constructor(callback) {
        result.resize = callback;
      }
      observe() {}
    },
    Image: class extends Image {
      set src(url) {
        if (missing && url.includes(missing)) {
          queueMicrotask(() => this.onerror());
          return;
        }
        super.src = fs.readFileSync(
          !web && url.startsWith('sprites/terrain/shore-')
            ? path.join(__dirname, '../road/field/units', path.basename(url))
            : path.join(web || path.join(__dirname, '../../../braid'), url.split('?')[0])
        );
      }
    },
    setTimeout() {},
    clearTimeout() {},
    requestAnimationFrame(f) {
      f();
      return 0;
    },
    set missionReady(value) {
      ready(value);
    }
  };
  context.window = context;
  const source = web
    ? new vm.Script(
        fs
          .readFileSync(path.join(web, 'mission-builder.html'), 'utf8')
          .split('<script>')[1]
          .split('</script>')[0]
      )
    : script;
  source.runInNewContext(context);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Error('Editor did not start. ' + node('loading').textContent)),
      10000
    );
    loaded.then(() => {
      clearTimeout(timer);
      resolve();
    });
  });
  assert.equal(swatches.size, 9);
  for (const [tool, canvas] of swatches) {
    const pixel = canvas.getContext('2d').getImageData(80, 52, 1, 1).data;
    assert.ok(pixel[3], 'Blank terrain swatch: ' + tool);
  }
  assert.equal(node('loading').hidden, true);
  function click(action, values) {
    events.click({ target: { closest: () => ({ dataset: { do: action, ...values } }) } });
  }
  function place(tool, x, y, x2 = x, y2 = y) {
    if (tool) click(null, { tool });
    const pointer = (clientX, clientY) => ({
      clientX,
      clientY,
      pointerType: 'touch',
      pointerId: 1,
      button: 0
    });
    events.pointerdown(pointer(x, y));
    events.pointerup(pointer(x2, y2));
  }
  const prop = (sc, value) =>
    events['details:change']({
      target: {
        dataset: { sc },
        value,
        type: typeof value === 'boolean' ? 'checkbox' : typeof value === 'number' ? 'number' : 'text',
        checked: value,
        validity: { valid: true }
      }
    });
  return {
    nodes,
    swatches,
    thumbnails,
    click,
    place,
    prop,
    property: (prop, value) =>
      events['details:change']({ target: { dataset: { prop }, value: String(value), type: 'select-one' } }),
    result,
    engine: context.MissionEngine,
    scenario: context.ScenarioOrders,
    navigator: context.navigator
  };
}

async function check() {
  const { click, place, nodes, result, engine } = await editor();
  for (const template of ['bocage', 'ridge', 'hamlet']) {
    click('template', { template });
    click('play');
    assert.match(nodes.modal.innerHTML, /MISSION BRIEFING/);
    click('start', { side: 'ge' });
    assert.equal(result.side, 1);
    assert.equal(engine.validate(result.m).length, 0);
    assert.equal(nodes.title.textContent, result.m.name);
  }
  nodes.name = { value: 'River <crossing>' };
  nodes.brief = { value: 'Secure the outpost.' };
  click('store');
  click('export');
  const exported = JSON.parse(await result.exported.text());
  assert.equal(exported.name, 'River <crossing>');
  nodes.size = { value: '400' };
  click('blank');
  click('play');
  assert.match(nodes.modal.innerHTML, /CHECK THE MAP/);
  click('dismiss');
  // A hidden iframe can shrink to zero while a zoom action is queued.
  // Reopening it must restore a usable projection and unchanged map hits.
  const initial = nodes.map.toBuffer('image/png');
  for (const [width, height] of [
    [0, 400],
    [480, 0],
    [0, 0]
  ]) {
    nodes.map.clientWidth = width;
    nodes.map.clientHeight = height;
    result.resize();
    click('in');
    nodes.map.clientWidth = 480;
    nodes.map.clientHeight = 400;
    result.resize();
    assert(initial.equals(nodes.map.toBuffer('image/png')), 'map changed while hidden');
  }
  place('road', 140, 200, 350, 200);
  place('us', 240, 320);
  place('ge', 240, 80);
  place('objective', 240, 200);
  click('undo');
  click('play');
  assert.match(nodes.modal.innerHTML, /Add a capture objective/);
  click('dismiss');
  click('redo');
  click('play');
  assert.match(nodes.modal.innerHTML, /MISSION BRIEFING/);
  click('start', { side: 'us' });
  const custom = structuredClone(result.m);
  assert.deepEqual(
    custom.objects.map(o => o.type),
    ['road', 'us', 'ge', 'objective']
  );
  assert.deepEqual(custom.objects[0], { type: 'road', x: 100, z: 200, x2: 310, z2: 200, w: 8 });
  click('files');
  assert.match(nodes.modal.innerHTML, /River &lt;crossing&gt;/);
  click('load', { i: 0 });
  click('play');
  click('start', { side: 'us' });
  assert.equal(result.side, 0);
  assert.deepEqual(structuredClone(result.m), exported);
  click('template', { template: 'ridge' });
  await nodes.upload.onchange({ target: { files: [new Blob(['{'])] } });
  assert.match(nodes.modal.innerHTML, /not valid JSON/);
  assert.equal(nodes.title.textContent, 'Hold the Ridge');
  await nodes.upload.onchange({ target: { files: [result.exported] } });
  click('back');
  assert.deepEqual(structuredClone(result.closed), exported);
  const restored = await editor();
  assert.equal(restored.nodes.title.textContent, exported.name);
  const draft = { ...exported, name: 'Return from deployment' };
  const privateSession = await editor(draft, true);
  assert.equal(privateSession.nodes.title.textContent, draft.name);
  privateSession.click('back');
  assert.deepEqual(structuredClone(privateSession.result.closed), draft);
  console.log(
    'Mission editor passed. Three starter maps, blank map editing, undo/redo, deployment on both sides, incomplete map rejection, named save, JSON round trip, draft restore and storage-denied Back.'
  );
}
async function contract(search) {
  const { click, place, result, nodes, thumbnails, swatches, engine } = await editor(
    null,
    false,
    null,
    null,
    search
  );
  assert.equal(nodes.map.dataset.renderer, search.endsWith('=1') ? 'defold' : 'legacy');
  const mode = nodes.map.dataset.renderer;
  const read = async () => {
    click('export');
    return JSON.parse(await result.exported.text());
  };
  click('new');
  assert.deepEqual([...thumbnails.keys()], ['bocage', 'ridge', 'hamlet']);
  const images = [...thumbnails.values(), ...swatches.values()].map(c => c.toBuffer('image/png'));
  assert.equal(
    new Set(images.map(x => x.toString('base64'))).size,
    12,
    'three different maps and nine different swatches'
  );
  nodes.size = { value: '400' };
  nodes.name = { value: 'Incomplete draft' };
  click('blank');
  place('house', 240, 200);
  place('select', 240, 200);
  const before = await read();
  assert.equal(before.objects.length, 1);
  assert.equal(before.objects[0].x, 200);
  click('rotate');
  const rotated = await read();
  assert.equal(rotated.objects[0].angle, before.objects[0].angle + 15);
  const edited = nodes.map.toBuffer('image/png');
  click('undo');
  assert.deepEqual(await read(), before);
  click('redo');
  assert.deepEqual(await read(), rotated);
  place('select', 240, 200);
  assert(edited.equals(nodes.map.toBuffer('image/png')), 'redo changed the selected view');
  assert.equal(nodes.map.dataset.renderer, mode);
  click('play');
  assert.match(nodes.modal.innerHTML, /CHECK THE MAP/);
  assert(!result.m);
  const draft = await editor(null, false, null, null, search);
  draft.click('back');
  assert.deepEqual(structuredClone(draft.result.closed), rotated);
  const v2 = require('./crossings.json');
  await nodes.upload.onchange({ target: { files: [new Blob([JSON.stringify(v2)])] } });
  const imported = await read();
  assert.deepEqual(imported, structuredClone(engine.sanitize(v2)));
  assert(imported.plan.orders.length);
  click('play');
  assert.match(nodes.modal.innerHTML, /MISSION BRIEFING/);
  click('start', { side: 'us' });
  const back = await editor(result.m, true, null, null, search);
  back.click('back');
  assert.deepEqual(structuredClone(back.result.closed), imported);
  for (const ui of [nodes, draft.nodes, back.nodes]) assert.equal(ui.map.dataset.renderer, mode);
  console.log(
    'Builder',
    search,
    'thumbnails, touch selection, rotation, history, incomplete draft, orders and return passed'
  );
  return { images, rotated, imported };
}
module.exports = editor;
module.exports.contract = contract;
if (require.main === module)
  check().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
