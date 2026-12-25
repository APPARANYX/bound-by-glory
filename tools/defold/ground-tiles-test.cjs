// ground.lua itself, run in Fengari with stand-ins for the engine and a painter whose tiles come back on
// the next update: tiles never leave the ground to the blurry overview (Ivan 2026-12-24, "tiles randomly
// blur"). After an impact the old tile stays up until its new picture replaces it (?tileStale=0: dropped
// at once, as before); after a zoom step the cached tiles of the old level show while the new level's are
// painted (?tileFallback=0: only the overview). The old behaviour is checked too, so each flag is seen to
// restore it.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');

const HOST = `
unpack = table.unpack
math.pow = math.pow or function(a, b) return a ^ b end
local clock = 0
socket = {gettime = function() clock = clock + 1 return clock end}
vmath = {vector3 = function(x, y, z) return {x = x, y = y, z = z} end, vector4 = function() return {} end,
    quat = function() return {} end, quat_rotation_z = function() return {} end}
graphics = setmetatable({}, {__index = function(_, k) return k end})
json = {}
-- Just enough JSON for the painter's requests and headers (flat tables of numbers, strings and booleans).
function json.encode(t)
    if type(t) ~= "table" then return string.format("%q", tostring(t)) end
    local parts = {}
    for k, v in pairs(t) do
        local val = type(v) == "table" and json.encode(v) or type(v) == "string" and string.format("%q", v) or tostring(v)
        parts[#parts + 1] = string.format("%q", k) .. ":" .. val
    end
    return "{" .. table.concat(parts, ",") .. "}"
end
local REQ = {}
function json.decode(s) return assert(REQ[s], "decode of an unknown string") end
OBJECTS, PAINT = {}, {}
local n = 0
factory = {create = function(url, p) n = n + 1 local id = "go" .. n OBJECTS[id] = {z = p.z, shown = true} return id end}
go = {set_parent = function() end, set_rotation = function() end, set_scale = function() end,
    delete = function(id) OBJECTS[id] = nil end,
    set_position = function(p, id) OBJECTS[id].z, OBJECTS[id].p = p.z, p end,
    set = function(id, prop, v)
        if prop == "image" then OBJECTS[id].image = v end
        if prop == "position.z" then OBJECTS[id].z = v end
    end, get_position = function() return {x = 0, y = 0} end, get_scale = function() return {x = 1} end}
msg = {url = function(_, id) return id end, post = function(id, m) if OBJECTS[id] then OBJECTS[id].shown = m == "enable" end end}
sprite = {play_flipbook = function() end}
resource = {create_texture = function() return "tex" end, create_atlas = function() return "atlas" end, release = function() end}
-- The painter: every request answered on the next update, with its art's revision REV.
REV = 0
braid_sim = {paint = function(raw) PAINT[#PAINT + 1] = raw end}
local done = {}
function braid_sim.painted()
    local h = table.remove(done, 1)
    if h then return h, REQ[h].q end
end
-- SLOW: a painter that finishes only that many requests an update (in turn, as page-paint.js's worker does);
-- OVERVIEWS counts the overview layers asked for.
SLOW, OVERVIEWS = nil, 0
function DELIVER()
    local n = 0
    while PAINT[1] and (not SLOW or n < SLOW) do
        local raw = table.remove(PAINT, 1)
        local q = REQ[raw]
        if q.overview then OVERVIEWS = OVERVIEWS + 1 end
        local header = "h" .. raw
        REQ[header] = {q = q, size = {w = 512, h = 512, rev = REV}}
        done[#done + 1] = header
        if q.L then n = n + 1 end
    end
end
-- Requests: remember the table behind each string.
local encode = json.encode
json.encode = function(t) local s = encode(t) if type(t) == "table" then REQ[s] = t end return s end
package.preload.state = function()
    local M = {}
    function M.option(name) return FLAGS[name] or "" end
    function M.flag(name, default) local v = M.option(name) if v == "" then return default end return v ~= "0" end
    return M
end
package.preload.perf = function() return {now = function() return 0 end, add = function() end} end
`;

function game(flags) {
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const run = (text, name) => {
    const bad =
      lauxlib.luaL_loadbuffer(L, to_luastring(text), null, to_luastring(name)) || lua.lua_pcall(L, 0, 1, 0);
    if (bad) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
  };
  const call = (text, name) => {
    run(text, name);
    lua.lua_settop(L, 0);
  };
  run(
    'FLAGS = {' +
      Object.entries(flags)
        .map(([k, v]) => `${k} = "${v}"`)
        .join(', ') +
      '}',
    'flags'
  );
  run(HOST, 'host');
  run(fs.readFileSync(path.join(__dirname, 'ground.lua'), 'utf8'), 'ground.lua');
  lua.lua_setglobal(L, to_luastring('G'));
  lua.lua_settop(L, 0);
  call('G.init("root", "tile", "top", false) G.reset(1000, 1)', 'reset');
  // The view: a square of the map (metres), at dev window px a metre.
  const update = (x0, z0, side, dev) =>
    call(
      `DELIVER() G.update({{${x0}, ${z0}}, {${x0 + side}, ${z0}}, {${x0 + side}, ${z0 + side}}, {${x0}, ${z0 + side}}}, ${dev})`,
      'update'
    );
  // What shows of the ground layer, from the top: each sprite's depth, bottom up.
  const shown = () => {
    run(
      `local out = {} for _, o in pairs(OBJECTS) do if o.shown then out[#out + 1] = string.format("%.4f", o.z) end end
       table.sort(out) return table.concat(out, " ")`,
      'shown'
    );
    const s = to_jsstring(lua.lua_tostring(L, -1));
    lua.lua_settop(L, 0);
    return s.split(' ').filter(Boolean).map(Number);
  };
  const value = text => {
    run('return ' + text, 'value');
    const v = to_jsstring(lua.lua_tostring(L, -1));
    lua.lua_settop(L, 0);
    return v;
  };
  return { run: call, update, shown, value };
}

// Ground tiles (z .03) and stand-ins (just under) in view, and nothing but the overview (.01) anywhere.
const groundTiles = zs => zs.filter(z => z > 0.02 && z <= 0.03).length;
const standIns = zs => zs.filter(z => z > 0.02 && z < 0.03).length;

for (const flags of [{}, { tileStale: '0', tileFallback: '0' }]) {
  const old = flags.tileStale === '0';
  const g = game(flags);
  // Tiles at 8 px a metre (64 m each): a 100 m view wants 2 x 2 (or 3 x 3) of each layer.
  for (let i = 0; i < 40; i++) g.update(130, 130, 100, 8);
  const settled = groundTiles(g.shown());
  assert.ok(settled >= 4, 'ground tiles show: ' + settled);
  // An impact in the middle of the view.
  g.run('G.impacts({{180, 180}})', 'impact');
  g.run('G.update({{130, 130}, {230, 130}, {230, 230}, {130, 230}}, 8)', 'same frame');
  const after = groundTiles(g.shown());
  if (old)
    assert.ok(after < settled, 'old: tiles near the impact dropped (' + after + ' of ' + settled + ')');
  else assert.equal(after, settled, 'tiles near the impact stay up until their new picture');
  for (let i = 0; i < 40; i++) g.update(130, 130, 100, 8);
  assert.equal(groundTiles(g.shown()), settled, 'all painted again');
  // A zoom step: 16 px a metre (32 m tiles). The first frame has none of them.
  g.update(150, 150, 60, 16);
  const zs = g.shown();
  if (old) assert.equal(groundTiles(zs), 0, 'old: nothing but the overview after a zoom step');
  else assert.ok(standIns(zs) >= 1, 'the old level stands in under where the new tiles go: ' + zs.join(' '));
  for (let i = 0; i < 60; i++) g.update(150, 150, 60, 16);
  assert.equal(standIns(g.shown()), 0, 'no stand-ins once the view level is all there');
  console.log(old ? 'tileStale=0 tileFallback=0' : 'default', 'ok: settled', settled, 'after impact', after);
}
// The freeze (Ivan 2026-12-25): a painter slower than the battle's hits. Every impact used to forget the tiles
// asked for and ask again, so the painter's queue grew with every hit (?tileQueue=0); now it holds at most two.
// And impacts under a zoomed-in view leave the overview alone until it shows again (?overviewLazy=0: repainted).
const TILES_WAITING =
  '(function() local n = 0 for _, raw in ipairs(PAINT) do if json.decode(raw).L then n = n + 1 end end return n end)()';
for (const flags of [{}, { tileQueue: '0', overviewLazy: '0' }]) {
  const old = flags.tileQueue === '0';
  const g = game(flags);
  for (let i = 0; i < 40; i++) g.update(130, 130, 100, 8);
  g.run('SLOW, OVERVIEWS = 1, 0', 'slow');
  let most = 0;
  for (let i = 0; i < 60; i++) {
    g.run(`G.impacts({{${170 + (i % 3) * 10}, 180}})`, 'impact');
    g.update(130, 130, 100, 8);
    most = Math.max(most, +g.value(TILES_WAITING));
  }
  const overviews = +g.value('OVERVIEWS');
  if (old) assert.ok(most > 20, 'old: the painter falls behind with every hit (' + most + ' waiting)');
  else {
    assert.ok(most <= 2, 'at most two tiles with the painter: ' + most);
    assert.equal(overviews, 0, 'no overview repaint while tiles cover the view');
  }
  if (old) assert.ok(overviews > 0, 'old: the overview repainted under the tiles');
  // The hits stop: every tile painted again, nothing stale left.
  g.run('SLOW = nil', 'fast');
  for (let i = 0; i < 40; i++) g.update(130, 130, 100, 8);
  assert.equal(+g.value(TILES_WAITING), 0, 'the painter caught up');
  if (!old) {
    // Zoomed out to the overview: now it is painted again.
    for (let i = 0; i < 10; i++) g.update(0, 0, 1000, 1);
    assert.ok(+g.value('OVERVIEWS') > 0, 'the overview repainted once it shows');
  }
  console.log(
    old ? 'tileQueue=0 overviewLazy=0' : 'default',
    'ok: most waiting',
    most,
    'overview layers',
    overviews
  );
}
// A mobile view spanning four by six 32 m squares previously needed 72 slots.
{
  const g = game({ tileFit: '1', tileLog: 'all' });
  g.run(
    `
    print=function() end
    G.init("root","tile","top",true) G.reset(500,1024/500)
    for i=1,65 do
        DELIVER()
        G.update({{220,178},{292,178},{292,334},{220,334}},11.5)
    end
    assert(#PAINT==0 and G.painted==24)
  `,
    'cache pressure'
  );
}
console.log('ground-tiles-test passed');

// Freeze the initial simulation at t=0. Exercise the actual opening sheet queue with
// dummy texture loads, then replay the same mobile camera in renderer updates.
if (process.env.TILE_AUDIT === '1') {
  const exported = require('./export.cjs');
  const { bundle, roleBooks } = require('./live.cjs');
  const atlases = {},
    sheets = [];
  for (const book of roleBooks) {
    atlases[book] = require('../../braid/sprites/' + book + '/atlas.json');
    for (const side of ['us', 'ge'])
      for (const { file } of Object.values(atlases[book].factions[side].clips)) sheets.push({ book, file });
  }
  for (const scenario of ['bocage', 'meeting']) {
    const opts = {
      ...exported.labOptions(),
      ...exported.scenarios().get(scenario),
      scenario,
      seed: 7,
      destruction: true
    };
    const battle = require('node:vm').runInNewContext(bundle(opts, { sheets, atlases }), { URLSearchParams })(
      '{}'
    );
    const { setup, views, time } = JSON.parse(battle('{"peek":true,"views":2}'));
    assert.equal(setup.size, 500);
    assert.equal(setup.seed, 7);
    const men = views[0].m.map(e => '{[5]=' + e[4] + '}').join(',');
    for (const sheetStart of ['', '1']) {
      const tileFit = process.env.TILE_FIT || '';
      const g = game({ sheetStart, tileFit });
      g.run(
        `
        G.init("root","tile","top",true) G.reset(500,1024/500)
        sys = {load_resource=function() return "[]" end}
        local decode=json.decode
        json.decode=function(s) if s=="[]" then return {} end return decode(s) end
        A=(function() ${fs.readFileSync(path.join(__dirname, 'actors.lua'), 'utf8')} end)()
        A.init(1,2,3,true)
        A.sheet=function() return {} end
        A.prime({{m={${men}}}})
        warm=0
        while A.warming() do A.ahead() warm=warm+1 assert(warm<100) end
        local seen,active={},{}
        local function register(path,q)
            assert(not seen[path],path)
            seen[path],active[path]=true,q
            return path
        end
        resource.create_texture=function(path,_,pixels) return register(path,pixels) end
        resource.create_atlas=function(path,a) return register(path,assert(active[a.texture])) end
        resource.release=function(path) assert(active[path]) active[path]=nil end
        SLOW=1
        first,holes,detail=0,0,0
        function step(dev)
            local w,h=416/dev,900.5/dev
            local z=dev==3.602 and 250 or 256
            DELIVER()
            G.update({{256-w,z-h},{256+w,z-h},{256+w,z+h},{256-w,z+h}},dev)
            local flying=0
            for _,raw in ipairs(PAINT) do if json.decode(raw).L then flying=flying+1 end end
            assert(flying<=2)
            local ground,shown=0,{}
            for _,o in pairs(OBJECTS) do
                local q=assert(active[o.image])
                if q.L and o.shown then
                    local key=q.layer..":"..q.tx..":"..q.tz
                    if q.L>=12 then shown[key]=true end
                    local units=512/q.L*1024/500
                    assert(math.abs(o.p.x+512-(q.tx+.5)*units)<.001)
                    assert(math.abs(o.p.y+512-(q.tz+.5)*units)<.001)
                    if q.layer=="ground" then ground=ground+1 end
                end
            end
            if dev==3.602 and ground==8 and first==0 then first=G.painted end
            if dev==11.5 then
                detail=detail+1
                local fit=FLAGS.tileFit=="1"
                if detail>110 then
                    for x=fit and 5 or 6,fit and 6 or 9 do
                        for z=fit and 4 or 5,fit and 7 or 10 do
                            for _,layer in ipairs({"ground","over","tops"}) do
                                local k=layer..":"..x..":"..z
                                if not shown[k] then
                                    holes=holes+1
                                    if layer=="ground" and not missing then missing=k.."@"..detail end
                                end
                            end
                        end
                    end
                end
            end
        end
      `,
        'mobile'
      );
      const advance = (n, dev) => g.run(`for i=1,${n} do step(${dev}) end`, 'camera');
      advance(60, 3.602);
      const start = +g.value('G.painted');
      advance(110, 11.5);
      const mid = +g.value('G.painted');
      advance(60, 11.5);
      const churn = +g.value('G.painted') - mid;
      const next = g.value('PAINT[1] or "idle"');
      const holes = +g.value('holes');
      const missing = g.value('missing or "none"');
      console.log({
        scenario,
        time,
        sheetStart,
        tileFit,
        holes,
        missing,
        warm: +g.value('warm'),
        first: +g.value('first'),
        start,
        churn,
        next
      });
      assert.equal(+g.value('warm') > 0, !!sheetStart);
      if (tileFit === '1') {
        assert.equal(holes, 0);
        assert.equal(+g.value('first'), 8);
        assert.equal(churn, 0);
      } else assert.ok(churn > 0);
    }
  }
}
