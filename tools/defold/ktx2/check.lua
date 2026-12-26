-- Exercise the real reader with mocked Defold bindings and a generated 6x5 fixture.
local file = assert(io.open(arg[1], "rb"))
local bytes = file:read("*a")
file:close()
local name, calls, binds = "/data/test.png", 0, {}
local function check(enabled, supported, raw, expect)
    graphics = {TEXTURE_FORMAT_RGBA_ASTC_4X4=157, TEXTURE_FORMAT_RGBA=37, TEXTURE_TYPE_2D=1}
    html5 = {run=function() return supported end}
    hash = function(x) return x end
    sys = {load_resource=function(x) return x end,
           load_buffer=function(x)
               assert(x == "/data/test.ktx2")
               calls = calls+1
               return {raw:byte(1,-1)}
           end}
    json = {decode=function() return {[name]={6,5,64}} end}
    buffer = {get_stream=function(t) return t end, create=function() return {} end,
              copy_stream=function(d,j,s,i,n) for k=1,n do d[j+k]=s[i+k] end end}
    image = {load_buffer=function() return {width=6,height=5,buffer={}} end}
    resource = {create_texture=function(path, info, data)
        if info.format == 157 then assert(#data==64 and data[1]==0 and data[64]==63) end
        return info.format
    end}
    go = {set=function(target,slot,tex) binds[target..slot] = tex end}
    local mod = dofile(arg[2])
    mod.init(enabled)
    assert(binds["soil#meshtexture1"]==37 and binds["caps#meshtexture0"]==37)
    local tex, img = mod.create("/test.texturec", name)
    assert(tex == expect and img.width == 6 and img.height == 5)
end
check(false,"yes",bytes,37)
check(true,"no",bytes,37)
assert(calls==0)
check(true,"yes",bytes,157)
check(true,"yes",bytes:sub(1,-2),37)
check(true,"yes","X"..bytes:sub(2),37)
check(true,"yes",bytes:sub(1,20).."X"..bytes:sub(22),37)
assert(calls==4)
print("KTX2 reader: ASTC, rollback, unsupported, short, magic and dimensions passed")
