// fx.lua itself, run in Fengari on real ticks with Defold's buffer calls checked by type (a stand-in for the
// engine's): the meshes made with footprints faded on the graphics card, unchanged layers kept and kept
// meshes grown in place hold the same triangles as with each of those off (?fxFade=0 ?fxSame=0 ?fxAppend=0).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const { bundle, roleBooks } = require('./live.cjs');
const exported = require('./export.cjs');
const scenario = 'ardennes',
  man = 'us-s1-m4',
  TICKS = 60;
const opts = {
  ...exported.labOptions(),
  ...exported.scenarios().get(scenario),
  scenario,
  seed: 7,
  destruction: true,
  trueFlight: true
};
const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlases[book].factions[side].clips))
      sheets.push({ book, file: c.file, clip: c });
}
const script = bundle(opts, { sheets, atlases });

const HOST = `
unpack = table.unpack
math.pow = math.pow or function(a, b) return a ^ b end
math.atan2 = math.atan2 or math.atan
local clock = 0
socket = {gettime = function() clock = clock + 1e-6 return clock end}
hash = function(k) return k end
vmath = {vector4 = function(x, y, z, w) return {x = x, y = y, z = z, w = w} end}
graphics = setmetatable({}, {__index = function(_, k) return k end})
window = {get_size = function() return 1280, 800 end}
resource = {create_texture = function() return "tex" end, set_texture = function() end}
SHOWN = {}
ARRIVE = {} -- sheets asked for, there by the next tick
go = {set = function() end, get = function(url) return url end}
buffer = {VALUE_TYPE_FLOAT32 = 1, VALUE_TYPE_UINT8 = 2}
-- A new buffer's memory is not cleared: it holds junk until written.
function buffer.create(n, streams)
    assert(n >= 1 and n == math.floor(n), "buffer.create: count " .. tostring(n))
    local b = {kind = "buffer", n = n, order = {}, streams = {}}
    for _, st in ipairs(streams) do
        local values = {}
        if st.type == 1 then for i = 1, n * st.count do values[i] = 7777 end end
        b.streams[st.name] = values
        b.order[#b.order + 1] = {st.name, st.count}
    end
    return b
end
function buffer.get_stream(b, name)
    assert(b.kind == "buffer", "get_stream: not a buffer")
    return assert(b.streams[name], "no stream " .. tostring(name))
end
function buffer.copy_buffer(dst, to, src, from, n)
    assert(dst.kind == "buffer" and src.kind == "buffer", "copy_buffer: not a buffer")
    assert(n > 0 and to >= 0 and from >= 0 and to + n <= dst.n and from + n <= src.n, "copy_buffer: out of range")
    for _, st in ipairs(dst.order) do
        local d, s, c = dst.streams[st[1]], assert(src.streams[st[1]]), st[2]
        for i = 1, n * c do d[to * c + i] = s[from * c + i] end
    end
end
UPLOADS = 0
function resource.set_buffer(url, b)
    assert(b.kind == "buffer", "set_buffer: not a buffer")
    SHOWN[url] = b
    UPLOADS = UPLOADS + 1
end
package.preload.state = function()
    local M = {zoom = 1, ppm = 1, frame = {time = 0}}
    function M.option(name) return FLAGS[name] or "" end
    function M.flag(name, default) local v = M.option(name) if v == "" then return default end return v ~= "0" end
    return M
end
package.preload.actors = function() return {where = {}} end
package.preload.ground = function() return {ask_art = function(ask) ARRIVE[#ARRIVE + 1] = ask end} end
package.preload.perf = function()
    local M = {}
    function M.now() return 0 end
    function M.add() end
    function M.count() end
    return M
end
`;
const DRIVE = `
local s = require "state"
local fxl = FXL
if not READY then
    READY = true
    local urls = {}
    for _, k in ipairs({"v","u","n","g","e","b","f","p","s","m","w","a","t","d","x","k","y","l","q"}) do urls[k] = k end
    fxl.init(urls, "atlas", "sun")
    s.ppm = PPM
    fxl.reset()
    fxl.tick(nil)
end
for _, ask in ipairs(ARRIVE) do fxl.art_arrived(ask, {}, {w = 682, h = 682}) end
ARRIVE = {}
s.zoom, s.frame = ZOOM, {time = NOW}
fxl.tick(FX)
-- Every drawn triangle of these meshes as text: the footprints' at the alpha fx/breeze.vp gives them now.
local out = {}
for _, k in ipairs(WANT) do
    local b = SHOWN[k]
    if b then
        local pos, uv, col, sway, leaf = b.streams.position, b.streams.texcoord0, b.streams.rgba, b.streams.sway, b.streams.leaf
        for t = 0, math.floor(b.n / 3) - 1 do
            local p, area = {}, 0
            for i = t * 3, t * 3 + 2 do p[#p + 1] = {pos[i * 3 + 1], pos[i * 3 + 2]} end
            area = (p[2][1] - p[1][1]) * (p[3][2] - p[1][2]) - (p[3][1] - p[1][1]) * (p[2][2] - p[1][2])
            if area ~= 0 then
                local parts = {k == "n" and "u" or k == "g" and "u" or k}
                local seen = false
                for i = t * 3, t * 3 + 2 do
                    local a = col[i * 4 + 4]
                    if leaf and leaf[i * 4 + 4] == 3 then
                        local q = math.max(0, math.min(1, (NOW - sway[i * 4 + 1]) / sway[i * 4 + 2]))
                        a = a * (sway[i * 4 + 3] > .5 and 1 - q or 1 - q * q)
                    end
                    if a > 5e-4 then seen = true end
                    parts[#parts + 1] = string.format("%.3f %.3f %.4f %.4f %.3f %.3f %.3f %.2f", pos[i * 3 + 1], pos[i * 3 + 2],
                        uv[i * 2 + 1], uv[i * 2 + 2], col[i * 4 + 1], col[i * 4 + 2], col[i * 4 + 3], a)
                    if leaf and leaf[i * 4 + 4] ~= 3 then
                        for j = 1, 4 do parts[#parts + 1] = string.format("%.3f %.3f", sway[i * 4 + j], leaf[i * 4 + j]) end
                    end
                end
                if seen then out[#out + 1] = table.concat(parts, ",") end
            end
        end
    end
end
RESULT = table.concat(out, "\\n")
`;
// A game's Lua with these flags off.
function game(flags, want) {
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const run = (text, name) => {
    const bad =
      lauxlib.luaL_loadbuffer(L, to_luastring(text), null, to_luastring(name)) || lua.lua_pcall(L, 0, 1, 0);
    if (bad) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
  };
  const push = v => {
    if (Array.isArray(v) || (v && typeof v === 'object')) {
      lua.lua_newtable(L);
      for (const [k, x] of Array.isArray(v) ? v.map((x, i) => [i + 1, x]) : Object.entries(v)) {
        if (x === undefined || x === null) continue;
        push(x);
        if (typeof k === 'number') lua.lua_rawseti(L, -2, k);
        else lua.lua_setfield(L, -2, to_luastring(k));
      }
    } else if (typeof v === 'number') lua.lua_pushnumber(L, v);
    else if (typeof v === 'boolean') lua.lua_pushboolean(L, v);
    else lua.lua_pushstring(L, to_luastring(String(v)));
  };
  const set = (name, v) => {
    push(v);
    lua.lua_setglobal(L, to_luastring(name));
  };
  set('FLAGS', { keptMs: '0', ...flags });
  set('WANT', want);
  run(HOST, 'host');
  lua.lua_settop(L, 0);
  const file = fs.readFileSync(path.join(__dirname, 'fx.lua'), 'utf8');
  run(file, 'fx.lua');
  lua.lua_setglobal(L, to_luastring('FXL'));
  return (fx, now, zoom, ppm) => {
    set('FX', fx);
    set('NOW', now);
    set('ZOOM', zoom);
    set('PPM', ppm);
    run(DRIVE, 'drive');
    lua.lua_getglobal(L, to_luastring('RESULT'));
    lua.lua_getglobal(L, to_luastring('UPLOADS'));
    const text = to_jsstring(lua.lua_tostring(L, -2)),
      uploads = lua.lua_tonumber(L, -1);
    lua.lua_settop(L, 0);
    return { tris: text ? text.split('\n').sort() : [], uploads };
  };
}
// The same triangles: their text equal, alphas (rounded) within a step.
function match(a, b, what) {
  assert.equal(a.length, b.length, what + ': triangles');
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    const x = a[i].split(/[ ,]/).map(Number),
      y = b[i].split(/[ ,]/).map(Number);
    assert.equal(x.length, y.length);
    x.forEach((v, j) =>
      assert.ok(Number.isNaN(v) || Math.abs(v - y[j]) < 0.0151, what + ': ' + a[i] + ' | ' + b[i])
    );
  }
}

// 1. Real ticks: footprints in the snow, the objectives, strikes and effects, at a changing zoom.
const layers = ['u', 'n', 'g', 'e', 'f', 's', 'w', 'a'];
const plain = vm.runInNewContext(script)('{}'),
  fast = vm.runInNewContext(script)('{}');
const before = game({ fxFade: '0', fxSame: '0', fxAppend: '0' }, layers),
  after = game({}, layers);
let cam = [0, 0, 0],
  seen = 0,
  most = 0,
  ua = 0,
  ub = 0;
for (let i = 0; i < TICKS; i++) {
  const pl = { now: i * 100, mz: i > 3 ? 1 : 0, turn: i % 9 === 0 ? 0.04 : 0, fire: i % 20 > 12 };
  if (i === 0) Object.assign(pl, { next: true, id: man });
  const view = {
    cx: cam[0],
    cz: cam[1],
    s: 13.6,
    rot: cam[2],
    ax: 512,
    ay: 205,
    x0: -200,
    y0: 0,
    x1: 1224,
    y1: 1024
  };
  const ask = extra =>
    JSON.stringify({
      pl,
      views: 2,
      fog: 110,
      view: { ...view, reach: 90, pack: true, keepCrowns: true, keepWoods: true, ...extra }
    });
  const fa = JSON.parse(plain(ask({ keepTraces: 1 }))),
    fb = JSON.parse(fast(ask({ keepTraces: 2, keepSame: true })));
  // The woodland and crowns are part 2's, and slow here.
  for (const f of [fa, fb]) delete f.fx.fw, delete f.fx.fc;
  const zoom = i > 40 ? 2 : 1,
    ppm = 1024 / 400,
    a = before(fa.fx, fa.time, zoom, ppm),
    b = after(fb.fx, fb.time, zoom, ppm);
  match(a.tris, b.tris, 'tick ' + i);
  seen += a.tris.length;
  most = Math.max(most, a.tris.length);
  ua = a.uploads;
  ub = b.uploads;
  const c = fa.views[fa.views.length - 1].c;
  if (c) cam = c.slice(0, 3);
}
assert.ok(most > 300, 'too little drawn: ' + most);

// 2. Kept parts coming and going (plants and crowns): grown in place against joined again every time.
const joined = game({ fxAppend: '0' }, ['v', 'b']),
  grownIn = game({}, ['v', 'b']);
let seed = 5,
  id = 0;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const square = (x, z) => [4, x, z, 1, 0, 0, 1, x + 1, z, 1, 0, 0, 1, x, z + 1, 1, 0, 0, 1];
// fx.js litterQuad: a plant's litter as its four corners on a sheet.
const litter = (x, z) => [
  7,
  'wood|a|0',
  x,
  z,
  0,
  1,
  x + 1,
  z,
  0.5,
  1,
  x + 1,
  z - 1,
  0.5,
  0.5,
  x,
  z - 1,
  0,
  0.5,
  0.67
];
let live = [],
  quads = 0,
  parts = 0,
  loads = 0;
for (let i = 0; i < 80; i++) {
  const fw = { n: [], g: [] },
    fc = { n: [], g: [] };
  if (i % 7) {
    for (let k = random() * 12; k > 0; k--) {
      const x = Math.round(random() * 300),
        z = Math.round(random() * 300);
      fw.n.push([++id, x, z, 0, 1, 0.1, 1, [[litter(x, z)], [square(x + 2, z), square(x, z + 2)], []]]);
      live.push(id);
    }
    // Now and then most of them go at once, as when he turns away from a wood.
    const chance = i % 23 === 0 ? 0.9 : 0.1;
    live = live.filter(q => random() > chance || !fw.g.push(q));
    fw.g = fw.g.filter(q => !fw.n.some(n => n[0] === q) || !(fw.n = fw.n.filter(n => n[0] !== q)));
  }
  if (i === 30 || i === 50) {
    fc.reset = i === 50;
    for (let k = 1; k <= 5; k++)
      fc.n.push([i + k, k * 20, 40, 2, 3, 0.4, [0, 1, 0], [0, 0.5, 0], [square(k * 20, 40)]]);
  }
  const fx = { u: [], e: [], s: [], w: [], a: [], x: [], y: [], fw, fc };
  const a = joined(fx, i / 10, 1, 1),
    b = grownIn(fx, i / 10, 1, 1);
  match(a.tris, b.tris, 'kept parts, step ' + i);
  // A litter quad's corners carry breeze.fp's feather (-1 to 1) in leaf, and its sheet's slot in u (past 2).
  quads += b.tris.filter(t => /^v,[-\d.]+ [-\d.]+ 2\.\d+ .*,[-\d.]+ -1\.000,/.test(t)).length;
  parts += a.tris.length;
  loads = b.uploads;
}
assert.ok(quads > 500, 'litter quads missing: ' + quads);
assert.ok(parts > 1000, 'too few kept parts: ' + parts);
console.log(
  `fx mesh: ${TICKS} ${scenario} ticks, ${seen} triangles the same (${most} at most), uploads ${ua} -> ${ub};`,
  `80 steps of parts coming and going, ${parts} triangles the same`
);
