-- The men, drawn exactly as the bundle's draw lists say: the Lab's atlas.js picks every clip and frame
-- (battle.js view), this only puts that frame on the screen. Sheets load the first time a man needs one
-- (as the Lab loads its sheets) and the least recently drawn are released past a memory budget. A sheet takes
-- some ms to decode, and a fight can need twenty new ones in one tick: so the likely ones load beforehand, one
-- a frame (M.ahead), and past LATE_MS of loading in one frame a man keeps his last picture until the next
-- (?sheetAhead=0: neither, every sheet as it is first drawn).
local s = require "state"
local perf = require "perf"
local M = {}

-- A hidden sprite can keep an evicted atlas and texture registered after resource.release.
-- Give each load a new path for both resources, as ground.lua does for tiles.
local generation = 0
local sheets, cache, bytes, budget, frame_no = nil, {}, 0, 0, 0
local pool, flashes, used_flash = {}, {}, 0
local root, factory_url, flash_url
local cache_transforms = true
local ahead, ahead_at = nil, 1 -- the likely sheets (sheets-ahead.cjs), the next to load
local LATE_MS = 8
local AHEAD_SHARE = .75 -- of the budget: the rest stays for what the battle asks for itself
local smooth_poses
local spent, asked = 0, false -- ms loading sheets this frame; whether the last draw had to load one itself
-- The Lab's shadow (atlas.js SH): offset toward the low sun in metres, and alpha, by stance.
local SH = {[0] = {off = .34, a = .34}, [1] = {off = .21, a = .36}, [2] = {off = .07, a = .42}}
local INK = vmath.vector4(8 / 255, 13 / 255, 8 / 255, 1)

function M.init(view_root, man_factory, flash_factory, mobile)
    sheets = json.decode(sys.load_resource("/data/sheets.json"))
    root, factory_url, flash_url = view_root, man_factory, flash_factory
    cache_transforms = s.flag("actorCache", true)
    smooth_poses = s.flag("smoothPoses", true)
    -- ?leanActors=1 stops speculative mobile loads at half the budget. Visible poses load on demand.
    AHEAD_SHARE = mobile and s.flag("leanActors", false) and .50 or .75
    budget = (mobile and 160 or 400) * 1024 * 1024
    local list = s.flag("sheetAhead", true) and sys.load_resource("/data/ahead.json")
    ahead, ahead_at = list and json.decode(list) or nil, 1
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
    local t0, p0 = socket.gettime(), perf.now()
    local e = sheets[id]
    local img = image.load_buffer(sys.load_resource(e.png), {premultiply_alpha = true, flip_vertically = true})
    generation = generation + 1
    local path = "/braid/sheet" .. id .. "_" .. generation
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
    c = {atlas = atlas, texture = tex, path = path, bytes = img.width * img.height * 4, used = frame_no, frames = e.frames}
    c.payload = img.payload or c.bytes
    cache[id] = c
    bytes = bytes + c.bytes
    trim()
    spent, asked = spent + (socket.gettime() - t0) * 1000, true
    perf.add("sheet", p0)
    return c
end

-- There is no previous pose to reuse on the first draw. Stage only the
-- opening view's missing sheets before play. A restart replaces the queue.
local opening = {}
function M.prime(views)
    opening = {}
    if not ahead or not s.flag("sheetStart", false) then return end
    local seen = {}
    for _, e in ipairs(views[1].m) do
        local id = e[5]
        if id ~= 0 and not seen[id] then
            seen[id] = true
            if cache[id] then cache[id].used = frame_no
            else opening[#opening + 1] = id end
        end
    end
end

function M.warming()
    return #opening > 0
end

-- Each frame, before anything is drawn: the next likely sheet, unless the last frame had some to load itself.
function M.ahead()
    local busy = asked
    spent, asked = 0, false
    if #opening > 0 then
        M.sheet(table.remove(opening))
        return
    end
    if not ahead or busy then return end
    while ahead_at <= #ahead and cache[ahead[ahead_at]] do ahead_at = ahead_at + 1 end
    if ahead_at > #ahead or bytes >= budget * AHEAD_SHARE then
        ahead_at = #ahead + 1 -- done
        return
    end
    M.sheet(ahead[ahead_at]).used = 0 -- not drawn yet: the first to go if memory runs short
    asked = false
    ahead_at = ahead_at + 1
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

-- Avoid allocating vmath values and crossing into the engine for properties that did not change. The parent
-- carries camera pan/zoom/turn, so stationary local transforms really do stay unchanged. ?actorCache=0 restores
-- the unconditional transform setters for an exact hardware attribution arm.
local function transform(a, x, y, z, angle, sx, sy)
    if not cache_transforms or not a.position or a.x ~= x or a.y ~= y or a.z ~= z then
        go.set_position(vmath.vector3(x, y, z), a.id)
        a.position, a.x, a.y, a.z = true, x, y, z
    end
    if not cache_transforms or not a.rotation or a.angle ~= angle then
        go.set_rotation(vmath.quat_rotation_z(angle), a.id)
        a.rotation, a.angle = true, angle
    end
    if not cache_transforms or not a.scale or a.sx ~= sx or a.sy ~= sy then
        go.set_scale(vmath.vector3(sx, sy, 1), a.id)
        a.scale, a.sx, a.sy = true, sx, sy
    end
end

local function set_tint(a, tint)
    if not cache_transforms then
        if a.tint ~= tint then
            go.set(a.url, "tint", tint)
            a.tint = tint
        end
    elseif not a.has_tint or a.tx ~= tint.x or a.ty ~= tint.y or a.tz ~= tint.z or a.tw ~= tint.w then
        go.set(a.url, "tint", tint)
        a.has_tint, a.tx, a.ty, a.tz, a.tw = true, tint.x, tint.y, tint.z, tint.w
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
    transform(a, x, y, z, angle, scale, scale)
    set_tint(a, tint)
end

local function rotate(x, y, a)
    local c, si = math.cos(a), math.sin(a)
    return x * c - y * si, x * si + y * c
end

-- views: the bundle's draw lists for this tick (alpha 0 .. 1 in equal steps); alpha: render time between ticks.
M.where = {}

-- In map view the final frames have immutable transforms under the same camera
-- parent. One cached buffer per depth keeps shadow silhouettes below all bodies.
-- A player view uses individual sprites again, including dimmed memory records.
local batch
local function bind(url, tex)
    go.set(url, "texture0", tex)
    go.set(url, "texture1", tex) -- fxsettled declares both samplers; only atlas UVs are used
end

function M.init_batch(blank)
    M.batch_ready = sheets[#sheets] and sheets[#sheets].settled == true
    if not M.batch_ready then return end
    batch = {blank = blank, body = msg.url("fxfallen#mesh"), shadow = msg.url("fxfallenShadow#mesh")}
    for _, url in ipairs({batch.body, batch.shadow}) do
        bind(url, blank)
        msg.post(url, "disable")
    end
end

local function unchanged(rows, old)
    if not old or #old ~= #rows then return false end
    for i, e in ipairs(rows) do
        local o = old[i]
        if e[17] ~= o[17] then return false end
        for j = 1, 10 do if o[j] ~= e[j] then return false end end
    end
    return true
end

local function write_batch(url, rows, shadow, U)
    local buf = buffer.create(6 * #rows, {
        {name = hash("position"), type = buffer.VALUE_TYPE_FLOAT32, count = 3},
        {name = hash("texcoord0"), type = buffer.VALUE_TYPE_FLOAT32, count = 2},
        {name = hash("rgba"), type = buffer.VALUE_TYPE_FLOAT32, count = 4}
    })
    local pos, uv, col = buffer.get_stream(buf, "position"), buffer.get_stream(buf, "texcoord0"), buffer.get_stream(buf, "rgba")
    local page = sheets[#sheets]
    local width, height = page.cell * page.cols, page.cell * math.ceil(page.frames / page.cols)
    local n = 0
    for _, e in ipairs(rows) do
        local sh = sheets[e[5]]
        local rect = sh.rest
        local scale = U * e[8] / sh.px
        local x, y = e[3] * U - 512, e[4] * U - 512
        if shadow then
            local d = SH[2].off * e[8] * U
            x, y = x + .8*d, y - d
        end
        local c, si = math.cos(-e[7]), math.sin(-e[7])
        local function corner(i, j)
            -- From top-left crop pixels back to the original frame pivot.
            local px = ((rect[3]+i-sh.cell*.5)*sh.texel - e[9]) * scale
            local py = ((sh.cell*.5-rect[4]-j)*sh.texel + e[10]) * scale
            pos[n*3+1], pos[n*3+2], pos[n*3+3] = x + c*px - si*py, y + si*px + c*py, 0
            uv[n*2+1], uv[n*2+2] = (rect[1]+i)/width, 1-(rect[2]+j)/height
            col[n*4+1], col[n*4+2] = shadow and INK.x or 1, shadow and INK.y or 1
            col[n*4+3], col[n*4+4] = shadow and INK.z or 1, shadow and SH[2].a or 1
            n = n + 1
        end
        local w, h = rect[5], rect[6]
        corner(0,h); corner(w,h); corner(w,0)
        corner(0,h); corner(w,0); corner(0,0)
    end
    resource.set_buffer(go.get(url, "vertices"), buf)
    perf.count("upload")
end

local function update_batch(rows, count, U)
    if not rows then
        if batch.rows then
            for _, url in ipairs({batch.body, batch.shadow}) do
                msg.post(url, "disable")
                bind(url, batch.blank)
            end
            batch.rows, batch.tex, batch.order = nil, nil, nil
        end
        return
    end
    -- Pin only the shared page in the ordinary sheet LRU while visible.
    local page = M.sheet(#sheets)
    if batch.tex == page.texture and batch.ppm == U and batch.count == count
        and (batch.rows == rows or unchanged(rows, batch.rows)) then
        batch.rows = rows
        return
    end
    local order, skip = {}, 0
    for _, e in ipairs(rows) do
        local id = e[1]
        local a = pool[id]
        if a then
            go.delete(a.body.id)
            go.delete(a.shadow.id)
            pool[id] = nil
        end
        M.where[id] = {x=e[3], z=e[4], frame=frame_no}
    end
    for i = 1, count do
        while rows[skip+1] and rows[skip+1][17] <= i + skip do skip = skip + 1 end
        order[i] = i + skip
    end
    bind(batch.body, page.texture)
    bind(batch.shadow, page.texture)
    write_batch(batch.body, rows, false, U)
    write_batch(batch.shadow, rows, true, U)
    if not batch.rows then
        msg.post(batch.body, "enable")
        msg.post(batch.shadow, "enable")
    end
    batch.rows, batch.tex, batch.ppm, batch.order, batch.count = rows, page.texture, U, order, count
end

function M.draw(views, alpha)
    frame_no = frame_no + 1
    local n = #views - 1
    -- At pause, a late tick or the end of battle the last view owns both pose
    -- and position. Between views keep the sampled cell and interpolate travel.
    local i = math.min(smooth_poses and n or n - 1, math.floor(alpha * n))
    local t = alpha * n - i
    local list, next_list = views[i + 1].m, views[math.min(n, i + 1) + 1].m
    if batch then update_batch(views[1].settled, #list, s.ppm) end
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
            -- look: his picture's part of the draw list; his last one if this one's sheet has to wait.
            local look = e
            if ahead and spent >= LATE_MS and not cache[id] and a.look and cache[a.look[5]] then look = a.look end
            a.look = look
            id = look[5]
            local c = M.sheet(id)
            local sh = sheets[id]
            local to = at[man] or e
            local mx, mz = e[3] + (to[3] - e[3]) * t, e[4] + (to[4] - e[4]) * t
            -- Where he is drawn now (metres), for the marks over him (fx.lua).
            local w = M.where[man]
            if not w then w = {}; M.where[man] = w end
            w.x, w.z, w.frame = mx, mz, frame_no
            local facing, mul = e[7], look[8]
            local f = U / sh.px * mul -- world units per sheet px
            local ox, oy = rotate(-look[9] * f, look[10] * f, -facing)
            local x, y = mx * U - 512 + ox, mz * U - 512 + oy
            local scale = sh.texel * f
            local z = e[2] == 0 and .08 or .1 + math.min(batch and batch.order and batch.order[order] or order, 300) * 1e-4 -- ground.lua Z: the dead, the living in order
            -- fogMemory (battle.js): a remembered man dimmed, an enemy still being made out fading in.
            local fade = e[15] or 1
            place(a.body, c, look[6], x, y, z, -facing, scale, fade < 1 and vmath.vector4(1, 1, 1, fade) or live_tint)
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
            place(a.shadow, c, look[6], x + sx, y + sy, .07, -facing, scale, vmath.vector4(INK))
            show(a.shadow, INK.w > 0)
            if look[13] and (e[13] or not smooth_poses) then -- a cached pose must not replay its old flash
                used_flash = used_flash + 1
                local fl = flashes[used_flash]
                if not fl then
                    fl = sprite_go(flash_url)
                    flashes[used_flash] = fl
                end
                local fx, fy = rotate((look[13] - look[9]) * f, -(look[14] - look[10]) * f, -facing)
                local u = U
                -- Campaign tripod crews plant their feet while the gun swivels.
                -- Their optional muzzle angle accompanies the frame's muzzle offsets.
                local muzzle_heading = look[17] or facing
                local hx, hy = rotate(0, .21 * u, -muzzle_heading)
                transform(fl, mx * U - 512 + fx + hx, mz * U - 512 + fy + hy, .15, -muzzle_heading, .14 * u / 8,
                    .42 * u / 32)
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
