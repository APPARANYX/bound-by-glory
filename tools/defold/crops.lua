-- The wheat and tall grass close up (terrain-art.js drawCrops, drawChaff): stalks that sway in the wind and part
-- round the men, the dark gap where one stands, and sunlit chaff drifting over the grain. The Lab strokes up to
-- 9400 stalks every frame; here the meshes never change (project.cjs cropBuffers) and fx/crop.vp places each stalk
-- by the Lab's own numbers: 16 by 16 of them a chunk, the chunks in view given here. Where they grow is a picture
-- of a pixel a metre from the ground's painter (terrain-art.js cropMask).
-- ?cropMove=0 (braid.cropMove=0): only the painted ground, as before. ?fieldDust=0: no chaff (the Lab's flag).
local s = require "state"
local ground = require "ground"

local M = {}

local CHUNK, PER_MESH = 16, 16 -- stalks a chunk's side, chunks a mesh (fx/crop.vp u_chunk)
local MAX_STALKS = 9400 -- drawCrops: the most in view before they thin out
local STEP = .36 -- metres apart, doubled until they fit
local MIN_PPM = 6 -- css px a metre: farther out only the painted ground shows
local MEN = 24 -- two a constant (u_men)
local FAR = vmath.vector4(-1e4, -1e4, -1e4, -1e4)
local OCC = 8 -- metres a cell of the coarse map of where anything grows
local AGAIN = 2 -- seconds between asking for the map again as the ground changes

local on, dust, direct
local meshes, gaps, chaff
local size, px, texture, occupied, asked, ask_at, revision, gen = nil, nil, nil, nil, false, 0, nil, 0
local enabled = {}

local function show(url, yes)
    local k = tostring(url)
    if enabled[k] == yes then return end
    enabled[k] = yes
    msg.post(url, yes and "enable" or "disable")
end
local function hide()
    if not meshes then return end
    for _, m in ipairs(meshes) do show(m, false) end
    show(gaps, false)
    show(chaff, false)
end

function M.init(stalk_urls, gap_url, chaff_url)
    on, dust = s.flag("cropMove", true), s.flag("fieldDust", true)
    -- Exercise the new web path independently until paired visual and timing checks are complete.
    direct = html5 ~= nil and s.flag("cropRuns", false)
    meshes, gaps, chaff = stalk_urls, gap_url, chaff_url
    ground.crops = M.arrived
    hide()
end

-- A new battle on a map this many metres a side; grows: false on the authored maps, which have no plots.
function M.reset(map_size, grows)
    gen, occupied, asked, revision = gen + 1, nil, false, nil
    size = on and grows and map_size or nil
    ask_at = 0
    hide()
end

-- Each terrain plot spans at most 128 consecutive pixels per row. Build three
-- constant runs once, then use native copies instead of a Lua loop per pixel.
local strips
local function mask(side, runs)
    local stream = {{name = hash("rgba"), type = buffer.VALUE_TYPE_UINT8, count = 4}}
    if not strips then
        strips = buffer.create(128 * 3, stream)
        local data = buffer.get_stream(strips, "rgba")
        for i = 0, 383 do
            local k = i * 4
            data[k+1], data[k+2] = i >= 256 and 255 or 0, i >= 128 and i < 256 and 255 or 0
            data[k+3], data[k+4] = 0, i >= 128 and 255 or 0
        end
    end
    local pixels = buffer.create(side * side, stream)
    -- Fill the first strip, then double the initialized prefix using disjoint ranges.
    buffer.copy_buffer(pixels, 0, strips, 0, 128)
    local n = 128
    while n < side * side do
        local length = math.min(n, side * side - n)
        buffer.copy_buffer(pixels, n, pixels, 0, length)
        n = n + length
    end
    for i = 1, #runs, 2 do
        local at, width = runs[i], runs[i+1]
        local length = math.abs(width)
        assert(length <= 128 and at >= 0 and at + length <= side * side and at % side + length <= side)
        buffer.copy_buffer(pixels, at, strips, width > 0 and 256 or 128, length)
    end
    return pixels
end

function M.arrived(q, pixels, failed, runs)
    if q.gen ~= gen then return end
    asked = false
    if failed then size = nil hide() return end
    if runs then pixels = mask(q.px, runs) end
    if not pixels then revision, ask_at = nil, socket.gettime() + .5 return end
    local info = {type = graphics.TEXTURE_TYPE_2D, width = q.px, height = q.px, format = graphics.TEXTURE_FORMAT_RGBA}
    if not texture or px ~= q.px then
        local old = texture
        px = q.px
        texture = resource.create_texture("/braid/crops" .. gen .. ".texturec", info, pixels)
        for _, m in ipairs(meshes) do go.set(m, "texture0", texture) end
        go.set(gaps, "texture0", texture)
        go.set(chaff, "texture0", texture)
        if old then ground.retire_texture(old) end
    else resource.set_texture(texture, info, pixels) end
    local channel = not runs and pcall(buffer.get_stream, pixels, "data") and "data" or "rgba"
    local data = buffer.get_stream(pixels, channel)
    occupied = {}
    for z = 0, size - 1, 2 do
        for x = 0, size - 1, 2 do
            if data[(z * px + x) * 4 + 4] > 0 then
                occupied[math.floor(z / OCC) * 4096 + math.floor(x / OCC)] = true
            end
        end
    end
end

local function grows_in(x0, z0, x1, z1)
    for c = math.max(0, math.floor(z0 / OCC)), math.floor(z1 / OCC) do
        for a = math.max(0, math.floor(x0 / OCC)), math.floor(x1 / OCC) do
            if occupied[c * 4096 + a] then return true end
        end
    end
    return false
end

-- Whether a square (its middle and half side) meets the view (its middle, half sizes and turn).
local function in_view(x, z, h, v)
    local dx, dz = x - v.x, z - v.z
    local r = h * (math.abs(v.co) + math.abs(v.si))
    return math.abs(dx * v.co - dz * v.si) < v.w / 2 + r and math.abs(dx * v.si + dz * v.co) < v.h / 2 + r
end

-- Each frame: the battle time drawn, the view (its middle x, z, sizes w, h in metres, co and si of its turn), css px
-- and window px a metre, the men drawn (battle.js draw lists) and the ground's revision.
function M.frame(now, v, css, dev, men, rev)
    if not size then return end
    if not asked and rev ~= revision and socket.gettime() >= ask_at then
        asked, revision, ask_at = true, rev, socket.gettime() + AGAIN
        ground.ask_crops({px = math.max(256, 2 ^ math.ceil(math.log(size) / math.log(2) - 1e-9)), gen = gen, runs = direct or nil})
    end
    if not occupied or css < MIN_PPM then return hide() end

    local step = STEP
    while v.w * v.h > step * step * MAX_STALKS do step = step * 2 end
    -- The chunks in view where something grows, the nearest first.
    local side = CHUNK * step
    local reach = math.sqrt(v.w * v.w + v.h * v.h) / 2 + side
    local list = {}
    for j = math.max(0, math.floor((v.z - reach) / side)), math.floor(math.min(size, v.z + reach) / side) do
        for i = math.max(0, math.floor((v.x - reach) / side)), math.floor(math.min(size, v.x + reach) / side) do
            local x, z = (i + .5) * side, (j + .5) * side
            if in_view(x, z, side / 2 + 1, v) and grows_in(x - side / 2 - 1, z - side / 2 - 1, x + side / 2 + 1, z + side / 2 + 1) then
                list[#list + 1] = {i * CHUNK, j * CHUNK, (x - v.x) ^ 2 + (z - v.z) ^ 2}
            end
        end
    end
    if #list == 0 then return hide() end
    if #list > #meshes * PER_MESH then table.sort(list, function(a, b) return a[3] < b[3] end) end

    -- The men about, the nearest to the middle of the view (battle.js draw: living, and all there).
    local near = {}
    for _, m in ipairs(men or {}) do
        if m[2] ~= 0 and m[15] == 1 and in_view(m[3], m[4], 2, v) then
            near[#near + 1] = {m[3], m[4], (m[3] - v.x) ^ 2 + (m[4] - v.z) ^ 2}
        end
    end
    if #near > MEN then table.sort(near, function(a, b) return a[3] < b[3] end) end
    local pairs_of = {}
    for i = 1, MEN / 2 do
        local a, b = near[2 * i - 1], near[2 * i]
        pairs_of[i] = a and vmath.vector4(a[1], a[2], b and b[1] or -1e4, b and b[2] or -1e4) or FAR
    end

    local crop = vmath.vector4(now, s.ppm, step, px)
    local pixel = vmath.vector4(css, dev, math.min(1, (css - 12) / 10), 0)
    local dots = vmath.vector4(px, css, dev, 0)
    local function set(url)
        go.set(url, "u_crop", crop)
        go.set(url, "u_px", pixel)
        go.set(url, "u_dots", dots)
    end
    local function set_men(url)
        for i = 1, MEN / 2 do go.set(url, "u_men", pairs_of[i], {index = i}) end
    end
    for k, m in ipairs(meshes) do
        local first = (k - 1) * PER_MESH
        if list[first + 1] then
            set(m)
            set_men(m)
            for i = 1, PER_MESH do
                local c = list[first + i]
                go.set(m, "u_chunk", c and vmath.vector4(c[1], c[2], 1, 0) or vmath.vector4(), {index = i})
            end
        end
        show(m, list[first + 1] ~= nil)
    end
    if near[1] then
        set(gaps)
        set_men(gaps)
    end
    show(gaps, near[1] ~= nil)
    local floats = dust and css > 12
    if floats then
        set(chaff)
        go.set(chaff, "u_men", vmath.vector4(math.floor(v.x / 4), math.floor(v.z / 4), 0, 0), {index = 1})
    end
    show(chaff, floats)
end

return M
