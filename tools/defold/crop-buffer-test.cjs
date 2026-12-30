// Actual Defold crop upload path, with byte streams and a strict buffer-copy mock.
const fs = require('node:fs');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const L = lauxlib.luaL_newstate();
lualib.luaL_openlibs(L);
const source = fs.readFileSync(require.resolve('./crops.lua'), 'utf8');
const script = `
local request, result
local ground = {ask_crops=function(q) request=q end}
local direct = true
package.loaded.ground=ground
package.loaded.state={flag=function(k,d) if k=="cropRuns" then return direct end return d end}
hash=function(x) return x end
html5={}
socket={gettime=function() return 1 end}
vmath={vector4=function() return {} end}
go={set=function() end}
msg={post=function() end}
graphics={}
resource={create_texture=function(_,info,p) result=p return "mask" end,
          set_texture=function(_,info,p) result=p end}
buffer={
 create=function(n,stream)
    assert(stream[1].name=="rgba" and stream[1].count==4)
    return {n=n}
 end,
 get_stream=function(b,k) assert(k=="rgba") return b end,
 copy_buffer=function(to,i,from,j,n)
    assert(i>=0 and i+n<=to.n and j>=0 and j+n<=from.n)
    if to==from then assert(i>=j+n) end
    for k=1,n*4 do to[i*4+k]=assert(from[j*4+k]) end
 end
}
local crops=(function()
${source}
end)()
local function ask()
    crops.reset(32,true)
    crops.frame(0,{},1,1,{},0)
    assert(request.px==256)
end
crops.init({1},2,3)
ask()
assert(request.runs)
local old=request
ask()
ground.crops(old,nil,nil,{0,1})
assert(not result)
ground.crops(request,nil,nil,{1,-2,259,3})
for i=0,256*256-1 do
    local grain=i>=259 and i<=261
    local grass=i==1 or i==2
    local p=i*4
    assert(result[p+1]==(grain and 255 or 0) and result[p+2]==(grass and 255 or 0))
    assert(result[p+3]==0 and result[p+4]==((grain or grass) and 255 or 0))
end
ask()
ground.crops(request,nil,nil,{})
assert(result[8]==0 and result[1040]==0)
html5=nil
crops.init({1},2,3)
ask()
assert(request.runs)
ground.crops(request,nil,nil,{0,128,256,-128})
assert(result[1]==255 and result[512]==255 and result[516]==0 and result[1026]==255)
direct=false
crops.init({1},2,3)
ask()
assert(not request.runs)
`;
if (lauxlib.luaL_dostring(L, to_luastring(script))) throw Error(to_jsstring(lua.lua_tostring(L, -1)));
lua.lua_close(L);
console.log('Crop texture bytes, reset, empty rows and rollback passed');
