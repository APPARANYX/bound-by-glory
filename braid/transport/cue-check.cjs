// Exercise the actual preview handlers with a controlled animation clock and a stub DOM.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const read = file => fs.readFileSync(__dirname + '/' + file, 'utf8');
const ui = {},
  el = id =>
    (ui[id] ??= {
      getContext() {
        return {};
      }
    });
const context = vm.createContext({
  document: { getElementById: el, querySelector: el, addEventListener() {} },
  window: { addEventListener() {} },
  innerWidth: 390,
  innerHeight: 760,
  devicePixelRatio: 1,
  requestAnimationFrame() {},
  createSight: require('../world.js').createSight
});
const script = read('shell.html')
  .split('<script>')[1]
  .split('Promise.all(Object.entries(assets)')[0]
  .replace('CODE_HERE', () => read('transport.js') + '\n' + read('scene.js') + '\nscene=()=>{};')
  .replace('ASSETS_HERE', '{}')
  .replace('CLIPS_HERE', "{roles:Array(8).fill('rifleman')}");
vm.runInContext(script + ';this.state=()=>s;this.tick=frame', context);
assert(context.state().air, 'Open directly on Airborne');
let ms = 0;
const step = () => context.tick((ms += 25));
function green() {
  el('sky').onclick();
  el('go').onclick();
  assert(!context.state().jumpQueued);
  for (let i = 0; i < 210 && context.state().greenSince === null; i++) step();
  assert.equal(context.state().greenSince, ms);
}
for (const speed of [1, 4]) {
  green();
  const s = context.state();
  let last = context.flightView(s);
  el('go').onclick();
  for (let i = 1; i < 40; i++) {
    step();
    if (i === 25) context.onkeydown({ code: 'Space', preventDefault() {} });
    const view = context.flightView(s);
    assert.equal(view.age, 0);
    assert(Math.abs(view.travel - last.travel - 0.05 * speed) < 1e-7);
    last = view;
    assert.equal(s.t, 4.8);
    assert(!s.release);
  }
  step();
  assert(s.release && s.t > 4.8);
  assert(Math.abs(context.flightView(s).travel - last.travel) < 1e-7);
  assert(context.flightView(s).age > 0);
  assert.equal(ms - s.greenSince, 1000);
  green();
  for (let i = 0; i < 45; i++) step();
  assert(!context.state().release);
  assert(context.flightView(context.state()).travel > 2 * speed);
  context.onkeydown({ code: 'Space', preventDefault() {} });
  step();
  assert(context.state().release);
  const flight = context.state();
  for (let i = 0; i < 120 && flight.t < 7.5 && flight.focus >= 0; i++) step();
  const jumper = flight.crew[flight.focus];
  assert(jumper);
  context.onkeydown({ code: 'ArrowRight' });
  for (let i = 0; i < 5; i++) step();
  context.onkeyup({ code: 'ArrowRight' });
  assert(jumper.x > 0, 'steering after deployment');
  for (let i = 0; i < 1500 && flight.t < 43 && flight.focus >= 0; i++) step();
  assert(flight.focus >= 0 && flight.t >= 43, 'playable through touchdown');
  // Ground movement has a different speed from steering. A transient event can hide the hint.
  const landed = flight.crew[flight.focus];
  const before = landed.y;
  context.onkeydown({ code: 'ArrowUp' });
  step();
  context.onkeyup({ code: 'ArrowUp' });
  assert(Math.abs(before - landed.y - 3.9 * 0.025) < 1e-8, 'walking after touchdown');
  green();
  el('go').onclick();
  el('again').onclick();
  assert(!context.state().jumpQueued && context.state().greenSince === null);
  if (speed === 1) el('fast').onclick();
}
el('sea').onclick();
for (let i = 0; i < 65; i++) step();
el('go').onclick();
assert(context.state().release);
console.log('Jump timing, steering, touchdown, replay and beach release passed at 1x and 4x.');
