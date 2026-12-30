// Run with node tools/defold/actor-reload-test.cjs. Simulate Defold keeping released
// resources registered while another sprite still references the old atlas.
const fs = require('node:fs');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const L = lauxlib.luaL_newstate();
lualib.luaL_openlibs(L);
function run(code) {
  if (lauxlib.luaL_dostring(L, to_luastring(code))) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
}
run(`
package.loaded.state = {flag=function(k) return k ~= 'sheetAhead' end, ppm=1, camrot=0}
package.loaded.perf = {now=function() return 0 end, add=function() end}
socket = {gettime=function() return 0 end}
vmath = {quat_rotation_z=function() return {} end, vector4=function() return {} end, vector3=function() return {} end, quat=function() return {} end}
sys = {load_resource=function(path) return path end}
json = {decode=function()
    local t = {}
    for i=1,12 do t[i]={png='p', cell=128, cols=16, frames=1, texel=1, px=1} end
    return t
end}
image = {load_buffer=function() return {width=2048, height=2048} end}
graphics = {}
go = setmetatable({}, {__index=function() return function() end end})
factory = {create=function() return {} end}
msg = {url=function(_,id) return id end, post=function() end}
sprite = {play_flipbook=function() end}
local registered, active = {}, {}
local function create(path)
    assert(not registered[path], 'duplicate resource '..path)
    registered[path],active[path]=true,true
    return path
end
resource = {create_texture=create, create_atlas=create, release=function(path)
    assert(active[path], 'double release')
    active[path]=nil
end}
function check()
    local n=0
    for _ in pairs(active) do n=n+1 end
    assert(n==20, 'expected 10 texture/atlas pairs')
end
`);
run('actors = (function()\n' + fs.readFileSync(__dirname + '/actors.lua', 'utf8') + '\nend)()');
run(`
actors.init({}, {}, {}, true)
local function draw(id)
    actors.ahead()
    local view={m={{id, 1, 1, 1, id, 0, 0, 1, 0, 0, 0, -1}}}
    actors.draw({view,view},0)
end
for pass=1,10 do
    for id=1,12 do draw(id) end
    local n,bytes=actors.stats()
    assert(n==10 and bytes==160*1024*1024)
    check()
end
`);
// Keep the demand budget independent from speculative preloading. Use 4 MiB sheets.
run(`
json.decode = function(p)
    local t={}
    for i=1,100 do
        t[i] = p=="/data/ahead.json" and i or {png=i, cell=1024, cols=1, frames=1}
    end
    return t
end
image.load_buffer=function() return {width=1024, height=1024} end
resource.create_texture=function(p) return p end
resource.create_atlas=resource.create_texture
`);
for (const [mobile, lean, goal] of [
  [true, true, 80],
  [true, false, 120],
  [false, true, 300]
]) {
  run(`
    package.loaded.state.flag=function(k,d) if k=="leanActors" then return ${lean} end return d end
    local a=(function()\n${fs.readFileSync(__dirname + '/actors.lua', 'utf8')}\nend)()
    a.init(nil,nil,nil,${mobile})
    for i=1,110 do a.ahead() end
    local _, before=a.stats()
    assert(before==${goal}*1048576)
    a.sheet(99)
    local _, after=a.stats()
    assert(after==before+4*1048576)
  `);
}
console.log('Actor sheet eviction, reload, mobile and desktop preloading and on-demand access passed');
