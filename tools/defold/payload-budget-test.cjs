// Per-map payload budget for the Defold tick (npm run test:perf-guards). Each tick the battle bundle sends the
// game one text (JSON): the men, the seven render moments (draw lists, fog shade, camera, warps) and the
// effects layers. On the heaviest map that text is about 400 KB a tick, nearly all of it fog shade and the
// climate's air layer (#1097, Phase 1). This keeps each map's text, part by part, inside a budget, so a change
// that grows it fails and one that shrinks it must say so.
//
// What a tick carries is deterministic, so a budget is exact and its margin small (MARGIN, 2%). Maps: the
// heaviest (metropolitan), the light one (meeting) and a window with fire and a blast (trench from tick 250,
// where metropolitan seed 7 has none for its first 150 battle seconds). The game's own request: a played man
// walking, turning and firing, fogEach, fogGpu (#1109: the shade worked out on the GPU), airGpu (#1104), seven moments, the effects
// view of a 1440 x 900 player view at 75 m.
//
//   node payload-budget-test.cjs                   check against payload-budget.json
//   PAYLOAD_BUDGET_UPDATE=1 node payload-budget-test.cjs   rewrite the budget from this run (+ MARGIN)
//   MAPS=metropolitan node payload-budget-test.cjs  one map (name or name@startTick)
//
// A part over its budget fails. A part more than TIGHTEN (15%) under it passes and says to tighten it: run the
// update in the same PR, so the win is written down and cannot be given back unseen. A part the budget does not
// name fails (a new field in the tick is a decision), and so does a part it names that the tick no longer sends
// (STALE: the update run removes it). The tick is the game's: request.packet = 2, as live.script asks. Not
// measured: sound (input.sound, which only the game's audio asks for) and the cost of making the text;
// tick-bench.cjs times that.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { bundle, roleBooks } = require('./live.cjs');

const PART_FLOOR = 0.05, // KB a tick: a part under 50 bytes is in the total and nowhere else
  MARGIN = 1.02,
  TIGHTEN = 0.85,
  TICKS = Number(process.env.TICKS || 200);
const BUDGET_FILE = path.join(__dirname, 'payload-budget.json');
// The two climates are the effects' layer j at its two sizes (hedge pollen alone at noon; with the sun's rays and
// glints at sunset and dawn), so a change to either is held to its own budget.
const MAPS = (
  process.env.MAPS ||
  'metropolitan,meeting,trench@250,trench@250+flight,metropolitan~sunset,metropolitan~autumn,desert,desert^phone,desert~rain'
).split(',');
// live.script's fx_view for a 1440 x 900 window in the player view, 75 m ahead.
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
  airGpu: true, // #1104: the game asks for its chimneys' smoke on the GPU (live.script fx_view)
  dustGpu: true // and the desert's dust (fx/dust.vp)
};
const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlases[book].factions[side].clips))
      sheets.push({ book, file: c.file, clip: c });
}
const len = v => (v === undefined ? 0 : JSON.stringify(v).length);

// name, name@startTick, name~climate, name^phone, or together (metropolitan~sunset, trench@250~autumn, desert^phone):
// a climate's own scenery, a phone's view. +flight: with the general's own flights, here 16 men and more under parachutes
// (trench@250+flight); every other window is measured without them. `desert` is the North Africa map: its dust (the effects' layer x) is the heaviest
// single layer of any map, and is a function of the view; `desert~rain` is its control (dust is not drawn wet).
const CLIMATES = {
  sunset: { light: 'sunset', weather: 'clear' },
  dawn: { light: 'dawn', weather: 'clear' },
  autumn: { season: 'autumn' },
  rain: { weather: 'rain' },
  winter: { season: 'winter' }
};
// ^phone: the view a phone has, 390x844 and 45 m, following the man (the desktop cells keep the 1440x900 / 75 m view
// over the town). The desert's dust is a function of the window, so its size is a function of the view.
const PHONE = (cx, cz) => ({ ...VIEW, cx, cz, ax: 195, ay: 600, x0: 0, y0: 0, x1: 390, y1: 844, reach: 45 });
function measure(spec) {
  const [spec0, flight] = spec.split('+');
  assert.ok(!flight || flight === 'flight', 'unknown addition ' + flight + ' (flight)');
  const [spec1, view] = spec0.split('^');
  assert.ok(!view || view === 'phone', 'unknown view ' + view + ' (phone)');
  const phone = view === 'phone';
  const [head, climate] = spec1.split('~');
  const [scenario, at] = head.split('@');
  assert.ok(
    !climate || CLIMATES[climate],
    'unknown climate ' + climate + ' (' + Object.keys(CLIMATES).join(', ') + ')'
  );
  const start = Number(at || 0);
  const opts = {
    ...(climate ? { scenery: CLIMATES[climate] } : {}),
    ...require('./export.cjs').labOptions(),
    scenario,
    seed: 7,
    squads: 3,
    enemySquads: 3,
    perSquad: 8,
    destruction: true,
    trueFlight: true,
    // Pinned: the trench@250 window is measured on the fire it had; a seen man's track carrying his movement (#1426)
    // moves it.
    trackMotion: false,
    // Pinned: the trench@250 window is measured on the fire it had; lost radio messages (radioMan) move it.
    radioMan: false,
    // Pinned: the trench@250 window is measured on the fire it had; point-blank fire (closeQuarters) moves it.
    closeQuarters: false,
    // Pinned: the same, for the general's own flights (G5); +flight is the window that has one.
    sizedDrop: flight === 'flight',
    twoSides: flight === 'flight'
  };
  // The same realm as the game's worker: vm.runInNewContext is several times slower for this code.
  const tick = vm.runInThisContext(bundle(opts, { sheets, atlases }))('{}');
  for (let i = 0; i < start; i++) tick(JSON.stringify({ pl: { now: i * 100 }, views: 0 }));
  const sum = {};
  const add = (k, n) => (sum[k] = (sum[k] || 0) + n);
  let max = 0,
    total = 0,
    played = 0;
  let cam = [VIEW.cx, VIEW.cz];
  for (let i = 0; i < TICKS; i++) {
    const pl = {
      now: (start + i) * 100,
      ...(i === 0 ? { next: true, id: 'us-s0-m1' } : {}), // the Lab's Play picks a man at random; the budget must not
      mz: i > 5 && i % 40 < 25 ? 1 : 0,
      turn: i % 17 === 0 ? 0.3 : 0,
      firing: i % 30 < 4
    };
    const raw = tick(
      JSON.stringify({
        pl,
        views: 6,
        fogReuse: true,
        fog: phone ? 55 : 110,
        fogEach: true,
        fogGpu: true,
        packet: 2,
        view: phone ? PHONE(cam[0], cam[1]) : VIEW
      })
    );
    const f = JSON.parse(raw);
    if (phone && f.player > 0 && f.men[f.player - 1]) cam = [f.men[f.player - 1][0], f.men[f.player - 1][1]];
    if (i === 0) continue; // the first answer carries the map's setup
    if (f.player > 0) played++;
    max = Math.max(max, raw.length);
    total += raw.length;
    for (const v of f.views || []) {
      add('views.men', len(v.m));
      add('views.fog', len(v.f));
      add('views.warps', len(v.w));
      add('views.camera', len(v.c));
    }
    for (const [k, v] of Object.entries(f.fx || {})) add('fx.' + k, len(v));
    for (const k of Object.keys(f)) if (!['views', 'fx'].includes(k)) add(k, len(f[k]));
  }
  const n = TICKS - 1;
  assert.ok(played > n / 2, spec + ': the played man was not played (' + played + ' of ' + n + ' ticks)');
  const kb = v => Math.round((v / n / 1024) * 100) / 100;
  const parts = {};
  for (const [k, v] of Object.entries(sum)) if (v / n / 1024 >= PART_FLOOR) parts[k] = kb(v);
  return { ticks: n, totalKB: kb(total), maxKB: Math.round((max / 1024) * 10) / 10, parts };
}

const results = Object.fromEntries(MAPS.map(m => [m, measure(m)]));
const out = {};
for (const [spec, r] of Object.entries(results)) {
  out[spec] = {
    totalKB: Math.ceil(r.totalKB * MARGIN * 100) / 100,
    maxKB: Math.ceil(r.maxKB * MARGIN * 10) / 10,
    parts: Object.fromEntries(Object.entries(r.parts).map(([k, v]) => [k, Math.ceil(v * MARGIN * 100) / 100]))
  };
}
if (process.env.PAYLOAD_BUDGET_UPDATE) {
  const old = fs.existsSync(BUDGET_FILE) ? JSON.parse(fs.readFileSync(BUDGET_FILE, 'utf8')) : { maps: {} };
  fs.writeFileSync(
    BUDGET_FILE,
    JSON.stringify(
      {
        _: 'KB a tick of the Defold tick text, by part (payload-budget-test.cjs). Ceilings: the measured mean plus 2%.',
        ticks: TICKS,
        maps: { ...old.maps, ...out }
      },
      null,
      2
    ) + '\n'
  );
  console.log('payload budget written for', MAPS.join(', '));
  process.exit(0);
}

const budget = JSON.parse(fs.readFileSync(BUDGET_FILE, 'utf8'));
assert.equal(budget.ticks, TICKS, 'the budget was made over ' + budget.ticks + ' ticks, not ' + TICKS);
const failures = [],
  notes = [];
const rows = ['| map | part | KB / tick | budget | |', '| --- | --- | ---: | ---: | --- |'];
for (const [spec, r] of Object.entries(results)) {
  const b = budget.maps[spec];
  if (!b) {
    failures.push(spec + ': no budget (PAYLOAD_BUDGET_UPDATE=1 writes one)');
    continue;
  }
  const check = (name, actual, cap) => {
    const state =
      cap == null
        ? 'NOT BUDGETED'
        : actual > cap
          ? 'OVER'
          : cap >= 0.5 && actual < (cap * TIGHTEN) / MARGIN // (parts under half a KB are rounding)
            ? 'tighten'
            : 'ok';
    if (state === 'NOT BUDGETED' || state === 'OVER')
      failures.push(`${spec} ${name}: ${actual} KB a tick, budget ${cap == null ? 'none' : cap}`);
    if (state === 'tighten') notes.push(`${spec} ${name}: ${actual} KB, budget ${cap}`);
    if (name === 'total' || state !== 'ok')
      rows.push(`| ${spec} | ${name} | ${actual} | ${cap ?? '-'} | ${state} |`);
  };
  check('total', r.totalKB, b.totalKB);
  check('max tick', r.maxKB, b.maxKB);
  for (const [k, v] of Object.entries(r.parts)) check(k, v, b.parts[k]);
  // A part the budget names and the tick no longer sends: the budget describes a packet that is gone. A win, but
  // a stale entry would hide the next regression of that part, so it fails until the update run removes it.
  for (const k of Object.keys(b.parts))
    if (!(k in r.parts)) {
      failures.push(
        `${spec} ${k}: STALE, the budget names it (${b.parts[k]} KB) and the tick no longer sends it`
      );
      rows.push(`| ${spec} | ${k} | - | ${b.parts[k]} | STALE |`);
    }
}
console.log(rows.join('\n'));
for (const [spec, r] of Object.entries(results))
  console.log(
    `payload: ${spec} ${r.totalKB} KB a tick over ${r.ticks} ticks (max ${r.maxKB}); biggest: ` +
      Object.entries(r.parts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([k, v]) => k + ' ' + v)
        .join(', ')
  );
if (notes.length)
  console.log(
    '\nUnder budget by more than 15% (a win: run PAYLOAD_BUDGET_UPDATE=1 node payload-budget-test.cjs in this PR to write it down):\n  ' +
      notes.join('\n  ')
  );
assert.deepEqual(failures, [], 'payload over budget:\n  ' + failures.join('\n  '));
