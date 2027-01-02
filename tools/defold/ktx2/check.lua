-- Real reader, mocked engine. A 6x5 crop can be uploaded via GL. The 8x8
-- fixture uses the same block count but needs no WebGPU edge padding.
local function read(path)
    local file = assert(io.open(path, "rb"))
    local bytes = file:read("*a")
    file:close()
    return bytes
end
local cropped, aligned = read(arg[1]), read(arg[3])
local name = "/data/test.png"
local function check(family, fault, expect, reason, crop, raw)
    local w, h = crop and 6 or 8, crop and 5 or 8
    raw = raw or (crop and cropped or aligned)
    local reads, uploads, binds, report = 0, 0, {}
    graphics = {TEXTURE_FORMAT_RGBA_ASTC_4X4=157, TEXTURE_FORMAT_RGBA=37, TEXTURE_TYPE_2D=1,
        get_adapter_info=function()
            if fault == "adapter" then error("no graphics context") end
            return {family=family}
        end}
    if fault == "unsupported" then graphics.TEXTURE_FORMAT_RGBA_ASTC_4X4=nil end
    html5 = {run=function(script)
        assert(not script:find("getContext", 1, true), "must use active engine support")
        report = script
    end}
    hash = function(x) return x end
    sys = {load_resource=function(x)
               if x == "/data/ktx-index.json" and fault == "missing" then error("missing") end
               return x
           end,
           load_buffer=function(x)
               assert(x == "/data/test.ktx2")
               reads = reads+1
               if fault == "absent" then return nil end
               return {raw:byte(1,-1)}
           end}
    json = {decode=function()
        if fault == "invalid" then error("bad JSON") end
        if fault == "scalar" then return 1 end
        if fault == "entry" then return {[name]=42} end
        if fault == "size" then return {[name]={w,h,63}} end
        if fault == "fraction" then return {[name]={w-.5,h,64}} end
        if fault == "omitted" then return {other={w,h,64}} end
        return {[name]={w,h,64}}
    end}
    buffer = {get_stream=function(t) return t end, create=function() return {} end,
              copy_stream=function(d,j,s,i,n) for k=1,n do d[j+k]=s[i+k] end end}
    image = {load_buffer=function(path, opts)
        assert(opts.premultiply_alpha and opts.flip_vertically and path:match("%.png$"))
        return {width=w,height=h,buffer={}}
    end}
    resource = {create_texture=function(path, info, data)
        if info.format == 157 then
            uploads = uploads+1
            assert(#data==64 and data[1]==0 and data[64]==63)
            if fault == "upload" then error("upload failed") end
            if fault == "nil" then return nil end
        end
        return info.format
    end}
    go = {set=function(target,slot,tex) binds[target..slot] = tex end}
    local mod = dofile(arg[2])
    mod.init(fault ~= "off")
    assert(binds["soil#meshtexture1"]==37 and binds["caps#meshtexture0"]==37)
    local sheet = not crop and {cols=2,cell=4,frames=fault=="bounds" and 5 or 3} or nil
    local tex, img = mod.create("/test.texturec", name, sheet)
    assert(tex == expect and img.width == w and img.height == h, tostring(fault))
    assert(img.payload == (expect == 157 and 64 or nil))
    if reason ~= "corrupt" and reason ~= "upload" and expect == 37 then assert(reads == 0) end
    if reason == "corrupt" then assert(uploads == 0) end
    if expect == 157 then assert(uploads==1) end
    mod.report()
    assert(report:find(expect == 157 and "1 packed / 4 PNG" or "0 packed / 5 PNG", 1, true))
    if reason then assert(report:find(reason,1,true),report) end
end
for _, family in ipairs({"opengl", "opengles", "webgpu"}) do
    check(family,nil,157)
    check(family,"off",37,"off")
    check(family,"unsupported",37,"unsupported")
    check(family,"adapter",37,"unknown")
    for _, fault in ipairs({"missing","invalid","scalar"}) do check(family,fault,37,"invalid-index") end
    for _, fault in ipairs({"entry","size","fraction","bounds"}) do check(family,fault,37,"invalid-entry") end
    check(family,"omitted",37,"missing-entry")
    check(family,"absent",37,"corrupt")
    check(family,"upload",37,"upload")
    check(family,"nil",37,"upload")
    check(family,nil,37,"corrupt",false,aligned:sub(1,-2))
    for _, pos in ipairs({1,13,21,49,65,105,117,121,125,133,149,169}) do
        check(family,nil,37,"corrupt",false,aligned:sub(1,pos-1).."X"..aligned:sub(pos+1))
    end
end
check("none",nil,37,"unknown")
check("opengl",nil,157,nil,true)
check("webgpu",nil,37,"block-edge",true)
print("KTX2 reader passed active adapter, ASTC, crop, orientation, metadata, upload and PNG recovery cases")

-- Exercise the installed actor code. The 6x5 fixture has one unused cell.
-- Defold divides by the physical dimensions and inverts the atlas V axis.
local function actor(family, enabled, edges, expected)
    local w, h, fmt, geometry
    local sheet = {png=name, cell=1, cols=6, frames=29}
    local mod = dofile(arg[2])
    package.loaded.ktx = mod
    package.loaded.state = {flag=function() return false end}
    package.loaded.perf = {now=function() return 0 end, add=function() end}
    vmath = {vector4=function() return {} end}
    socket = {gettime=function() return 0 end}
    graphics.get_adapter_info = function() return {family=family} end
    sys.load_buffer = function() return {cropped:byte(1,-1)} end
    sys.load_resource = function(path) return path end
    json.decode = function(path)
        if path == "/data/sheets.json" then return {sheet} end
        return {[name]={6,5,64}}
    end
    image.load_buffer = function() return {width=6,height=5,buffer={}} end
    resource.create_texture = function(path, info)
        w,h,fmt = info.width,info.height,info.format
        return path
    end
    resource.create_atlas = function(path, info) geometry=info.geometries; return path end
    mod.init(enabled, nil, edges)
    local actors = dofile(arg[4])
    actors.init(nil,nil,nil,true)
    local item = actors.sheet(1)
    assert(fmt==expected, "wrong actor format on "..family)
    local padded = family=="webgpu" and expected==157
    assert(w==(padded and 8 or 6) and h==(padded and 8 or 5))
    assert(item.bytes==120 and item.payload==(expected==157 and 64 or 120))
    assert(#geometry==29)
    for i,g in ipairs(geometry) do
        local x,y=(i-1)%6,math.floor((i-1)/6)
        local corners={x,y,x,y+1,x+1,y+1,x+1,y}
        assert(g.width==1 and g.height==1 and g.pivot_x==.5 and g.pivot_y==.5)
        for j=1,8,2 do
            assert(g.uvs[j]==corners[j] and h-g.uvs[j+1]==5-corners[j+1], "shifted UV")
        end
    end
end
actor("webgpu",true,true,157)
actor("webgpu",true,false,37)
actor("webgpu",false,true,37)
actor("opengl",true,true,157)
print("Cropped atlas passed all 29 frame bounds, pivots, payload and rollback checks")
