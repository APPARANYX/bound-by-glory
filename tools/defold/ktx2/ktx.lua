-- Single mip, 2D ASTC 4x4 only. Keep the original RGBA-equivalent cache budget
-- so comparing the two paths doesn't silently change preloading or eviction.
local M = {}
local index, mode, family, reason, alignSheets
local packed, fallback = 0, 0
-- The stamp atlas and grain are square. Only these two consumers remap
-- normalized coordinates after a successful padded WebGPU upload.
local terrain = {["/data/terrain/terrain-normandy.png"]=true, ["/data/terrain/normandy-grass.png"]=true}
local terrainSide = 1254
local alignTerrain, stampScale, grainScale, grainLimit

function M.terrain_uv()
    return stampScale, grainScale, grainLimit
end
local function u32(s, i)
    return s[i] + 256*s[i+1] + 65536*s[i+2] + 16777216*s[i+3]
end

-- Only accept the one layout written by pack.py. The raw block upload
-- bypasses container decoding, so incompatible orientation or alpha
-- metadata must take the same PNG path as unsupported compression.
local orientation = "KTXorientation\0ru\0"
local function decode(name, meta)
    local w, h, size = meta[1], meta[2], meta[3]
    assert(type(w) == "number" and type(h) == "number" and w > 0 and h > 0)
    local raw = sys.load_buffer((name:gsub("%.png$", ".ktx2")))
    local s = buffer.get_stream(raw, "data")
    assert(#s == 176 + size and size == math.ceil(w/4)*math.ceil(h/4)*16)
    assert(u32(s,1) == 0x58544bab and u32(s,5) == 0xbb303220 and u32(s,9) == 0x0a1a0a0d)
    assert(u32(s,13) == 157 and u32(s,17) == 1 and u32(s,21) == w and u32(s,25) == h)
    assert(u32(s,29) == 0 and u32(s,33) == 0 and u32(s,37) == 1 and u32(s,41) == 1 and u32(s,45) == 0)
    assert(u32(s,49) == 104 and u32(s,53) == 44 and u32(s,57) == 148 and u32(s,61) == 24)
    for i = 65, 77, 4 do assert(u32(s,i) == 0) end
    assert(u32(s,81) == 176 and u32(s,85) == 0 and u32(s,89) == size and u32(s,93) == 0)
    assert(u32(s,97) == size and u32(s,101) == 0 and u32(s,117) == 0x010101a2)
    assert(u32(s,105) == 44 and u32(s,109) == 0 and u32(s,113) == 0x280002)
    assert(u32(s,121) == 0x303 and u32(s,125) == 16 and u32(s,129) == 0)
    assert(u32(s,133) == 0x7f0000 and u32(s,137) == 0 and u32(s,141) == 0 and u32(s,145) == 0xffffffff)
    assert(u32(s,149) == #orientation)
    for i = 1, #orientation do assert(s[152+i] == orientation:byte(i)) end
    local buf = buffer.create(size, {{name=hash("data"), type=buffer.VALUE_TYPE_UINT8, count=1}})
    buffer.copy_stream(buffer.get_stream(buf,"data"), 0, s, 176, size)
    return {width=w, height=h, format=graphics.TEXTURE_FORMAT_RGBA_ASTC_4X4, buffer=buf}
end

local function upload(path, img)
    return resource.create_texture(path, {type=graphics.TEXTURE_TYPE_2D,
        width=img.width, height=img.height, format=img.format}, img.buffer)
end

-- Preserve logical dimensions and UVs even when two crops have the same block count.
local function valid(meta, sheet)
    if type(meta) ~= "table" or #meta ~= 3 then return false end
    local w,h,size = meta[1],meta[2],meta[3]
    if type(w) ~= "number" or type(h) ~= "number" or w <= 0 or h <= 0
        or w % 1 ~= 0 or h % 1 ~= 0 or size ~= math.ceil(w/4)*math.ceil(h/4)*16 then return false end
    return not sheet or (w == sheet.cols*sheet.cell and h == math.ceil(sheet.frames/sheet.cols)*sheet.cell)
end

local function compressed(path, name, sheet)
    local meta = index[name]
    if meta == nil then return nil, "missing-entry" end
    if not valid(meta, sheet) then return nil, "invalid-entry" end
    local pad = family == "webgpu" and (meta[1]%4 ~= 0 or meta[2]%4 ~= 0)
    local fixed = alignTerrain and terrain[name]
    if fixed and (meta[1]~=terrainSide or meta[2]~=terrainSide) then return nil, "invalid-entry" end
    if pad and not (fixed or (sheet and alignSheets)) then return nil, "block-edge" end
    local ok, img = pcall(decode, name, meta)
    if not ok then return nil, "corrupt" end
    local top = 0
    if pad then
        -- The KTX payload already contains complete 4x4 blocks. pixels() flipped rows
        -- before encoding, so the extra rows are above the first top-origin atlas row.
        img.width = math.ceil(meta[1]/4)*4
        img.height = math.ceil(meta[2]/4)*4
        top = img.height-meta[2]
    end
    local created, tex = pcall(upload, path, img)
    if not created or not tex then return nil, "upload" end
    return tex, {width=meta[1], height=meta[2], payload=meta[3], padTop=top, storage=img.width}
end

function M.create(path, name, sheet)
    if index then
        local tex, result = compressed(path, name, sheet)
        if tex then
            packed = packed + 1
            return tex, result
        end
        reason = result
        if fallback == 0 then print("KTX2 fallback", name, reason) end
    end
    fallback = fallback + 1
    local img = image.load_buffer(sys.load_resource(name), {premultiply_alpha=true, flip_vertically=true})
    img.format = graphics.TEXTURE_FORMAT_RGBA
    return upload(path, img), img
end

function M.init(enabled, fault, edges, terrainEdges)
    alignTerrain = terrainEdges == true and edges == true
    stampScale, grainScale, grainLimit = 1, 1, 1
    alignSheets = edges == true
    index, reason, packed, fallback = nil, nil, 0, 0
    -- In Defold 1.14.2 the ASTC enum is registered only for formats supported
    -- by the installed context. Do not create another canvas context or adapter.
    local ok, info = pcall(graphics.get_adapter_info)
    family = ok and info and info.family or "unknown"
    if family ~= "opengl" and family ~= "opengles" and family ~= "webgpu" then family = "unknown" end
    mode = enabled and "unsupported" or "off"
    if enabled and family == "unknown" then
        mode = "unknown"
    elseif enabled and graphics.TEXTURE_FORMAT_RGBA_ASTC_4X4 and sys.load_buffer and fault ~= "unsupported" then
        local loaded, entries = pcall(function()
            return json.decode(sys.load_resource("/data/ktx-index.json"))
        end)
        if loaded and type(entries) == "table" and next(entries) and fault ~= "index" then
            index, mode = entries, "ASTC"
            -- Comparison exports can exercise recovery on one static texture without changing saved data.
            if fault == "missing" then index["/data/works.png"] = nil end
            if fault == "entry" then index["/data/works.png"] = {0,0,0} end
        else
            mode = "invalid-index"
            print("KTX2 index unavailable, using PNG")
        end
    end
    local function bind(key, name, target, slot)
        local tex, img = M.create("/braid/ktx_" .. key .. ".texturec", "/data/" .. name .. ".png")
        go.set(target .. "#mesh", slot or "texture0", tex)
        return tex, img
    end
    bind("field", "works", "fieldworks")
    local _, pits = bind("pits", "terrain/terrain-normandy", "pits")
    local _, grain = bind("grain", "terrain/normandy-grass", "soil", "texture1")
    if alignTerrain and family == "webgpu" then
        if pits.storage then stampScale = pits.width/pits.storage end
        if grain.storage then
            grainScale = grain.width/grain.storage
            grainLimit = (grain.width-.5)/grain.storage
        end
    end
    local damage = bind("damage", "breakables", "remnants")
    go.set("caps#mesh", "texture0", damage)
end

function M.report(fps)
    local why = reason or (mode ~= "ASTC" and mode or "")
    html5.run(("window.braidKTX='KTX2 %s: %d packed / %d PNG';" ..
        "window.braidTextureStats && window.braidTextureStats('%s','%s',%d,%d,'%s',%d);void 0")
        :format(mode, packed, fallback, family, mode, packed, fallback, why, tonumber(fps) or 0))
end
return M
