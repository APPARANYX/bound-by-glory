// node scripts/probes/braid-clean-screen.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = (file) => fs.readFileSync(require.resolve('../../braid/' + file), 'utf8');
const html = read('lab.html');
const js = read('mobile.js');
for (const [width, height] of [[390, 844], [844, 390]]) {
  const nodes = {};
  function node() {
    const classes = new Set(['mobile']);
    const events = {};
    return {
      style: {},
      classList: {
        contains: (key) => classes.has(key),
        toggle: (key, on) => (on ? classes.add(key) : classes.delete(key)),
        add: (key) => classes.add(key)
      },
      addEventListener: (key, fn) => (events[key] = fn),
      emit: (key, pointerId) => events[key]({
        pointerId, clientX: 120, clientY: 66, preventDefault() {}, stopPropagation() {}
      }),
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 132 }),
      setAttribute(key, value) { this[key] = value; },
      appendChild(child) { nodes[child.id] = child; }
    };
  }
  for (const [, id] of html.matchAll(/ id="([^"]+)"/g)) nodes[id] = node();
  assert.ok(nodes.cleanScreen, 'Missing clean screen toggle');
  const root = Object.assign(node(), { clientWidth: width, clientHeight: height });
  const document = Object.assign(node(), {
    documentElement: root, body: node(), createElement: node, getElementById: (id) => nodes[id]
  });
  const window = node();
  const noop = () => {};
  vm.runInNewContext(js, {
    performance, window, document, location: { search: '' }, screen: { width, height },
    setTimeout: noop, clearTimeout: noop, requestAnimationFrame: noop
  });
  const api = window.braidMobile;
  for (const edge of ['top', 'left', 'right', 'bottom']) {
    api.setDrawer(edge);
    assert.equal(api.open(), edge);
    nodes.touchStick.emit('pointerdown', 1);
    nodes.touchRun.emit('pointerdown', 2);
    assert.ok(api.touch().run && api.touch().mx > 0);
    nodes.cleanScreen.emit('click');
    assert.ok(root.classList.contains('clean-screen'));
    assert.equal(api.open(), null);
    api.setDrawer(edge);
    assert.equal(api.open(), null);
    nodes.cleanScreen.emit('click');
    nodes.touchStick.emit('pointermove', 1);
    nodes.touchRun.emit('pointerup', 2);
    assert.equal(api.touch().run, false);
    assert.equal(api.touch().mx, 0);
    assert.ok(!root.classList.contains('clean-screen'));
  }
  console.log(width + 'x' + height, 'four drawers and stale touch events passed');
}
