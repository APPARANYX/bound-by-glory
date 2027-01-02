'use strict';
// Run the actual map-only preview handlers with disposable DOM and storage.
// This is a deterministic Node interaction regression, not browser QA.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const H = require('./hinterland.js');
const script = new vm.Script(fs.readFileSync(path.join(__dirname, 'hinterland-preview.js'), 'utf8'));
const key = 'bbg.hinterland.preview.v4';

function disposableStorage(saved = null) {
  const data = new Map(saved === null ? [] : [[key, saved]]);
  return {
    writes: 0,
    getItem(k) {
      return data.get(k) ?? null;
    },
    setItem(k, v) {
      this.writes++;
      data.set(k, String(v));
    }
  };
}

async function page(storage, search = '', replies = [], loading = false, draw = () => {}, allowFailure = false, frames = null) {
  const nodes = new Map(),
    prompts = [],
    blobs = [];
  let resize, view,
    nextId = 0;
  const queue = new Map();
  const tick = () => new Promise(resolve => setImmediate(resolve));
  function later(fn) {
    const id = ++nextId;
    queue.set(
      id,
      setImmediate(() => {
        if (queue.delete(id)) fn(performance.now());
      })
    );
    return id;
  }
  function cancel(id) {
    clearImmediate(queue.get(id));
    queue.delete(id);
  }
  function node(tag = '') {
    const handlers = new Map(),
      classes = new Set();
    return {
      tag,
      children: [],
      style: {},
      value: '',
      textContent: '',
      hidden: false,
      files: [],
      classList: {
        add: x => classes.add(x),
        remove: x => classes.delete(x),
        contains: x => classes.has(x),
        toggle(x, explicit) {
          const on = explicit === undefined ? !classes.has(x) : !!explicit;
          if (on) classes.add(x);
          else classes.delete(x);
          return on;
        }
      },
      addEventListener(name, fn) {
        if (!handlers.has(name)) handlers.set(name, []);
        handlers.get(name).push(fn);
      },
      async fire(name, fields = {}) {
        for (const fn of handlers.get(name) || []) await fn({ preventDefault() {}, ...fields });
      },
      click() {
        return this.fire('click');
      },
      append(...items) {
        this.children.push(...items);
      },
      replaceChildren(...items) {
        this.children = [...items];
      },
      remove() {},
      setAttribute() {},
      setPointerCapture() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 720, height: 560 }),
      toBlob(fn) { fn(new Blob()); },
      getContext: () => ({ setTransform() {}, fillRect() {}, drawImage() {}, clearRect() {} })
    };
  }
  const el = id => {
    if (!nodes.has(id)) nodes.set(id, node(id));
    return nodes.get(id);
  };
  class PreviewURL extends URL {
    static createObjectURL(blob) {
      blobs.push(blob);
      return 'blob:test-preview';
    }
    static revokeObjectURL() {}
  }
  let delayed;
  const context = {
    Image: class {
      set src(v) {
        delayed = this;
      }
    },
    BraidScenery: require('./scenery-library.js'),
    BraidHinterland: H,
    BraidHinterlandPaint: {
      sheetFrames: loading ? { 'terrain-normandy': [] } : {},
      draw,
      atmosphere() {},
      windSprites(a) {
        return a;
      },
      seasonSurface() {},
      overlay(_ctx, _map, s) {
        view = { ...s };
      },
      scenery(map) {
        return {
          sites: [...map.settlements, ...map.farms],
          placed: map.settlements.flatMap(s => s.buildings),
          hedges: map.hedges,
          props: [{ kind: 'cart', x: 1350, y: 430 }],
          ditches: []
        };
      }
    },
    openExplorerView: async () => ({revision: 'test'}),
    document: {
      documentElement: {dataset: {}},
      getElementById: el,
      createElement(tag) {
        if (!frames || tag !== 'canvas') return node(tag);
        const c = require('@napi-rs/canvas').createCanvas(1, 1);
        c.toBlob = fn => fn(new Blob([c.toBuffer('image/png')]));
        return c;
      },
      body: node('body'),
      hidden: false,
      addEventListener() {}
    },
    window: { devicePixelRatio: 1, parent: frames ? { braidMenu: {
      explorerTile(source, blob, rect, current, done, width, height) { frames.push({ current, done, blob, width, height }); }
    } } : null },
    innerWidth: 390,
    location: { search },
    localStorage: storage,
    matchMedia: () => ({ matches: true, addEventListener() {} }),
    ResizeObserver: class {
      constructor(fn) { resize = fn; }
      observe() {}
    },
    DOMMatrix: class {},
    URL: PreviewURL,
    URLSearchParams,
    Blob,
    performance,
    requestAnimationFrame: later,
    cancelAnimationFrame: cancel,
    setTimeout: later,
    clearTimeout: cancel,
    confirm(message) {
      prompts.push(message);
      return replies.shift() ?? false;
    },
    console
  };
  script.runInNewContext(context);
  if (loading) {
    const original = storage.getItem(key);
    assert.equal(el('generate').disabled, true);
    el('seed').value = '108';
    await el('generate').click();
    assert.equal(storage.getItem(key), original);
    delayed.onerror();
  }
  // Real generator, simulated events/timers; wait for prepare() and initial camera.
  for (let i = 0; i < 200 && !el('status').hidden; i++) await tick();
  if (!allowFailure) assert.ok(el('status').hidden, 'preview failed to start: ' + el('status').textContent);
  await tick();
  await tick();

  async function fire(id, event, fields) {
    await el(id).fire(event, fields);
    await tick();
    await tick();
  }
  async function select(i) {
    await el('markers').children[i].click();
    await tick();
  }
  async function rename(i, name) {
    await select(i);
    el('markerName').value = name;
    await fire('rename', 'click');
  }
  const tap = async (id, x, y) => {
    await fire('map', 'pointerdown', { pointerId: id, clientX: x, clientY: y });
    await fire('map', 'pointerup', { pointerId: id, clientX: x, clientY: y });
  };
  const event = (type, id, x, y) => fire('map', type, { pointerId: id, clientX: x, clientY: y });
  const screen = m => [
    (m.x - view.x) * view.scale + view.width / 2,
    (m.y - view.y) * view.scale + view.height / 2
  ];
  return {
    el,
    fire,
    event,
    select,
    rename,
    tap,
    screen,
    resize,
    camera: () => [view.x, view.y],
    surface: () => context.document.documentElement.dataset.surface,
    prompts,
    blobs,
    markerName(i) {
      return el('markers').children[i].children[1].textContent;
    },
    selected() {
      return el('markers').children.findIndex(b => b.className === 'active');
    },
    async export() {
      await fire('export', 'click');
      return JSON.parse(await blobs.at(-1).text());
    },
    async import(snapshot) {
      const body = JSON.stringify(snapshot);
      el('file').files = [{ size: Buffer.byteLength(body), text: async () => body }];
      await fire('file', 'change');
    }
  };
}

async function pinchRegression() {
  const storage = disposableStorage(),
    p = await page(storage);
  await p.select(0);
  await p.fire('move', 'click');
  const saved = storage.getItem(key),
    writes = storage.writes;
  // Moving finger released first; last finger stayed stationary throughout.
  // The old handler treated that last release as a tap and saved a marker move.
  for (const ending of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    await p.event('pointerdown', 11, 360, 280);
    await p.event('pointerdown', 12, 411, 280);
    await p.event('pointermove', 12, 455, 280);
    await p.event(ending, 12, 455, 280);
    await p.event('pointerup', 11, 360, 280);
    assert.equal(storage.getItem(key), saved, ending + ': multi-touch must not move the marker');
    assert.equal(storage.writes, writes, ending + ': multi-touch must not save');
    assert.equal(p.el('move').textContent, 'Cancel move', ending + ': Move stays active');
  }
  // Other lift order and a third finger still suppress taps until all lift.
  await p.event('pointerdown', 11, 360, 280);
  await p.event('pointerdown', 12, 410, 280);
  await p.event('pointerdown', 13, 425, 315);
  await p.event('pointerup', 11, 360, 280);
  await p.event('pointerup', 12, 410, 280);
  await p.event('pointerup', 13, 425, 315);
  assert.equal(storage.getItem(key), saved);
  assert.equal(p.el('move').textContent, 'Cancel move');
  // A genuine new single tap places exactly once.
  await p.tap(21, 348, 267);
  assert.equal(storage.writes, writes + 1);
  assert.notDeepEqual(JSON.parse(storage.getItem(key)).markers[0], JSON.parse(saved).markers[0]);
  assert.equal(p.el('move').textContent, 'Move marker');
  // In browse mode even stationary two-finger contact is not a selection.
  await p.fire('fit', 'click');
  const target = JSON.parse(storage.getItem(key)).markers[1];
  const [x, y] = p.screen(target);
  assert.equal(p.selected(), 0);
  await p.event('pointerdown', 31, x, y);
  await p.event('pointerdown', 32, x + 30, y);
  await p.event('pointerup', 32, x + 30, y);
  await p.event('pointerup', 31, x, y);
  assert.equal(p.selected(), 0, 'multi-touch in browser mode must not select a marker');
  await p.tap(33, x, y);
  assert.equal(p.selected(), 1, 'fresh single tap in browse mode still selects');
  console.log(
    'Preview gesture regression: both modes, release orders, cancellation/lost capture and fresh tap PASS'
  );
}

async function saveRegression() {
  const storage = disposableStorage(),
    original = await page(storage);
  await original.rename(0, 'Dummy orchard draft');
  const saved = storage.getItem(key),
    writes = storage.writes;
  const same = await page(storage, '?seed=107&view=village');
  assert.equal(same.markerName(0), 'Dummy orchard draft', 'same-seed link must restore edits');
  assert.equal(storage.getItem(key), saved);
  assert.equal(storage.writes, writes, 'restoring a draft must not rewrite it');
  const ponds = await page(storage, '?seed=107&view=pond');
  const choices = ponds.el('sceneryType');
  assert.equal(choices.value, 'pond');
  assert.equal((choices.innerHTML.match(/>Tree</g) || []).length, 1);
  assert.equal((choices.innerHTML.match(/>Cart</g) || []).length, 1);
  const first = ponds.camera();
  await ponds.fire('nextScenery', 'click');
  assert.notDeepEqual(ponds.camera(), first);
  for (let i = 0; i < 5; i++) await ponds.fire('nextScenery', 'click');
  assert.deepEqual(ponds.camera(), first);
  assert.equal(storage.writes, writes);
  const other = await page(storage, '?seed=108&view=lane', [false, true]);
  assert.equal(Number(other.el('seed').value), 108);
  assert.equal(storage.getItem(key), saved, 'different seed must not silently replace existing draft');
  assert.equal(storage.writes, writes);
  assert.equal(other.el('keepMap').hidden, false);
  assert.match(other.el('readout').textContent, /temporary/i);
  await other.rename(0, 'Temporary edit');
  assert.equal(storage.getItem(key), saved, 'temporary map edits must not overwrite original');
  assert.equal((await other.export()).markers[0].name, 'Temporary edit');
  const bare = await page(storage);
  assert.equal(Number(bare.el('seed').value), 107);
  assert.equal(bare.markerName(0), 'Dummy orchard draft', 'bare URL retains saved draft');
  assert.equal(storage.writes, writes);
  await other.fire('keepMap', 'click');
  assert.equal(storage.getItem(key), saved, 'cancel replacement');
  assert.equal(other.el('keepMap').hidden, false);
  await other.fire('keepMap', 'click');
  assert.equal(storage.writes, writes + 1);
  assert.equal(JSON.parse(storage.getItem(key)).seed, 108);
  assert.equal(JSON.parse(storage.getItem(key)).markers[0].name, 'Temporary edit');
  assert.equal(other.el('keepMap').hidden, true);
  assert.equal(other.prompts.length, 2);
  const kept = await page(storage);
  assert.equal(kept.markerName(0), 'Temporary edit');
  // Generate/import remain intentional replacement paths from a protected view.
  const preview = await page(storage, '?seed=107', [false, true, false, true]);
  const protectedBytes = storage.getItem(key);
  preview.el('seed').value = 109;
  await preview.fire('generate', 'click');
  assert.equal(storage.getItem(key), protectedBytes);
  await preview.fire('generate', 'click');
  assert.equal(JSON.parse(storage.getItem(key)).seed, 109);
  await preview.rename(0, 'Current edit');
  const imported = H.snapshot(H.generate(110));
  imported.markers[0].name = 'Imported edit';
  const editedBytes = storage.getItem(key);
  await preview.import(imported);
  assert.equal(storage.getItem(key), editedBytes, 'cancel import retains draft');
  await preview.import(imported);
  assert.deepEqual(JSON.parse(storage.getItem(key)), imported);
  assert.deepEqual(await preview.export(), imported);
  assert.equal((await page(storage, '?seed=110')).markerName(0), 'Imported edit');
  console.log(
    'Preview saves regression: matching links, temporary different-seed views, export, explicit keep, generate/import and reload PASS'
  );
}

async function settingsRegression() {
  const storage = disposableStorage();
  const preview = await page(storage, '?seed=107&size=1000&region=tuscany&count=4');
  const before = await preview.export();
  assert.equal(before.size, 1000);
  assert.equal(before.options.region, 'tuscany');
  assert.equal(before.markers.length, 4);
  await preview.rename(0, 'Gate');
  const camera = preview.camera();
  for (const [key, value] of [
    ['season', 'winter'],
    ['weather', 'snow'],
    ['light', 'night']
  ]) {
    preview.el(key).value = value;
    await preview.fire(key, 'change');
  }
  const snow = await preview.export();
  assert.equal(snow.options.season, 'winter');
  assert.equal(snow.options.weather, 'snow');
  assert.equal(snow.options.light, 'night');
  assert.equal(snow.markers[0].name, 'Gate');
  assert.deepEqual(preview.camera(), camera);
  assert.deepEqual(await (await page(storage)).export(), snow);
  const other = await page(storage, '?seed=107&size=2000');
  assert.equal((await other.export()).size, 2000);
  assert.equal(other.el('keepMap').hidden, false);
  assert.deepEqual(JSON.parse(storage.getItem(key)), snow);
  const fresh = await page(disposableStorage(), '?size=1000');
  for (const [k, v] of Object.entries({
    size: '2000',
    region: 'polders',
    count: '7',
    woodland: 'low',
    water: 'high',
    settlement: 'high'
  })) {
    fresh.el(k).value = v;
    await fresh.fire(k, 'change');
  }
  assert.equal((await fresh.export()).size, 1000);
  await fresh.fire('apply', 'click');
  const generated = await fresh.export();
  assert.equal(generated.size, 2000);
  assert.equal(generated.options.region, 'polders');
  assert.equal(generated.markers.length, 7);
  const v3 = disposableStorage(),
    old = H.snapshot(H.generate(107));
  old.markers[0].name = 'Original v3';
  v3.setItem('bbg.hinterland.preview.v3', JSON.stringify(old));
  const upgrade = await page(v3);
  assert.equal(upgrade.markerName(0), 'Original v3');
  upgrade.el('season').value = 'spring';
  await upgrade.fire('season', 'change');
  assert.equal((await upgrade.export()).version, 4);
  assert.deepEqual(JSON.parse(v3.getItem('bbg.hinterland.preview.v3')), old);
  console.log('Live climate, size controls, v3 upgrade and same-seed draft protection PASS');
}
async function mobileRecovery(){
  const storage=disposableStorage(),attempts=[];
  let failures=0;
  const p=await page(storage,'?seed=107&size=1000&season=autumn',[],false,(_g,_map,view)=>{
    if(!view.overview)return;
    attempts.push([view.width,view.direct]);
    if(failures>0){
      failures--;
      throw new Error('Simulated unavailable surface');
    }
  });
  async function resize(size,errors){
    failures=errors;
    p.el('size').value=String(size);
    await p.fire('generate','click');
    assert.equal(p.el('status').hidden,true);
    assert.equal(p.el('generate').disabled,false);
    assert.equal(failures,0);
  }
  await resize(5000,1);
  assert.deepEqual(attempts,[[768,true],[768,true],[512,true]]);
  const saved=storage.getItem(key);
  assert.equal(JSON.parse(saved).size,5000);
  await resize(2000,2);
  assert.equal(storage.getItem(key),saved);
  assert.equal((await p.export()).size,5000);
  await resize(2000,0);
  await resize(1000,0);
  assert.equal(JSON.parse(storage.getItem(key)).size,1000);
  assert.equal(JSON.parse(storage.getItem(key)).options.season,'autumn');
  console.log('Mobile overview retry, draft retention and recovery PASS');
}
async function firstRenderRecovery() {
  const storage = disposableStorage(),
    original = H.snapshot(H.generate(107));
  original.markers[0].name = 'Protected first draft';
  storage.setItem(key, JSON.stringify(original));
  // One failure on the normal-size attempt and one on the lower-resolution
  // retry exhaust the initial render without touching the saved draft.
  let failures = 2;
  const attempts = [];
  const p = await page(storage, '?seed=108', [true], false, (...args) => {
    const view = args[2];
    attempts.push([args.length, view?.width, view?.direct, !!view?.overview]);
    if (!view.overview) return;
    if (failures) {
      failures--;
      throw new Error('Simulated first-render failure');
    }
  }, true);
  // The initial render failed, but recovery controls must be usable and the
  // protected bytes must remain unchanged until Keep map is explicit.
  assert.deepEqual(attempts, [[6, 768, true, true], [6, 512, true, true]], 'initial draw did not exhaust both recovery passes');
  assert.equal(p.el('generate').disabled, false);
  const saved = storage.getItem(key);
  p.el('seed').value = '109';
  await p.fire('generate', 'click');
  assert.equal(failures, 0);
  assert.equal(storage.getItem(key), saved, 'recovered temporary map rewrote the saved draft');
  assert.equal((await p.export()).seed, 109);
  const imported = H.snapshot(H.generate(110));
  await p.import(imported);
  assert.deepEqual(JSON.parse(storage.getItem(key)), imported, 'accepted import did not replace the draft');
  assert.equal((await p.export()).seed, 110);
  console.log('First-render recovery, Generate/Import and protected draft bytes PASS');
}
async function priorDraftRecovery() {
  const storage = disposableStorage(),
    priorKey = 'bbg.hinterland.preview.v3',
    original = H.snapshot(H.generate(107));
  original.markers[0].name = 'Protected v3 draft';
  storage.setItem(priorKey, JSON.stringify(original));
  let failures = 2;
  const p = await page(
    storage,
    '?seed=108',
    [true],
    false,
    (...args) => {
      const view = args[2];
      if (view?.overview && failures) {
        failures--;
        throw new Error('Simulated first-render failure');
      }
    },
    true
  );
  assert.equal(p.el('generate').disabled, false);
  assert.equal(storage.getItem(key), null);
  p.el('seed').value = '109';
  await p.fire('generate', 'click');
  assert.equal(storage.getItem(key), null, 'v3 draft was hidden by a recovery map');
  assert.equal(storage.getItem(priorKey), JSON.stringify(original));
  assert.equal(p.el('keepMap').hidden, false);
  assert.match(p.el('readout').textContent, /temporary/i);
  await p.fire('keepMap', 'click');
  assert.equal(JSON.parse(storage.getItem(key)).seed, 109);
  assert.equal(storage.getItem(priorKey), JSON.stringify(original));
  console.log('First-render recovery preserves prior-version drafts PASS');
}
async function layoutRegression() {
  const storage=disposableStorage();
  const p=await page(storage,'?seed=107&size=1000&layout=port&bases=both&defenses=axis&trenches=allies');
  const old=await p.export();
  assert.equal(old.version,5);
  assert.equal(old.spawns.length,2);
  // The camera stops at the map edge even if the base is closer.
  const bounded=({x,y})=>[x,y].map((p,i)=>{
    const half=(i?560:720)/(2*2.35);
    return Math.min(1000-half,Math.max(half,p));
  });
  await p.fire('baseView','click');
  assert.deepEqual(p.camera(),bounded(old.spawns[0]));
  await p.fire('baseView','click');
  assert.deepEqual(p.camera(),bounded(old.spawns[1]));
  const finder=p.el('sceneryType');
  assert.equal((finder.innerHTML.match(/>Truck<\/option>/g)||[]).length,1);
  finder.value='truck';
  await p.fire('sceneryType','change');
  const truck=p.camera();
  await p.fire('nextScenery','click');
  assert.notDeepEqual(p.camera(),truck);
  p.el('season').value='autumn';
  await p.fire('season','change');
  const changed=await p.export();
  assert.equal(changed.version,5);
  assert.equal(changed.options.layout,'port');
  assert.deepEqual(changed.spawns,old.spawns);
  assert.deepEqual(await (await page(storage)).export(),changed);
  console.log('Layout, both HQ views, seasonal changes and v5 reload PASS');
}
async function presentationRegression() {
  const storage = disposableStorage(), frames = [];
  const open = search => page(storage, '?sharedExplorerView=1' + search, [true], false, undefined, false, frames);
  const first = await open('');
  const failed = frames.at(-1);
  assert(failed.current());
  const png = Buffer.from(await failed.blob.arrayBuffer());
  assert.equal(png[25], 6, 'PNG must carry RGBA, even on an opaque landscape');
  assert.deepEqual([failed.width, failed.height], [720, 560]);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [721, 560]);
  const {createCanvas, loadImage} = require('@napi-rs/canvas');
  const check = createCanvas(721,560).getContext('2d');
  check.drawImage(await loadImage(png), 0, 0);
  const row = check.getImageData(719, 0, 2, 1).data;
  assert.deepEqual([row[3], row[7]], [255, 0]);
  assert.equal(storage.writes, 0);
  failed.done(false);
  assert.equal(first.surface(), 'fallback');
  await first.fire('map', 'wheel', {deltaY:-100, clientX:50, clientY:80});
  assert(!failed.current());
  failed.done(true);
  assert.equal(storage.writes, 0);
  frames.at(-1).done(true);
  assert.equal(first.surface(), 'defold');
  first.resize();
  assert(frames.at(-1).current(), 'unchanged layout resubmitted settled terrain');
  assert.equal(storage.writes, 1);
  const saved = storage.getItem(key);
  const temp = await open('&seed=108');
  await temp.fire('keepMap', 'click');
  assert.equal(temp.prompts.length, 0);
  frames.at(-1).done(false);
  await temp.fire('keepMap', 'click');
  assert.equal(storage.getItem(key), saved);
  await temp.fire('map', 'wheel', {deltaY:-100, clientX:50, clientY:80});
  frames.at(-1).done(true);
  await temp.rename(0, 'Temporary edit');
  assert.equal(storage.getItem(key), saved);
  await temp.fire('keepMap', 'click');
  assert.equal(JSON.parse(storage.getItem(key)).markers[0].name, 'Temporary edit');
  console.log('Embedded Explorer failed frame, stale reply, retry and explicit Keep after presentation PASS');
}
async function run() {
  await presentationRegression();
  await layoutRegression();
  await mobileRecovery();
  await firstRenderRecovery();
  await priorDraftRecovery();
  await settingsRegression();
  await pinchRegression();
  await saveRegression();
  const legacy = disposableStorage(),
    olderKey = 'bbg.hinterland.preview.v2';
  const old = H.snapshot(H.generate(108, 2));
  old.markers[0].name = 'Original v2 draft';
  legacy.setItem(olderKey, JSON.stringify(old));
  const recovered = await page(legacy);
  assert.equal(recovered.el('legacy').hidden, false);
  const current = legacy.getItem(key);
  await recovered.fire('legacy', 'click');
  assert.deepEqual(await recovered.export(), old);
  assert.equal(legacy.getItem(olderKey), JSON.stringify(old));
  assert.equal(legacy.getItem(key), current);
  console.log('Older draft recovery and v4 isolation PASS');
  const storage = disposableStorage(),
    first = await page(storage);
  await first.rename(0, 'Initial edit');
  const older = await page(storage, '', [], true);
  assert.equal(older.markerName(0), 'Initial edit');
  await first.rename(0, 'Newer edit');
  const saved = storage.getItem(key);
  await older.rename(1, 'Other tab');
  assert.equal(storage.getItem(key), saved);
  assert.match(older.el('readout').textContent, /another tab/i);
  assert.equal((await older.export()).markers[1].name, 'Other tab');
  first.el('seed').value = '';
  await first.fire('generate', 'click');
  assert.equal(storage.getItem(key), saved);
  storage.setItem = () => {
    throw new Error('full');
  };
  await first.rename(0, 'Unsaved change');
  await first.select(1);
  assert.match(first.el('readout').textContent, /storage unavailable/i);
  assert.equal((await first.export()).markers[0].name, 'Unsaved change');
  assert.equal(storage.getItem(key), saved);
  console.log('Delayed art, concurrent edits, blank seed and full storage PASS');
}
module.exports = run;
if (require.main === module)
  (process.argv[2] === 'save' ? saveRegression() : run()).catch(e => {
    console.error(e);
    process.exitCode = 1;
  });
