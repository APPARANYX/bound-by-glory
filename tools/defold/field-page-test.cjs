// Node-only smoke of the actual HTML export, using canvas and a minimal input host.
// Kit exercises native selects, touch, keyboard focus and the engine in the browser.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { createCanvas } = require('@napi-rs/canvas');
require('./field-chart-test.cjs')(createCanvas);
const build = {};
const bundle = require('./road/export.cjs')((path, data) => (build[path] = data));
const fragment = require('./field-page.cjs')(bundle);
assert.ok(fragment.includes(bundle));
assert.ok(!fragment.includes('The Shingle'), 'campaign must load separately');
const campaignScript = build['bundle/web/' + bundle];
assert.equal((campaignScript.match(/data:image\/webp;base64,/g) || []).length, 24);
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
const script = new vm.Script(fragment.split('<script>')[1].split('</script>')[0]);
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
      if (k === '.atelier') return { remove() {} };
      if (k === '.sections button' || k === '[data-action="portrait"]') return { focus() {} };
      if (k === '#fm-collection') return { value: values.collection, options: [{}, {}, {}, {}, {}] };
      if (k === '#fm-proof') return null;
      return k === '#fm-map' ? map : k.startsWith('#fm-') ? { value: values[k.slice(4)] } : null;
    },
    insertAdjacentHTML(position, html) {
      this.atelier = html;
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
  const music = {
    getAttribute(k) {
      return this[k];
    },
    play() {
      this.paused = false;
    },
    pause() {
      this.paused = true;
    }
  };
  document.addEventListener = () => {};
  const host = vm.createContext({
    window,
    document,
    location: { search },
    URLSearchParams,
    localStorage,
    Audio: class {
      constructor() {
        return music;
      }
    }
  });
  script.runInContext(host);
  return {
    host,
    music,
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
for (const query of [
  '?menus=0',
  '?speed=4',
  '?man=us-s0-m1',
  '?play=1',
  '?perf=1',
  '?menu=1',
  '?tanks=range'
])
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
// Builder playback bypasses the Quick Play start function.
{
  const { ui, click, music, root } = client('?menus=1&sound=1');
  const frame = {
    addEventListener() {},
    contentWindow: { MissionEngine: { validate: () => [], sanitize: draft => draft } }
  };
  const find = root.querySelector;
  root.querySelector = k => (k === '#fm-builder' ? frame : find(k));
  click('builder');
  assert(!music.paused);
  ui.builderBriefing(true);
  assert(music.paused);
  ui.builderBriefing(false);
  assert(!music.paused);
  assert(ui.playMission({ seed: 42 }, 0));
  assert.equal(JSON.parse(ui.take()).action, 'mission');
  assert(music.paused, 'starting a custom mission stops the menu playlist');
  ui.hide();
  assert(music.paused, 'custom missions do not inherit the Shingle score');
  ui.roadFrame({ music: { id: 'opening', action: 'loop', track: '02' } });
  assert.match(music.src, /02-iron-tide[.]mp3/);
  assert(!music.paused);
  music.currentTime = 28;
  ui.open(cfg.settings);
  assert(music.paused);
  ui.hide();
  assert(!music.paused);
  assert.equal(music.currentTime, 28);
  ui.roadFrame({ music: { id: 'cut', action: 'stop' } });
  assert(music.paused);
}
// Mounting the editor without the legacy global cannot acknowledge a frame.
{
  const ordinary = client('?menus=1&sound=0');
  assert.doesNotMatch(ordinary.root.innerHTML, /Hinterland Explorer/);
  const { ui, click, root, host } = client('?menus=1&sound=0&sharedExplorerView=1');
  let focused = 0;
  const frame = {
    addEventListener(type, fn) { if (type === 'load') this.loaded = fn; },
    getBoundingClientRect: () => ({left: 22, top: 14}),
    contentDocument: { getElementById: () => ({hidden:false}) },
    focus() { focused++; },
    contentWindow: {}
  };
  const find = root.querySelector;
  root.querySelector = k => (k === '#fm-explorer' ? frame : find(k));
  click('explorer');
  frame.loaded();
  assert.equal(focused, 0);
  assert.equal(root.className, 'explorer');
  assert.match(root.innerHTML, /hinterland-preview\.html\?sharedExplorerView=1/);
  Object.assign(host, { innerWidth: 800, innerHeight: 600, URL: { createObjectURL: () => 'blob:test' } });
  const target = {left: 12, bottom: 614, width: 800, height: 600};
  const lookup = host.document.getElementById;
  host.document.getElementById = id =>
    id === 'canvas' ? {focus() {}, getBoundingClientRect: () => target} : lookup(id);
  const rect = {left: 0, bottom: 540, width: 600, height: 480};
  let shown = 0;
  const send = source => ui.explorerTile(source, {}, rect, () => true, () => shown++, 900, 720);
  send({});
  assert.equal(ui.take(), '');
  send(frame.contentWindow);
  const first = JSON.parse(ui.take());
  assert.equal(first.action, 'explorerTile');
  assert.deepEqual([first.x, first.y, first.width, first.height], [10 / 800, 0.1, 900, 720]);
  assert.equal(first.w, 0.75);
  assert.equal(first.h, 0.8);
  send(frame.contentWindow);
  const second = JSON.parse(ui.take());
  assert.equal(ui.explorerCurrent(second.id), 'ok');
  assert.equal(focused, 0);
  assert.equal(ui.explorerReady(first.id, true), 'stale');
  assert.equal(ui.explorerReady(second.id, true), 'ok');
  assert.equal(ui.explorerReady(second.id, true), 'stale');
  assert.equal(focused, 1);
  target.width = 500;
  let clipped;
  ui.explorerTile(frame.contentWindow, {}, rect, () => true, ok => { clipped = ok; }, 900, 720);
  assert.equal(ui.take(), '');
  assert.equal(clipped, false);
  ui.closeExplorer();
  assert.equal(JSON.parse(ui.take()).action, 'explorerClose');
  assert.equal(ui.explorerReady(second.id, true), 'stale');
  assert.equal(shown, 1);
  ui.hide();
}
// Drive the same script-loading and click paths as the real title menu. Media clocks are stubbed.
function campaignClient(search = '?menus=1&sound=0', denied = false) {
  const { host, click, ui, root, music } = client(search, denied);
  const { document } = host;
  const assets = [],
    fields = new Map();
  let track,
    now = 0,
    paintFrame;
  Object.assign(host, {
    innerWidth: 1024,
    clearTimeout,
    performance: { now: () => now },
    requestAnimationFrame: fn => {
      paintFrame = fn;
      return 1;
    },
    cancelAnimationFrame() {
      paintFrame = null;
    },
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
        setAttribute(k, v) {
          this[k] = v;
        },
        getAttribute(k) {
          return this[k];
        },
        prepend() {},
        insertAdjacentHTML() {},
        getContext: () => createCanvas(1200, 580).getContext('2d')
      });
    return fields.get(k);
  };
  function load() {
    const script = assets.at(-1);
    assert.equal(script.src, bundle);
    vm.runInContext(campaignScript, host);
    script.onload();
    return track;
  }
  return {
    host,
    music,
    load,
    click,
    ui,
    root,
    fields,
    assets,
    advance(ms) {
      now += ms;
      const fn = paintFrame;
      paintFrame = null;
      fn?.(now);
    }
  };
}

// When Defold finishes loading under a pressed pointer, a full repaint would detach the target.
{
  const { root, ui, click, load } = campaignClient();
  let html = root.innerHTML,
    writes = 0;
  const scenario = {};
  const find = root.querySelector;
  root.querySelector = k => (k === '.foot .scenario' ? scenario : find(k));
  Object.defineProperty(root, 'innerHTML', {
    get() {
      return html;
    },
    set(value) {
      html = value;
      writes++;
    }
  });
  ui.boot({ ...cfg });
  assert.equal(scenario.textContent, 'Meeting engagement');
  assert.equal(writes, 0, 'do not replace the pressed Campaign button');
  click('campaign');
  load();
  assert.equal(root.className, 'road', 'first click opens the campaign');
  click('rd-back');
}
function campaignTest() {
  const { load, click, ui, root, assets, fields } = campaignClient();
  click('campaign');
  assert.equal(assets[0].src, bundle);
  assets[0].onerror();
  assert.match(root.innerHTML, /unavailable/);
  click('campaign');
  ui.pad('pad_b');
  const track = load();
  assert.equal(root.className, 'home', 'late load must not reopen Campaign');
  click('campaign');
  ui.boot({ ...cfg });
  assert.equal(root.className, 'road');
  assert.match(root.innerHTML, /0 \/ 6 complete/);
  const briefs = require('./road/briefings.json');
  assert.equal(briefs.length, 6);
  for (const [i, brief] of briefs.entries()) {
    click('rd-choose', {}, i);
    click('rd-watch');
    track.onended();
    assert.match(root.innerHTML, /Skip scene/);
    track.onended();
    assert.ok(track.src.startsWith('Assets/audio/open-the-road/ambience/m0' + (i + 1) + '-ending.mp3?v='));
    assert.ok(root.innerHTML.includes(brief.ending.title));
    assert.equal(fields.get('.intertitle p').textContent, brief.ending.captions[0]);
    track.onended();
    assert.ok(root.innerHTML.includes((i ? 1 : 0) + ' / 6 complete'), 'Watch story must not award victories');
    click('rd-brief');
    assert.ok(root.innerHTML.includes('Skip briefing'));
    const id = 'm0' + (i + 1) + '.mp3?v=';
    assert.ok(track.src.startsWith('Assets/audio/open-the-road/voices/' + id));
    assert.equal(track.muted, true);
    assert.equal(brief.at.length, 3);
    for (const [j, t] of brief.at.entries()) {
      assert.ok((j === 0 ? t === 0 : t > brief.at[j - 1]) && t < brief.duration);
      click('rd-cue', {}, j);
      assert.equal(track.currentTime, t);
      assert.equal(fields.get('.subtitle').textContent, brief.captions[j].split(/(?<=\.) /)[0]);
      assert.match(fields.get('.draw').innerHTML, /marker-end/);
    }
    click('rd-movie');
    assert.ok(track.src.startsWith('Assets/audio/open-the-road/ambience/' + id));
    assert.match(root.innerHTML, /data-action="rd-skip"/);
    if (i === 0) track.onended();
    else click('rd-skip');
    assert.ok(track.paused);
    assert.match(fields.get('#turn').innerHTML, /Turn 1 of/);
    assert.match(root.innerHTML, /class="mission-note"/);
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
      assert.ok(root.innerHTML.includes(brief.ending.title));
      assert.equal(JSON.parse(saved.get('bbg.121.b.v1')).best[0], 3, 'record the win before the ending');
      click('rd-skip');
      assert.match(root.innerHTML, /Mission complete/);
      click('rd-ending');
      track.onended();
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
  console.log(
    'Campaign export, first click, late load, retry, 18 map cues, 12 scenes, first win and Quick Play passed'
  );
}
campaignTest();

// Start with reduced motion, enable the moving overlay and switch back
// during a flash. A still scene should never need a drawing surface.
{
  saved.clear();
  const { host, click, load, fields, advance } = campaignClient('?menus=1');
  const media = { matches: true };
  host.window.matchMedia = () => media;
  click('campaign');
  const track = load();
  click('rd-choose', {}, 0);
  click('rd-watch');
  track.onended();
  track.onplaying();
  assert(!fields.has('.fx'));
  const calls = [];
  const paint = {
    clearRect() {
      calls.push('clear');
    },
    beginPath() {},
    arc() {
      calls.push('dot');
    },
    fill() {},
    fillRect() {
      calls.push('flash');
    }
  };
  fields.set('.fx', {
    getContext() {
      return paint;
    }
  });
  media.matches = false;
  track.currentTime = 2.53;
  advance(16);
  assert.deepEqual(calls, ['clear', ...Array(76).fill('dot'), 'flash']);
  assert.match(fields.get('.cut0').style.transform, /scale/);
  media.matches = true;
  track.currentTime = 4.35;
  advance(16);
  assert.equal(calls.length, 79);
  assert.equal(calls.at(-1), 'clear');
  assert.equal(fields.get('.cut1').style.opacity, '1');
  for (const key of ['.cut0', '.cut1']) assert.equal(fields.get(key).style.transform, '');
  for (const key of ['.still', '.intertitle']) assert.equal(fields.get(key).style.opacity, '');
  advance(16);
  assert.equal(calls.length, 79);
  media.matches = false;
  advance(16);
  assert.equal(calls.length, 156);
  console.log('Campaign motion switch clears the last overlay, preserves captions and resumes');
}
function narratorTest() {
  saved.clear();
  const key = 'bbg.briefing.voices.v1';
  const { click, load, root, fields } = campaignClient('?menus=1');
  const pressed = (el, id) => el.innerHTML.includes('data-action="rd-' + id + '" aria-pressed="true"');
  const button = id => fields.get('[data-action="rd-' + id + '"]');
  click('campaign');
  const track = load();
  assert.ok(pressed(root, 'us') && pressed(root, 'female'));
  click('rd-sample');
  assert.ok(track.src.includes('/voices/m01.mp3?'));
  click('rd-veteran');
  assert.ok(track.src.includes('/voices/m01-veteran.mp3?'));
  assert.equal(button('veteran')['aria-pressed'], 'true');
  assert.equal(button('female')['aria-pressed'], 'false');
  track.onended();
  assert.equal(track.paused, true);
  click('rd-brief');
  assert.ok(pressed(root, 'veteran'));
  click('rd-cue', {}, 1);
  click('rd-play');
  click('rd-mute');
  click('rd-ge');
  assert.equal(button('female')['aria-pressed'], 'true');
  assert.ok(track.src.includes('/voices/m01.mp3?'));
  assert.equal(track.currentTime, require('./road/briefings.json')[0].at[1]);
  assert.equal(track.paused, true);
  assert.equal(track.muted, true);
  assert.deepEqual(JSON.parse(saved.get(key)), { us: 'veteran', ge: 'female', active: 'ge', side: 'us' });
  click('rd-play');
  track.onended();
  assert.match(button('movie').innerHTML, /Begin mission/);
  click('rd-back');
  const reload = campaignClient('?menus=1');
  reload.click('campaign');
  const audio = reload.load();
  assert.ok(pressed(reload.root, 'ge') && pressed(reload.root, 'female'));
  reload.click('rd-us');
  for (let i = 0; i < 6; i++) {
    reload.click('rd-choose', {}, i);
    reload.click('rd-brief');
    const suffix = '-veteran';
    assert.ok(audio.src.includes('/voices/m0' + (i + 1) + suffix + '.mp3?'));
    assert.ok(!reload.root.innerHTML.includes('Female recording only'));
    reload.click('rd-back');
  }
  reload.click('rd-back');
  reload.click('profile');
  reload.click('save', { call: 'Fox', unit: 'Able', crest: 0, side: 1, slot: 0, role: 0 });
  reload.click('campaign');
  assert.ok(pressed(reload.root, 'ge') && pressed(reload.root, 'female'), 'follow a changed profile faction');
  const blocked = campaignClient('?menus=1', true);
  blocked.click('campaign');
  const session = blocked.load();
  blocked.click('rd-veteran');
  blocked.click('rd-back');
  blocked.click('campaign');
  blocked.click('rd-brief');
  assert.ok(session.src.includes('/voices/m01-veteran.mp3?'));
  saved.clear();
  console.log(
    'Narrator preview, per-faction saves, profile changes, blocked storage, cue switches and all six veterans passed'
  );
}
narratorTest();
function captionTest() {
  saved.clear();
  const briefs = require('./road/briefings.json');
  const { click, load, fields, advance } = campaignClient('?menus=1');
  click('campaign');
  const track = load();
  const caption = () => fields.get('.subtitle').textContent;
  let lines = 0;
  for (const voice of ['female', 'veteran']) {
    click('rd-' + voice);
    for (const [i, brief] of briefs.entries()) {
      click('rd-choose', {}, i);
      click('rd-brief');
      const timing = voice === 'female' ? brief : brief.veteran;
      track.onplaying();
      for (const [j, starts] of timing.sentenceAt.entries()) {
        const sentences = brief.captions[j].split(/(?<=\.) /);
        assert.equal(starts[0], timing.at[j]);
        assert.equal(starts.length, sentences.length);
        for (const [k, t] of starts.entries()) {
          track.currentTime = t + 0.001;
          advance(16);
          assert.equal(caption(), sentences[k]);
          lines++;
        }
      }
      click('rd-back');
    }
  }
  assert.equal(lines, 76);
  click('rd-choose', {}, 4);
  click('rd-brief');
  const first = caption();
  advance(7000);
  assert.equal(caption(), first, 'media startup must not skip opening words');
  track.onplaying();
  assert.equal(track.currentTime, 0, 'do not seek to a wall clock when audio starts');
  track.currentTime = 6;
  advance(16);
  assert.equal(caption(), 'Bring the engineers up to the bank.');
  track.onwaiting();
  advance(12500);
  assert.equal(caption(), 'Bring the engineers up to the bank.', 'waiting holds the map');
  track.onplaying();
  assert.equal(track.currentTime, 6);
  track.currentTime = 10;
  advance(16);
  assert.equal(caption(), 'Open a gap wide enough for the first tank.');
  click('rd-play');
  click('rd-cue', {}, 2);
  assert.equal(track.currentTime, briefs[4].veteran.at[2]);
  assert.equal(track.paused, true);
  const stale = track.onerror;
  click('rd-female');
  stale();
  assert.equal(track.currentTime, briefs[4].at[2]);
  assert.equal(track.paused, true);
  click('rd-play');
  track.onplaying();
  track.currentTime = 18;
  advance(16);
  assert.equal(caption(), 'The far field is still under fire.');
  click('rd-back');
  click('rd-brief');
  track.readyState = 0;
  advance(8100);
  assert.equal(track.paused, true, 'startup timeout stops the delayed audio');
  track.onplaying();
  advance(7000);
  assert.equal(caption(), 'Bring the engineers up to the bank.');
  click('rd-back');
  track.readyState = 1;
  track.play = () => ({ catch: fn => fn(new Error('playback denied')) });
  click('rd-brief');
  assert.equal(fields.get('#speech').textContent, 'Captions');
  advance(7000);
  assert.equal(caption(), 'Bring the engineers up to the bank.');
  click('rd-play');
  advance(8000);
  assert.equal(caption(), 'Bring the engineers up to the bank.');
  click('rd-play');
  advance(7000);
  assert.equal(caption(), 'Get the armor through, then cover the men on foot.');
  click('rd-back');
  saved.clear();
  console.log(
    'All 76 timed sentences, loading, buffering, stale errors, paused seek, timeout and denied audio passed'
  );
}
captionTest();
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
assert.equal((first.root.innerHTML.match(/data-action="face"/g) || []).length, 6);
first.click('face', prefs, 2);
assert.match(first.seal.innerHTML, /photo custom-photo/);
first.click('save', prefs);
const key = 'braid.field.v1';
assert.equal(JSON.parse(saved.get(key)).appearance.origin, 1);
const blocked = client('', true);
blocked.click('profile');
blocked.click('save', prefs);
assert.match(blocked.root.innerHTML, /session only/);
const { ui, root, click } = client();
assert.match(root.innerHTML, /&lt;West&gt;/);
assert.match(root.innerHTML, /photo custom-photo/);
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
assert.match(root.innerHTML, /photo custom-photo/);
assert.doesNotMatch(root.innerHTML, /fm-force/);
click('take');
assert.deepEqual(JSON.parse(ui.take()), { action: 'resume' });
ui.hide();
ui.open(cfg.settings);
roster.groups[0].men[1].state = 'down';
assert.equal(ui.receive({ ...roster, groups: [], awaitingRelief: true }), 'wait');
assert.equal(ui.relief(), 'wait');
assert.match(root.innerHTML, /Waiting for reinforcements/);
assert.doesNotMatch(root.innerHTML, /fm-map/);
click('leave');
assert.equal(ui.relief(), 'hold');
click('back');
assert.equal(ui.relief(), 'wait');
assert.equal(ui.receive(roster), 'show');
assert.equal(ui.relief(), 'stop');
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
saved.delete(key + '.settings');
for (let portrait = 0; portrait < 4; portrait++) {
  saved.set(key, JSON.stringify({ portrait }));
  const classic = client();
  assert.match(classic.root.innerHTML, new RegExp('photo face' + portrait));
  classic.click('profile');
  assert.equal((classic.root.innerHTML.match(/data-action="face"/g) || []).length, 4);
  // Old service photos used two men and two women per army, independent of
  // the last custom face. Preserve the sex and slot when upgrading them.
  saved.set(key, JSON.stringify({ portrait, appearance: { uniform: 3, head: 10 } }));
  const migrated = client();
  migrated.click('profile');
  migrated.click('save', prefs);
  const next = JSON.parse(saved.get(key));
  assert.equal(next.portrait, 4);
  assert.equal(next.appearance.origin, 3);
  assert.equal(next.appearance.head, [0, 1, 6, 7][portrait]);
}
// Every selection opens the corresponding studio proof, survives a reload,
// and keeps the Quick Play team independent of the portrait collection.
const thumbs = html => Array.from(html.matchAll(/data-index="(\d+)"/g), m => +m[1]);
for (const collection of [1, 2, 3, 4]) {
  for (const sex of [0, 1]) {
    const input = { ...prefs, collection, side: (collection + sex) % 2 };
    let editor = client();
    editor.click('profile');
    assert.match(editor.root.innerHTML, /British Army/);
    assert.match(editor.root.innerHTML, /Soviet Red Army/);
    editor.click('profile-sex', input, sex);
    const indices = Array.from({ length: 6 }, (_, i) => sex * 6 + i);
    for (const head of indices) {
      editor.click('face', input, head);
      assert.match(editor.seal.innerHTML, /photo custom-photo/);
      editor.click('portrait');
      const { atelier } = editor.root;
      assert.deepEqual(thumbs(atelier), indices);
      assert.match(atelier, new RegExp('data-action="base" data-i="' + head + '"[^>]*aria-pressed="true"'));
      const options = atelier.split('id="fm-look-uniform"')[1].split('</select>')[0];
      assert.ok(options.includes('value="' + collection + '" selected'));
      editor.click('use-face', input);
      editor.click('save', input);
      const { appearance, portrait } = JSON.parse(saved.get(key));
      assert.equal(portrait, 4);
      assert.equal(appearance.head, head);
      assert.equal(appearance.origin, collection);
      assert.equal(appearance.uniform, collection);
      editor = client();
      assert.match(editor.root.innerHTML, /photo custom-photo/);
      editor.click('profile');
      assert.deepEqual(thumbs(editor.root.innerHTML), indices);
    }
    editor.click('back');
    editor.ui.boot(cfg);
    editor.click('quick');
    assert.deepEqual(JSON.parse(editor.ui.take()), { action: 'field', side: input.side });
  }
}
saved.set(
  key,
  JSON.stringify({
    portrait: 4,
    appearance: { jaw: 0, chin: 100, head: 12, skin: 7, iris: '4', lips: 12.5, extra: 'unknown' }
  })
);
const custom = client();
assert.match(custom.root.innerHTML, /photo custom-photo/);
custom.click('profile');
assert.match(custom.root.innerHTML, /Custom portrait/);
custom.click('face', prefs, 1);
custom.click('save', prefs);
const record = JSON.parse(saved.get(key));
assert.equal(record.portrait, 1);
assert.equal(record.appearance.jaw, 0);
assert.equal(record.appearance.chin, 100);
assert.equal(record.appearance.head, 0);
assert.equal(record.appearance.skinDelta, 0, 'old palette indices must restore the natural complexion');
assert.ok(!('skin' in record.appearance));
assert.equal(record.appearance.iris, 2, 'invalid eye color uses the original hazel eyes of head 0');
assert.equal(record.appearance.lips, 50);
assert.ok(!('extra' in record.appearance));
for (const [head, skinDelta] of [
  [3, -13],
  [3, 17],
  [6, 17],
  [11, -13]
]) {
  saved.set(
    key,
    JSON.stringify({ portrait: 4, appearance: { head, skinDelta, hair: 2, beard: 3, uniform: 2 } })
  );
  const restored = client();
  restored.click('profile');
  restored.click('save', prefs);
  const { appearance } = JSON.parse(saved.get(key));
  assert.equal(appearance.head, head);
  assert.equal(appearance.origin, 0, 'keep original faces on prior custom portraits');
  assert.equal(appearance.uniform, 2);
  assert.equal(appearance.hair, 2);
  assert.equal(appearance.beard, head < 6 ? 3 : 0);
  assert.equal(appearance.skinDelta, skinDelta);
}

async function checkFaces() {
  const sheets = [];
  for (const [name, width, height] of [
    ['faces', 1536, 1024],
    ['women', 1536, 1024],
    ['armies', 1254, 1254],
    ['german', 1086, 1448],
    ['british', 1086, 1448],
    ['soviet', 1086, 1448]
  ]) {
    const sheet = fs.readFileSync(__dirname + '/field-' + name + '.webp');
    assert.equal(fragment.split('data:image/webp;base64,' + sheet.toString('base64')).length - 1, 1);
    const image = await require('@napi-rs/canvas').loadImage(sheet);
    assert.equal(image.width, width, name);
    assert.equal(image.height, height, name);
    sheets.push(image);
  }
  const source = ['whiskers', 'uniform', 'roster', 'ears', 'hair', 'face']
    .map(id => fs.readFileSync(__dirname + '/field-' + id + '.js', 'utf8'))
    .join('\n');
  const { cleanFace, faceRenderer, earContours, skinChannel } = vm.runInThisContext(
    '(function(){\n' + source + '\nreturn {cleanFace,faceRenderer,earContours,skinChannel};})()'
  );
  for (const skinDelta of [-21, 21, 0.5, '7', null]) assert.equal(cleanFace({ skinDelta }).skinDelta, 0);
  for (const skinDelta of [-20, -1, 0, 1, 20]) assert.equal(cleanFace({ skinDelta }).skinDelta, skinDelta);
  for (const bad of [-1, 5, '1', null, 0.5]) {
    assert.equal(cleanFace({ uniform: bad }).uniform, 0);
    assert.equal(cleanFace({ uniform: 1, origin: bad }).origin, 0);
  }
  assert.equal(cleanFace({ uniform: 3, origin: 2 }).origin, 0);
  const render = faceRenderer(sheets, () => createCanvas(512, 512));
  const canvas = createCanvas(320, 320);
  function sample(overrides) {
    render(canvas, cleanFace(overrides));
    return Buffer.from(canvas.getContext('2d').getImageData(0, 0, 320, 320).data);
  }
  const first = sample({});
  const changes = {
    head: 1,
    uniform: 3,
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
  // A new origin is only valid with its matching uniform. Test that pair below.
  assert.deepEqual([...Object.keys(changes), 'origin'].sort(), Object.keys(cleanFace()).sort());
  for (const [field, value] of Object.entries(changes)) {
    assert.ok(!first.equals(sample({ [field]: value })), field + ' should alter the print');
  }
  const female = sample({ head: 6 });
  for (const [field, value] of Object.entries({ ...changes, head: 11, tint: 7 })) {
    const altered = sample({ head: 6, [field]: value });
    assert.equal(female.equals(altered), field === 'beard', 'female print control ' + field);
  }
  const beard = sample({ ...changes, beard: 4 });
  // Compare unscaled source pixels with the same haircut and no geometric edits.
  const proof = createCanvas(512, 512);
  const ctx = proof.getContext('2d');
  const pixel = (x, y) => ctx.getImageData(x, y, 1, 1).data;
  const region = (...bounds) => Buffer.from(ctx.getImageData(...bounds).data);
  // After a thumbnail has been painted, a borrowed haircut must match a
  // cold reload, including the ends of the curls near the jacket.
  const newPrint = () => faceRenderer(sheets, () => createCanvas(512, 512));
  const saved = cleanFace({ origin: 4, uniform: 4, head: 7, skinDelta: -13, jaw: 68, hair: 4, tint: 7 });
  // Simulate a compositor that reads a display copy one draw later.
  // A slot must retain its own pixels across the next render, even when
  // the next person is in a different army or is the same face after edits.
  const delayed = newPrint();
  const expected = createCanvas(112, 112);
  for (const [origin, head, tint] of [
    [2, 4, 7],
    [2, 5],
    [3, 0],
    [3, 0, 7]
  ]) {
    const current = cleanFace({ origin, uniform: origin, head, tint });
    delayed(expected, current);
    const tile = createCanvas(112, 112),
      display = tile.getContext('2d');
    let flush;
    const queue = {
      drawImage(...args) {
        flush = () => display.drawImage(...args);
      },
      putImageData(...args) {
        flush = () => display.putImageData(...args);
      }
    };
    delayed({ width: 112, height: 112, getContext: () => queue }, current);
    delayed(proof, saved);
    flush();
    assert.ok(
      Buffer.from(display.getImageData(0, 0, 112, 112).data).equals(
        Buffer.from(expected.getContext('2d').getImageData(0, 0, 112, 112).data)
      ),
      'deferred thumbnail changed ' + origin + '/' + head
    );
  }
  let surfaces = 0;
  const gallery = faceRenderer(sheets, () => {
    surfaces++;
    return createCanvas(512, 512);
  });
  gallery(proof, cleanFace({ origin: 4, uniform: 4, head: 10 }));
  gallery(proof, saved);
  assert.equal(surfaces, 1, 'no second surface for full prints');
  const edited = region(0, 0, 512, 512);
  gallery(expected, saved);
  gallery(expected, cleanFace({ ...saved, head: 1, beard: 3 }));
  gallery(proof, saved);
  assert.equal(surfaces, 1, 'thumbnail edits must not allocate a scaling surface');
  const small = createCanvas(112, 112);
  gallery(small, saved);
  const unedited = small.toBuffer('image/png');
  gallery(createCanvas(320, 320), saved);
  gallery(small, saved);
  assert.ok(unedited.equals(small.toBuffer('image/png')), 'successive sizes must use the full print');
  assert.equal(surfaces, 1, 'one work surface across sizes');
  assert.ok(edited.equals(region(0, 0, 512, 512)), 'thumbnail edit changed restored portrait');
  newPrint()(proof, saved);
  assert.ok(edited.equals(region(0, 0, 512, 512)), 'saved hairstyle changed after reload');
  // Exclude the collar, background, hair and eyes. A different uniform or
  // iris on a recycled face must not pass as a new identity. Change only the
  // collection between renders of each slot to catch stale print caches.
  const identities = [];
  for (let head = 0; head < 12; head++) {
    for (const origin of [1, 2, 3, 4]) {
      render(proof, cleanFace({ head, origin, uniform: origin }));
      const face = region(201, 240, 114, 98);
      assert.ok(
        identities.every(other => !other.equals(face)),
        'duplicate face ' + origin + '/' + head
      );
      identities.push(face);
      // Compare both ears with the face's tone curve. Sample the inner rim
      // and ignore background pixels along the outside of the ear.
      const rims = earContours[origin - 1][head].map(([top, bottom, , , x], side) => [
        x + (side ? -10 : 10) - 5,
        Math.round((top + bottom) / 2) - 9,
        11,
        19
      ]);
      const ears = () => rims.map(bounds => region(...bounds));
      const baseEars = ears();
      const withTone = skinDelta => render(proof, cleanFace({ head, origin, uniform: origin, skinDelta }));
      withTone(-20);
      const darkEars = ears();
      withTone(20);
      ears().forEach((light, side) => {
        const base = baseEars[side];
        let actual = 0,
          expected = 0;
        for (let i = 0; i < base.length; i += 4) {
          const red = base[i];
          if (red - base[i + 1] < 17 || red - base[i + 2] < 22) continue;
          actual += light[i] - darkEars[side][i];
          expected += skinChannel(red, 20) - skinChannel(red, -20);
        }
        assert.ok(
          expected > 0 && actual > expected * 0.9 && actual < expected * 1.1,
          'ear tone ' + origin + '/' + head + '/' + side
        );
      });
      withTone(0);
      if (origin === 1) continue;
      const trim = region(0, 0, 44, 395);
      const proofPixels = region(0, 0, 512, 512);
      render(
        proof,
        cleanFace({ head, origin, uniform: origin, skinDelta: -12, shape: 3, chin: 90, jaw: 15 })
      );
      assert.ok(trim.equals(region(0, 0, 44, 395)), 'roster backdrop moved');
      assert.ok(!face.equals(region(201, 240, 114, 98)), 'new portrait is not editable');
      render(proof, cleanFace({ head, origin, uniform: origin, hair: (head + 1) % 6, tint: 7 }));
      assert.ok(face.equals(region(201, 240, 114, 98)), 'hair swap changed identity');
      render(proof, cleanFace({ head, origin, uniform: origin }));
      assert.ok(proofPixels.equals(region(0, 0, 512, 512)), 'restored print changed after edits');
    }
  }
  // Fixed areas of the print outside even the widest silhouette. Include the
  // gaps alongside the jaw, where a displaced background is especially visible.
  const background = () =>
    Buffer.concat([
      region(0, 0, 80, 396),
      region(432, 0, 80, 396),
      region(80, 324, 32, 64),
      region(416, 324, 16, 64),
      // Empty cloth just above the actual epaulettes on both sheets.
      region(423, 427, 3, 3),
      region(465, 447, 3, 3),
      region(487, 458, 3, 3),
      region(38, 451, 3, 3),
      region(129, 387, 3, 3)
    ]);
  let common;
  for (let head = 0; head < 12; head++) {
    const hair = head % 6;
    ctx.drawImage(sheets[head < 6 ? 0 : 1], (hair % 3) * 512, hair >= 3 ? 512 : 0, 512, 512, 0, 0, 512, 512);
    const cheek = pixel(198, 257),
      forehead = pixel(256, 134);
    const uniform = pixel(84, 500);
    const originalFace = region(185, 170, 150, 171);
    const originalHair = region(218, 56, 80, 17);
    const neckShadow = region(316, 367, 21, 9);
    const collar = () =>
      Buffer.concat([
        region(48, 476, 24, 16),
        region(120, 438, 28, 16),
        region(394, 440, 12, 12),
        region(446, 476, 18, 14),
        region(495, 492, 12, 14)
      ]);
    const shirt = collar();
    const preset = cleanFace({ head });
    assert.equal(preset.head, head);
    assert.equal(preset.hair, hair);
    assert.equal(preset.tint, [1, 0, 0, 1, 4, 0, 2, 0, 0, 1, 5, 0][head]);
    assert.equal(preset.iris, [2, 0, 0, 1, 3, 1, 3, 0, 0, 1, 4, 0][head]);
    assert.equal(preset.skinDelta, 0);
    render(proof, preset);
    assert.ok(region(185, 170, 150, 171).equals(originalFace), 'base face differs from photo ' + head);
    assert.ok(region(218, 56, 80, 17).equals(originalHair), 'hair does not match photo ' + head);
    assert.ok(collar().equals(shirt), 'uniform clipped on head ' + head);
    const identity = region(0, 0, 512, 350);
    const prints = [shirt];
    for (const uniform of [1, 2, 3, 4]) {
      render(proof, cleanFace({ head, uniform }));
      assert.ok(identity.equals(region(0, 0, 512, 350)), 'uniform changed face ' + head);
      const next = collar();
      assert.ok(
        prints.every(p => !p.equals(next)),
        'duplicate uniform ' + uniform + ' on ' + head
      );
      prints.push(next);
    }
    render(proof, preset);
    assert.ok(collar().equals(shirt), 'classic uniform did not return');
    assert.ok(neckShadow.equals(region(316, 367, 21, 9)), 'neck shadow clipped on head ' + head);
    if (!common) common = background();
    assert.ok(common.equals(background()), 'backdrop changed on selecting head ' + head);
    for (const skinDelta of [-20, 0, 20]) {
      render(proof, cleanFace({ head, hair, skinDelta }));
      assert.ok(common.equals(background()), 'backdrop');
      assert.deepEqual(pixel(84, 500), uniform, 'uniform');
      if (!skinDelta) {
        assert.deepEqual(pixel(198, 257), cheek, 'natural cheek on head ' + head);
        assert.deepEqual(pixel(256, 134), forehead, 'natural forehead on head ' + head);
      } else {
        const change = pixel(198, 257).reduce((sum, v, i) => sum + v - cheek[i], 0);
        assert.equal(Math.sign(change), Math.sign(skinDelta), 'relative cheek tone on head ' + head);
      }
    }
    const base = { head, hair };
    render(proof, cleanFace(base));
    const fixed = background();
    const jaw = region(170, 320, 180, 78);
    const browSkin = region(226, 133, 63, 22);
    // Sample a strip inside the crown. The green channel tracks lightness
    // across both warm and cool shades. Reject flat or blown-out highlights.
    let previous = 0;
    for (const tint of [0, 3, 5, 7]) {
      render(proof, cleanFace({ ...base, tint }));
      const label = 'head ' + head + ', tint ' + tint;
      assert.ok(browSkin.equals(region(226, 133, 63, 22)), 'tint spilled onto forehead on ' + label);
      if (head === 5) {
        assert.ok(region(218, 56, 80, 17).equals(originalHair), 'shaved scalp was tinted');
        continue;
      }
      const green = region(186, 54, 142, 18)
        .filter((_, i) => i % 4 === 1)
        .sort();
      const percentile = q => green[Math.floor(q * green.length)];
      assert.ok(percentile(0.5) > previous, 'shade order on ' + label);
      assert.ok(
        percentile(0.9) - percentile(0.1) > 15 && percentile(0.9) < 170,
        'strand contrast on ' + label
      );
      previous = percentile(0.5);
    }
    for (const edit of [
      { shape: 3, jaw: 100, chin: 0 },
      { shape: 5, jaw: 0, chin: 100 },
      { hair: 5 - hair, tint: 7 },
      { skinDelta: -20 },
      { skinDelta: 20 }
    ]) {
      render(proof, cleanFace({ ...base, ...edit }));
      const description = 'head ' + head + ' ' + JSON.stringify(edit);
      assert.ok(fixed.equals(background()), 'backdrop moved on ' + description);
      if (edit.shape) assert.ok(!jaw.equals(region(170, 320, 180, 78)), 'jaw did not move on ' + description);
    }
    sample({ head, hair: 5 - hair, skinDelta: head - 3, tint: hair, shape: hair, beard: head % 5 });
  }
  // On the dark center part the hair continues below the tops of the ears.
  // A light tint should follow it, with no horizontal stop or bright outline.
  const light = (x, y, w, h) =>
    region(x, y, w, h).reduce((sum, v, i) => sum + (i % 4 === 1 ? v : 0), 0) / (w * h);
  // The wavy Soviet portrait previously left dark temples and a short
  // beard floating inside the jaw. Exercise tint changes and cached layers.
  const waves = (tint, beard) =>
    render(proof, cleanFace({ origin: 4, uniform: 4, head: 3, hair: 3, tint, beard }));
  waves(7, 0);
  const bare = region(0, 0, 512, 512);
  const lips = region(241, 319, 42, 11);
  const hairAndBeard = () =>
    [
      [122, 123],
      [381, 123],
      [158, 322],
      [350, 322],
      [230, 380],
      [243, 292]
    ].map(([x, y]) => light(x, y, 14, 12));
  waves(0, 4);
  const black = hairAndBeard();
  waves(7, 4);
  hairAndBeard().forEach((v, index) =>
    assert.ok(v > black[index] + 6, 'missed hair or beard patch ' + index)
  );
  assert.ok(lips.equals(region(241, 319, 42, 11)), 'beard over lips');
  waves(7, 0);
  assert.ok(bare.equals(region(0, 0, 512, 512)), 'facial hair remained on clean portrait');
  const temples = () => [136, 370].map(x => [175, 200, 208].map(y => light(x, y, 10, 6)));
  const skinAtTemples = () => Buffer.concat([region(161, 202, 6, 10), region(347, 202, 6, 10)]);
  render(proof, cleanFace({ head: 8 }));
  const native = temples(),
    bareSkin = skinAtTemples();
  for (const tint of [4, 5, 6, 7]) {
    render(proof, cleanFace({ head: 8, tint }));
    for (const [side, strip] of temples().entries()) {
      const [above, middle, tip] = strip.map((v, i) => v - native[side][i]);
      assert.ok(
        above > 12 && middle > 0.45 * above && tip > 0.2 * above,
        'light color cut off at temple ' + side + ' tint ' + tint
      );
    }
    assert.ok(bareSkin.equals(skinAtTemples()), 'color reached temple skin');
    // A narrow transition pixel includes both hair and skin or backdrop.
    // It should not be brighter than both neighbors by more than local texture.
    for (const [left, edge, right] of [
      [115, 119, 123],
      [153, 159, 165],
      [348, 356, 360],
      [392, 396, 400]
    ]) {
      const band = x => light(x, 156, 2, 7);
      assert.ok(
        band(edge) < Math.max(band(left), band(right)) + 15,
        'bright outline at x=' + edge + ' tint ' + tint
      );
    }
  }
  // A shaved temple must be bare on both sides without replacing the eyes.
  for (const [head, cx] of [263, 258, 263, 262, 260].entries()) {
    render(proof, cleanFace({ head }));
    const eyes = region(cx - 74, 160, 148, 72);
    render(proof, cleanFace({ head, hair: 5 }));
    assert.ok(eyes.equals(region(cx - 74, 160, 148, 72)), 'shave changed eyes on head ' + head);
    for (const side of [-1, 1]) {
      for (const y of [199, 217]) {
        const red = dx =>
          region(cx + dx * side - 2, y, 4, 5).reduce((n, v, i) => n + (i % 4 === 0 ? v : 0), 0);
        assert.ok(red(110) > 0.65 * red(100), 'sideburn on shaved head ' + head + ' at ' + side + '/' + y);
      }
    }
  }
  assert.ok(first.equals(sample({})), 'restoring the default face must restore the same pixels');
  assert.ok(beard.equals(sample({ ...changes, beard: 4 })), 'hair detail must survive redrawing');
  console.log(
    '2D portraits passed for classic IDs, 48 distinct army faces, editor selections, 48 uniform fittings, bounded saves, skin tones, fixed backgrounds, collar, shaved temples, light hair edges and repeatable prints'
  );
}
checkFaces().catch(err => {
  console.error(err);
  process.exitCode = 1;
});

// The web title uses the same deployment queue and worker as the real Lua menu.
// Exercise the full title and the real exported campaign factory. Only the result
// reports at the end are fixtures so we needn't run six battles to test this UI.
{
  assert(!Object.keys(build).some(k => k.endsWith('.html')), 'no second battlefield client');
  assert.doesNotMatch(campaignScript, /createElement\(['"]iframe/);
  const fieldKey = 'bbg.road.field.v1';
  saved.delete(fieldKey);
  const scores = () => JSON.parse(saved.get('bbg.121.b.v1') || '{}').best || Array(6).fill(0);
  const orders = scores();
  // Earlier clients restored a saved mute into cfg.settings. Start this session with audio on.
  const audible = { ...cfg.settings, sound: true };
  const { click, load, ui, root, music } = campaignClient('?menus=1&sound=1');
  assert.match(music.src, /09-when-the-bells-return[.]mp3/);
  assert.equal(music.paused, false);
  music.currentTime = 10;
  const start = () => {
    click('campaign');
    return load();
  };
  const track = start();
  assert.equal(music.currentTime, 10, 'browsing chapters keeps the playlist position');
  click('rd-sample');
  assert(music.paused, 'leave room for narrator previews');
  click('rd-sample');
  assert(!music.paused);
  const exported = require('./export.cjs');
  const source = require('./live.cjs').bundle({
    ...exported.labOptions(),
    ...exported.scenarios().get('meeting'),
    seed: 7,
    scenario: 'meeting'
  });
  const make = vm.runInNewContext(require('./road/field/build.cjs')(source));
  const take = () => JSON.parse(ui.take());
  for (let chapter = 1; chapter <= 6; chapter++) {
    click('rd-choose', {}, chapter - 1);
    if (chapter === 5) click('rd-veteran');
    click('rd-field');
    assert(music.paused, 'silence before briefing');
    assert.match(root.innerHTML, /rd-fieldDeploy/);
    if (chapter === 1) {
      assert.match(root.innerHTML, /25 of 48/);
      assert.match(root.innerHTML, /dragon’s teeth/);
    }
    if (chapter === 5) assert.match(track.src, /m05-veteran\.mp3/);
    click('rd-movie');
    assert.match(root.innerHTML, /rd-skip/);
    assert(music.paused, 'no score during the introduction');
    assert.equal(ui.take(), '', 'film sends no live input');
    click('rd-skip');
    if (chapter === 1) ui.boot({ ...cfg, settings: audible });
    const q = take();
    assert.deepEqual(q, { action: 'road', road: chapter });
    assert.equal(ui.take(), '');
    const makeField = () => {
      const tick = make(JSON.stringify({ road: chapter, scenario: 'mission', beachArmor: chapter === 1 }));
      const field = data => JSON.parse(tick(JSON.stringify({ field: data, packet: 2, views: 6 })));
      const snapshot = field({ side: 0 });
      assert.equal(snapshot.side, 0);
      assert.equal(snapshot.objectives.length, chapter === 6 ? 6 : 3);
      assert.equal(snapshot.jobs.length, [10, 2, 0, 2, 1, 3][chapter - 1]);
      assert.equal(ui.receive(snapshot), 'show');
      assert.equal(root.className, 'deployment');
      assert.match(root.innerHTML, /Company B/);
      assert.doesNotMatch(root.innerHTML, /id="fm-(force|battle|seed)"/);
      click('orders');
      if (snapshot.jobs.length) assert(root.innerHTML.includes(snapshot.jobs[0].label));
      click('rosterBack');
      return { field, snapshot };
    };
    let { field, snapshot } = makeField();
    if (chapter === 1) {
      click('leave');
      assert.equal(root.className, 'road');
      assert.equal(saved.has(fieldKey), false);
      click('rd-field');
      click('rd-fieldDeploy');
      assert.deepEqual(take(), q);
      ({ field, snapshot } = makeField());
    }
    const play = () => {
      click('take');
      const cmd = take();
      assert.equal(cmd.action, 'field');
      assert.equal(cmd.side, 0);
      assert.equal(ui.receive(field(cmd)), 'deploy');
      assert(music.paused, 'no score at the roster');
      ui.hide();
      assert(root.hidden);
      assert.equal(music.paused, chapter !== 1);
      if (chapter === 1) assert.match(music.src, /01-over-the-shingle[.]mp3/);
      ui.open(audible);
      assert(music.paused);
    };
    play();
    if (chapter === 1) {
      ui.receive({
        ...snapshot,
        ended: true,
        time: 251,
        winner: 'ge',
        survivors: { alive: 24, total: 48, minimum: 25 }
      });
      assert.match(root.innerHTML, /24\/48 alive/);
      assert.match(root.innerHTML, /Too few soldiers survived/);
      click('rd-fieldRetry');
      assert.deepEqual(take(), q);
      ({ field, snapshot } = makeField());
      play();
    }
    if (chapter === 2) {
      ui.receive({ ...snapshot, time: 1, locked: true });
      click('leave');
      click('quit');
      assert.equal(root.className, 'road');
      assert.deepEqual(JSON.parse(saved.get(fieldKey)), [0]);
      click('rd-field');
      click('rd-fieldDeploy');
      assert.deepEqual(take(), q);
      ({ field, snapshot } = makeField());
      play();
    }
    if (chapter === 5) {
      ui.receive({ ...snapshot, ended: true, time: 540, winner: 'ge' });
      assert.match(root.innerHTML, /Mission failed/);
      assert.deepEqual(JSON.parse(saved.get(fieldKey)), [0, 1, 2, 3]);
      click('rd-fieldRetry');
      assert.deepEqual(take(), q);
      ({ field, snapshot } = makeField());
      play();
    }
    ui.receive({
      ...snapshot,
      ended: true,
      time: 60,
      winner: 'us',
      jobs: snapshot.jobs.map(j => ({ ...j, done: true }))
    });
    assert.equal(JSON.parse(saved.get(fieldKey)).length, chapter);
    assert.match(track.src, new RegExp('m0' + chapter + '-ending[.]mp3'));
    click('rd-skip');
    assert.match(root.innerHTML, chapter === 6 ? /Campaign complete/ : /Mission complete/);
    if (chapter < 6) {
      click('rd-fieldNext');
      assert.match(track.src, new RegExp('m0' + (chapter + 1)));
      click('rd-back');
    } else click('rd-menu');
    assert(root.innerHTML.includes('Battlefields ' + chapter + ' / 6'));
    assert.equal(ui.take(), '');
  }
  assert.deepEqual(scores(), orders, 'turn scores isolated');
  click('rd-back');
  click('quick');
  assert(music.paused, 'no campaign music in Quick Play');
  const fresh = take();
  assert.equal(fresh.action, 'new');
  assert.equal(fresh.scenario, cfg.scenario);
  assert(!('road' in fresh));
  const off = campaignClient('?menus=1&battlefields=0');
  off.click('campaign');
  off.load();
  assert.doesNotMatch(off.root.innerHTML, /rd-field"/);
  assert.match(off.root.innerHTML, /rd-brief"/);
  console.log(
    'Six native field deployments, Shingle survival report, M05 veteran track, retry, abandon, victories, stock reset and rollback passed'
  );
}
