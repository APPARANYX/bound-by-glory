-- Exercise real KTX selection and the generated world module together. The
-- payload is opaque here. Validate the logical texel coordinates at upload.
local N, P = 1254, 1256
local bytes = P*P
local pits = "/data/terrain/terrain-normandy.png"
local grass = "/data/terrain/normandy-grass.png"
local file = assert(io.open(arg[1], "rb"))
local stream = {file:read(176):byte(1,-1)}
file:close()
for i=177,176+bytes do stream[i]=0 end
hash=function(k) return k end
vmath={vector4=function(...) return {...} end}
msg={post=function() end}
graphics={TEXTURE_FORMAT_RGBA_ASTC_4X4=157, TEXTURE_FORMAT_RGBA=37, TEXTURE_TYPE_2D=1}
buffer={
    create=function() return {position={},texcoord0={}} end,
    get_stream=function(b,k) return b[k] end,
    copy_stream=function(_,_,s,offset,size) assert(s==stream and offset==176 and size==bytes) end
}
sys={
    load_resource=function(path) return path end,
    load_buffer=function() return {data=stream} end
}
image={load_buffer=function() return {width=N,height=N,buffer={}} end}

local ktx=dofile(arg[2])
package.loaded.ktx=ktx
local world=dofile(arg[3])
local function check(family,enabled,terrain,fail,stampSide,grainSide)
    local constants, captured
    local meta = {N,N,bytes}
    local index = {[pits]=meta,[grass]=meta}
    if fail=="missing" then index[pits]=nil end
    if fail=="invalid" then index[grass]={N-1,N,bytes} end
    json={decode=function() return index end}
    graphics.get_adapter_info=function() return {family=family} end
    go={set=function(target,key,val)
        if key=="u_world" then constants=val end
    end, get=function(target) return target end}
    local bound={}
    resource={
        create_texture=function(path,info)
            if fail=="upload" and path:find("grain") and info.format==157 then error("upload failed") end
            bound[path]=info
            return path
        end,
        set_buffer=function(_,mesh) captured=mesh.texcoord0 end
    }
    ktx.init(enabled,nil,true,terrain)
    for key,side in pairs({pits=stampSide,grain=grainSide}) do
        local info=bound["/braid/ktx_"..key..".texturec"]
        assert(info.width==side and info.height==side, family.." "..key.." wrong upload extent")
        local compressed=side==P or (family=="opengl" and enabled)
        assert(info.format==(compressed and 157 or 37))
    end
    for _,size in ipairs({500,800}) do
        world.reset({size=size,worldStamps={{0,0,5,4,0,0,0,N,N},{0,0,-5,4,.7,12,51,190,76}}})
        local function near(a,b) assert(math.abs(a-b)<.001, a.." vs "..b) end
        assert(constants[1]==size)
        near(captured[1]*stampSide,.5)
        near(captured[2]*stampSide,.5)
        near(captured[5]*stampSide,N-.5)
        near(captured[6]*stampSide,N-.5)
        near(captured[13]*stampSide,12+190-.5)
        near(captured[15]*stampSide,12+.5)
        near(captured[14]*stampSide,N-51-76+.5)
        for _,p in ipairs({-1.001,-.005,-.00001,0,.005,.32,.99999,1,1.00001,5.25}) do
            local f=p-math.floor(p)
            local function sample(uv,n) return math.max(.5,math.min(n-.5,uv*n)) end
            near(sample(math.min(f*constants[2],constants[3]),grainSide),sample(f,N))
        end
    end
end
check("webgpu",true,true,nil,P,P)
check("webgpu",true,true,"missing",N,P)
check("webgpu",true,true,"invalid",P,N)
check("webgpu",true,true,"upload",P,N)
check("webgpu",true,false,nil,N,N)
check("webgpu",false,true,nil,N,N)
check("opengl",true,true,nil,N,N)
print("Terrain uploads, independent fallback, reset, mirrored stamps and grass seams passed")
