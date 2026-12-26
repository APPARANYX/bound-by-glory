// fx.lua itself, run in Fengari with Defold's buffer calls checked by type (a stand-in for the engine's):
// game(flags, meshes) gives a function of a tick's effects that returns the triangles those meshes then hold.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');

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
SET = {}
go = {set = function(url, name, v) SET[tostring(url) .. tostring(name)] = v end, get = function(url) return url end}
buffer = {VALUE_TYPE_FLOAT32 = 1, VALUE_TYPE_UINT8 = 2}
-- A new buffer's memory is not cleared: it holds junk until written.
function buffer.create(n, streams)
    assert(n >= 1 and n == math.floor(n), "buffer.create: count " .. tostring(n))
    local b = {kind = "buffer", n = n, order = {}, streams = {}}
    for _, st in ipairs(streams) do
        local values = {}
        if st.type == 1 then for i = 1, n * st.count do values[i] = 7777 end end
        -- A byte stream (fx.lua init's blank art texture, 2048 x 2048 x 4): its zeros are not kept. A table of all
        -- 16.7 million of them took a gigabyte or more of the test's heap a game, and fx-glide-test makes three
        -- (it ran out of CI's 4 GB heap on #1104's 4f3d1ee). What is read back of it is what was written; unwritten, 0.
        if st.type == 2 then
            setmetatable(values, {__newindex = function(t, k, v) if v ~= 0 then rawset(t, k, v) end end,
                __index = function() return 0 end})
        end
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
    for _, k in ipairs({"v","u","n","g","e","b","f","p","s","m","w","a","t","d","x","j","k","y","l","q"}) do urls[k] = k end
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
-- What glides: each corner's place, picture and alpha, and its place and alpha a tick ago.
local glides = {}
for _, k in ipairs(WANT) do
    local from = SHOWN[k] and SHOWN[k].streams.from
    if from then
        local b = SHOWN[k].streams
        fxl.frame(NOW, 0)
        local moving = SET[k .. "u_glide"].x == 0
        for i = 0, SHOWN[k].n - 1 do
            glides[#glides + 1] = string.format("%s %d %.4f %.4f %.4f %.4f %.4f %.4f %.4f %.4f", k, moving and 1 or 0, b.position[i * 3 + 1],
                b.position[i * 3 + 2], b.rgba[i * 4 + 4], from[i * 3 + 1], from[i * 3 + 2], from[i * 3 + 3],
                b.texcoord0[i * 2 + 1], b.texcoord0[i * 2 + 2])
        end
    end
end
GLIDES = table.concat(glides, "\\n")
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
    lua.lua_getglobal(L, to_luastring('GLIDES'));
    const glides = to_jsstring(lua.lua_tostring(L, -1));
    lua.lua_settop(L, 0);
    return {
      tris: text ? text.split('\n').sort() : [],
      uploads,
      glides: glides ? glides.split('\n').map(t => t.split(' ').map((x, i) => (i ? +x : x))) : []
    };
  };
}

module.exports = { game, HOST };
