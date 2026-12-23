// ?fogBuffers (fogmesh.lua, S4a of the perf loop): the fog shade's meshes keep their buffers. Run in Fengari on
// the bundle's own fog shades (metropolitan, the heaviest, and meeting), every moment that brings a new one, as
// live.script's send_fx fills fogv, fogp and fogt: the triangles each mesh then draws are exactly the old way's
// (?fogBuffers=0), and the buffers made and values written for it, before and after, are printed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const { bundle, roleBooks } = require('./live.cjs');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

// The wiring: send_fx's fills go through fogmesh.lua with the flag, and the export installs it.
const live = read('live.script');
assert.match(live, /local fogmesh = require "fogmesh"/);
assert.match(live, /fogmesh\.fill\(id, go\.get\("#" \.\. id, "vertices"\), list, stride, s\.ppm, FOG_BUFFERS\)/);
assert.match(live, /FOG_BUFFERS = s\.flag\("fogBuffers", true\)/);
assert.match(read('live.cjs'), /'fogmesh\.lua',/);

// Defold's buffer calls, counted: buffers made, values written, and what each mesh shows (its triangles with area).
const HOST = `
hash = function(k) return k end
MADE, MADE_BYTES, WRITES = 0, 0, 0
buffer = {VALUE_TYPE_FLOAT32 = 1}
function buffer.create(n, streams)
    assert(n >= 1 and n == math.floor(n), "buffer.create: count " .. tostring(n))
    MADE = MADE + 1
    for _, st in ipairs(streams) do MADE_BYTES = MADE_BYTES + n * st.count * 4 end
    local b = {n = n, streams = {}}
    for _, st in ipairs(streams) do
        local data = {}
        for i = 1, n * st.count do data[i] = 7777 end -- junk until written
        b.streams[st.name] = setmetatable({}, {__index = data, __newindex = function(_, k, v)
            assert(k >= 1 and k <= n * st.count, "write past the buffer")
            WRITES = WRITES + 1
            data[k] = v
        end})
    end
    return b
end
function buffer.get_stream(b, name) return assert(b.streams[name]) end
resource = {}
SHOWN = {}
function resource.set_buffer(target, b)
    local pos, tc, out = b.streams.position, b.streams.texcoord0, {}
    for t = 0, math.floor(b.n / 3) - 1 do
        local p = {}
        for i = t * 3, t * 3 + 2 do p[#p + 1] = {pos[i * 3 + 1], pos[i * 3 + 2], pos[i * 3 + 3], tc[i * 2 + 1], tc[i * 2 + 2]} end
        local area = (p[2][1] - p[1][1]) * (p[3][2] - p[1][2]) - (p[3][1] - p[1][1]) * (p[2][2] - p[1][2])
        for _, c in ipairs(p) do assert(c[3] == 0, "z must be 0") end
        if area ~= 0 then
            local s = {}
            for _, c in ipairs(p) do s[#s + 1] = string.format("%.4f %.4f %.4f %.4f", c[1], c[2], c[4], c[5]) end
            out[#out + 1] = table.concat(s, ",")
        end
    end
    table.sort(out)
    SHOWN[target] = table.concat(out, ";")
end
`;
function host(reuse) {
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const run = text => {
    if (lauxlib.luaL_dostring(L, to_luastring(text))) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
  };
  run(HOST);
  run(`FOGMESH = (function() ${read('fogmesh.lua')} end)()`);
  const num = name => (lua.lua_getglobal(L, to_luastring(name)), lua.lua_tonumber(L, -1));
  return {
    // One moment's shade into the three meshes, as send_fx does; what they show after.
    fill(f, U) {
      for (const [id, key, stride] of [['fogv', 'v', 2], ['fogp', 'p', 2], ['fogt', 't', 3]]) {
        lua.lua_getglobal(L, to_luastring('FOGMESH'));
        lua.lua_getfield(L, -1, to_luastring('fill'));
        lua.lua_pushstring(L, to_luastring(id));
        lua.lua_pushstring(L, to_luastring(id));
        const a = f && f[key];
        if (a && a.length) {
          lua.lua_createtable(L, a.length, 0);
          a.forEach((x, i) => (lua.lua_pushnumber(L, x), lua.lua_rawseti(L, -2, i + 1)));
        } else lua.lua_pushnil(L);
        lua.lua_pushnumber(L, stride);
        lua.lua_pushnumber(L, U);
        lua.lua_pushboolean(L, reuse);
        if (lua.lua_pcall(L, 6, 0, 0)) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
        lua.lua_settop(L, 0);
      }
      run('RESULT = (SHOWN.fogv or "") .. "|" .. (SHOWN.fogp or "") .. "|" .. (SHOWN.fogt or "")');
      lua.lua_getglobal(L, to_luastring('RESULT'));
      const out = to_jsstring(lua.lua_tostring(L, -1));
      lua.lua_settop(L, 0);
      return out;
    },
    made: () => num('MADE'),
    bytes: () => num('MADE_BYTES'),
    writes: () => num('WRITES')
  };
}

// The bundle's fog shades for a played man in the player view (live.script's request at 1440 x 900).
const atlases = {},
  sheets = [];
for (const book of roleBooks) {
  atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
  for (const side of ['us', 'ge'])
    for (const c of Object.values(atlases[book].factions[side].clips)) sheets.push({ book, file: c.file, clip: c });
}
function shades(scenario, man, ticks) {
  const opts = { ...require('./export.cjs').labOptions(), scenario, seed: 7, destruction: true, trueFlight: true };
  const tick = vm.runInNewContext(bundle(opts, { sheets, atlases }))('{}');
  const out = [];
  let fog = null;
  for (let i = 0; i < ticks; i++) {
    const pl = { now: i * 100, next: i === 0, id: i === 0 ? man : undefined, mz: i > 2 && i % 8 < 5 ? 1 : 0, turn: i % 5 === 0 ? 0.25 : 0 };
    const f = JSON.parse(tick(JSON.stringify({ pl, views: 6, fogReuse: true, fog: 111, fogEach: true })));
    // take_frame: 1 is the moment before's shade; a new one is filled when it changes.
    for (const v of f.views || []) {
      const s = v.f === 1 ? fog : v.f || null;
      if (s !== fog) out.push(s);
      fog = s;
    }
  }
  return out;
}

const cases = [
  ['metropolitan', 'us-s2-m1', 12],
  ['meeting', 'us-s0-m1', 12]
];
for (const [scenario, man, ticks] of cases) {
  const list = shades(scenario, man, ticks);
  // Then he leaves the view (no shade), and comes back: the meshes empty, and fill again.
  list.push(null, null, list[list.length - 1], list[0]);
  const U = 1024 / 500; // s.ppm: both maps are 500 m
  const before = host(false),
    after = host(true);
  let tris = 0;
  list.forEach((f, i) => {
    const a = before.fill(f, U),
      b = after.fill(f, U);
    assert.equal(b, a, `${scenario} moment ${i}: the meshes show other triangles`);
    tris += a ? a.split(/[;|]/).filter(Boolean).length : 0;
  });
  const n = list.length;
  console.log(
    `${scenario} (${man}): ${n} shades filled, ${Math.round(tris / n)} triangles each; same triangles drawn. ` +
      `Buffers made ${before.made()} -> ${after.made()}, values written ${(before.writes() / n / 1000).toFixed(1)}k -> ` +
      `${(after.writes() / n / 1000).toFixed(1)}k a shade (-${(100 - (100 * after.writes()) / before.writes()).toFixed(0)}%), ` +
      `new buffer memory ${(before.bytes() / n / 1024).toFixed(1)} KB -> ${(after.bytes() / n / 1024).toFixed(1)} KB a shade`
  );
  assert.ok(after.made() <= 3 * 6, 'the kept buffers grow a few times, not once a shade');
  assert.ok(after.writes() < before.writes());
}
console.log('fogmesh-test: ok');
