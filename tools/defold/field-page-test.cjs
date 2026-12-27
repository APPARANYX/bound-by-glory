// Node-only smoke of the actual HTML export, using canvas and a minimal input host.
// Kit exercises native selects, touch, keyboard focus and the engine in the browser.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { createCanvas } = require('@napi-rs/canvas');
const build = {};
const bundle = require('./road/export.cjs')((path, data) => (build[path] = data));
const fragment = require('./field-page.cjs')(bundle);
assert.ok(fragment.includes(bundle));
assert.ok(!fragment.includes('The Shingle'), 'campaign must load separately');
const campaignScript = build['bundle/web/' + bundle];
assert.equal((campaignScript.match(/data:image\/webp;base64,/g) || []).length, 12);
assert.doesNotMatch(campaignScript, /data:audio/);
const html = fs
  .readFileSync(__dirname + '/web-page.html', 'utf8')
  .replace('<!-- BRAID_MENU -->', () => fragment);
assert.ok(html.indexOf('window.braidMenu') < html.indexOf('dmloader.js'));
assert.ok(!fragment.includes('{{'), 'Defold template syntax leaked into menu');
assert.ok(fragment.includes('data:image/webp;base64,UklGR'));
const logo = fs.readFileSync(__dirname + '/field-logo.png', 'base64');
assert.equal(fragment.split('data:image/png;base64,' + logo).length - 1, 1, 'embed the supplied logo once');
const portraits = fs.readFileSync(__dirname + '/field-portraits.webp', 'base64');
assert.ok(fragment.includes('data:image/webp;base64,' + portraits));
const script = fragment.split('<script>')[1].split('</script>')[0];
const saved = new Map();
function client(search = '', denied = false) {
  const listeners = {},
    values = {},
    map = createCanvas(1024, 1024);
  map.style = {};
  const seal = {},
    zoom = { setAttribute() {} },
    desk = { dataset: {} };
  const root = {
    querySelectorAll() {
      return [];
    },
    querySelector(k) {
      if (k === '.seal') return seal;
      if (k === '.zoom') return zoom;
      if (k === '.desk') return desk;
      return k === '#fm-map' ? map : k.startsWith('#fm-') ? { value: values[k.slice(4)] } : null;
    },
    addEventListener(k, fn) {
      listeners[k] = fn;
    }
  };
  const window = { addEventListener() {}, braidSharp: () => 'auto' };
  const document = { getElementById: id => (id === 'field-menu' ? root : { focus() {} }) };
  const localStorage = {
    getItem(k) {
      if (denied) throw Error('blocked');
      return saved.get(k);
    },
    setItem(k, v) {
      if (denied) throw Error('blocked');
      saved.set(k, v);
    }
  };
  const host = vm.createContext({ window, document, location: { search }, URLSearchParams, localStorage });
  vm.runInContext(script, host);
  return {
    host,
    ui: window.braidMenu,
    root,
    map,
    seal,
    desk,
    hit(x, y) {
      listeners.click({
        clientX: x,
        clientY: y,
        target: {
          id: 'fm-map',
          closest: () => null,
          getBoundingClientRect: () => ({ left: 0, top: 0, width: 1024, height: 1024 })
        }
      });
    },
    click(action, input = {}, i = 0) {
      Object.assign(values, input);
      listeners.click({ target: { closest: () => ({ dataset: { action, i } }) } });
    }
  };
}
for (const query of ['?menus=0', '?man=us-s0-m1', '?play=1', '?perf=1', '?menu=1', '?tanks=range'])
  assert.equal(client(query).ui, undefined, query);
const cfg = {
  scenario: 'meeting',
  seed: 7,
  scenarios: [{ id: 'meeting', label: 'Meeting engagement' }],
  settings: { sound: true, guides: true, aa: 'fxaa' },
  armor: 0,
  trucks: 2,
  climate: { light: ['noon', 'night'] }
};
// Drive the same script-loading and click paths as the real title menu. Media clocks are stubbed.
function campaignTest() {
  const { host, click, ui, root } = client('?menus=1&sound=0');
  const { document } = host;
  const assets = [],
    fields = new Map();
  let track;
  Object.assign(host, {
    innerWidth: 1024,
    clearTimeout,
    performance,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    matchMedia: () => ({ matches: true }),
    Audio: class {
      constructor() {
        track = this;
        this.readyState = 1;
      }
      play() {
        this.paused = false;
        return Promise.resolve();
      }
      pause() {
        this.paused = true;
      }
    }
  });
  document.head = {
    appendChild(node) {
      assets.push(node);
    }
  };
  document.addEventListener = () => {};
  document.createElement = k =>
    k === 'canvas' ? Object.assign(createCanvas(1, 1), { setAttribute() {} }) : {};
  const find = root.querySelector;
  root.querySelector = k => {
    if (root.className !== 'road' || k === '.custom-photo') return find(k);
    if (!fields.has(k))
      fields.set(k, {
        clientWidth: 800,
        style: {},
        querySelectorAll: () => [],
        focus() {},
        closest() {},
        setAttribute() {},
        getAttribute() {},
        prepend() {},
        insertAdjacentHTML() {},
        getContext: () => createCanvas(1200, 580).getContext('2d')
      });
    return fields.get(k);
  };
  click('campaign');
  assert.equal(assets[0].src, bundle);
  assets[0].onerror();
  assert.match(root.innerHTML, /unavailable/);
  click('campaign');
  ui.pad('pad_b');
  vm.runInContext(campaignScript, host);
  assets[1].onload();
  assert.equal(root.className, 'home', 'late load must not reopen Campaign');
  click('campaign');
  ui.boot({ ...cfg });
  assert.equal(root.className, 'road');
  assert.match(root.innerHTML, /0 \/ 6 complete/);
  const briefs = require('./road/briefings.json');
  assert.equal(briefs.length, 6);
  for (const [i, brief] of briefs.entries()) {
    click('rd-choose', {}, i);
    click('rd-brief');
    const id = 'm0' + (i + 1) + '.mp3?v=';
    assert.ok(track.src.startsWith('Assets/audio/open-the-road/voices/' + id));
    assert.equal(track.muted, true);
    assert.equal(brief.at.length, 3);
    for (const [j, t] of brief.at.entries()) {
      assert.ok((j === 0 ? t === 0 : t > brief.at[j - 1]) && t < brief.duration);
      click('rd-cue', {}, j);
      assert.equal(track.currentTime, t);
      assert.equal(fields.get('.subtitle').textContent, brief.captions[j]);
      assert.match(fields.get('.draw').innerHTML, /marker-end/);
    }
    click('rd-movie');
    assert.ok(track.src.startsWith('Assets/audio/open-the-road/ambience/' + id));
    if (i === 0) track.onended();
    else click('rd-skip');
    assert.ok(track.paused);
    assert.match(fields.get('#turn').innerHTML, /Turn 1 of/);
    ui.pad('pad_b');
    click('rd-retry');
    if (i === 0) {
      for (const turn of ['020', '200', '004']) {
        if (turn === '004') click('rd-reserve');
        Array.from(turn, Number).forEach((n, j) => {
          for (let a = 0; a < n; a++) click('rd-add', {}, j);
        });
        click('rd-commit');
      }
      assert.match(root.innerHTML, /Mission complete/);
      click('rd-back');
      assert.match(root.innerHTML, /1 \/ 6 complete/);
    } else {
      ui.pad('pad_b');
      click('rd-menu');
    }
  }
  click('rd-back');
  assert.equal(root.className, 'home');
  assert.equal(ui.take(), '', 'campaign must never send live battle orders');
  click('quick');
  assert.deepEqual(JSON.parse(ui.take()), { action: 'field', side: 0 });
  console.log('Campaign export, late load, retry, 18 map cues, six scenes, first win and Quick Play passed');
}
campaignTest();
const first = client();
assert.match(first.root.innerHTML, /class="wordmark" aria-label="Bound by Glory" role="img"/);
assert.doesNotMatch(first.root.innerHTML, />BOUND<|>GLORY</);
assert.equal((first.root.innerHTML.match(/Coming soon/g) || []).length, 1);
assert.match(first.root.innerHTML, /data-action="campaign"/);
const off = client('?campaign=0');
assert.equal((off.root.innerHTML.match(/Coming soon/g) || []).length, 2);
assert.doesNotMatch(off.root.innerHTML, /data-action="campaign"/);
const prefs = { call: '<West>', unit: 'Fox', crest: 1, side: 1, slot: 0, role: 4 };
first.click('profile');
assert.equal((first.root.innerHTML.match(/data-action="face"/g) || []).length, 4);
first.click('face', prefs, 2);
assert.match(first.seal.innerHTML, /photo face2/);
first.click('save', prefs);
const blocked = client('', true);
blocked.click('profile');
blocked.click('save', prefs);
assert.match(blocked.root.innerHTML, /session only/);
const { ui, root, click } = client();
assert.match(root.innerHTML, /&lt;West&gt;/);
assert.match(root.innerHTML, /photo face2/);
click('quick');
ui.boot(cfg);
assert.deepEqual(JSON.parse(ui.take()), { action: 'field', side: 1 });
const roster = {
  side: 1,
  size: 500,
  time: 0,
  contacts: [],
  objectives: [],
  posts: [],
  vehicles: [],
  groups: [
    {
      id: 'ge-s0',
      at: [30, 20, 0],
      men: [
        { id: 'ge-s0-m1', role: 1, weapon: 'MG 42', state: 'ai' },
        { id: 'ge-s0-m7', role: 4, weapon: 'Medical kit', state: 'ai' }
      ]
    }
  ]
};
ui.receive(roster);
assert.match(root.innerHTML, /Fox/);
assert.match(root.innerHTML, /Medical kit/);
assert.equal((root.innerHTML.match(/class="issued"/g) || []).length, 2);
assert.match(root.innerHTML, /A5 · Position confirmed/);
click('settings');
click('apply', { sound: 0, guides: 1, aa: 3, pixels: 1 });
assert.deepEqual(JSON.parse(ui.take()), { action: 'settings', sound: false, guides: true, aa: 'off' });
click('take');
click('take');
assert.deepEqual(JSON.parse(ui.take()), { action: 'field', side: 1, group: 'ge-s0', id: 'ge-s0-m7' });
assert.equal(ui.take(), '');
assert.equal(ui.receive({ ok: true }), 'deploy');
ui.hide();
assert.ok(root.hidden);
ui.open(cfg.settings);
roster.locked = true;
roster.groups[0].men[1].state = 'you';
ui.receive(roster);
assert.match(root.innerHTML, /Human/);
assert.doesNotMatch(root.innerHTML, /fm-force/);
click('take');
assert.deepEqual(JSON.parse(ui.take()), { action: 'resume' });
ui.hide();
ui.open(cfg.settings);
roster.groups[0].men[1].state = 'down';
ui.receive(roster);
assert.match(root.innerHTML, /Choose a new soldier/);
click('leave');
assert.match(root.innerHTML, /Leave battle/);
click('quit');
click('quick');
assert.equal(JSON.parse(ui.take()).action, 'new');
// A saved name does not choose a formation. A saved number must still select
// the exact Medic after a reload or when returning from another counter.
const editor = client();
editor.click('profile');
editor.click('save', { ...prefs, slot: 1, unit: 'Baker' });
const second = client();
assert.match(second.root.innerHTML, /Baker 02/);
second.ui.boot(cfg);
assert.equal(JSON.parse(second.ui.take()).action, 'settings');
second.click('quick');
assert.equal(JSON.parse(second.ui.take()).side, 1);
const view = {
  ...roster,
  locked: false,
  groups: [
    { id: 'ge-s0', at: [100, 100, 0], men: [{ id: 'ge-s0-m1', role: 1, weapon: 'MG 42', state: 'ai' }] },
    {
      id: 'ge-s1',
      at: [350, 250, 4],
      men: [
        { id: 'ge-s1-m0', role: 0, weapon: 'Unknown', state: 'ai' },
        { id: 'ge-s1-m7', role: 4, weapon: 'Medical kit', state: 'ai' }
      ]
    }
  ],
  contacts: [{ source: 'heard', age: 3.4, x: 123, z: 200 }]
};
second.ui.receive(view);
assert.match(second.root.innerHTML, /D3 · Reported 4s ago/);
assert.match(second.root.innerHTML, /B4 heard 3s ago/);
assert.equal((second.root.innerHTML.match(/class="issued"/g) || []).length, 1);
second.click('zoom');
assert.equal(second.map.style.transform, 'scale(2)');
second.click('zoom');
assert.equal(second.map.style.transform, '');
second.hit(229, 795);
assert.match(second.root.innerHTML, /data-pane="roster"/);
assert.match(second.root.innerHTML, /Squad 01 · Machine gunner 01/);
second.click('map');
assert.equal(second.desk.dataset.pane, 'map');
second.click('saved');
assert.match(second.root.innerHTML, /Squad 02 · Medic 02/);
second.click('take');
assert.deepEqual(JSON.parse(second.ui.take()), { action: 'field', side: 1, id: 'ge-s1-m7', group: 'ge-s1' });
second.ui.receive({ ...view, groups: [view.groups[0]] });
assert.match(second.root.innerHTML, /Saved squad unavailable/);
assert.doesNotMatch(second.root.innerHTML, /data-action="saved"/);
assert.equal(second.ui.take(), '');
console.log('Service record, saved squad, portrait, kit, map zoom, grid, counter and fallback passed');
console.log(
  'Field page passed: export, bypass, profile, settings, deploy, duplicate input, pause and casualty'
);

// A classic picture remains a valid choice, including after editing a new portrait.
const key = 'braid.field.v1';
for (let portrait = 0; portrait < 4; portrait++) {
  saved.set(key, JSON.stringify({ portrait }));
  assert.match(client().root.innerHTML, new RegExp('photo face' + portrait));
}
saved.set(
  key,
  JSON.stringify({
    portrait: 4,
    appearance: { jaw: 0, chin: 100, head: 8, skin: 7, iris: '4', lips: 12.5, extra: 'unknown' }
  })
);
const custom = client();
assert.match(custom.root.innerHTML, /photo custom-photo/);
custom.click('profile');
assert.match(custom.root.innerHTML, /Edit portrait/);
custom.click('face', prefs, 1);
custom.click('save', prefs);
const record = JSON.parse(saved.get(key));
assert.equal(record.portrait, 1);
assert.equal(record.appearance.jaw, 0);
assert.equal(record.appearance.chin, 100);
assert.equal(record.appearance.head, 0);
assert.equal(record.appearance.skinDelta, 0, 'old palette indices must restore the natural complexion');
assert.ok(!('skin' in record.appearance));
assert.equal(record.appearance.iris, 0);
assert.equal(record.appearance.lips, 50);
assert.ok(!('extra' in record.appearance));
for (const skinDelta of [-13, 17]) {
  saved.set(key, JSON.stringify({ portrait: 4, appearance: { head: 3, skinDelta } }));
  const restored = client();
  restored.click('profile');
  restored.click('save', prefs);
  const { appearance } = JSON.parse(saved.get(key));
  assert.equal(appearance.head, 3);
  assert.equal(appearance.skinDelta, skinDelta);
}

async function checkFaces() {
  const sheet = fs.readFileSync(__dirname + '/field-faces.webp');
  assert.equal(fragment.split('data:image/webp;base64,' + sheet.toString('base64')).length - 1, 1);
  const image = await require('@napi-rs/canvas').loadImage(sheet);
  assert.equal(image.width, 1536);
  assert.equal(image.height, 1024);
  const source = ['whiskers', 'face']
    .map(id => fs.readFileSync(__dirname + '/field-' + id + '.js', 'utf8'))
    .join('\n');
  const { cleanFace, faceRenderer } = vm.runInThisContext(
    '(function(){\n' + source + '\nreturn {cleanFace,faceRenderer};})()'
  );
  for (const skinDelta of [-21, 21, 0.5, '7', null]) assert.equal(cleanFace({ skinDelta }).skinDelta, 0);
  for (const skinDelta of [-20, -1, 0, 1, 20]) assert.equal(cleanFace({ skinDelta }).skinDelta, skinDelta);
  const render = faceRenderer(image, () => createCanvas(512, 512));
  const canvas = createCanvas(320, 320);
  function sample(overrides) {
    render(canvas, cleanFace(overrides));
    return Buffer.from(canvas.getContext('2d').getImageData(0, 0, 320, 320).data);
  }
  const first = sample({});
  const changes = {
    head: 1,
    skinDelta: -12,
    shape: 3,
    hair: 5,
    tint: 3,
    eyes: 2,
    iris: 4,
    brows: 2,
    beard: 2,
    jaw: 0,
    chin: 100,
    spacing: 10,
    nose: 20,
    bridge: 30,
    mouth: 90,
    lips: 70,
    expression: 80
  };
  assert.deepEqual(Object.keys(changes).sort(), Object.keys(cleanFace()).sort());
  for (const [field, value] of Object.entries(changes)) {
    assert.ok(!first.equals(sample({ [field]: value })), field + ' should alter the print');
  }
  const beard = sample({ ...changes, beard: 4 });
  // Compare unscaled source pixels with the same haircut and no geometric edits.
  const proof = createCanvas(512, 512);
  const ctx = proof.getContext('2d');
  const pixel = (x, y) => ctx.getImageData(x, y, 1, 1).data;
  for (let head = 0; head < 6; head++) {
    ctx.drawImage(image, (head % 3) * 512, head >= 3 ? 512 : 0, 512, 512, 0, 0, 512, 512);
    const cheek = pixel(198, 257),
      forehead = pixel(256, 134);
    const backdrop = pixel(45, 42),
      uniform = pixel(84, 500);
    for (const skinDelta of [-20, 0, 20]) {
      render(proof, cleanFace({ head, hair: head, skinDelta }));
      assert.deepEqual(pixel(45, 42), backdrop, 'backdrop');
      assert.deepEqual(pixel(84, 500), uniform, 'uniform');
      if (!skinDelta) {
        assert.deepEqual(pixel(198, 257), cheek, 'natural cheek on head ' + head);
        assert.deepEqual(pixel(256, 134), forehead, 'natural forehead on head ' + head);
      } else {
        const change = pixel(198, 257).reduce((sum, v, i) => sum + v - cheek[i], 0);
        assert.equal(Math.sign(change), Math.sign(skinDelta), 'relative cheek tone on head ' + head);
      }
    }
    sample({ head, hair: 5 - head, skinDelta: head - 3, tint: head, shape: head, beard: head % 5 });
  }
  assert.ok(first.equals(sample({})), 'restoring the default face must restore the same pixels');
  assert.ok(beard.equals(sample({ ...changes, beard: 4 })), 'hair detail must survive redrawing');
  console.log(
    '2D portrait export, four classic IDs, bounded saves, six relative skin tones, 17 edits and repeatable prints passed'
  );
}
checkFaces().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
