-- The men, drawn exactly as the bundle's draw lists say: the Lab's atlas.js picks every clip and frame
-- (battle.js view), this only puts that frame on the screen. Sheets load the first time a man needs one
-- (as the Lab loads its sheets) and the least recently drawn are released past a memory budget.
local s = require "state"
local M = {}

local sheets, cache, bytes, budget, frame_no = nil, {}, 0, 0, 0
local pool, flashes, used_flash = {}, {}, 0
local root, factory_url, flash_url
-- The Lab's shadow (atlas.js SH): offset toward the low sun in metres, and alpha, by stance.
local SH = {[0] = {off = .34, a = .34}, [1] = {off = .21, a = .36}, [2] = {off = .07, a = .42}}
local INK = vmath.vector4(8 / 255, 13 / 255, 8 / 255, 1)

function M.init(view_root, man_factory, flash_factory, mobile)
    sheets = json.decode(sys.load_resource("/data/sheets.json"))
    root, factory_url, flash_url = view_root, man_factory, flash_factory
    budget = (mobile and 160 or 400) * 1024 * 1024
end

local function release(id)
    local c = cache[id]
    resource.release(c.path .. ".texturesetc")
    resource.release(c.path .. ".texturec")
    bytes = bytes - c.bytes
    cache[id] = nil
end

-- Free the least recently drawn sheets not drawn this frame until under budget.
local function trim()
    while bytes > budget do
        local oldest, at = nil, frame_no
        for id, c in pairs(cache) do
            if c.used < at then oldest, at = id, c.used end
        end
        if not oldest then return end
        release(oldest)
    end
end

function M.sheet(id)
    local c = cache[id]
    if c then
        c.used = frame_no
        return c
    end
    local e = sheets[id]
    local img = image.load_buffer(sys.load_resource(e.png), {premultiply_alpha = true, flip_vertically = true})
    local path = "/braid/sheet" .. id
    local tex = resource.create_texture(path .. ".texturec", {
        type = graphics.TEXTURE_TYPE_2D, width = img.width, height = img.height,
        format = graphics.TEXTURE_FORMAT_RGBA}, img.buffer)
    local P, geometries = e.cell, {}
    for k = 0, e.frames - 1 do
        local x, y = (k % e.cols) * P, math.floor(k / e.cols) * P
        geometries[k + 1] = {vertices = {0, P, 0, 0, P, 0, P, P}, uvs = {x, y, x, y + P, x + P, y + P, x + P, y},
            indices = {0, 1, 2, 0, 2, 3}, width = P, height = P, pivot_x = .5, pivot_y = .5}
    end
    local atlas = resource.create_atlas(path .. ".texturesetc", {texture = tex, geometries = geometries,
        animations = {{id = "f", width = P, height = P, frame_start = 1, frame_end = e.frames + 1,
            fps = 0, playback = go.PLAYBACK_NONE}}})
    c = {atlas = atlas, path = path, bytes = img.width * img.height * 4, used = frame_no, frames = e.frames}
    cache[id] = c
    bytes = bytes + c.bytes
    trim()
    return c
end

local function sprite_go(url)
    -- Unturned and unscaled (factory.create would take the view root's turn and zoom); placed each frame.
    local id = factory.create(url, nil, vmath.quat(), nil, vmath.vector3(1, 1, 1))
    go.set_parent(id, root, false)
    return {id = id, url = msg.url(nil, id, "sprite"), shown = true}
end

local function show(a, on)
    if a.shown ~= on then
        msg.post(a.url, on and "enable" or "disable")
        a.shown = on
    end
end

-- Put frame k of a sheet on a sprite, scaled so `scale` world units cover one texel.
local function place(a, c, k, x, y, z, angle, scale, tint)
    if a.atlas ~= c.atlas then
        go.set(a.url, "image", c.atlas)
        a.atlas, a.k = c.atlas, nil
    end
    if a.k ~= k then
        sprite.play_flipbook(a.url, "f", nil, {offset = (k + .5) / c.frames, playback_rate = 0})
        a.k = k
    end
    go.set_position(vmath.vector3(x, y, z), a.id)
    go.set_rotation(vmath.quat_rotation_z(angle), a.id)
    go.set_scale(vmath.vector3(scale, scale, 1), a.id)
    if a.tint ~= tint then
        go.set(a.url, "tint", tint)
        a.tint = tint
    end
end

local function rotate(x, y, a)
    local c, si = math.cos(a), math.sin(a)
    return x * c - y * si, x * si + y * c
end

-- views: the bundle's draw lists for this tick (alpha 0 .. 1 in equal steps); alpha: render time between ticks.
M.where = {}

function M.draw(views, alpha)
    frame_no = frame_no + 1
    local n = #views - 1
    local i = math.min(n - 1, math.floor(alpha * n))
    local t = alpha * n - i
    local list, next_list = views[i + 1].m, views[i + 2].m
    local at = {}
    for _, e in ipairs(next_list) do at[e[1]] = e end
    local U = s.ppm
    local seen, live_tint = {}, vmath.vector4(1, 1, 1, 1)
    used_flash = 0
    for order, e in ipairs(list) do
        local man = e[1]
        local a = pool[man]
        if not a then
            a = {body = sprite_go(factory_url), shadow = sprite_go(factory_url)}
            pool[man] = a
        end
        seen[man] = true
        local id = e[5]
        if id == 0 then
            show(a.body, false)
            show(a.shadow, false)
        else
            local c = M.sheet(id)
            local sh = sheets[id]
            local to = at[man] or e
            local mx, mz = e[3] + (to[3] - e[3]) * t, e[4] + (to[4] - e[4]) * t
            -- Where he is drawn now (metres), for the marks over him (fx.lua).
            local w = M.where[man]
            if not w then w = {}; M.where[man] = w end
            w.x, w.z, w.frame = mx, mz, frame_no
            local facing, mul = e[7], e[8]
            local f = U / sh.px * mul -- world units per sheet px
            local ox, oy = rotate(-e[9] * f, e[10] * f, -facing)
            local x, y = mx * U - 512 + ox, mz * U - 512 + oy
            local scale = sh.texel * f
            local z = e[2] == 0 and .08 or .1 + math.min(order, 300) * 1e-4 -- ground.lua Z: the dead, the living in order
            -- fogMemory (battle.js): a remembered man dimmed, an enemy still being made out fading in.
            local fade = e[15] or 1
            place(a.body, c, e[6], x, y, z, -facing, scale, fade < 1 and vmath.vector4(1, 1, 1, fade) or live_tint)
            show(a.body, true)
            -- His own frame, near black, offset toward the sun on the screen (right and down).
            local st = SH[e[11]] or SH[0]
            local off, alpha_sh = st.off, st.a
            if e[12] >= 0 then -- a corpse settling from the stance he fell from to lying down
                local p = e[12]
                off = st.off + (SH[2].off - st.off) * p
                alpha_sh = st.a + (SH[2].a - st.a) * p
            end
            local d = off * mul * U
            local sx, sy = rotate(.8 * d, -d, -s.camrot)
            INK.w = alpha_sh * fade * (e[16] or 1)
            place(a.shadow, c, e[6], x + sx, y + sy, .07, -facing, scale, vmath.vector4(INK))
            show(a.shadow, INK.w > 0)
            if e[13] then -- the muzzle flash at the baked muzzle (atlas.js flash)
                used_flash = used_flash + 1
                local fl = flashes[used_flash]
                if not fl then
                    fl = sprite_go(flash_url)
                    flashes[used_flash] = fl
                end
                local fx, fy = rotate((e[13] - e[9]) * f, -(e[14] - e[10]) * f, -facing)
                local u = U
                local hx, hy = rotate(0, .21 * u, -facing)
                go.set_position(vmath.vector3(mx * U - 512 + fx + hx, mz * U - 512 + fy + hy, .15), fl.id)
                go.set_rotation(vmath.quat_rotation_z(-facing), fl.id)
                go.set_scale(vmath.vector3(.14 * u / 8, .42 * u / 32, 1), fl.id)
                show(fl, true)
            end
        end
    end
    for man, a in pairs(pool) do
        if not seen[man] then
            show(a.body, false)
            show(a.shadow, false)
        end
    end
    for k = used_flash + 1, #flashes do show(flashes[k], false) end
end

function M.stats()
    local n = 0
    for _ in pairs(cache) do n = n + 1 end
    return n, bytes
end

return M
