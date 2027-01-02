// Run the exported simulation factory with no painter and no terrain textures.
// Ring generation must not try to paint paving into the effects recorder.
const assert = require('node:assert/strict');
const vm = require('node:vm');
// Record requests with no DOM or painter. Every sheet must be requested once,
// even if both the host and the first tile ask for it.
function sheetRequests(scenery, flags = '') {
  const sheets = [];
  const host = {
    location: { search: '?terrainArt=normandy&' + flags },
    URLSearchParams,
    Image: class {
      set src(url) {
        sheets.push(url);
      }
    }
  };
  const source = require('node:fs').readFileSync(require.resolve('../../braid/climate.js'), 'utf8');
  vm.runInNewContext(source, host);
  sheets.length = 0;
  host.BraidClimate.prepareDistrict(scenery);
  host.BraidClimate.prepareDistrict(scenery);
  return sheets.map(url => url.match(/normandy-(.+)\.webp/)[1]);
}
assert.deepEqual(sheetRequests(null), []);
assert.deepEqual(sheetRequests({}), ['town']);
assert.deepEqual(sheetRequests({ port: true }), ['town', 'gardens', 'signs', 'port']);
assert.deepEqual(sheetRequests({ urban: true }), ['town', 'blocks', 'gardens', 'signs', 'port', 'cars']);
assert.deepEqual(sheetRequests({ city: true }), [
  'town',
  'blocks',
  'gardens',
  'signs',
  'tide',
  'spans',
  'freight'
]);
assert.deepEqual(sheetRequests({ urban: true, city: true, port: true }, 'textures=0'), [
  'town',
  'blocks',
  'port'
]);

const opts = {
  scenario: 'meeting',
  seed: 7,
  squads: 2,
  enemySquads: 2,
  perSquad: 8,
  destruction: true,
  trueFlight: true
};
const setup = (make, scenario, weather, seed = 7, extra = {}) => {
  const tick = make(JSON.stringify({ ...opts, scenario, seed, scenery: { weather, ...extra } }));
  return JSON.parse(tick('{"peek":true}')).setup;
};
module.exports = function smoke(source) {
  const make = vm.runInNewContext(source);
  const { water } = setup(make, 'urban-village', 'rain');
  assert(water.rain && water.rings.length > 0);
  for (const [x, z, r, a, phase, rate] of water.rings) {
    assert([x, z, a].every(Number.isFinite));
    assert(phase >= 0 && phase <= 1);
    assert.equal(r, 0.34);
    assert.equal(rate, 2);
  }
};
if (require.main === module) {
  const { bundle } = require('./live.cjs');
  const sizes = { 'normandy-setts': [512, 512] };
  const candidate = vm.runInNewContext(bundle(opts, {}, sizes));
  const control =
    process.argv[2] && vm.runInNewContext(require('node:fs').readFileSync(process.argv[2], 'utf8'));
  let count = 0,
    rings = 0;
  for (const scenario of ['station', 'port', 'urban-village', 'metropolitan', 'urban-town', 'meeting']) {
    const urban = scenario.startsWith('urban-') || scenario === 'metropolitan';
    for (const [weather, seed] of [
      ['rain', 7],
      ['storm', 43],
      ['clear', 7]
    ]) {
      const current = setup(candidate, scenario, weather, seed);
      const list = current.water?.rings || [];
      if (scenario === 'meeting' || weather === 'clear') assert.equal(list.length, 0);
      else assert(list.length > 0);
      if (control) {
        // Control cannot start wet urban maps with sidewalk art enabled.
        // Compare both at cityArt=0, then require unchanged water with art on.
        const extra = urban && weather !== 'clear' ? { cityArt: '0' } : {};
        const old = setup(control, scenario, weather, seed, extra);
        assert.deepEqual(current.water, old.water);
        assert.deepEqual(extra.cityArt ? setup(candidate, scenario, weather, seed, extra) : current, old);
      }
      count++;
      rings += list.length;
    }
  }
  console.log(count, 'weather setups,', rings, 'rings', control ? 'matched control' : 'checked');
}
