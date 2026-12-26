-- Exercise the generated actor cache with 4 MiB logical sheets.
local root = arg[1]
local MIB = 1024*1024
local list, sheets = {}, {}
for i=1,100 do
    list[i]=i
    sheets[i]={cell=1024,frames=1,cols=1,png=i}
end
local rollback = false
package.loaded.state = {
    flag=function(_, default) return default end,
    option=function() return rollback and "0" or "" end
}
package.loaded.perf = {now=function() return 0 end,add=function() end}
package.loaded.ktx = {create=function(_,id)
    return id,{width=1024,height=1024,payload=id~=1 and MIB or nil}
end}
socket={gettime=function() return 0 end}
vmath={vector4=function() return {} end}
sys={load_resource=function(name) return name end}
json={decode=function(name) return name=="/data/sheets.json" and sheets or list end}
resource={create_atlas=function(path) return path end,release=function() end}
go={PLAYBACK_NONE=0}
local function test(mobile, old, target)
    rollback=old
    local actor=dofile(root.."/actors.lua")
    actor.init(nil,nil,nil,mobile)
    for i=1,110 do actor.ahead() end
    local logical,limit,payload=actor.memory()
    assert(logical==target*MIB and limit==(mobile and 160 or 400)*MIB)
    assert(payload==(target/4+3)*MIB)
    actor.sheet(99)
    assert(actor.memory()==(target+4)*MIB)
end
test(true,false,80)
test(true,true,120)
test(false,false,300)
print("Actor cache: 80/120 mobile, 300 desktop, mixed PNG + ASTC bytes, on-demand load passed")
