// Compare both formatter entry points without loading a page. Optionally run
// the same fixtures against a control checkout from before the extraction.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { createBattle } = require('./world.js');
const view = require('./worker-view.js');
const browser = vm.runInNewContext(
  fs.readFileSync(require.resolve('./worker-view.js'), 'utf8') + '\nBraidWorkerView'
);
const old = process.env.VIEW_CONTROL && fs.readFileSync(process.env.VIEW_CONTROL, 'utf8');
function sample(api, battle, side) {
  const fields = {},
    active = {};
  const el = id =>
    (fields[id] ??= {
      classList: {
        toggle(name, on) {
          active[id] = on;
        },
        contains: name => name === 'active'
      }
    });
  const row = (label, value) => [label, value].join(' ');
  const seen = [0, 0];
  if (api) api.renderBrief(battle, side, seen, el, row);
  else {
    const ctx = { el, row };
    vm.runInNewContext(
      old.slice(old.indexOf('var briefSide ='), old.indexOf('function objectiveText(')),
      ctx
    );
    ctx.briefSide = side;
    ctx.briefSeen = seen;
    ctx.renderBrief(battle);
  }
  assert.equal(active.briefUs, side === 0);
  assert.equal(active.briefGe, side === 1);
  assert(fields.brief.innerHTML);
  return JSON.stringify({ fields, active, seen });
}
let count = 0;
for (const scenario of ['meeting', 'trench', 'ardennes']) {
  const battle = createBattle({ scenario, seed: 7 });
  for (const side of [0, 1]) {
    for (const value of [battle, { rt: battle.rt }]) {
      const reference = sample(view, value, side);
      assert.equal(sample(browser, value, side), reference);
      if (old) assert.equal(sample(null, value, side), reference);
      count++;
    }
  }
}
console.log(count, 'brief displays matched', old ? 'including control' : 'across module hosts');
