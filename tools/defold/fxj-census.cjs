#!/usr/bin/env node
// What the hedges' sun rays, glints and pollen (the effects' layer `j`) cost the Defold tick, by climate, and whether
// Sol's retained-pollen slice (held; #905) clears its start gate. Run it on the head you mean to build on: it asks for
// what that head's game asks for (live.script's fx_view and tick request), so after #1109 (fogGpu) and S6 it measures
// the shipped packet. No GPU, no browser: the bundle in Node, as payload-budget-test.cjs does.
//
//   node fxj-census.cjs                  metropolitan seed 7, 200 ticks: noon, sunset, dawn, rain, winter, autumn
//   node fxj-census.cjs --check          also the start gate (below); exit 1 if it fails
//   node fxj-census.cjs --phone          fx.j in a phone-size view (45 m reach, 390x844) centred on each living man,
//                                        at battle 30, 60 and 90 s: what a phone has to gain
//   node fxj-census.cjs --off pollenGpu  the same with a switch of the game's view or request left off
//   node fxj-census.cjs --json out.json
//
// The start gate, from Sol's design (#905 8018730182), all on the noon default: fx.j at least 15 KB a tick; the saving
// (fx.j less the descriptor, once) at least 12 KB a tick and at least 25% of the whole steady tick; and the whole
// tick is measured here from the same ticks, so the third needs no one's projection. The two further conditions of
// his gate (generation and decode work beyond twice repeat noise or the 35 KB target; no Opus slice removing the
// same records) are the manager's to judge, and are printed as such.
//
// A key the head's fx_view or tick request has and this script does not name is sent as true (a switch); name it
// here, or --off it, when it is not one.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { bundle, roleBooks } = require('./live.cjs');
const { createBattle } = require('../../braid/world.js');

const args = process.argv.slice(2);
const flag = n => args.includes('--' + n);
const arg = n => (args.includes('--' + n) ? args[args.indexOf('--' + n) + 1] : null);
const off = new Set(args.flatMap((a, i) => (a === '--off' ? [args[i + 1]] : [])));
const TICKS = Number(arg('ticks') || 200); // as payload-budget-test.cjs: its man, its ticks, so its totals
const GATE = { noonKB: 15, savingKB: 12, shareOfTick: 0.25 };

const live = fs.readFileSync(path.join(__dirname, 'live.script'), 'utf8');
const keysOf = text => [...text.matchAll(/(\w+) = /g)].map(m => m[1]);
const viewKeys = keysOf(live.match(/local function fx_view\(\)[\s\S]*?return \{([\s\S]*?)\}\nend/)[1]);
const sent = [...live.matchAll(/submit\(self, \{([^}]*)\}/g)].flatMap(m => keysOf(m[1]));
// The game's effects view for a 1440 x 900 window in the player view at 75 m (as payload-budget-test.cjs), by name.
const VIEW = {
  cx: 250,
  cz: 250,
  s: 10.9,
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
  dustGpu: true
};
for (const k of viewKeys) if (!(k in VIEW)) VIEW[k] = true;
for (const k of off) delete VIEW[k];
// The tick request's own switches (fogReuse, packet 2, fogEach, and the head's: fogGpu, ...).
const REQUEST = { views: 6, fogReuse: true, fog: 110, fogEach: true, packet: 2 };
for (const k of sent)
  if (!['pl', 'view', 'sound', 'fog', 'fogEach', 'peek'].includes(k) && !(k in REQUEST)) REQUEST[k] = true;
for (const k of off) delete REQUEST[k];

const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlases[book].factions[side].clips))
      sheets.push({ book, file: c.file, clip: c });
}
const base = {
  ...require('./export.cjs').labOptions(),
  scenario: 'metropolitan',
  seed: 7,
  squads: 3,
  enemySquads: 3,
  perSquad: 8,
  destruction: true,
  trueFlight: true
};
const make = (scenery, scenario) =>
  vm.runInThisContext(
    bundle(
      { ...base, ...(scenario ? { scenario } : {}), ...(scenery ? { scenery } : {}) },
      { sheets, atlases }
    )
  )('{}');
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const kb = n => n / 1024;
const vertices = j =>
  j.reduce(
    (n, rec) =>
      n + (rec[0] === 4 ? (rec.length - 1) / 6 : rec[0] === 3 ? (rec.length - 2) / 8 : (rec.length - 1) / 8),
    0
  );

const ARMS = [
  ['noon, clear (default)', null],
  ['sunset, clear', { light: 'sunset', weather: 'clear' }],
  ['dawn, clear', { light: 'dawn', weather: 'clear' }],
  ['rain', { weather: 'rain' }],
  ['winter', { season: 'winter' }],
  ['autumn, noon', { season: 'autumn' }]
];
const results = [];

// A phone-size view (390x844, 45 m reach) centred on (cx, cz). NOT keepSame: a peek is not the next tick, and with
// keepSame the bundle sends a layer equal to the one it last made as a marker (fx.sm.j = 1, fx.j undefined), which
// this script would read as an empty layer: two men seeing the same hedges would count the second as seeing none.
// (Sol's review of #1113: the first version of --phone kept it and undercounted.)
function phoneView(cx, cz) {
  const v = { ...VIEW, cx, cz, ax: 195, ay: 600, x0: 0, y0: 0, x1: 390, y1: 844, reach: 45 };
  delete v.keepSame;
  return v;
}
// What fx.j is in a phone-size view centred on each living man at those battle ticks: [{battleSeconds, men: [{x, z,
// kb, vertices}]}]. The battle is stepped with the game's own view and peeked (nothing stepped) at each man.
function phoneCensus(scenery, ticks = [300, 600, 900]) {
  const tick = make(scenery);
  const out = [];
  const last = Math.max(...ticks);
  for (let i = 0; i <= last; i++) {
    const f = JSON.parse(
      tick(
        JSON.stringify({
          pl: { now: i * 100, ...(i === 0 ? { next: true, id: 'us-s0-m1' } : {}) },
          ...REQUEST,
          views: 0,
          view: VIEW
        })
      )
    );
    if (!ticks.includes(i)) continue;
    const men = [];
    for (const m of f.men) {
      if (!m) continue;
      const g = JSON.parse(
        tick(
          JSON.stringify({
            pl: { now: i * 100 },
            peek: true,
            ...REQUEST,
            views: 0,
            view: phoneView(m[0], m[1])
          })
        )
      );
      const j = (g.fx && g.fx.j) || [];
      men.push({ x: m[0], z: m[1], kb: kb(JSON.stringify(j).length), vertices: vertices(j) });
    }
    out.push({ battleSeconds: i / 10, men });
  }
  return out;
}

if (require.main !== module) {
  module.exports = { VIEW, REQUEST, make, phoneView, phoneCensus, vertices, kb };
} else if (flag('phone')) {
  for (const [label, scenery] of ARMS.slice(0, 2)) {
    const out = phoneCensus(scenery).map(({ battleSeconds, men }) => {
      const res = men.map(m => m.kb).sort((x, y) => y - x);
      return {
        battleSeconds,
        men: res.length,
        maxKB: res[0] || 0,
        menWithAny: res.filter(x => x > 0.1).length
      };
    });
    results.push({ label, phone: out });
    console.log(
      `${label.padEnd(24)} phone-size view fx.j: ` +
        out
          .map(
            o =>
              `battle ${o.battleSeconds}s ${o.men} men, largest ${o.maxKB.toFixed(1)} KB, ${o.menWithAny} with over 0.1 KB`
          )
          .join(' | ')
    );
  }
} else {
  console.log(
    `fxj-census: metropolitan seed 7, ${TICKS} ticks (the payload budget's man), effects view 1440x900 / 75 m; switches: ${Object.keys(
      VIEW
    )
      .filter(k => VIEW[k] === true)
      .join(', ')}; request: ${Object.keys(REQUEST).join(', ')}`
  );
  console.log('| climate | fx.j KB / tick | vertices / tick | whole tick KB | fx.j share of the tick |');
  console.log('| --- | ---: | ---: | ---: | ---: |');
  for (const [label, scenery] of ARMS) {
    const tick = make(scenery);
    const j = [],
      v = [],
      total = [];
    for (let i = 0; i <= TICKS; i++) {
      const text = tick(
        JSON.stringify({
          pl: {
            now: i * 100,
            ...(i === 0 ? { next: true, id: 'us-s0-m1' } : {}),
            mz: i > 5 && i % 40 < 25 ? 1 : 0,
            turn: i % 17 === 0 ? 0.3 : 0,
            firing: i % 30 < 4
          },
          ...REQUEST,
          view: VIEW
        })
      );
      if (i === 0) continue; // the first answer carries the map's setup
      const f = JSON.parse(text);
      const layer = (f.fx && f.fx.j) || [];
      j.push(kb(JSON.stringify(layer).length));
      v.push(vertices(layer));
      total.push(kb(text.length));
    }
    const r = { label, jKB: mean(j), vertices: mean(v), totalKB: mean(total) };
    results.push(r);
    console.log(
      `| ${label} | ${r.jKB.toFixed(2)} | ${r.vertices.toFixed(0)} | ${r.totalKB.toFixed(1)} | ${((100 * r.jKB) / r.totalKB).toFixed(1)}% |`
    );
  }
  const tall = createBattle(base).terrain.features.filter(f => f.type === 'hedge' && f.h >= 4);
  const r2 = v => Math.round(v * 100) / 100;
  const descriptor = JSON.stringify(tall.map((f, i) => [i, r2(f.x), r2(f.z)])).length / 1024;
  console.log(
    `tall hedges on the map: ${tall.length}; a descriptor [index, x, z] at a centimetre: ${(descriptor * 1024).toFixed(0)} bytes, once`
  );
  if (flag('check')) {
    const noon = results[0];
    const saving = noon.jKB - descriptor / TICKS; // the descriptor once, spread over this run's ticks
    const checks = [
      [`noon fx.j at least ${GATE.noonKB} KB a tick`, noon.jKB >= GATE.noonKB, `${noon.jKB.toFixed(2)} KB`],
      [`saving at least ${GATE.savingKB} KB a tick`, saving >= GATE.savingKB, `${saving.toFixed(2)} KB`],
      [
        `saving at least ${GATE.shareOfTick * 100}% of the whole tick`,
        saving >= GATE.shareOfTick * noon.totalKB,
        `${((100 * saving) / noon.totalKB).toFixed(1)}% of ${noon.totalKB.toFixed(1)} KB`
      ]
    ];
    for (const [what, ok, got] of checks) console.log(`${ok ? 'PASS' : 'FAIL'}: ${what} (${got})`);
    console.log(
      'For the manager, not measured here: generation and decode work beyond twice repeat noise (tick-bench, phone-perf) or the 35 KB target; no Opus slice already removing these records.'
    );
    if (!checks.every(c => c[1])) process.exitCode = 1;
  }
}
if (arg('json'))
  fs.writeFileSync(
    arg('json'),
    JSON.stringify({ head: process.env.HEAD || null, gate: GATE, results }, null, 2) + '\n'
  );
