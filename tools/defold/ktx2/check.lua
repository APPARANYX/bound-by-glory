-- Exercise the real reader with mocked Defold bindings and a generated 6x5 fixture.
local file = assert(io.open(arg[1], "rb"))
local bytes = file:read("*a")
file:close()
local name, calls, binds = "/data/test.png", 0, {}
local function check(enabled, supported, raw, expect, fault)
    graphics = {TEXTURE_FORMAT_RGBA_ASTC_4X4=157, TEXTURE_FORMAT_RGBA=37, TEXTURE_TYPE_2D=1}
    local report
    html5 = {run=function(script)
        if script:find("window.braidKTX", 1, true) then report = script end
        return supported
    end}
    hash = function(x) return x end
    sys = {load_resource=function(x)
               if x == "/data/ktx-index.json" and fault == "missing" then error("missing") end
               return x
           end,
           load_buffer=function(x)
               assert(x == "/data/test.ktx2")
               calls = calls+1
               return {raw:byte(1,-1)}
           end}
    json = {decode=function()
        if fault == "invalid" then error("bad JSON") end
        if fault == "scalar" then return 1 end
        return {[name]={6,5,64}}
    end}
    buffer = {get_stream=function(t) return t end, create=function() return {} end,
              copy_stream=function(d,j,s,i,n) for k=1,n do d[j+k]=s[i+k] end end}
    image = {load_buffer=function(path, opts)
        assert(opts.premultiply_alpha and opts.flip_vertically and path:match("%.png$"))
        return {width=6,height=5,buffer={}}
    end}
    resource = {create_texture=function(path, info, data)
        if info.format == 157 then
            assert(#data==64 and data[1]==0 and data[64]==63)
            if fault == "upload" then error("upload failed") end
        end
        return info.format
    end}
    go = {set=function(target,slot,tex) binds[target..slot] = tex end}
    local mod = dofile(arg[2])
    mod.init(enabled)
    assert(binds["soil#meshtexture1"]==37 and binds["caps#meshtexture0"]==37)
    local tex, img = mod.create("/test.texturec", name)
    assert(tex == expect and img.width == 6 and img.height == 5)
    assert(img.payload == (expect == 157 and 64 or nil))
    mod.report()
    assert(report:find(expect == 157 and "1 packed / 4 PNG" or "0 packed / 5 PNG", 1, true))
end
check(false,"yes",bytes,37)
check(true,"no",bytes,37)
assert(calls==0)
check(true,"yes",bytes,157)
check(true,"yes",bytes:sub(1,-2),37)
check(true,"yes","X"..bytes:sub(2),37)
check(true,"yes",bytes:sub(1,20).."X"..bytes:sub(22),37)
assert(calls==4)
for _, fault in ipairs({"missing", "invalid", "scalar"}) do check(true, "yes", bytes, 37, fault) end
assert(calls==4, "invalid indexes must not start compressed loads")
check(true, "yes", bytes, 37, "upload")
for _, pos in ipairs({49, 65, 105, 117, 121, 125, 133, 149, 169}) do
    check(true, "yes", bytes:sub(1,pos-1).."X"..bytes:sub(pos+1), 37)
end
assert(calls==14)
print("KTX2 reader passed ASTC, orientation, metadata, index, upload and PNG recovery cases")
