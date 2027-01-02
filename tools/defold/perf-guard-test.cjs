// Guards for performance work on the Defold game (opt-in: npm run test:perf-guards). Static, no engine:
//
//  1. Fidelity manifest: every ?flag the game reads (state.lua flag(name, default)) and the default it has. A
//     performance change may add a switch or move a default only by editing the list below in the same diff,
//     where the review sees it. A win from a default turned off (fx, fog, wisps, water, guides, views...) is
//     a feature removed, not a speed-up. The flags that default OFF are named too.
//  2. The render moments' wiring: seven (VIEWS = 6) unless ?views=2 or 4 asks for a measurement.
//  3. The clock's constants and game.project's engine and display settings that the numbers depend on.
//  4. The ?perf=1 line: the figures a run is compared on are printed under the names perf-summary.cjs
//     reads, so a change to the line cannot silently break the comparison.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const { parse, FIELDS } = require('./perf-summary.cjs');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

// 1. ---------------------------------------------------------------------------------------------------------
const DEFAULT_OFF = ['beachPollen', 'crewArt', 'cropRuns', 'decalTiles', 'leanActors', 'menu', 'perf', 'play', 'sheetStart', 'trimTiles'];
const DEFAULT_ON = [
  'actorCache',
  'adapterClean',
  'airGpu',
  'aiSpread',
  'artSlotFix',
  'beachArmor',
  'beachClearing',
  'beachPatrol',
  'beachRange',
  'beachRespawn',
  'beachWaypoints',
  'beamTurn',
  'blastFeel', // Cool impact feedback in player view. 0 preserves bullet-only feedback.
  'charges',
  'clockFix',
  'closeView',
  'coneSkip',
  'corpseBatch',
  'cropMove',
  'downBlank',
  // The desert's dust drawn by the game from the battle time (fx/dust.vp); ?dustGpu=0 in the 'x' layer as before.
  'dustGpu',
  'earsOnHim',
  'elevDial',
  'fieldDust',
  'fogBuffers',
  'fogEach',
  // #1109 (S4b): the fog shade worked out on the GPU; ?fogGpu=0 the battle's triangles as before.
  'fogGpu',
  'fogReuse',
  'fogWisps',
  'foley', // #1108 soldier foley (footsteps, cloth, gear): ?foley=0 off
  'handSound', // Browser hand-object contacts, pop and sustained foley.
  'freeObjective', // #1261: the general sends a squad to an objective that nobody holds
  'fullWindow',
  'fx',
  'fxAppend',
  'fxBreeze',
  'fxFade',
  'fxGlide',
  'fxLitter',
  'fxPack',
  'fxReuse',
  'fxSame',
  'fxTraces',
  'fxWoods',
  'gore',
  'grenadeArt',
  'grenadeRing',
  'guides',
  'hedgerows',
  'higgins', // The Shingle only. ?higgins=0 restores the original sand deployment.
  'hitFeel',
  'labelsUnder',
  'landingCorners',
  'laneGrace',
  'medicEdge',
  'medicSteps',
  'nestAutoFill',
  'nests',
  'objectiveSight', // whose an objective is, told by whoever sees it later
  'lastOrder', // the general goes by the order he last sent a squad, not by the last one that reached it
  'overviewLazy', // after impacts the overview is repainted only while it is what shows
  'overviewUnder',
  'padHidesTouch',
  'paintWorker',
  'phoneStart',
  'playerSmoke', // the smoke grenades of the man you play: shown in the gear line, thrown with G
  'potTextures',
  'prongs',
  'quickLook',
  'renewedAttack', // the general goes on attacking for the whole battle
  'rifleGrenades',
  'roofGun',
  'satchel',
  'sheetAhead',
  'shellTracers',
  'shellWarp',
  'shoreStrip',
  'smokeArt', // Animated hand smoke on the shared FX sheet.
  'smoothPoses',
  'sound',
  'soundFilter',
  'soundLimit',
  'squadIcons',
  'sunkenLanes',
  'tankAngles',
  'tankApart', // #1261: a tank drives out of what it touches
  'tankFallback',
  'tankGhosts',
  'tankInside', // into an objective it knows of nobody in
  'tankNear', // no long way round, and no search over the whole map, for an angle close by
  'tankScreen',
  'tankShake',
  'tankTrucks',
  'tickEarly',
  'tileFallback', // #1114: cached tiles of another level stand in while the view's level is painted
  'tilePace', // the browser's tile pictures decoded one an update
  'tileQueue', // at most two tiles with the painter, counted until each comes back
  'tileRelease',
  'tileStale', // #1114: an old tile stays up until its new picture replaces it
  'tossLive',
  'touchGuard',
  'truckGain',
  'truckRoute',
  'truckTargets',
  'viewMenu',
  'waterMove',
  'webBlob',
  'webWorker'
];
// The names read as text or numbers (state.lua option()), not on/off.
const OPTIONS = [
  'aa',
  'airBattery', // A4.1 default fighter profile. 0 restores A4.
  'airBombing', // A2: bombing availability
  'airAudit', // Spectator receipt display only
  'airResponse', // A8 reported defensive and continuing requests.
  'airRecon', // A7 HQ report, opt in only.
  'airGeneral', // A5 defaults on with the report-enabled general. 0 disables requests.
  'airDemo', // A2: explicit isolated visual-test requests; never normal gameplay
  'airDropAltitudeFt', // optional transport height for the A3 preview
  'sharedGameView', // U1. Compare in shadow or select verified game scenery with 1.
  'dropStagger', // 0 restores the original joint touchdown animation.
  'airDropPlayer', // A3: explicit seat on the first US jump
  'airDrop', // A3: requires an existing reinforcement pool
  'airStrafe', // A4: fighter pass availability
  'airSupport', // Master switch, on by default in the playable clients
  'armor',
  'breakableMesh', // #1190: preview over-layer coverage, only with worldMesh=1
  'coneSkip',
  'crewDemo', // Observer gallery selection, absent in normal play.
  // #1116: ?dustLag=1, diagnostics only (off by default): the GPU dust a tick behind, for paused parity with ?dustGpu=0.
  'dustLag',
  'foleyAudio', // #1108: where a native build fetches the foley clips (checks only)
  'foleyFalloff', // #1108: =linear restores the first foley falloff
  'g8Visibility', // Spec 027. Explicit 1 only.
  'general', // =g4b (default) or =off: both sides led by the new general (#1238) unless rolled back
  'keptMs',
  'man',
  'mobile',
  'supportPoints', // Objective income and mission timers, on unless explicitly disabled.
  'logisticsMobility', // G7c. Require owner evidence before handover.
  'logisticsEstimates', // G7d. Compare supported travel times only.
  'logisticsRelief', // G7e. Time both sides of a G2 rendezvous.
  'logisticsTiming', // Spec 007. Check proposed reinforcement timing only with World reports.
  'logisticsFlow', // Spec 007. Own-side reinforcement report.
  'g55', // Spec 026. Opt in to the G5.5 force review only with 1.
  'g5Opportunity', // Opt in to the G5g review alongside g5Assessment.
  'g5Assessment', // Opt in to G5a-e and the G5f observer.
  'g5Diagnostics', // Opt in to the G5h record of why a G5g review compared nothing.
  'g5Estimates', // Spec 021, opt in only, with g5Diagnostics: the same question on marches estimated from the map.
  'frontLine', // Spec 019, opt in only: guards on his front line only, and the rest in the attack.
  'cohesionReports', // G6 squad polls and HQ beliefs.
  'cohesionHold', // Readiness for the current general, requires reports.
  'sizedDrop', // G5, spec 023: 16 to 32 men in one flight, where the general needs them. Defaults on, 0 off.
  'twoSides', // G5, spec 025, with sizedDrop: that flight joins his main attack from the other side. Defaults on, 0 off.
  'nextMove', // Spec 020, opt in only, with frontLine: his next objective ready for when an attack fails.
  'supportBudget', // Protect due urgent purchases inside the existing account.
  'vehicleDemand', // Optional replacement decisions.
  'aaSites', // Default on in normal Defold play.
  'aaMemory', // Default on with sites, separately reversible.
  'aaDemo', // Staged damage requires aaSites too.
  'mortarFX', // 0 restores generic impacts and sound.
  'supportScene', // Explicit staged comparison T1, T2 or T3.
  'pixels',
  'radioMan', // Squad radio defaults on in the export. 0, off and false restore the legacy channel.
  'smokeTypes', // Each army's own smoke grenades. Defaults on in the export, 0 off.
  'blendkorper', // The German sergeant's and scout's glass smoke grenade. Defaults on in the export, 0 off.
  'm15Weapon', // The American M15 burns men out of holes and houses. Defaults on in the export, 0 off.
  'smokeCraft', // A full M15 that burns only the enemy it is thrown at, a thick AN-M8, no smoke on the beach. 0 off.
  'retreatSmoke', // The gunner's and riflemen's one smoke, for a retreat only. Defaults on in the export, 0 off.
  'respawn', // A3: respect the Lab's no-reinforcement setting for the drop preview
  'safe',
  'scenario',
  'sceneDepth', // 1 selects the new scenery order.
  'sceneDepthLog', // 1 logs the active scene policy.
  'scenery',
  'seed',
  'tankAudio',
  'tanks',
  'trucks',
  'tileKeep',
  'tileLog',
  'tileTint',
  'views',
  'worldMesh' // #1189: opt-in retained base, no change to cache limits
];
const sources = fs.readdirSync(__dirname).filter(f => /\.(lua|script|gui_script)$/.test(f));
const found = new Map();
for (const f of sources)
  for (const m of read(f).matchAll(/flag\(\s*"([A-Za-z0-9]+)"\s*,\s*(true|false)\s*\)/g)) {
    const seen = found.get(m[1]);
    assert.ok(!seen || seen.value === m[2], `${m[1]} is read with two defaults (${f})`);
    found.set(m[1], { value: m[2], file: f });
  }
const off = [...found]
  .filter(([, v]) => v.value === 'false')
  .map(([k]) => k)
  .sort();
const on = [...found]
  .filter(([, v]) => v.value === 'true')
  .map(([k]) => k)
  .sort();
const hint =
  ' - a switch or default moved. If that is intended, say so in the PR and edit perf-guard-test.cjs; a default turned off is a feature removed.';
assert.deepEqual(off, DEFAULT_OFF, 'default-off flags' + hint);
assert.deepEqual(on, [...DEFAULT_ON].sort(), 'default-on flags' + hint);
const options = [
  ...new Set(
    sources.flatMap(f => [...read(f).matchAll(/(?:option|switch_option)\("([A-Za-z0-9]+)"\)/g)].map(m => m[1]))
  )
].sort();
assert.deepEqual(options, [...OPTIONS].sort(), 'text and number options' + hint);
console.log(
  'perf guards: ' +
    on.length +
    ' switches default on, ' +
    off.length +
    ' off (' +
    off.join(', ') +
    '), ' +
    options.length +
    ' options'
);

// 2. ---------------------------------------------------------------------------------------------------------
const live = read('live.script');
assert.match(live, /^local VIEWS = 6$/m, 'seven render moments: VIEWS = 6');
assert.match(
  live,
  /if views == 2 or views == 4 then VIEWS = views end/,
  '?views only takes the two measurement values'
);
assert.match(live, /request\.views = VIEWS/, 'every tick asks for VIEWS');
const battle = read('battle.js');
assert.match(battle, /for \(let k = 0; k <= input\.views; k\+\+\)/, 'the bundle makes views + 1 moments');
assert.match(battle, /k \/ input\.views/, 'moments spaced evenly through the tick');
// The page sizes the draw: the picture is the game's, not scaled down here.
assert.match(read('project.cjs'), /\[display\]\nwidth = 1024\nheight = 1024/);

// 3. ---------------------------------------------------------------------------------------------------------
function run(text) {
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  if (lauxlib.luaL_dostring(L, to_luastring(text))) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
  return to_jsstring(lua.lua_tostring(L, -1));
}
const clock = JSON.parse(
  run(`
  local c = (function() ${read('clock.lua')} end)()
  return string.format('{"tick":%.4f,"cap":%.4f,"backlog":%.4f,"steps":%d,"old":%.6f}', c.TICK, c.FRAME_CAP, c.BACKLOG, c.STEPS, c.OLD_CAP)`)
);
assert.deepEqual(
  clock,
  { tick: 0.1, cap: 0.25, backlog: 0.5, steps: 3, old: 0.033333 },
  'the battle clock constants'
);
assert.match(read('project.cjs'), /max_time_step = 0\.5/);
console.log('perf guards: 7 moments (VIEWS = 6, ticks of 0.1 s), clock', JSON.stringify(clock));

// 4. ---------------------------------------------------------------------------------------------------------
// perf.lua printing a run: 150 frames at 60 Hz over two and a half seconds, a tick every sixth frame, one
// slow frame; the figures it was fed come back out of the parsed line. perf.lua prints every window (it
// printed every second one, and the others' sums were lost, until #1099), and the guard checks that.
const lines = run(`
  local t = 1000
  socket = {gettime = function() return t end}
  collectgarbage = function() return 100 end
  local out = {}
  print = function(s) out[#out + 1] = s end
  local perf = (function() ${read('perf.lua')} end)()
  perf.init(true)
  perf.frame(0)
  for i = 1, 150 do
    t = t + (i == 20 and 0.067 or 1 / 60)
    perf.add("lua", nil, 3.5); perf.add("men", nil, 1); perf.add("fx", nil, 1.5)
    if i % 6 == 0 then
      perf.add("decode", nil, 3); perf.add("sim", nil, 20); perf.add("views", nil, 10); perf.add("json", nil, 0.5); perf.add("kb", nil, 42)
      perf.add("mesh", nil, 2); perf.add("turn", nil, 120); perf.add("wait", nil, 0); perf.add("ask", nil, 0.1)
      perf.add("pickup", nil, 3); perf.add("owed", nil, 100); perf.add("fx_traces", nil, 1.2)
      perf.add("byte_actors", nil, 6); perf.add("byte_fog", nil, 30); perf.add("byte_fx", nil, 4); perf.add("byte_men", nil, 2)
      perf.add("byte_other", nil, 1); perf.add("make_core", nil, 2); perf.add("make_views", nil, 7); perf.add("make_fog", nil, 5); perf.add("make_fx", nil, 3); perf.add("profile", nil, 1.5)
    end
    if i == 25 then perf.add("capped", nil, 40); perf.add("dropped", nil, 25); perf.count("late") end
    perf.frame(i / 60)
  end
  return table.concat(out, "\\n")`);
const printed = lines.split('\n').filter(l => l.startsWith('BRAID PERF '));
assert.ok(printed.length >= 1, 'a BRAID PERF line a window');
const r = parse(lines);
assert.deepEqual(r.missing, [], 'every figure perf-summary.cjs reads is on the line: ' + printed[0]);
assert.equal(Object.keys(FIELDS).length, Object.keys(r.fields).length);
const one = Object.fromEntries(Object.entries(r.fields).map(([k, v]) => [k, v && v.max]));
assert.ok(one.fps >= 55 && one.fps <= 62, 'fps ' + one.fps);
assert.ok(
  Math.abs(one.lua - 3.5) < 0.11 && Math.abs(one.sim - 20) < 0.11 && Math.abs(one.views - 10) < 0.11,
  JSON.stringify(one)
);
assert.equal(one.over33, 1, 'the 67 ms frame counted over 33 ms');
assert.ok(one.over17 >= 1);
assert.equal(r.slowSummary.frames, 1, 'one BRAID SLOW line');
assert.ok(r.slowSummary.ms.max >= 66 && r.slowSummary.ms.max <= 68);
assert.equal(one.late, 1);
assert.equal(one.capped, 40);
assert.equal(one.dropped, 25);
assert.equal(one.kb, 42);
assert.ok(one.p99 > 30 && one.p99 <= 70, 'p99 ' + one.p99);
assert.ok(Math.abs(one.luaTick - 3.5 * 6) < 1.5, 'lua per decoded tick ' + one.luaTick);
assert.ok(
  one.kbFog === 30 && one.kbActors === 6 && one.kbFx === 4 && one.kbMen === 2 && one.kbOther === 1,
  JSON.stringify(one)
);
assert.ok(one.makeCore === 2 && one.makeViews === 7 && one.makeFog === 5 && one.makeFx === 3);
assert.equal(one.makeProfile, 1.5, "the section profiler's own time (profile) round-trips");
// Every window prints (sums are not discarded between console lines), and the battle speed is battle over wall.
assert.ok(printed.length >= 2, 'a line for every window, not every second one: ' + printed.length);
assert.ok(r.battleSpeed && Math.abs(r.battleSpeed.speed - 1) < 0.1, JSON.stringify(r.battleSpeed));
console.log(
  'perf guards: the ?perf=1 line round-trips through perf-summary.cjs (' +
    Object.keys(FIELDS).length +
    ' figures)'
);

// Every number on the line is read by perf-summary.cjs or named below as deliberately not read. A figure added to
// perf.lua, or one renamed so a pattern stops matching, leaves a number nothing accounts for and fails here
// (this is how `profile` went unguarded: it was printed, and neither read nor asserted).
{
  const line = printed[0];
  const seen = new Array(line.length).fill(false);
  const mark = (a, b) => {
    for (let i = a; i < b; i++) seen[i] = true;
  };
  for (const [name, [re]] of Object.entries(FIELDS)) {
    const m = new RegExp(re.source, 'd').exec(line);
    if (m) mark(...m.indices[1]);
    else if (!FIELDS[name][2]) assert.fail(name + ' not on the line');
  }
  // Not read, on purpose: per-tick means and counts of the ground and sheet loads (their worst is read), the kept
  // meshes' split, the slow frame's own parts (BRAID SLOW lines carry them), and the three costliest layers.
  const UNREAD = [
    /paint x\d+ [\d.]+ (?=worst)/,
    /picture x\d+ [\d.]+ (?=worst)/,
    /sheet x\d+ [\d.]+ (?=worst)/,
    /\(kept [\d.]+ \+ [\d.]+\)/,
    /worst \d+ ms = lua \d+ \([^)]*\) rest \d+/,
    /layers [^|]*/
  ];
  for (const re of UNREAD) {
    const m = new RegExp(re.source, 'd').exec(line);
    if (m) mark(m.indices[0][0], m.indices[0][1]);
  }
  const loose = [...line.matchAll(/(?<![\w.>])\d+(?:\.\d+)?/g)].filter(m => !seen[m.index]);
  assert.deepEqual(
    loose.map(m => line.slice(Math.max(0, m.index - 24), m.index + m[0].length)),
    [],
    'numbers on the PERF line that perf-summary.cjs does not read (add a FIELDS entry and assert it, or list it as unread)'
  );
  console.log('perf guards: every number on the PERF line is read by perf-summary.cjs or named as unread');
}

// The tools tick the bundle with the request the game sends. When the game asks for something new (packet 2 in
// #1099, airGpu in #1104) and a tool does not, the tool measures a path the game no longer takes: the payload
// budget and the moment checks passed on the legacy packet and on the old smoke. So: every key of live.script's
// fx_view and of its tick request must be named in each tool that builds one.
{
  const live = read('live.script');
  const view = live.match(/local function fx_view\(\)[\s\S]*?return \{([\s\S]*?)\}\nend/);
  assert.ok(view, 'fx_view not found in live.script');
  const viewKeys = [...view[1].matchAll(/(\w+) = /g)].map(m => m[1]);
  assert.ok(viewKeys.includes('airGpu') && viewKeys.includes('reach'), 'fx_view keys read: ' + viewKeys);
  const submit = live.match(/local function submit\(self, request\)([\s\S]*?)self\.sent_at/)[1];
  const requestKeys = [...submit.matchAll(/request\.(\w+) =/g)].map(m => m[1]).filter(k => k !== 'perf');
  const submitted = [...live.matchAll(/submit\(self, \{([^}]*)\}/g)].flatMap(m =>
    [...m[1].matchAll(/(\w+) = /g)].map(x => x[1])
  );
  const tools = [
    'payload-budget-test.cjs',
    'moments-test.cjs',
    'fog-mask-test.cjs',
    'tick-bench.cjs',
    'pollen-spec-test.cjs',
    'fxj-census.cjs',
    'dust-census.cjs'
  ];
  for (const tool of tools) {
    const text = read(tool);
    for (const k of viewKeys)
      assert.match(
        text,
        new RegExp('\\b' + k + '\\b\\s*:'),
        `${tool} does not ask for view.${k} as live.script's fx_view does`
      );
    for (const k of [...requestKeys, 'fogEach', 'fog', 'view'])
      assert.match(
        text,
        new RegExp('\\b' + k + '\\b'),
        `${tool} does not send ${k} as live.script's tick request does`
      );
  }
  // These take the game's view and request from fxj-census.cjs (checked above) rather than writing their own.
  for (const tool of ['fxx-census.cjs', 'dust-spec-test.cjs']) {
    const text = read(tool);
    assert.match(
      text,
      /require\('\.\/fxj-census\.cjs'\)/,
      `${tool} does not take its view and request from fxj-census.cjs`
    );
    assert.doesNotMatch(
      text,
      /\bkeepTraces\b|\bkeepWoods\b/,
      `${tool} writes its own view; take it from fxj-census.cjs`
    );
  }
  console.log(
    `perf guards: the tools' view (${viewKeys.length} keys) and request (${requestKeys.length + 3} keys) match live.script's`
  );
}

// Run the reset override against the actual query reader and authored defaults.
const radioOptions = live.match(/local function off\(value\)[\s\S]*?(?=local general = s\.option\("general"\))/)[0];
assert.equal(
  run(`
sys = {get_config_string=function(_, default) return default end}
local function check(query, initial)
    html5 = {run=function() return query end}
    local s = (function() ${read('state.lua')} end)()
    local opts = {radioMan=initial}
    ${radioOptions}
    return opts.radioMan
end
assert(check("", nil) == nil and check("", true) == true)
assert(check("?radioMan=1", false) == false)
for _, value in ipairs({"0", "off", "FALSE"}) do
    assert(check("?general=off&radioMan=" .. value, true) == false)
end
return "ok"`),
  'ok'
);

// Read the G5.5 assignment from the same reset function that starts the game.
const g55Option = live.match(/^\s*opts\.g55 = [^\n]+/m)[0];
assert.equal(
  run(`
sys = {get_config_string=function(_, default) return default end}
local function check(query)
    html5 = {run=function() return query end}
    local s = (function() ${read('state.lua')} end)()
    local opts = {}
    ${g55Option}
    return opts.g55
end
assert(check("?menus=0&g55=1") == true)
for _, query in ipairs({"", "?g55=0", "?g55=false", "?g55=off", "?g55=2", "?g5Assessment=1"}) do
    assert(check(query) == nil)
end
return "ok"`),
  'ok'
);

// Run the real Lua option reader over baked-on defaults, including explicit rollback.
const airOptions = live.match(/local function air_options\(opts\)[\s\S]*?\nend/)[0];
assert.equal(
  run(`
local values={}
local function option(k) return values[k] or "" end
local s={option=option,switch_option=option}
${airOptions}
local function check(query, active)
    values=query
    local opts=air_options({airGeneral=true,airBearing=true,aaSites=false,aaMemory=false,aaDemo=true})
    assert(opts.airGeneral==active and opts.airBearing==active)
    return opts
end
local normal=check({},true)
assert(not normal.g8Visibility and check({g8Visibility="1"},true).g8Visibility)
assert(not check({g8Visibility="0"},true).g8Visibility)
assert(normal.supportPoints==true)
assert(normal.mortarFX and check({mortarFX="1"},true).mortarFX)
for _,v in ipairs({"0","false","OFF"}) do assert(check({mortarFX=v},true).mortarFX==false) end
assert(not normal.airResponse and not check({airResponse="0"},true).airResponse)
assert(check({airResponse="1"},true).airResponse)
assert(not check({airResponse="1",general="off"},false).airResponse)
assert(not check({airResponse="1",supportPoints="0"},true).airResponse)
assert(not check({airResponse="1",supportScene="T1"},false).airResponse)
assert(not normal.airRecon and not check({airRecon="0"},true).airRecon)
assert(check({airRecon="1"},true).airRecon)
assert(not check({airRecon="1",general="off"},false).airRecon)
assert(not check({airRecon="1",supportPoints="0"},true).airRecon)
assert(not check({airRecon="1",supportScene="T1"},false).airRecon)
assert(not normal.vehicleDemand and not normal.supportBudget)
assert(not normal.strongpointEvidence and not normal.strongpointCosts)
assert(not check({general="off",g5Assessment="1"},false).strongpointCosts)
assert(not check({supportScene="T1",g5Assessment="1"},false).strongpointCosts)
assert(normal.cohesionReports and normal.cohesionHold and not normal.cohesionReviewOnly)
assert(not check({general="off"},false).cohesionReports)
assert(not check({supportScene="T1"},false).cohesionHold)
assert(not check({sizedDrop="0"},true).cohesionReports)
assert(check({respawn="0"},true).cohesionHold)
assert(check({airSupport="0"},false).cohesionHold)
local reports=check({cohesionReports="1"},true)
assert(reports.cohesionReports and not reports.cohesionHold and not reports.g5Opportunity)
assert(check({cohesionReports="1",cohesionHold="1"},true).cohesionHold)
assert(check({cohesionHold="1"},true).cohesionHold)
assert(not check({cohesionReports="0",cohesionHold="1"},true).cohesionHold)
assert(not check({general="off",cohesionReports="1"},false).cohesionReports)
assert(not check({supportScene="T1",cohesionReports="1"},false).cohesionReports)
-- Legacy Defold links request reports only when the full G5 opportunity review runs.
local legacy=check({g5Assessment="1",g5Opportunity="1"},true)
assert(legacy.cohesionReports and legacy.cohesionReviewOnly and not legacy.cohesionHold, "missing legacy G5 reports")
assert(check({g5Assessment="1",g5Opportunity="1",cohesionHold="1"},true).cohesionHold)
assert(not check({g5Assessment="1"},true).cohesionReports)
assert(not check({g5Opportunity="1"},true).cohesionReports)
assert(not check({g5Assessment="1",g5Opportunity="1",general="off"},false).cohesionReports)
assert(not check({g5Assessment="1",g5Opportunity="1",supportScene="T1"},false).cohesionReports)
assert(not check({g5Assessment="1",g5Opportunity="1",airBombing="1",airDemo="1"},false).cohesionReports)
for _,off in ipairs({"0","off","FALSE"}) do
    local observe=check({cohesionHold=off},true)
    assert(observe.cohesionReports and not observe.cohesionHold)
    assert(not check({cohesionReports=off},true).cohesionReports)
    values={g5Assessment="1",g5Opportunity="1",cohesionReports=off,cohesionHold="1"}
    local disabled=air_options({cohesionReports=true,cohesionReviewOnly=true,cohesionHold=true})
    assert(disabled.g5Opportunity and disabled.cohesionReports==false and disabled.cohesionHold==false)
    assert(disabled.cohesionReviewOnly==false)
end
values={cohesionReports="1"}
local explicit=air_options({cohesionReviewOnly=true,cohesionHold=true})
assert(explicit.cohesionReports and explicit.cohesionReviewOnly==false and explicit.cohesionHold==false)
assert(normal.logisticsFlow and normal.logisticsTiming)
assert(not normal.logisticsMobility)
assert(not normal.logisticsEstimates)
assert(not normal.logisticsRelief)
assert(not check({logisticsRelief="1"},true).logisticsRelief)
assert(not check({logisticsMobility="1",logisticsRelief="1"},true).logisticsRelief)
assert(not check({logisticsMobility="1",logisticsEstimates="1",logisticsRelief="0"},true).logisticsRelief)
assert(check({logisticsMobility="1",logisticsEstimates="1",logisticsRelief="1"},true).logisticsRelief)
assert(not check({logisticsEstimates="1"},true).logisticsEstimates)
assert(not check({logisticsEstimates="0",logisticsMobility="1"},true).logisticsEstimates)
assert(not check({logisticsEstimates="1",logisticsMobility="1",logisticsTiming="0"},true).logisticsEstimates)
assert(check({logisticsEstimates="1",logisticsMobility="1"},true).logisticsEstimates)
assert(check({logisticsMobility="1"},true).logisticsMobility)
assert(not check({logisticsMobility="0"},true).logisticsMobility)
assert(not check({logisticsMobility="1",logisticsTiming="0"},true).logisticsMobility)
assert(not check({logisticsMobility="1",logisticsFlow="1"},true).logisticsMobility)
assert(not check({logisticsFlow="1"},true).logisticsTiming)
assert(not check({cohesionHold="off"},true).logisticsFlow)
assert(not check({cohesionReports="1",cohesionHold="1"},true).logisticsFlow)
assert(not legacy.logisticsFlow and not reports.logisticsFlow)
assert(check({airSupport="0"},false).logisticsTiming)
for _,off in ipairs({"0","off","FALSE"}) do
    values={logisticsFlow=off,logisticsTiming="1"}
    local disabled=air_options({logisticsFlow=true,logisticsTiming=true})
    assert(disabled.logisticsFlow==false and disabled.logisticsTiming==false)
    values={logisticsTiming=off}
    local passive=air_options({logisticsFlow=false,logisticsTiming=true})
    assert(passive.logisticsFlow and passive.logisticsTiming==false)
end
assert(not check({logisticsFlow="1",logisticsTiming="0"},true).logisticsTiming)
assert(check({logisticsFlow="1",logisticsTiming="1"},true).logisticsTiming)
assert(check({logisticsFlow="1"},true).logisticsFlow)
assert(not check({logisticsFlow="0"},true).logisticsFlow)
assert(not check({logisticsFlow="1",general="off"},false).logisticsFlow)
assert(not check({logisticsFlow="1",supportScene="T1"},false).logisticsFlow)
assert(not normal.g5Opportunity)
assert(not check({g5Opportunity="1"},true).g5Opportunity)
assert(not check({g5Assessment="1",g5Opportunity="0"},true).g5Opportunity)
assert(check({g5Assessment="1",g5Opportunity="1"},true).g5Opportunity)
assert(not normal.g5Diagnostics and not check({g5Assessment="1",g5Opportunity="1"},true).g5Diagnostics)
assert(not check({g5Assessment="1",g5Diagnostics="1"},true).g5Diagnostics)
assert(not check({g5Opportunity="1",g5Diagnostics="1"},true).g5Diagnostics)
assert(check({g5Assessment="1",g5Opportunity="1",g5Diagnostics="1"},true).g5Diagnostics)
assert(not check({g5Assessment="1",g5Opportunity="1",g5Diagnostics="1"},true).g5Estimates)
assert(not check({g5Assessment="1",g5Opportunity="1",g5Estimates="1"},true).g5Estimates)
assert(check({g5Assessment="1",g5Opportunity="1",g5Diagnostics="1",g5Estimates="1"},true).g5Estimates)
assert(not normal.frontLine and not check({frontLine="0"},true).frontLine)
assert(check({frontLine="1"},true).frontLine)
assert(not normal.nextMove and not check({nextMove="0"},true).nextMove)
assert(check({nextMove="1"},true).nextMove)
assert(normal.sizedDrop and check({sizedDrop="1"},true).sizedDrop)
assert(not check({sizedDrop="0"},true).sizedDrop and not check({sizedDrop="0"},true).twoSides)
assert(normal.twoSides and not check({twoSides="0"},true).twoSides)
assert(check({twoSides="0"},true).sizedDrop)
local assessment=check({g5Assessment="1"},true)
assert(assessment.strongpointEvidence and assessment.strongpointCourses and assessment.strongpointLinks)
assert(assessment.strongpointComparison and assessment.strongpointShelter and assessment.strongpointCosts)
assert(not check({supportBudget="1"},true).supportBudget)
assert(check({vehicleDemand="1",supportBudget="1"},true).supportBudget)
assert(not check({vehicleDemand="1",supportBudget="1",supportPoints="0"},true).supportBudget)
assert(check({vehicleDemand="1"},true).vehicleDemand)
assert(not check({vehicleDemand="1",supportPoints="0"},true).vehicleDemand)
assert(not check({vehicleDemand="1",supportScene="T1"},false).vehicleDemand)
assert(normal.aaSites and normal.aaMemory and not normal.aaDemo)
assert(check({aaSites="1"},true).aaMemory)
assert(check({aaSites="1",aaMemory="1"},true).aaMemory)
assert(not check({aaDemo="1"},true).aaDemo)
local staged=check({aaSites="1",aaDemo="1"},true)
assert(staged.aaSites and staged.aaMemory and staged.aaDemo)
-- Keep the isolated flight and support fixtures usable without AA flags.
assert(not check({airDemo="1",airBombing="1"},false).aaSites)
for _,scene in ipairs({"T1","T2","T3"}) do
    local demo=check({supportScene=scene},false)
    assert(not demo.aaSites and not demo.aaMemory)
    assert(check({supportScene=scene,aaSites="1"},false).aaMemory)
end
for _,off in ipairs({"0","false","OFF"}) do
    local baseline=check({aaSites=off,aaMemory="1",aaDemo="1"},true)
    assert(not baseline.aaSites and not baseline.aaDemo and not baseline.aaMemory)
    local sites=check({aaMemory=off},true)
    assert(sites.aaSites and not sites.aaMemory)
    assert(check({supportPoints=off},true).supportPoints==false)
end
assert(check({supportPoints="1"},true).supportPoints)
assert(check({supportPoints="1", airSupport="0"},false).supportPoints)
assert(normal.airBombing and normal.airStrafe and normal.airDrop and normal.airBattery)
assert(normal.dropStagger and not check({dropStagger="0"},true).dropStagger)
assert(not check({airDrop="0"},true).dropStagger)
assert(not check({airBattery="0"},true).airBattery)
assert(not check({airStrafe="off"},true).airBattery)
assert(not check({airSupport="0"},false).airBattery)
assert(check({airGeneral="0"},false).airBattery)
assert(check({airStrafe="1", airDemo="1"},false).airBattery)
assert(check({airGeneral="0"},false).airSupport)
check({general="off"},false)
check({airSupport="false"},false)
check({airBombing="1",airDemo="1"},false)
assert(not check({respawn="0"},true).airDrop)
check({airDrop="1",respawn="0"},false)
return "ok"`),
  'ok'
);

// G6 (spec 006). Defold overlays URL options on an exported ordinary battle.
// Exercise the actual state.lua query reader and verify effective flags in World.
{
  const { battleOptions } = require('../../braid/battle-setup.js');
  const { createBattle } = require('../../braid/world.js');
  const make = search => battleOptions({ scenario: 'meeting', seed: 3, search });
  function effective(opts) {
    const { flags } = createBattle(opts).rt;
    return [!!flags.cohesionReports, !!flags.cohesionHold];
  }
  for (const [search, active] of [
    ['', false], ['?g8Visibility=0', false], ['?g8Visibility=true', false],
    ['?g8Visibility=1', true], ['?g8Visibility=%31', true], ['?general=off&g8Visibility=1', true],
    ['?playerCam=map&g8Visibility=1', true], ['?g8Visibility=0&g8Visibility=1', false],
    ['?g8Visibility=1&g8Visibility=0', true]
  ]) {
    const live = run(`
sys = {get_config_string=function(_, default) return default end}
html5 = {run=function() return ${JSON.stringify(search)} end}
local s = (function() ${read('state.lua')} end)()
${airOptions}
return tostring(air_options({g8Visibility=true}).g8Visibility)`);
    assert.equal(live, String(active), 'Defold ' + search);
    const options = make(search);
    const { flags } = createBattle(options).rt;
    assert.equal(options.g8Visibility, active || undefined, 'Lab ' + search);
    assert.equal(!!flags.g8Visibility, active, 'World ' + search);
    assert.equal(flags.playerCone, !active, 'camera ' + search);
  }
  // Start with enabled switches so an omitted rollback assignment cannot
  // accidentally pass by inheriting an already-disabled bundle option.
  function overlay(search) {
    return JSON.parse(run(`
sys = {get_config_string=function(_, default) return default end}
html5 = {run=function() return ${JSON.stringify(search)} end}
local s = (function() ${read('state.lua')} end)()
${airOptions}
local out = {}
for k,v in pairs(air_options({
    cohesionReports=true, cohesionHold=true, cohesionReviewOnly=true, logisticsMobility=true,
    logisticsEstimates=true, logisticsRelief=true, g8Visibility=true
})) do
    if type(v) == "boolean" then out[#out+1] = '"' .. k .. '":' .. tostring(v) end
end
return "{" .. table.concat(out,",") .. "}"`));
  }
  const legacy = '&strongpointEvidence=1&strongpointCourses=1&strongpointLinks=1' +
    '&strongpointComparison=1&strongpointShelter=1&strongpointCosts=1';
  for (const search of [
    '', '?cohesionReports=1', '?cohesionReports=1&cohesionHold=1', '?cohesionHold=1',
    '?cohesionHold=0', '?cohesionHold=FALSE', '?cohesionReports=off', '?cohesionReports=0&cohesionHold=1',
    '?g5Assessment=1', '?g5Opportunity=1', '?g5Assessment=1&g5Opportunity=1',
    '?g5Assessment=1&g5Opportunity=1&cohesionHold=1', '?general=off', '?sizedDrop=0', '?g55=1',
    '?airSupport=0', '?supportScene=T1', '?airDemo=1&airBombing=1', '?respawn=0&trucks=0', '?trucks=2'
  ]) {
    const expanded = search.includes('g5Assessment=1&g5Opportunity=1') ? search + legacy : search;
    const baked = make('');
    assert.deepEqual(effective({ ...baked, ...overlay(search) }), effective(make(expanded)), 'G6 ' + search);
  }

  // G9 preflight. Compare requested booleans AND effective World flags.
  // With respawn off the launcher can request timing but World must withhold it.
  const chain = ['logisticsMobility', 'logisticsEstimates', 'logisticsRelief'];
  function verify(search, depth, personal, respawn) {
    const lab = make(search);
    const defold = { ...make(''), ...overlay(search) };
    for (const [name, opts] of [['Lab', lab], ['Defold', defold]]) {
      const label = name + ' ' + (search || 'defaults');
      const requested = chain.map((_, i) => i < depth);
      assert.deepEqual(chain.map(k => opts[k] ?? false), requested, label + ' requests');
      assert.equal(opts.g8Visibility ?? false, personal, label + ' personal');
      assert.equal(opts.respawn, respawn, label + ' respawn');
      const world = createBattle(opts);
      const { flags } = world.rt;
      assert.ok(flags.cohesionReports && flags.cohesionHold && flags.logisticsFlow, label);
      assert.equal(!!flags.logisticsTiming, respawn, label + ' timing');
      assert.deepEqual(chain.map(k => !!flags[k]), requested.map(on => on && respawn), label + ' effective');
      assert.equal(!!flags.g8Visibility, personal, label + ' view');
      assert.equal(typeof world.observationAt, personal ? 'function' : 'undefined', label + ' observer');
    }
  }
  for (const respawn of [false, true]) {
    for (const personal of [false, true]) {
      for (let mask = 0; mask < 8; mask++) {
        const query = chain.map((key, i) => key + '=' + ((mask >> i) & 1));
        query.push('g8Visibility=' + Number(personal), 'respawn=' + Number(respawn));
        const firstOff = chain.findIndex((_, i) => !(mask & (1 << i)));
        verify('?' + query.join('&'), firstOff < 0 ? chain.length : firstOff, personal, respawn);
      }
    }
  }
  verify('', 0, false, true);
  console.log('G9 launcher preflight: Lab and Lua overlays passed 32 combinations and omitted rollback');
}

require('./g9-switch-parity-test.cjs');
