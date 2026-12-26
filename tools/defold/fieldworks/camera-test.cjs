// Exercise actual Lua with no device or browser.
const fs = require('node:fs');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const L = lauxlib.luaL_newstate();
lualib.luaL_openlibs(L);
const test = `
hash=function(s)return s end
msg={post=function()end}
vmath={vector3=function(...)return {...} end}
go={set_position=function(v)pos=v end,set_scale=function(v)scale=v end}
${fs.readFileSync(__dirname + '/project/camera.script', 'utf8')}
local state={}
init(state)
assert(scale[1]==13 and pos[1]+140*13==720 and pos[2]+204*13==480)
local function world(x,y) return (x-pos[1])/scale[1],(y-pos[2])/scale[2] end
local x,y=world(525,390)
local function fingers(dx)
    on_input(state,"touch",{touch={{x=425-dx,y=390},{x=625+dx,y=390}}})
end
fingers(0)
for i=1,40 do
    fingers(100)
    local u,v=world(525,390)
    assert(scale[1]==26 and math.abs(u-x)+math.abs(v-y)<.0001)
    fingers(0)
end
on_input(state,"touch",{touch={{x=425,y=390,released=true},{x=625,y=390,released=true}}})
local u,v=world(525,390)
assert(math.abs(u-x)+math.abs(v-y)<.0001)
on_input(state,"map",{pressed=true})
assert(scale[1]==1.92 and math.abs(pos[2])<.001)
`;
if (lauxlib.luaL_dostring(L, to_luastring(test))) throw Error(to_jsstring(lua.lua_tostring(L, -1)));
console.log('Camera midpoint and return passed after 40 pinch cycles');
