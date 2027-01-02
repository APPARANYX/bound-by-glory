// The battle clock (clock.lua, run in Fengari, in the loop live.script's update runs it in): with frames
// that hitch, a battle must keep real time; ?clockFix=0 must lose time exactly as before (the engine's 1/30 s
// cap and the one-tick clamp). Also: the export raises engine.max_time_step, live.script keeps the clock only
// through clock.lua and asks for the next tick early unless ?tickEarly=0, and ?perf=1 names a slow frame's
// parts (perf.lua).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

function run(text) {
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  if (lauxlib.luaL_dostring(L, to_luastring(text))) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
  return to_jsstring(lua.lua_tostring(L, -1));
}

// Battle seconds after `seconds` of real time. Frames take `frame` s, with a `hitch` s frame `hitches` times
// a second. The worker answers a tick `worker` s after it is asked (asked when the last one advances). As
// live.script: the engine caps dt (0.5 s now; 1/30 s before, which clock.credit stands in for), the frame
// credits it, advances ticks while owed and ready, then settles what stays owed.
function battle({ fix, seconds = 60, frame = 0.0108, hitch = 0.0668, hitches = 0, worker = 0.03 }) {
  return JSON.parse(
    run(`
    local clock = (function() ${read('clock.lua')} end)()
    local fix, t, acc, battle, asked, steps_max, dropped, capped = ${fix}, 0, 0, 0, 0, 0, 0, 0
    -- A cycle of about a second: the hitches, then smooth frames for the rest of it.
    local hitches = ${hitches}
    local cycle = hitches >= 1 and hitches + math.floor((1 - hitches * ${hitch}) / ${frame}) or 0
    if hitches > 0 and hitches < 1 then cycle = math.floor((1 / hitches - ${hitch}) / ${frame}) + 1; hitches = 1 end
    local n = 0
    while t < ${seconds} do
      n = n + 1
      local dt = (cycle > 0 and n % cycle < hitches) and ${hitch} or ${frame}
      t = t + dt
      local engine_dt, lost = clock.cap(math.min(dt, 0.5), fix, dt)
      capped = capped + lost
      acc = clock.credit(acc, engine_dt, fix)
      local steps = 0
      while clock.may_step(acc, steps, fix) and t >= asked + ${worker} do
        battle = battle + clock.TICK
        acc = acc - clock.TICK
        steps = steps + 1
        asked = t
      end
      if steps > steps_max then steps_max = steps end
      local d
      acc, d = clock.settle(acc, fix)
      dropped = dropped + d
    end
    -- Every real second is accounted for: run, still owed, dropped past the backlog or lost to a cap.
    assert(math.abs(battle + acc + dropped + capped - t) < 1e-6, "time unaccounted for")
    return string.format('{"speed":%.6f,"capped":%.6f,"dropped":%.6f,"t":%.6f}', battle / t, capped, dropped, t)`)
  );
}
const speedOf = o => battle(o).speed;

// 1. Smooth frames: real time either way.
for (const fix of [true, false]) {
  const speed = speedOf({ fix });
  assert.ok(Math.abs(speed - 1) < 0.01, `smooth frames, clockFix=${fix}: speed ${speed}`);
}

// 2. The audit's case: nine 66.8 ms hitches a second. Before, ~0.7x (the engine kept 33.3 ms of each).
const before = speedOf({ fix: false, hitches: 9 });
const after = speedOf({ fix: true, hitches: 9 });
assert.ok(before > 0.66 && before < 0.74, `clockFix=0 with hitches keeps losing time as before: ${before}`);
assert.ok(Math.abs(after - 1) < 0.01, `clockFix with hitches keeps real time: ${after}`);

// 3. One 120 ms hitch a second (longer than a tick) is caught up too; a 2 s stall is not (FRAME_CAP).
assert.ok(Math.abs(speedOf({ fix: true, hitches: 1, hitch: 0.12 }) - 1) < 0.01, 'long hitch caught up');
assert.ok(speedOf({ fix: true, hitches: 0.2, hitch: 2 }) < 0.75, 'a stall past FRAME_CAP is not caught up');

// 3b. Audit review (Astra): a 400 ms frame is credited 250 ms and the 150 ms lost shows as capped, not as
// zero; a 0.9 s frame (cut to 0.5 s by the engine before Lua sees it) shows all 650 ms by the clock.
const caps = JSON.parse(
  run(`
  local clock = (function() ${read('clock.lua')} end)()
  local a, la = clock.cap(0.4, true, 0.4)
  local b, lb = clock.cap(0.5, true, 0.9)
  local c, lc = clock.cap(0.4, false)
  return string.format('[%.4f,%.4f,%.4f,%.4f,%.4f,%.4f]', a, la, b, lb, c, lc)`)
);
assert.deepEqual(caps, [0.25, 0.15, 0.25, 0.65, 0.0333, 0.3667]);
const hitch400 = battle({ fix: true, hitches: 1, hitch: 0.4 });
assert.ok(hitch400.capped > 0.14 * 50 && hitch400.dropped === 0, `400 ms hitches: capped ${hitch400.capped}`);
assert.ok(hitch400.speed < 0.9, `400 ms hitches lose time past the frame cap: ${hitch400.speed}`);

// 4. A worker slower than real time (a tick takes 150 ms): the battle runs at its pace, owed time stays
// bounded (no debt paid back in a burst later), and the fix still never runs slower than before.
const slowFix = speedOf({ fix: true, worker: 0.15 });
const slowOld = speedOf({ fix: false, worker: 0.15 });
assert.ok(slowFix >= slowOld - 0.01 && slowFix < 0.75, `slow worker: fix ${slowFix}, before ${slowOld}`);

// 5. A late tick (the worker answers in 140 ms now and then) costs nothing with the fix: its time is owed and
// paid back once it arrives.
const lateFix = Number(
  run(`
  local clock = (function() ${read('clock.lua')} end)()
  local acc = 0
  acc = clock.credit(acc, 0.016, true)
  for i = 1, 8 do acc = clock.credit(acc, 0.016, true) end -- 144 ms, tick not back yet
  local a1 = clock.settle(acc, true)
  local a0 = clock.settle(acc, false)
  return tostring(a1 - a0)`)
);
assert.ok(
  Math.abs(lateFix - 0.044) < 0.001,
  `late tick: the fix keeps the 44 ms the old clamp dropped (${lateFix})`
);

// 6. The wiring: game.project raises max_time_step; live.script's clock goes only through clock.lua, under
// its flags; the bundle installs clock.lua.
const project = read('project.cjs');
assert.match(project, /\[engine\]\\nmax_time_step = 0\.5/);
const live = read('live.script');
assert.match(live, /CLOCK_FIX, TICK_EARLY = s\.flag\("clockFix", true\), s\.flag\("tickEarly", true\)/);
assert.match(live, /self\.acc = clock\.credit\(self\.acc, dt, CLOCK_FIX, self\.watch_rate\)/);
assert.match(live, /dt, lost = clock\.cap\(math\.min\(dt, \.5\), CLOCK_FIX, real\)/);
assert.match(live, /perf\.add\("capped", nil, lost \* 1000\)/);
// turn ends at the worker's answer reaching the page in every arm (not only with clockFix), pickup apart.
assert.match(live, /local got = perf\.on and tonumber/);
assert.match(live, /perf\.add\("pickup"/);
assert.match(live, /clock\.may_step\(self\.acc, steps, CLOCK_FIX\)/);
assert.match(live, /clock\.settle\(self\.acc, CLOCK_FIX\)/);
assert.doesNotMatch(live, /self\.acc = math\.min\(self\.acc, TICK\)/);
assert.match(live, /if TICK_EARLY and not f\.ended then/);
assert.match(read('live.cjs'), /'clock\.lua'/);

// 7. ?perf=1: a 67 ms frame is printed with its parts, costliest first, and the rest outside Lua.
const printed = run(`
  local clock_ms = 0
  socket = {gettime = function() return clock_ms / 1000 end}
  collectgarbage = function() return 100 end -- (Fengari has no collector to ask)
  local out = {}
  print = function(t) out[#out + 1] = t end
  local perf = (function() ${read('perf.lua')} end)()
  perf.init(true)
  perf.frame()
  perf.add("mesh", nil, 30); perf.add("decode", nil, 8); perf.add("fx_u", nil, 25); perf.add("lua", nil, 40)
  clock_ms = 67
  perf.frame()
  return table.concat(out, "\\n")`);
assert.match(printed, /^BRAID SLOW 67 ms = lua 40 \(mesh 30 decode 8\) rest 27$/m, printed);

// 8. Every completed window reaches the console, with its span/battle advance, p99, Lua per decoded tick and
// packet section attribution. The former two-second print throttle discarded every other window's sums.
const windows = run(`
  local clock_ms = 0
  socket = {gettime = function() return clock_ms / 1000 end}
  collectgarbage = function() return 100 end
  local out = {}
  print = function(t) out[#out + 1] = t end
  local perf = (function() ${read('perf.lua')} end)()
  local function tick_metrics(lua_ms)
    perf.add("decode", nil, 1); perf.add("lua", nil, lua_ms)
    perf.add("byte_actors", nil, 6); perf.add("byte_fog", nil, 200); perf.add("byte_fx", nil, 170)
    perf.add("byte_men", nil, 1); perf.add("byte_other", nil, 2)
    perf.add("make_core", nil, 1); perf.add("make_views", nil, 2); perf.add("make_fog", nil, 3)
    perf.add("make_fx", nil, 4); perf.add("profile", nil, .5)
  end
  perf.init(true); perf.frame(0); tick_metrics(10)
  clock_ms = 500; perf.frame(.4); tick_metrics(20)
  clock_ms = 1000; perf.frame(.9); tick_metrics(10)
  clock_ms = 1500; perf.frame(1.4); tick_metrics(20)
  clock_ms = 2000; perf.frame(1.9)
  return table.concat(out, "\\n")`);
const perfLines = windows.split('\n').filter(line => line.startsWith('BRAID PERF '));
assert.equal(perfLines.length, 2, windows);
assert.match(perfLines[0], /p99 500 max 500 ms/);
assert.match(perfLines[0], /lua\/tick 15\.0 ms/);
assert.match(perfLines[0], /window 1\.00 s battle 0\.90 s/);
assert.match(perfLines[0], /sections KB\/tick actors 6\.0 fog 200\.0 fx 170\.0 men 1\.0 other 2\.0/);
assert.match(perfLines[0], /make ms\/tick core 1\.0 views 2\.0 fog 3\.0 fx 4\.0 profile 0\.5/);
assert.match(perfLines[1], /window 1\.00 s battle 1\.00 s/);

console.log(
  'clock test passed: before',
  before.toFixed(3),
  'after',
  after.toFixed(3),
  'slow worker',
  slowFix.toFixed(3)
);

// Use the exported page's own preference reader. No simulation or gameplay
// state on the page, and no speed preference in the battle's input packets.
const page = read('web-page.html');
const controls = page.match(/<script id="watch-controls">([\s\S]+?)<\/script>/)[1];
const vm = require('node:vm');
function picker(speed) {
  const node = { hidden: true, value: '1', addEventListener() {} };
  const window = {};
  vm.runInNewContext(controls, {
    window, URLSearchParams, location: { search: speed }, document: { getElementById: () => node }
  });
  assert.equal(node.hidden, true);
  return { node, get: window.braidWatchSpeed };
}
for (const rate of ['0.5', '1', '2', '4', '8']) {
  assert(page.includes('value="' + rate + '"'));
  const { node, get } = picker('?seed=4&speed=' + rate);
  assert.equal(get(true), rate);
  assert.equal(node.hidden, false);
  assert.equal(get(false), '1');
  assert(node.hidden);
  node.value = '2';
  assert.equal(get(true), '2');
}
for (const arg of ['', '?speed=0', '?speed=NaN', '?speed=80']) assert.equal(picker(arg).get(true), '1');
const disabled = picker('?speed=off');
assert.equal(disabled.get(true), '1');
assert(disabled.node.hidden);

// Simulate an immediately available worker. For a slower worker the same
// backlog and per-frame limits still apply. Count actual 100 ms ticks.
const watchSpeed = live.match(/local function watch_speed\(self, dt\)[\s\S]*?\nend/)[0];
assert.equal(run(`
local clock = (function() ${read('clock.lua')} end)()
local TICK = clock.TICK
local s = {frame={player=0}, options={}}
local selected = '4'
local html5 = {run=function(code)
    if code == "window.braidWatchSpeed(false)" then return '1' end
    assert(code == "window.braidWatchSpeed(true)")
    return selected
end}
${watchSpeed}
local a = {edges={}, watch_rate=1, watch_poll=0, acc=0}
for _,speed in ipairs({0.5, 1, 2, 4, 8}) do
    selected = tostring(speed)
    watch_speed(a, .2)
    assert(a.watch_rate == speed)
    local acc, ticks = 0, 0
    for i=1,600 do
        acc = clock.credit(acc, 1/60, true, a.watch_rate)
        local n = 0
        while clock.may_step(acc, n, true) do
            n, ticks, acc = n+1, ticks+1, acc-TICK
        end
        assert(n<=3)
        acc = clock.settle(acc, true)
    end
    assert(math.abs(ticks*TICK + acc - 10*speed)<1e-6)
end
assert(clock.rate('20')==1 and clock.rate('bad')==1)
assert(clock.settle(clock.credit(0, 5, true, 8), true)==clock.BACKLOG)
a.acc=.48
a.edges.next=true
watch_speed(a, .01)
assert(a.watch_rate==1 and a.acc<=TICK)
a.edges.next=nil
s.frame.player=3
watch_speed(a, .2)
assert(a.watch_rate==1)
s.frame.player=0
watch_speed(a, .01)
assert(a.watch_rate==8)
s.frame.drop={}
watch_speed(a, .01)
assert(a.watch_rate==1)
return 'ok'`), 'ok');
console.log('Spectator speed passed at 0.5x, 1x, 2x, 4x and 8x, including 1x takeover.');
