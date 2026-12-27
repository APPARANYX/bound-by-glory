// Node-only smoke of the actual HTML export, using canvas and a minimal input host.
// Kit exercises native selects, touch, keyboard focus and the engine in the browser.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { createCanvas } = require('@napi-rs/canvas');
const fragment = require('./field-page.cjs')();
const html = fs
  .readFileSync(__dirname + '/web-page.html', 'utf8')
  .replace('<!-- BRAID_MENU -->', () => fragment);
assert.ok(html.indexOf('window.braidMenu') < html.indexOf('dmloader.js'));
assert.ok(!fragment.includes('{{'), 'Defold template syntax leaked into menu');
assert.ok(fragment.includes('data:image/webp;base64,UklGR'));
const logo = fs.readFileSync(__dirname + '/field-logo.png', 'base64');
assert.equal(fragment.split('data:image/png;base64,' + logo).length - 1, 1, 'embed the supplied logo once');
const script = fragment.split('<script>')[1].split('</script>')[0];
const saved = new Map();
function client(search = '', denied = false) {
  const listeners = {},
    values = {},
    map = createCanvas(1024, 1024);
  const root = {
    querySelector(k) {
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
  vm.runInNewContext(script, { window, document, location: { search }, URLSearchParams, localStorage });
  return {
    ui: window.braidMenu,
    root,
    click(action, input = {}) {
      Object.assign(values, input);
      listeners.click({ target: { closest: () => ({ dataset: { action } }) } });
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
const first = client();
assert.match(first.root.innerHTML, /class="wordmark" aria-label="Bound by Glory" role="img"/);
assert.doesNotMatch(first.root.innerHTML, />BOUND<|>GLORY</);
assert.equal((first.root.innerHTML.match(/Coming soon/g) || []).length, 2);
const prefs = { call: '<West>', unit: 'Fox', crest: 1, side: 1, slot: 0, role: 4 };
first.click('profile');
first.click('save', prefs);
const blocked = client('', true);
blocked.click('profile');
blocked.click('save', prefs);
assert.match(blocked.root.innerHTML, /session only/);
const { ui, root, click } = client();
assert.match(root.innerHTML, /&lt;West&gt;/);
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
console.log(
  'Field page passed: export, bypass, profile, settings, deploy, duplicate input, pause and casualty'
);
