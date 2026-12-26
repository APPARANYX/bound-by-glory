// The soldiers' sheets loaded beforehand (actors.lua M.ahead, sheets-ahead.json): actors.lua itself, run in Fengari
// on a real battle with every sheet taking 6 ms to load. No frame loads more than two, against many at once with
// ?sheetAhead=0; a man whose sheet has to wait keeps his last picture, never a wrong frame, for a few frames at most.
// Usage: [SCENARIO=meeting SEED=21] node sheets-ahead-test.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const { bundle, roleBooks } = require('./live.cjs');
const exported = require('./export.cjs');
const scenario = process.env.SCENARIO || 'meeting', // seed 21: not a battle the list was made from
  seed = +(process.env.SEED || 21),
  TICKS = 250,
  FRAMES = 6; // a tick, at 60 a second
const names = JSON.parse(fs.readFileSync(path.join(__dirname, 'sheets-ahead.json'), 'utf8'));
const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlases[book].factions[side].clips))
      sheets.push({
        book,
        file: c.file,
        png: book + '/' + c.file,
        frames: c.frames,
        cell: 128,
        cols: 4,
        texel: 2,
        px: 100
      });
}
const number = new Map(sheets.map((e, i) => [e.png, i + 1]));
assert.equal(new Set(names).size, names.length);
for (const n of names) assert.ok(number.has(n), 'no such sheet any more, run sheets-ahead.cjs: ' + n);
const opts = {
  ...exported.labOptions(),
  ...exported.scenarios().get(scenario),
  scenario,
  seed,
  destruction: true,
  trueFlight: true
};
const tick = vm.runInNewContext(bundle(opts, { sheets, atlases }), { URLSearchParams })('{}');
const opening = JSON.parse(tick(JSON.stringify({ peek: true, views: FRAMES }))).views;
const battle = Array.from({ length: TICKS }, () => JSON.parse(tick(JSON.stringify({ views: 6 }))).views);

const HOST = `
local clock = 0
socket = {gettime = function() return clock end}
vmath = {vector3 = function(x, y, z) return x and type(x) == "table" and x or {x = x, y = y, z = z} end,
    vector4 = function(x, y, z, w) return type(x) == "table" and {w = x.w} or {w = w} end,
    quat = function() return 0 end, quat_rotation_z = function(a) return a end}
graphics = {}
LOADS, SHOWN = 0, {}
sys = {load_resource = function(p) return p end}
json = {decode = function(p) return p == "/data/sheets.json" and SHEETS or AHEAD end}
image = {load_buffer = function() clock = clock + .006 LOADS = LOADS + 1 return {width = 512, height = 512, buffer = 1} end}
resource = {create_texture = function(p) return p end, create_atlas = function(p) return p end, release = function() end}
local ids = 0
factory = {create = function() ids = ids + 1 return ids end}
sprite = {play_flipbook = function(id, _, _, o) SHOWN[id].at = o.offset end}
msg = {url = function(_, id) return id or 0 end, post = function() end}
go = {PLAYBACK_NONE = 0, set_parent = function() end, set_position = function() end, set_rotation = function() end,
    set_scale = function() end, set = function(id, k, v)
        SHOWN[id] = SHOWN[id] or {} if k == "image" then SHOWN[id].atlas = v end end}
package.preload.state = function()
    return {ppm = 1, camrot = 0, flag = function(k, d) if k == "sheetStart" then return STAGED end if ON == nil then return d end return ON end}
end
package.preload.perf = function() return {now = function() return 0 end, add = function() end} end
`;
function push(L, v) {
  if (v === null || v === undefined) lua.lua_pushnil(L);
  else if (typeof v === 'number') lua.lua_pushnumber(L, v);
  else if (typeof v === 'boolean') lua.lua_pushboolean(L, v);
  else if (typeof v === 'string') lua.lua_pushstring(L, to_luastring(v));
  else {
    lua.lua_newtable(L);
    for (const [k, x] of Array.isArray(v) ? v.map((x, i) => [i + 1, x]) : Object.entries(v)) {
      push(L, k);
      push(L, x);
      lua.lua_settable(L, -3);
    }
  }
}
function play(on, mobile = false, staged = null) {
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const set = (name, v) => {
    push(L, v);
    lua.lua_setglobal(L, to_luastring(name));
  };
  const run = code => {
    if (lauxlib.luaL_dostring(L, to_luastring(code))) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
  };
  const number_of = name => {
    lua.lua_getglobal(L, to_luastring(name));
    const v = lua.lua_tonumber(L, -1);
    lua.lua_pop(L, 1);
    return v;
  };
  set('SHEETS', sheets);
  set(
    'AHEAD',
    names.map(n => number.get(n))
  );
  set('ON', on);
  set('STAGED', staged);
  set('OPENING', opening);
  run(HOST);
  set('SOURCE', fs.readFileSync(path.join(__dirname, 'actors.lua'), 'utf8'));
  run(`A = assert(load(SOURCE, "actors.lua"))()
    A.init(1, "man", "flash", ${mobile})
    PEAK, BYTES, WRONG, LATE, LONGEST = 0, 0, 0, 0, 0
    WAIT = {}
    function FRAME(views, alpha)
        local before = LOADS
        A.ahead()
        A.draw(views, alpha)
        -- (Not the first frame's: every man's first picture has to be there at once.)
        if before > 0 then PEAK = math.max(PEAK, LOADS - before) end
        local _, b = A.stats()
        BYTES = math.max(BYTES, b)
    end`);
  // Every man drawn (actors.lua's pool) against what the battle asked for: that sheet and frame, or his last one
  // (WAIT: how many frames in a row).
  run(`local i = 1
    while true do
        local name, v = debug.getupvalue(A.draw, i)
        if not name then break end
        if name == "pool" then POOL = v end
        i = i + 1
    end
    function CHECK(views, alpha)
        local n = #views - 1
        for _, e in ipairs(views[math.min(n - 1, math.floor(alpha * n)) + 1].m) do
            if e[5] ~= 0 then
                local a = POOL[e[1]]
                local s = SHOWN[a.body.id]
                local id = tonumber(s.atlas:match("sheet(%d+)"))
                local k = s.at * SHEETS[id].frames - .5
                if k < -1e-6 or k > SHEETS[id].frames - 1 + 1e-6 then WRONG = WRONG + 1 end
                if id == e[5] and math.abs(k - e[6]) < 1e-6 then WAIT[e[1]] = 0
                else
                    WAIT[e[1]] = (WAIT[e[1]] or 0) + 1
                    LATE = LATE + 1
                    LONGEST = math.max(LONGEST, WAIT[e[1]])
                end
            end
        end
    end`);
  if (staged !== null) {
    run(`local needed = {}
      for _, e in ipairs(OPENING[1].m) do if e[5] ~= 0 then needed[e[5]] = true end end
      local n = 0
      for _ in pairs(needed) do n = n + 1 end
      assert(n > 1)
      OPENPEAK = 0
      A.prime(OPENING)
      local steps = 0
      while A.warming() do
          local before = LOADS
          A.ahead()
          OPENPEAK = math.max(OPENPEAK, LOADS - before)
          steps = steps + 1
          assert(steps <= n)
      end
      local before = LOADS
      A.draw(OPENING, 0)
      CHECK(OPENING, 0)
      OPENPEAK = math.max(OPENPEAK, LOADS - before)
      assert(LOADS == n and LATE == 0 and WRONG == 0)
      if STAGED and ON then
          assert(OPENPEAK <= 1 and steps == n, "opening load peak " .. OPENPEAK)
      else
          assert(OPENPEAK == n and steps == 0, "opening rollback")
      end
      A.prime(OPENING)
      assert(not A.warming(), "warm restart should not wait")
    `);
    return number_of('OPENPEAK');
  }
  battle.forEach(views => {
    set('VIEWS', views);
    run(`for f = 0, ${FRAMES - 1} do FRAME(VIEWS, f / ${FRAMES}) CHECK(VIEWS, f / ${FRAMES}) end`);
  });
  return Object.fromEntries(
    ['PEAK', 'LOADS', 'BYTES', 'WRONG', 'LATE', 'LONGEST'].map(k => [k, number_of(k)])
  );
}
const cold = play(true, true, false);
assert.equal(play(false, true, true), cold);
console.log(scenario, seed, 'opening peak', cold, 'to', play(true, true, true));
const off = play(false),
  on = play(true),
  phone = play(true, true);
assert.equal(off.LATE, 0);
assert.equal(off.WRONG + on.WRONG + phone.WRONG, 0);
assert.ok(off.PEAK > 6, 'the battle asks for many at once: ' + off.PEAK);
assert.ok(on.LONGEST <= 6, 'no man waits long: ' + on.LONGEST);
assert.ok(phone.BYTES <= 161 * 1024 * 1024);
assert.ok(on.PEAK <= 2 && phone.PEAK <= 2, `few in one frame: ${on.PEAK}, ${phone.PEAK}`);
const say = r =>
  `at most ${r.PEAK} sheets in one frame, ${r.LATE} late pictures (${r.LONGEST} frames at most)`;
console.log(
  `sheets-ahead-test: ${scenario} ${seed}: off ${say(off)}; on ${say(on)}; on a phone ${say(phone)}`
);
