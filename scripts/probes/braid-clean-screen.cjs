// node scripts/probes/braid-clean-screen.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = file => fs.readFileSync(require.resolve('../../braid/' + file), 'utf8');
const html = read('lab.html');
const js = read('mobile.js');
for (const [width, height] of [
  [390, 844],
  [844, 390]
]) {
  const nodes = {};
  const attached = new Set();
  function node() {
    const classes = new Set(['mobile']);
    const events = {};
    return {
      style: {},
      classList: {
        contains: key => classes.has(key),
        toggle: (key, on) => (on ? classes.add(key) : classes.delete(key)),
        add: key => classes.add(key),
        remove: key => classes.delete(key)
      },
      addEventListener: (key, fn) => (events[key] = fn),
      fire: (key, ev) => events[key](ev),
      emit: (key, pointerId) =>
        events[key]({
          pointerId,
          clientX: 120,
          clientY: 66,
          preventDefault() {},
          stopPropagation() {}
        }),
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 132 }),
      setAttribute(key, value) {
        this[key] = value;
      },
      appendChild(child) {
        attached.add(child);
        if (child.id) nodes[child.id] = child;
      },
      remove() {
        attached.delete(this);
      }
    };
  }
  for (const [, id] of html.matchAll(/ id="([^"]+)"/g)) nodes[id] = node();
  assert.ok(nodes.cleanScreen, 'Missing clean screen toggle');
  const root = Object.assign(node(), { clientWidth: width, clientHeight: height });
  const document = Object.assign(node(), {
    documentElement: root,
    body: node(),
    createElement: node,
    getElementById: id => nodes[id]
  });
  const window = node();
  // The map pad controls run on the phone map while a pad is connected (padHidesTouch): enough lab for them.
  let possessed = 0;
  window.braidLab = {
    controls: {
      view: () => ({ w: 100, h: 100 }),
      pan() {},
      zoom() {},
      // Returning nobody keeps the fixture on the map; the call itself is what is checked.
      possess: () => (possessed++, null)
    }
  };
  const pad = { id: 'Xbox', mapping: 'standard', buttons: [], axes: [] };
  const navigator = { getGamepads: () => [pad] };
  let frame;
  const crossCount = () => [...attached].filter(child => child['aria-hidden'] === 'true').length;
  const noop = () => {};
  vm.runInNewContext(js, {
    navigator,
    performance,
    window,
    document,
    location: { search: '' },
    screen: { width, height },
    setTimeout: noop,
    clearTimeout: noop,
    requestAnimationFrame: fn => {
      frame = fn;
    }
  });
  const api = window.braidMobile;
  frame(performance.now());
  assert.equal(crossCount(), 1, 'Pad shows the camera crosshair');
  for (const edge of ['top', 'left', 'right', 'bottom']) {
    api.setDrawer(edge);
    assert.equal(api.open(), edge);
    nodes.touchStick.emit('pointerdown', 1);
    nodes.touchRun.emit('pointerdown', 2);
    assert.ok(api.touch().run && api.touch().mx > 0);
    nodes.cleanScreen.emit('click');
    assert.ok(root.classList.contains('clean-screen'));
    frame(performance.now());
    frame(performance.now());
    assert.equal(crossCount(), 0, 'Controller polling must not restore a hidden crosshair');
    assert.equal(api.open(), null);
    api.setDrawer(edge);
    assert.equal(api.open(), null);
    nodes.cleanScreen.emit('click');
    frame(performance.now());
    assert.equal(crossCount(), 1, 'Show UI restores one camera crosshair');
    nodes.touchStick.emit('pointermove', 1);
    nodes.touchRun.emit('pointerup', 2);
    assert.equal(api.touch().run, false);
    assert.equal(api.touch().mx, 0);
    assert.ok(!root.classList.contains('clean-screen'));
  }
  // playerHud (lab.js marks html.hud-on): the eye button hides the slide-outs only; play goes on.
  root.classList.add('hud-on');
  api.setDrawer('right');
  nodes.touchStick.emit('pointerdown', 3);
  nodes.touchRun.emit('pointerdown', 4);
  nodes.cleanScreen.emit('click');
  assert.ok(root.classList.contains('clean-screen'));
  assert.equal(api.open(), null, 'playerHud: the eye button still closes the drawer');
  assert.ok(api.touch().run && api.touch().mx > 0, 'playerHud: hiding the panels keeps his stick and Run');
  nodes.cleanScreen.emit('click');
  assert.ok(!root.classList.contains('clean-screen'));
  nodes.touchStick.emit('pointerup', 3);
  nodes.touchRun.emit('pointerup', 4);
  assert.equal(api.touch().run, false);
  assert.equal(api.touch().mx, 0);
  root.classList.toggle('hud-on', false);
  assert.ok(
    !/clean-screen\s*:is\([^)]*#touchStick/.test(html.replace(/\s+/g, ' ')),
    'playerHud: the eye button must not hide the touch stick unconditionally'
  );
  // padHidesTouch: a connected controller takes the on-screen touch controls away; they return without it.
  frame(performance.now());
  for (const id of ['touchPlay', 'touchExit', 'touchStick', 'touchRun'])
    assert.equal(nodes[id].style.display, 'none', 'padHidesTouch: ' + id + ' hidden with a pad');
  pad.connected = false;
  frame(performance.now());
  assert.equal(nodes.touchPlay.style.display, 'flex', 'padHidesTouch: Play returns without a pad');
  pad.connected = true;
  // padHidesTouch: from the phone map with a pad already connected (no touch Play), Menu takes a soldier.
  const before = possessed;
  pad.buttons[9] = { pressed: true, value: 1 };
  frame(performance.now());
  pad.buttons[9] = { pressed: false, value: 0 };
  frame(performance.now());
  assert.equal(possessed - before, 1, 'padHidesTouch: Menu on the phone map asks to play a soldier');
  // padHidesTouch: a pad lost with the panels hidden brings the panels (and touch Play) back.
  nodes.cleanScreen.emit('click');
  assert.ok(root.classList.contains('clean-screen'));
  pad.connected = false;
  window.fire('gamepaddisconnected', { gamepad: pad });
  frame(performance.now());
  assert.ok(!root.classList.contains('clean-screen'), 'padHidesTouch: disconnect restores the panels');
  assert.equal(nodes.touchPlay.style.display, 'flex', 'padHidesTouch: touch Play after a disconnect');
  pad.connected = true;
  frame(performance.now());
  console.log(width + 'x' + height, 'four drawers, Xbox crosshair and stale touch events passed');
}
