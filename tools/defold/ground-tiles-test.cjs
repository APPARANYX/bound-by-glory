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
go = {set_parent = function() end, set_rotation = function() end, set_scale = function(v,id) OBJECTS[id].scale=v end,
    delete = function(id) OBJECTS[id] = nil end,
    set_position = function(p, id) OBJECTS[id].z = p.z OBJECTS[id].pos = p end,
    set = function(id, prop, v)
        if prop == "image" then OBJECTS[id].uv=v.uvs OBJECTS[id].width=v.width OBJECTS[id].height=v.height end
        if prop == "position.z" then OBJECTS[id].z = v end
    end, get_position = function() return {x = 0, y = 0} end, get_scale = function() return {x = 1} end}
msg = {url = function(_, id) return id end, post = function(id, m) if OBJECTS[id] then OBJECTS[id].shown = m == "enable" end end}
sprite = {play_flipbook = function() end}
WRITES = 0
resource = {create_texture = function(p) return p end, create_atlas = function(p,a) return a.geometries[1] end,
    set_texture = function(tex, spec) assert(tex and spec.width==512) WRITES=WRITES+1 end,
    release = function() end}
-- The painter: every request answered on the next update, with its art's revision REV.
REV = 0
braid_sim = {paint = function(raw) PAINT[#PAINT + 1] = raw end}
local done = {}
function braid_sim.painted()
    local h = table.remove(done, 1)
    if h then return h, {} end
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
        REQ[header] = {q = q, size = {w = q.px or 512, h = q.px or 512, rev = REV}}
        if CROP and q.trim then
            assert(q.L and not q.overview and (q.layer=="over" or q.layer=="tops"))
            q.crop = {CROP, 64}
            REQ[header].size = {w=128, h=128, rev=REV}
        end
        done[#done + 1] = header
        if q.L then
            n = n + 1
            if COUNTS then COUNTS[q.layer] = (COUNTS[q.layer] or 0) + 1 end
        end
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
  if (flags.sceneDepth === '1')
    run(
      `package.preload.scene_depth=function()
    ${fs.readFileSync(path.join(__dirname, 'scene_depth.lua'), 'utf8')}
  end`,
      'depth'
    );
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

// Explorer shares the tile factory. A late decode cannot replace the active
// camera or come back after leaving the editor.
const liveLoop = fs.readFileSync(path.join(__dirname, 'live.script'), 'utf8').split('function update(self, dt)')[1];
const menuBranch = liveLoop.match(/    if self\.field then\s+vehicle_sound\.reset\(\)[\s\S]*?\n    end/);
assert(menuBranch && menuBranch[0].includes('field.update('), 'review live menu dispatch');
game({}).run(`
  package.loaded.fx={prepare_art=function() return true end}
  package.loaded.ground=G
  package.loaded.state={}
  local field=(function()
    ${fs.readFileSync(path.join(__dirname, 'field.lua'), 'utf8')}
  end)()
  local self, raw, draws = {field={phase="idle"}}, nil, 0
  local vehicle_sound={reset=function() end}
  local function draw() draws=draws+1 G.update(nil,1) end
  local function frame(q)
    raw=q
    ${menuBranch[0]}
    draw()
  end
  json.decode=function() return raw end
  local callbacks, replies, freed = {}, {}, 0
  http = {request=function(url, method, cb) callbacks[url]=cb end}
  html5 = {run=function(cmd)
    if cmd:find("braidMenu.take") then return raw and "command" or "" end
    if cmd:find("explorerCurrent") then return "ok" end
    if cmd:find("explorerReady") then table.insert(replies,cmd) return "ok" end
  end}
  resource.create_texture=function(p,t)
    assert(t.width==769 and t.height==512)
    return p
  end
  image = {TYPE_RGBA=4,TYPE_RGB=3,load_buffer=function(bytes)
    if bytes~="bad" then
      return {type=bytes=="rgb" and 3 or 4,buffer={},width=bytes=="wrong" and 768 or 769,height=512}
    end
  end}
  resource.release=function() freed=freed+1 end
  local function request(n)
    frame({action="explorerTile",id=n,url="blob:"..n,width=768,height=512,x=0,y=.125,w=.75,h=.75})
  end
  local function reply(n, bytes)
    callbacks["blob:"..n](nil, nil, {status=200,response=bytes})
    frame()
  end
  request(1) request(2) reply(1, "good")
  assert(not next(OBJECTS) and #replies==0)
  reply(2, "good")
  local id,o=next(OBJECTS)
  assert(o.pos.x==384 and o.pos.y==512 and o.z==10 and o.scale.x==1 and o.scale.y==1.5)
  assert(o.width==768 and o.height==512 and o.uv[5]==768)
  for i,bytes in ipairs({"bad","rgb","wrong"}) do
    request(3) reply(3,bytes)
    assert(OBJECTS[id] and #replies==i and replies[i]:find("false"))
  end
  for n=4,8 do
    request(n) reply(n,"good")
    if n==8 then self.field.hull=true end
    frame() frame()
    assert(not self.field.hull)
    assert(freed==2*(n-4), "released before three idle frames")
    frame()
    assert(freed==2*(n-3), "replaced tile retained in idle menu")
  end
  request(9) frame({action="explorerClose"}) reply(9,"good")
  frame()
  assert(freed==10)
  frame()
  -- Only failed uploads reply directly. Successful replies belong to the render script.
  assert(draws==0 and not next(OBJECTS) and #replies==3 and freed==12)
`, 'Explorer viewport')
console.log('Explorer camera placement, stale reply, failed decode, close and resource release passed')

// M3: observe the real sprite transforms and HUD occlusion, not just a list
// sorted in the test. Reverse roof replies and the two immutable atlas pages.
for (const mode of ['', '0', '1']) {
  const gameView = game({ sceneDepth: mode });
  gameView.run(
    `
    package.preload.scenery=function()
      ${fs.readFileSync(path.join(__dirname, 'scenery.lua'), 'utf8')}
    end
    assert((G.depth~=nil)==(FLAGS.sceneDepth=='1'))
    local quad={{80,80},{120,80},{120,120},{80,120}}
    local function step(reverse)
        if reverse then
            local a={}
            for j=#PAINT,1,-1 do a[#a+1]=PAINT[j] end
            PAINT=a
        end
        DELIVER()
        G.update(quad,2)
    end
    local function sample(reverse)
        G.reset(500,2.048,{upload=function() end})
        local a={side=128,items={{10,91,93,2,1,0,1,16,80,80,2,2}}}
        local b={side=128,items={{3,92,93,2,1,0,1,16,80,80,2,2}}}
        G.frame({setup={houses={{100,100,math.pi/2,6,2},{102,100,0,2,2}}},
            roofs={{1,0},{2,0}}, inside={0}, sceneryPages=reverse and {b,a} or {a,b}})
        for i=1,12 do step(reverse) end
        local rank={}
        for _,o in pairs(OBJECTS) do
            if o.shown and ((o.z>=.30 and o.z<.35) or (o.z>=.052 and o.z<.059)) then
                local x=math.floor(.5+(o.pos.x+512)/2.048)
                assert(not rank[x],"duplicate visible sprite")
                rank[x]=o.z
            end
        end
        assert(rank[91] and rank[92] and rank[100] and rank[102],"missing depth fixture")
        if G.depth then
            assert(rank[91]>rank[92] and rank[100]<rank[102],"arrival order leaked into depth")
        else
            assert(rank[91]==.052 and rank[92]==.052 and rank[100]==.3 and rank[102]==.3)
        end
        assert(math.abs(G.roof_cover(100,105)-.14)<1e-8,"occupied rotated roof")
        assert(G.roof_cover(104,105)==0,"outside rotated footprint")
        assert(G.roof_cover(101,100)==.52,"strongest overlapping cover")
        G.frame({inside={},roofs={{1,0},{0,1}},sceneryGone={10}})
        for i=1,8 do step(reverse) end
        assert(G.roof_cover(100,105)>.999 and G.roof_cover(103,100)==0,"exit or collapse")
        for _,o in pairs(OBJECTS) do
            assert(o.z<.052 or o.z>=.059 or o.z==rank[92],"retired prop")
        end
        return rank
    end
    local first,second=sample(false),sample(true)
    for x,z in pairs(first) do assert(second[x]==z,"reordered sprite") end
  `,
    'scene-depth'
  );
}
console.log('M3: live roofs, rotated coverage, collapse, page order and default/0/1 rollback passed');

// Zoom into a trimmed parent while the four children are still in flight.
// One child overlaps the stored image. The other three are entirely clear.
{
  const g = game({ trimTiles: '1' });
  g.run(`
    G.reset(500, 2, {upload=function() end})
    CROP=64
    resource.set_texture=function(_,spec) assert(spec.width==128) WRITES=WRITES+1 end
    function check(z, x, y, w)
        local n=0
        for _,o in pairs(OBJECTS) do
            if o.shown and math.abs(o.z-z)<.0001 then
                n=n+1
                assert(o.pos.x==x and o.pos.y==y, "wrong crop origin")
                assert(o.width*o.scale.x==w and o.height*o.scale.y==w, "stretched crop")
                for _,u in ipairs(o.uv) do assert(u>=0 and u<=128, "outside crop") end
            end
        end
        assert(n==1, "missing or duplicate crop: "..n)
    end
  `, 'crop host');
  const settle = () => {
    for (let i = 0; i < 12; i++) g.update(130, 130, 58, 8);
  };
  settle();
  g.run('check(.05,-224,-224,32) check(.25,-224,-224,32)', 'trimmed tile');
  g.update(130, 130, 58, 16);
  g.run('check(.049,-224,-224,32) check(.249,-224,-224,32)', 'clip fallback');
  settle();
  g.run('CROP=320 G.impacts({{157,157}})', 'move crop without resizing');
  settle();
  g.run('check(.05,-160,-224,32) check(.25,-160,-224,32) G.impacts({{157,157}})', 'changed origin');
  settle();
  g.run('assert(WRITES>=2) check(.05,-160,-224,32)', 'reuse unchanged crop');
}

// A late scenery reply must not restore a cleared row. Adjacent props
// share their page but remain independent through zoom, LRU and damage.
{
  const g = game({ tileKeep: '12' });
  g.run(`
    package.preload.scenery = function()
      ${fs.readFileSync(path.join(__dirname, 'scenery.lua'), 'utf8')}
    end
    G.reset(500,2.048,{upload=function() end})
    local sheet={side=512,items={}}
    for i=1,3 do
        sheet.items[i]={i,100+i,212,2,1,0,i,16,128,80,(i-1)*132+2,2}
    end
    local released=0
    resource.release=function(p)
        if type(p)=="string" and p:find("/props") then released=released+1 end
    end
    local atlas=resource.create_atlas
    local made=0
    resource.create_atlas=function(p,a)
        if p:find("/props") then
            made=made+1
            assert(#a.animations==2 and a.animations[2].frame_start==2)
        end
        return atlas(p,a)
    end
    G.frame({sceneryPages={sheet}})
    G.update(nil,1)
    G.frame({sceneryGone={2}})
    DELIVER() G.update(nil,1)
    local first,last,count=nil,nil,0
    for id,o in pairs(OBJECTS) do
        if o.z==.052 then
            count=count+1
            assert(o.scale.x==2.048/16)
            if o.pos.x==101*2.048-512 then first=id end
            if o.pos.x==103*2.048-512 then last=id end
        end
    end
    assert(count==2 and first and last)
    for i=1,24 do
        DELIVER()
        G.update({{92,202},{108,202},{108,218},{92,218}},i%2==1 and 8.45 or 13.75,i%2==1)
        assert(OBJECTS[first].shown and OBJECTS[last].shown)
    end
    G.frame({sceneryGone={3}})
    assert(not OBJECTS[last] and OBJECTS[first] and released==0 and made==1)
    G.reset(500,2.048)
    for i=1,4 do G.update(nil,1) end
    assert(not OBJECTS[first] and released==1)
  `, 'scenery');
  console.log('Persistent props: late reply, zoom, independent retirement and shared page release passed');
}

// The Shingle: rotate through the two observed levels with one reply per frame.
// Probe interior points in each transparent layer, not just total cache occupancy.
{
  const g = game({});
  g.run(`
    G.reset(500,2.048,{upload=function() end})
    SLOW=1
    function copies(x,z,top)
      local n=0
      for _,o in pairs(OBJECTS) do
        if o.shown and (o.z > .1)==top and o.pos and
          math.abs(x*2.048-512-o.pos.x)<(o.width or 512)*.5*o.scale.x and
          math.abs(z*2.048-512-o.pos.y)<(o.height or 512)*.5*o.scale.y then n=n+1 end
      end
      return n
    end
  `, 'coverage');
  for (let i=0;i<50;i++) g.update(320,128,90,13.75);
  for(const dev of [8.25,13.75,8.25,13.75]) {
    const side=dev<10?144:90;
    for(let i=0;i<35;i++) {
      g.update(365-side/2,173-side/2,side,dev);
      g.run(`for x=330,401,17 do for z=142,208,17 do for _,top in ipairs({false,true}) do
          local n=copies(x,z,top)
          assert(n==1, 'coverage '..n..' at '..x..','..z)
      end end end`, 'zoom '+dev+' frame '+i);
    }
  }
  g.run('G.impacts({{365,173,1}})', 'impact');
  for(let i=0;i<40;i++) g.update(320,128,90,13.75);
  assert.ok(+g.value('WRITES')>0, 'same-key impact must refresh the existing texture');
  console.log('Shingle: single coverage through four zoom changes and in-place impact refresh');
}

// Mission 1. Approximate the logged view bounds as rectangles, with no
// movement or impacts so that all return traffic is due to zoom alone.
{
  const g = game({});
  g.run(`
    G.reset(500,2.048,{upload=function() end})
    SLOW=1
    function camera(wide)
      DELIVER()
      local x,z,r,b,d=122,93,219,344,13.75
      if wide then x,z,r,b,d=114,14,271,423,8.45 end
      G.update({{x,z},{r,z},{r,b},{x,b}},d,wide)
    end
    function checkZoom()
      local count=0
      for _,o in pairs(OBJECTS) do
        if o.width==512 and (o.z==.05 or o.z==.25) then count=count+1 end
      end
      assert(count<=112, "cache overflow "..count)
      for id,o in pairs(original) do
        if OBJECTS[id]~=o or not o.shown then lost=true end
      end
      for _,x in ipairs({117,184,266}) do
        for _,z in ipairs({19,215,416}) do
          local under,above=0,0
          for _,o in pairs(OBJECTS) do
            if o.shown and o.pos and math.abs(x*2.048-512-o.pos.x)<o.width*.5*o.scale.x
              and math.abs(z*2.048-512-o.pos.y)<o.height*.5*o.scale.y then
              if o.z>.1 then above=above+1 else under=under+1 end
            end
          end
          assert(under==1 and above==1, "coverage at "..x..","..z.." was "..under.."/"..above)
        end
      end
    end
    for i=1,90 do camera(false) end
    original={}
    for id,o in pairs(OBJECTS) do if o.shown then original[id]=o end end
    initial=G.painted
    for i=1,70 do camera(true) checkZoom() end
    wide=G.painted
    for i=1,90 do camera(false) end
    back=G.painted
    for i=1,2 do
      for j=1,5 do camera(true) checkZoom() end
      for j=1,5 do camera(false) end
    end
  `, 'Shingle right-click');
  const [initial, wide, back, total] = ['initial','wide','back','G.painted'].map(k => +g.value(k));
  console.log('Shingle zoom paints: initial',initial,'edges',wide-initial,'return',back-wide,'two repeats',total-back);
  assert.equal(initial,72);
  assert.equal(back,wide,'right-click release should reuse every original tile');
  assert.equal(total,back,'repeated stationary zoom should need no new paints');
  assert.equal(+g.value('lost and 1 or 0'),0,'original sprites must stay visible throughout');
  assert.ok(wide>initial && wide<=112,'only paint new edges within the existing limit');
  g.run(`
    camera(true)
    G.impacts({{184,215,1}})
    for i=1,80 do camera(true) end
    checkZoom()
    assert(WRITES>0 and not lost, "a hit while zoomed must refresh in place")
    camera(false)
    local before=G.painted
    for i=1,10 do
      DELIVER()
      G.update({{114,14},{271,14},{271,423},{114,423}},8.45)
    end
    assert(G.painted>before, "a map camera still selects its own level")
  `, 'damage and map camera');
}

// A material can arrive with the first overview layer. Hold the other replies
// across updates, then fail or advance one layer without repainting its peers.
for (const mesh of [false, true]) {
  for (const mode of ['steady', 'error', 'wait', 'stale', 'missing']) {
    const g = game({});
    g.run(
      `
      local mode = "${mode}"
      local surface = ${mesh ? '{upload=function() end}' : 'nil'}
      G.reset(500, 2.048, surface)
      local pending = {}
      calls = {ground=0, over=0, tops=0}
      function braid_sim.paint(raw)
        local q = json.decode(raw)
        if q.overview then
          calls[q.layer] = calls[q.layer] + 1
          table.insert(pending, q)
        end
      end
      local allowed
      function braid_sim.painted()
        if not allowed or not pending[1] then return end
        allowed = false
        local q = table.remove(pending, 1)
        local h = {q=q, size={w=512, h=512, rev=1}}
        if q.layer=="over" and calls.over==1 then
          if mode=="error" then h.error="fixture" end
          if mode=="wait" then h.wait=true end
          if mode=="stale" then h.size.rev=0 end
          if mode=="missing" then return h end
        end
        return h, {}
      end
      for i=1,12 do allowed=true G.update(nil,1) end
    `,
      'staggered overview'
    );
    assert.equal(g.value('tostring(G.ready)'), 'true');
    assert.equal(+g.value('G.rev'), 1);
    assert.equal(+g.value('calls.ground'), 1, mode + ' ground');
    assert.equal(+g.value('calls.tops'), 1, mode + ' tops');
    assert.equal(+g.value('calls.over'), mode === 'steady' ? 1 : 2, mode + ' over');
  }
}
// HTML5 dispatches one layer per frame. A missing first picture must not
// starve the other two, even if the page has to retry several times.
for (const pace of ['1', '0']) {
  const g = game({ tilePace: pace });
  g.run(
    `
    braid_sim = nil
    local encode = json.encode
    local layer
    json.encode = function(q)
      if type(q)=="table" and q.overview then layer=q.layer end
      return encode(q)
    end
    sequence = ""
    local seen = 0
    html5 = {run=function()
      sequence = sequence .. layer .. " "
      if layer=="ground" then
        seen = seen + 1
        if seen <= 3 then return encode({need={"sheet"}}) end
      end
      return encode({url="data:image/png;base64,AA==", rev=2})
    end}
    image = {load_buffer=function() return {width=512,height=512,buffer={}} end}
    for i=1,14 do G.update(nil,1) end
  `,
    'page overview retry'
  );
  assert.equal(g.value('sequence'), 'ground over tops ground ground ground ');
  assert.equal(g.value('tostring(G.ready)'), 'true');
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
// Retained terrain: no ground tile requests even under impacts, slow delivery or zoom.
// Separate counts for the overlay prevent a disabled painter from passing the check.
for (const retained of [false, true]) {
  const g = game({});
  g.run(
    `
    uploads, base, detail, other = 0,0,0,0
    local paint = braid_sim.paint
    braid_sim.paint = function(raw)
        local q = json.decode(raw)
        if q.layer == "ground" then
            if q.overview then base = base+1 else detail = detail+1 end
        elseif q.L then other = other+1 end
        paint(raw)
    end
    mesh = {upload = function() uploads = uploads+1 end}
    G.reset(500,2.048,${retained ? 'mesh' : 'nil'})
    SLOW = 1
  `,
    'mesh'
  );
  for (const zoom of [1, 8, 16, 32, 8, 1]) {
    for (let i = 0; i < 30; i++) {
      if (i === 12) g.run('G.impacts({{170,180}})', 'impact');
      g.update(150, 150, Math.min(320, 640 / zoom), zoom);
      assert.ok(+g.value(TILES_WAITING) <= 2);
    }
  }
  const count = +g.value('detail');
  assert.ok(+g.value('other') > 0);
  if (retained) {
    assert.equal(count, 0);
    assert.equal(+g.value('uploads'), 1);
    assert.equal(+g.value('base'), 1);
    g.run('G.reset(1000,1.024,mesh)', 'restart');
    for (let i = 0; i < 8; i++) g.update(0, 0, 500, 1);
    assert.equal(+g.value('uploads'), 2);
    g.run('REV=1 G.impacts({{170,180}})', 'new material');
    for (let i = 0; i < 16; i++) g.update(0, 0, 500, 1);
    assert.equal(+g.value('uploads'), 3);
  } else assert.ok(count > 0);
  console.log(retained ? 'mesh' : 'control', 'ground detail asks', count);
}
for (const enabled of ['0', '1']) {
  const g = game({ worldMesh: '1', breakableMesh: enabled });
  g.run('G.reset(500,2.048,{upload=function() end})', 'mesh');
  for (let i = 0; i < 32; i++) g.update(100, 100, 70, 16);
  assert.equal(g.shown().includes(0.045), enabled === '0');
  assert.ok(g.shown().includes(0.05));
  g.update(0, 0, 500, 1);
  assert.ok(g.shown().includes(0.045));
}

// A cleared lane must not reveal the obsolete obstacle on the overview,
// including while panning into unrelated missing tiles. Use both web defaults
// and the explicit tiled-ground fallback.
for (const mesh of [true, false]) {
  const g = game(mesh ? {} : { worldMesh: '0' });
  g.run('G.reset(500, 2.048, ' + (mesh ? '{upload=function() end}' : 'nil') + ')', 'campaign');
  const settle = () => {
    for (let i = 0; i < 52; i++) g.update(60, 155, 100, 16);
  };
  settle();
  for (const tag of ['placed', 'road']) {
    g.run(`COUNTS={} OVERVIEWS=0 G.impacts({{106,206,40,{${tag}="11",extent=13}}})`, tag);
    settle();
    assert.equal(+g.value('COUNTS.ground or 0'), 0);
    assert.equal(+g.value('COUNTS.tops or 0'), 0);
    assert.equal(+g.value('COUNTS.over or 0'), 2);
    assert.equal(+g.value('OVERVIEWS'), 0);
    assert(!g.shown().includes(0.045), 'old obstacle overview still visible');
    g.update(87, 155, 100, 16);
    assert(!g.shown().includes(0.045), 'old obstacle returned on camera movement');
    settle();
  }
  // An obstacle reply already in flight at the time of clearance must
  // never overwrite the new state. Each intersecting tile is retried once.
  g.run('COUNTS={} G.impacts({{106,206,42,{placed="11",extent=13}}})', 'place');
  g.update(60, 155, 100, 16);
  assert.equal(+g.value(TILES_WAITING), 2);
  g.run('G.impacts({{106,206,43,{road="11",extent=13}}})', 'clear while painting');
  settle();
  assert.equal(+g.value('COUNTS.over or 0'), 4);
  assert.equal(+g.value('COUNTS.tops or 0'), 0);
  assert.equal(+g.value('COUNTS.ground or 0'), 0);
  for (let i = 0; i < 8; i++) g.update(0, 0, 500, 2);
  assert(g.shown().includes(0.045) && +g.value('OVERVIEWS') > 0, 'map overview did not refresh');
  console.log('Campaign lane: two obstacle tiles, no stale overview. Mesh:', mesh);
}

// At 3840 x 2160 and 75 m ahead the nearest level needs 11 x 7 x 2 slots.
// Hold the camera still. A settled view has painted every visible tile just once.
{
  const g = game({});
  g.run('COUNTS={} G.reset(500,2.048,{upload=function() end})', 'mesh');
  const dev = (2160 * 0.8) / 75,
    x = 250 - 1920 / dev;
  const frame = `DELIVER() G.update({{${x},231.25},{${500 - x},231.25},{${500 - x},325},{${x},325}},${dev})`;
  for (let i = 0; i < 90; i++) g.run(frame, 'stationary 4K');
  assert.equal(+g.value('COUNTS.over'), 24);
  assert.equal(+g.value('COUNTS.tops'), 24);
  assert.equal(+g.value(TILES_WAITING), 0, 'settled 4K view has no pending tiles');
}

// Native replies can arrive after the new painter starts.
{
  const g = game({});
  g.run(
    `
    RECEIVED = 0
    G.art = function(a, pixels) if pixels then RECEIVED = RECEIVED + 1 end end
    G.ask_art({key="woodland"})
    G.reset(500, 2.048)
    G.ask_art({key="woodland"})
    DELIVER()
    G.update(nil, 1)
  `,
    'pending art on restart'
  );
  assert.equal(+g.value('RECEIVED'), 1, 'only current battle accepts the sheet');
}
// A previous map can finish after the same keys are requested on a new map.
// A late overview must not advance the new material revision or enable stale layers.
for (const mesh of [false, true]) {
  const g = game({});
  g.run(`
    local surface = ${mesh ? '{upload=function() end}' : 'nil'}
    local function request()
      G.ask_crops({key="same"})
      G.ask_water({key="same"})
    end
    crops, water = 0, 0
    G.crops = function() crops = crops + 1 end
    G.water = function() water = water + 1 end
    G.reset(500, 2.048, surface)
    request()
    G.update(nil, 1)
    REV = 7
    DELIVER()
    G.reset(1000, 1.024, surface)
    request()
    REV = 0
    G.update(nil, 1)
  `, 'old replies after reset');
  assert.equal(+g.value('crops'), 0, 'old crop texture leaked across reset');
  assert.equal(+g.value('water'), 0, 'old water texture leaked across reset');
  assert.equal(+g.value('G.rev'), 0, 'old overview advanced the new material revision');
  assert.deepEqual(g.shown(), [], 'old terrain visible after reset');
  for (let n = 0; n < 8; n++) g.update(0, 0, 500, 1);
  assert.equal(+g.value('crops'), 1);
  assert.equal(+g.value('water'), 1);
  assert.equal(g.value('tostring(G.ready)'), 'true');
}
// A differently sized map needs a new mask. Rebind every mesh before releasing
// the old texture with the ground's deferred queue, including across resets.
for (const flags of [{}, { tileRelease: '0' }]) {
  const gameHost = game(flags);
  const crops = fs.readFileSync(path.join(__dirname, 'crops.lua'), 'utf8');
  gameHost.run(
    `
 package.loaded.ground=G
 local C=(function()
 ${crops}
 end)()
 local released, bindings = {}, {}
 function resource.create_texture(name) return name end
 function resource.set_texture() reused = reused + 1 end
 function resource.release(texture)
   assert(not released[texture])
   for _,current in pairs(bindings) do assert(current~=texture) end
   released[texture]=true
   count=count+1
 end
 function go.set(url,k,v) if k=="texture0" then bindings[url]=v end end
 buffer={get_stream=function() return setmetatable({},{__index=function() return 0 end}) end}
 count,reused=0,0
 C.init({"a","b"},"c","d")
 local function image(gen,px)
   C.reset(4,true)
   C.arrived({gen=gen,px=px},{})
   assert(bindings.a and bindings.a==bindings.b and bindings.a==bindings.c and bindings.a==bindings.d)
 end
 image(1,256)
 local first=bindings.a
 image(2,256)
 assert(reused==1 and bindings.a==first)
 image(3,512)
 assert(bindings.a~=first)
 C.arrived({gen=1,px=256},{})
 assert(bindings.a~=first)
 for i=4,13 do image(i,i%2==0 and 256 or 512) end
 G.reset(500,1)
 `,
    'crop swaps'
  );
  for (let n = 0; n < 3; n++) {
    assert.equal(+gameHost.value('count'), 0, 'active crop texture released too early');
    gameHost.update(40, 40, 100, 8);
  }
  assert.equal(+gameHost.value('count'), flags.tileRelease === '0' ? 0 : 11, 'old crop mask leaked on resize');
}
// The desktop queue may return a header alone. Exercise the installed
// callback through ground.update, including a genuinely empty crop mask.
{
  const host = game({ cropRuns: '1' });
  host.run(
    `
    local pending = {}
    function braid_sim.paint(raw)
        local q=json.decode(raw)
        if q.crops then
            local rows=q.crops.gen==1 and {0,128,256,-128} or {}
            pending[#pending+1]=json.encode({q=q,cropRuns=rows})
        end
    end
    function braid_sim.painted() return table.remove(pending,1) end
    replies=0
    G.crops=function(q,pixels,err,rows)
        replies=replies+1
        assert(not pixels and not err and q.gen==replies and rows)
        if replies==1 then assert(#rows==4 and rows[4]==-128) else assert(#rows==0) end
    end
    for i=1,2 do G.ask_crops({px=256,gen=i,runs=true}) end
    `,
    'desktop row headers'
  );
  host.update(40, 40, 100, 8);
  assert.equal(+host.value('replies'), 2);
}
console.log('ground-tiles-test passed');
