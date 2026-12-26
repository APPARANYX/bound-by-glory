-- Single mip, 2D ASTC 4x4 only. Keep the original RGBA-equivalent cache budget
-- so comparing the two paths doesn't silently change preloading or eviction.
local M = {}
local index, mode
local packed, fallback = 0, 0
local function u32(s, i)
    return s[i] + 256*s[i+1] + 65536*s[i+2] + 16777216*s[i+3]
end

local function decode(name, meta)
    local w, h, size = meta[1], meta[2], meta[3]
    local raw = sys.load_buffer((name:gsub("%.png$", ".ktx2")))
    local s = buffer.get_stream(raw, "data")
    assert(#s == 176 + size and size == math.ceil(w/4)*math.ceil(h/4)*16)
    assert(u32(s,1) == 0x58544bab and u32(s,5) == 0xbb303220 and u32(s,9) == 0x0a1a0a0d)
    assert(u32(s,13) == 157 and u32(s,17) == 1 and u32(s,21) == w and u32(s,25) == h)
    assert(u32(s,29) == 0 and u32(s,33) == 0 and u32(s,37) == 1 and u32(s,41) == 1 and u32(s,45) == 0)
    assert(u32(s,81) == 176 and u32(s,85) == 0 and u32(s,89) == size and u32(s,93) == 0)
    assert(u32(s,97) == size and u32(s,101) == 0 and u32(s,117) == 0x010101a2)
    local buf = buffer.create(size, {{name=hash("data"), type=buffer.VALUE_TYPE_UINT8, count=1}})
    buffer.copy_stream(buffer.get_stream(buf,"data"), 0, s, 176, size)
    return {width=w, height=h, format=graphics.TEXTURE_FORMAT_RGBA_ASTC_4X4, buffer=buf}
end

local function upload(path, img)
    return resource.create_texture(path, {type=graphics.TEXTURE_TYPE_2D,
        width=img.width, height=img.height, format=img.format}, img.buffer)
end

function M.create(path, name)
    if index and index[name] then
        local ok, tex = pcall(function() return upload(path, decode(name,index[name])) end)
        if ok and tex then
            packed = packed + 1
            return tex, {width=index[name][1], height=index[name][2]}
        end
        if fallback == 0 then print("KTX2 fallback", name, tex) end
    end
    fallback = fallback + 1
    local img = image.load_buffer(sys.load_resource(name), {premultiply_alpha=true, flip_vertically=true})
    img.format = graphics.TEXTURE_FORMAT_RGBA
    return upload(path, img), img
end

function M.init(enabled)
    index = nil
    mode = enabled and "unsupported" or "off"
    if enabled and html5 and graphics.TEXTURE_FORMAT_RGBA_ASTC_4X4 and sys.load_buffer then
        local ok, supported = pcall(html5.run, [[(function(){
            var c=document.getElementById('canvas'), g=c.getContext('webgl2')||c.getContext('webgl');
            return g && g.getExtension('WEBGL_compressed_texture_astc') ? 'yes' : 'no';
        })()]])
        if ok and supported == "yes" then
            index = json.decode(sys.load_resource("/data/ktx-index.json"))
            mode = "ASTC"
        end
    end
    local function bind(key, name, target, slot)
        local tex = M.create("/braid/ktx_" .. key .. ".texturec", "/data/" .. name .. ".png")
        go.set(target .. "#mesh", slot or "texture0", tex)
        return tex
    end
    bind("field", "works", "fieldworks")
    bind("pits", "terrain/terrain-normandy", "pits")
    bind("grain", "terrain/normandy-grass", "soil", "texture1")
    local damage = bind("damage", "breakables", "remnants")
    go.set("caps#mesh", "texture0", damage)
end

function M.report()
    html5.run(("window.braidKTX='KTX2 %s: %d packed / %d PNG';void 0"):format(mode, packed, fallback))
end
return M
