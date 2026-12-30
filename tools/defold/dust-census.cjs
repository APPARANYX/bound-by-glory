#!/usr/bin/env node
// What climate.js air's desert dust costs the Defold tick, and whether the GPU dust slice (?dustGpu=0 rollback;
// Sol's criteria on #905 8040186737) clears its start gate. The bundle in Node, as payload-budget-test.cjs does,
// asking for what this head's game asks for (live.script's fx_view and tick request); no GPU, no browser.
//
//   node dust-census.cjs           desert seed 7: 200 ticks played (walking, turning, firing; 1440 x 900 at 75 m),
//                                  the same in a phone-size view (390 x 844, 45 m reach, climate.js's phone detail),
//                                  the map view at zoom 1, 2 and 4 (1440 x 900), and metropolitan and meeting played
//   node dust-census.cjs --check   also the start gate (below); exit 1 if it fails
//
// Each tick is made by three battles stepped alike: ?dustGpu=0's (the dust in 'x', as before), the same with the
// dust taken out of climate.js air in its copy of the bundle (its condition `map.scenery.region === 'desert'`
// false), and the game's own request (?dustGpu: fx/dust.vp draws the dust, its cells sent as fx.dd). The dust's
// bytes are what 'x' and the tick lose without it; the saving is what the tick loses with the GPU dust. The start
// gate, on the played desert: dust in 'x' at least 100 KB a tick and at
// least 25% of the tick; the removal (the dust, less the cells the GPU path sends instead) at least 80%
// of the dust's bytes and at least 75 KB a tick. Sol's other conditions (work beyond twice repeat noise on the M1 or
// phone; metropolitan and meeting unchanged) are measured elsewhere and printed as such.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { bundle, roleBooks } = require('./live.cjs');

const CHECK = process.argv.includes('--check');
const TICKS = Number(process.env.TICKS || 200);
const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlases[book].factions[side].clips))
      sheets.push({ book, file: c.file, clip: c });
}
// live.script's fx_view, as payload-budget-test.cjs gives it (a 1440 x 900 window in the player view, 75 m ahead).
const VIEW = {
  cx: 250,
  cz: 250,
  s: 6,
  rot: 0,
  ax: 512,
  ay: 307,
  x0: -307,
  y0: 0,
  x1: 1331,
  y1: 1024,
  reach: 110,
  pack: true,
  keepTraces: 2,
  keepCrowns: true,
  keepWoods: 2,
  keepSame: true,
  turnBeam: true,
  grenadeArt: true,
  crewArt: undefined, // Omit both opt-in fields from JSON, like the default Lua view.
  crewDemo: undefined,
  gore: true,
  airGpu: true,
  dustGpu: true // the game's own (live.script fx_view); the ?dustGpu=0 battles here leave it out
};
// The map view of a 1440 x 900 window (live.script fx_view): 1638.4 x 1024 view units, the anchor in its middle,
// U = 1024 / 500 view units a metre (the map's size) times the zoom.
function mapView(zoom) {
  const px = (1024 / 500) * zoom;
  const far = Math.hypot(1638.4 / 2, 512);
  return { ...VIEW, cx: 250, cz: 250, s: px, ax: 819.2, ay: 512, x0: 0, x1: 1638.4, reach: far / px };
}
// A phone-size view (fxj-census.cjs phoneView: 390 x 844, 45 m reach; the farthest corner 631 view units out).
const PHONE = {
  ...VIEW,
  s: Math.hypot(195, 600) / 45,
  ax: 195,
  ay: 600,
  x0: 0,
  y0: 0,
  x1: 390,
  y1: 844,
  reach: 45
};
const DUST = "map.scenery.region === 'desert' && !reduced";

function battles(scenario, phone) {
  const opts = {
    ...(phone ? { scenery: { detail: 'mobile' } } : {}),
    ...require('./export.cjs').labOptions(),
    scenario,
    seed: 7,
    squads: 3,
    enemySquads: 3,
    perSquad: 8,
    destruction: true,
    trueFlight: true
  };
  const code = bundle(opts, { sheets, atlases });
  const without = code.split(DUST).join('false && ' + DUST);
  assert.equal(code.split(DUST).length, 2, 'climate.js air: the dust condition, once');
  return [code, without, code].map(c => vm.runInThisContext(c)('{}'));
}
const len = v => (v === undefined ? 0 : JSON.stringify(v).length);

// played: a man walking, turning and firing (the payload budget's); else the map view at view.
function census(scenario, view, played, phone) {
  const [old, without, gpu] = battles(scenario, phone);
  const sum = { total: 0, x: 0, dustTotal: 0, dustX: 0, gpu: 0, dd: 0, n: 0 };
  for (let i = 0; i < TICKS; i++) {
    const pl = played
      ? {
          now: i * 100,
          ...(i === 0 ? { next: true, id: 'us-s0-m1' } : {}),
          mz: i > 5 && i % 40 < 25 ? 1 : 0,
          turn: i % 17 === 0 ? 0.3 : 0,
          firing: i % 30 < 4
        }
      : { now: i * 100 };
    const ask = v =>
      JSON.stringify({
        pl,
        views: 6,
        fogReuse: true,
        fog: played ? 110 : 0,
        fogEach: true,
        fogGpu: true,
        packet: 2,
        view: v
      });
    const q = ask({ ...view, dustGpu: undefined });
    const a = old(q),
      b = without(q),
      c = gpu(ask(view));
    if (i === 0) continue; // the map's setup
    const fa = JSON.parse(a).fx || {},
      fb = JSON.parse(b).fx || {};
    sum.n++;
    sum.total += a.length;
    sum.x += len(fa.x);
    sum.dustTotal += a.length - b.length;
    sum.dustX += len(fa.x) - len(fb.x);
    sum.gpu += c.length;
    sum.dd += len((JSON.parse(c).fx || {}).dd);
  }
  const kb = v => v / sum.n / 1024;
  return {
    total: kb(sum.total),
    x: kb(sum.x),
    dust: kb(sum.dustTotal),
    dustX: kb(sum.dustX),
    gpu: kb(sum.gpu),
    dd: kb(sum.dd)
  };
}

const rows = [
  ['desert, played', census('desert', VIEW, true)],
  ['desert, played, phone-size', census('desert', PHONE, true, true)],
  ...[1, 2, 4].map(z => [`desert, map view zoom ${z}`, census('desert', mapView(z), false)]),
  ['metropolitan, played', census('metropolitan', VIEW, true)],
  ['meeting, played', census('meeting', VIEW, true)]
];
console.log(
  '| view | tick KB, dustGpu=0 | fx.x KB | dust KB | dust share | tick KB, GPU dust | fx.dd KB | saved |'
);
console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
const pct = (a, b) => ((100 * a) / b).toFixed(1) + '%';
for (const [name, r] of rows)
  console.log(
    `| ${name} | ${r.total.toFixed(1)} | ${r.x.toFixed(1)} | ${r.dustX.toFixed(1)} | ${pct(r.dust, r.total)} | ` +
      `${r.gpu.toFixed(1)} | ${r.dd.toFixed(3)} | ${(r.total - r.gpu).toFixed(1)} (${pct(r.total - r.gpu, r.total)}) |`
  );
const played = rows[0][1],
  removal = played.total - played.gpu;
const gate = [
  [`dust in 'x' >= 100 KB a tick`, played.dustX >= 100, played.dustX.toFixed(1)],
  [`dust >= 25% of the tick`, played.dust / played.total >= 0.25, pct(played.dust, played.total)],
  [`removal >= 80% of the dust`, removal / played.dust >= 0.8, pct(removal, played.dust)],
  [`removal >= 75 KB a tick`, removal >= 75, removal.toFixed(1)]
];
console.log('\nstart gate (desert, played):');
for (const [what, ok, value] of gate) console.log(`- ${ok ? 'PASS' : 'FAIL'} ${what}: ${value}`);
console.log('- (not measured here) work beyond twice repeat noise on the M1 or phone');
for (const [name, r] of rows.slice(5)) {
  assert.ok(r.dust === 0, `${name}: no dust (${r.dust} KB)`);
  assert.ok(r.gpu === r.total, `${name}: the GPU dust changes nothing (${r.gpu} against ${r.total} KB)`);
}
if (CHECK && gate.some(g => !g[1])) process.exit(1);
