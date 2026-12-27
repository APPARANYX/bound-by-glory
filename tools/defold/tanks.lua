-- The tanks: each one's tracks, hull and turret, its commander's hatch, his blood, himself and his roof gun
-- (tank-pack.cjs's pictures and measures), put where a list of states says. Only drawing: nothing here is read
-- by the battle.
--
-- A tank's state, each frame (headings as BRAID's: radians clockwise from north):
--   id, kind (tanks.json's name: "Tiger I"), x, z (metres, its turret ring's centre), heading, turret (its heading
--   in the world), left, right (metres each track has run, forward positive), roof (true / false: with or without
--   its roof gun; nil: as commander.json has it), crew (tank_crew.lua's want, with look and aim as headings),
--   cannon (rounds its main gun has fired so far: a count), wreck (true: burnt out, nobody in it);
--   tank_sound.lua also reads strikes (rounds that hit it so far) and burst ({n, x, z}: its shells burst so far, the last where)
-- A tank left out of the list is gone, and its commander's state with it.
local s = require "state"
local crew = require "tank_crew"
local destruction = require "destruction"
local M = {}

local data, by_name = nil, {}
local root, factory_url, flash_url
local atlases = {} -- a side's texture, once a tank of it is drawn
local shown = {} -- id -> its commander and its sprites
local last -- the battle time last drawn
local pool, pooled = {hits = {}}, {} -- the battle's shells gone off (destruction.lua), and their sprites

-- Over the living men (actors.lua: to .13), under their muzzle flashes (.15) and the tops.
local Z0, Z_ROOM, Z_MOST = .131, .016, .0016
local Z_HOLE, Z_BURST = .0705, .1475 -- a shell's hole under the men, its burst over the tanks
local ORDER = {prongs = .9, left = 1, right = 1, hull = 2, barrel = 2.5, turret = 3, hatch = 4, pool = 5, crew = 6, roof = 7, flash = 8, blast = 9, smoke = 8.5, port = .4, starboard = .5, left_dust = .6, right_dust = .7}
local BLAST_M = {light = .9, medium = 1.5, heavy = 2.1} -- a main gun's flash scale in metres
-- Its recoil: metres the barrel runs back into the turret, and metres the shot rocks the tank back on its tracks;
-- s to get there, and s until each is home again.
local RECOIL, ROCK = {light = .2, medium = .35, heavy = .5}, {light = .02, medium = .05, heavy = .08}
local OUT, HOME = .05, {recoil = .7, rock = .45}
local SHADOW_Z = .071 -- with the men's shadows
local PARK = 7 -- source px the parked gun's grip stands off the hatch's rim

local function rotate(x, y, a)
    local c, si = math.cos(a), math.sin(a)
    return x * c - y * si, x * si + y * c
end

-- How far back (0 to 1) something thrown back by a shot is, t seconds after it.
local function back(t, home)
    if not t or t >= home then return 0 end
    if t < OUT then return math.sin(t / OUT * math.pi / 2) end
    return .5 + .5 * math.cos((t - OUT) / (home - OUT) * math.pi)
end

function M.load(raw)
    data = raw
    for _, t in ipairs(data.tanks) do by_name[t.name] = t end
    return data
end
function M.names()
    local out = {}
    for i, t in ipairs(data.tanks) do out[i] = t.name end
    return out
end
function M.spec(name) return by_name[name] end
function M.has_roof(t, state)
    if not t.roof then return false end
    if state.roof == nil then return t.roof.on end
    return state.roof
end

function M.init(view_root, sprite_factory, flash_factory)
    M.load(json.decode(sys.load_resource("/data/tanks.json")))
    root, factory_url, flash_url = view_root, sprite_factory, flash_factory
end

-- Capture the firing transform once. The dust must stay behind when the tank moves.
function M.shot(e, state, dt)
    local n = state.cannon or 0
    if state.wreck or dt > 2 or (e.cannon and n < e.cannon) then
        e.shot = nil
    elseif e.cannon and n > e.cannon then
        e.shot = {age = 0, x = state.x, z = state.z, hull = -state.heading, turret = -state.turret}
    elseif e.shot then
        e.shot.age = e.shot.age + dt
        if e.shot.age >= 1.25 then e.shot = nil end
    end
    e.cannon = n
    return e.shot
end

local function discharge(out, t, state, shot)
    local age, angle, scale = shot.age, shot.turret, BLAST_M[t.class]
    local function cloud(part, anim, across, forward, w, h, alpha, spin)
        local x, y = rotate(t.muzzle[1] / t.metre + across, t.muzzle[2] / t.metre + forward, angle)
        out[#out + 1] = {part = part, anim = anim, frame = 0, x = shot.x - state.x + x,
            y = shot.z - state.z + y, angle = angle + spin, w = w, h = h, alpha = alpha}
    end
    if age < .115 then
        local length = scale * (1.25 + 3 * age)
        cloud("blast", "fireball", 0, length / 2, length, length, 1 - (age / .115)^2, 0)
    end
    if age >= .025 then
        local size = scale * (1 + 2 * math.sqrt(age))
        cloud("smoke", "smoke", .32 * age, scale * (.48 + .96 * age), size, 1.18 * size,
            .76 * (1 - age / 1.25)^2, age * .5)
    end
    -- The hull rocks on its suspension. Brief, lower puffs rise beside the tracks.
    if age >= .05 and age < .6 then
        local p = (age - .05) / .55
        for _, side in ipairs({"left", "right"}) do
            local track = t[side]
            local x, y = rotate(track.at[1] / t.metre * (1.12 + .4 * p), track.at[2] / t.metre, shot.hull)
            out[#out + 1] = {part = side .. "_dust", anim = "dirt", frame = 0, x = shot.x - state.x + x,
                y = shot.z - state.z + y, angle = shot.hull, w = scale * (.8 + p),
                h = t.hull.size[2] / t.metre * (.7 + .35 * p), alpha = .48 * (1 - p)^2}
        end
    end
    if age >= .045 and age < .95 then
        local p = math.sqrt((age - .045) / .905)
        local size = scale * (1.15 + 2.1 * p)
        for side = -1, 1, 2 do
            cloud(side < 0 and "port" or "starboard", "dirt", side * scale * (.65 + 1.55 * p),
                -.65 * p, size, .76 * size, .84 * (1 - age / .95)^2, side * (.35 + p))
        end
    end
end

-- Where a tank's pictures go: {part, anim, frame, x, y (metres from its ring's centre, y north), angle
-- (anticlockwise), w, h (metres)}, from the bottom up. hull, turret: anticlockwise headings; pose: tank_crew's; blast: captured shot or nil.
function M.layout(t, state, hull, turret, pose, roofed, blast)
    local fired = blast and blast.age
    local out = {}
    local m = 1 / t.metre
    -- All but the tracks and the flash rocks back from the shot, away from where the gun points.
    local rock = back(fired, HOME.rock) * ROCK[t.class] * t.metre
    local rx, ry = rotate(0, -rock, turret)
    local function put(part, anim, frame, x, y, angle, w, h)
        if part ~= "left" and part ~= "right" then x, y = x + rx, y + ry end
        out[#out + 1] = {part = part, anim = anim, frame = frame, x = x * m, y = y * m, angle = angle, w = w * m, h = h * m}
    end
    -- About a point (px, py) turned to `angle`: a picture whose centre lies `centre` from it.
    local function about(part, anim, frame, px, py, centre, size, angle)
        local x, y = rotate(centre[1], centre[2], angle)
        put(part, anim, frame, px + x, py + y, angle, size[1], size[2])
    end
    for _, side in ipairs({"left", "right"}) do
        local q = t[side]
        local x, y = rotate(q.at[1], q.at[2], hull)
        local turns = (state[side] or 0) * t.metre / t.pitch
        about(side, t.name .. " " .. side, math.min(7, math.floor((turns % 1) * 8)), x, y, q.centre, q.size, hull)
    end
    if t.prongs and M.prongs then about("prongs", t.name .. " prongs", 0, 0, 0, t.prongs.centre, t.prongs.size, hull) end
    about("hull", t.name .. " hull", 0, 0, 0, t.hull.centre, t.hull.size, hull)
    -- The barrel slides back under the turret's front.
    local bx, by = rotate(0, -back(fired, HOME.recoil) * RECOIL[t.class] * t.metre, turret)
    about("barrel", t.name .. " barrel", 0, bx, by, t.barrel.centre, t.barrel.size, turret)
    about("turret", t.name .. " turret", 0, 0, 0, t.turret.centre, t.turret.size, turret)
    local hx, hy = rotate(t.hatch[1], t.hatch[2], turret)
    if pose.hatch > 0 then put("hatch", t.name .. " hatch", pose.hatch, hx, hy, turret, t.lid, t.lid) end
    local facing = turret + pose.yaw
    if pose.pool and M.gore then put("pool", "pool", pose.pool, hx, hy, facing, t.pool, t.pool) end
    if pose.clip then put("crew", pose.clip, pose.frame, hx, hy, facing, t.crew, t.crew) end
    if roofed then
        local r = t.roof
        local angle = turret + pose.roof
        -- Parked, the grip stands clear of the opening; held, it is in his hands, which its recoil throws back.
        local parked = t.radius + PARK
        local reach = parked + (r.hand[2] - parked) * pose.hold - pose.recoil * t.crew
        local gx, gy = rotate(r.hand[1], reach, angle)
        gx, gy = hx + gx, hy + gy
        about("roof", t.name .. " roof", 0, gx, gy, r.centre, r.size, angle)
        if pose.flash then
            local fx, fy = rotate(r.muzzle[1], r.muzzle[2], angle)
            put("flash", nil, 0, gx + fx, gy + fy, angle, 0, 0)
        end
    end
    if blast then discharge(out, t, state, blast) end
    return out
end

-- Its prongs once it is lost: torn off by the blast, they lie before its bow, a step off and askew.
local function shed(out, t, state, now)
    if not (t.prongs and M.prongs) then return end
    local u = math.min(1, math.max(0, now - (state.destroyedAt or now)) / .45)
    u = u * (2 - u)
    local hull, side = -state.heading, state.throwSide or 1
    local x, y = rotate(t.prongs.centre[1] - side * 45 * u, t.prongs.centre[2] + 60 * u, hull)
    out[#out + 1] = {part = "prongs", anim = t.name .. " prongs", frame = 0, x = x / t.metre, y = y / t.metre,
        angle = hull + side * .55 * u, w = t.prongs.size[1] / t.metre, h = t.prongs.size[2] / t.metre}
end

local function atlas_of(side)
    local a = atlases[side]
    if a then return a end
    local sheet = side == "destruction" and data.destruction or data.sheets[side]
    local img = image.load_buffer(sys.load_resource(sheet.png), {premultiply_alpha = true, flip_vertically = true})
    local path = "/braid/tanks-" .. side
    local tex = resource.create_texture(path .. ".texturec", {type = graphics.TEXTURE_TYPE_2D, width = img.width,
        height = img.height, format = graphics.TEXTURE_FORMAT_RGBA}, img.buffer)
    local geometries, animations = {}, {}
    for name, frames in pairs(sheet.frames) do
        local from = #geometries + 1
        for _, f in ipairs(frames) do
            local x, y, w, h = f[1], f[2], f[3], f[4]
            geometries[#geometries + 1] = {vertices = {0, h, 0, 0, w, 0, w, h},
                uvs = {x, y, x, y + h, x + w, y + h, x + w, y}, indices = {0, 1, 2, 0, 2, 3},
                width = w, height = h, pivot_x = .5, pivot_y = .5}
        end
        animations[#animations + 1] = {id = name, width = frames[1][3], height = frames[1][4], frame_start = from,
            frame_end = #geometries + 1, fps = 0, playback = go.PLAYBACK_NONE}
    end
    a = {image = resource.create_atlas(path .. ".texturesetc", {texture = tex, geometries = geometries,
        animations = animations}), frames = sheet.frames, bytes = img.width * img.height * 4}
    atlases[side] = a
    return a
end

local function sprite_go(url)
    -- Unturned and unscaled (factory.create would take the view root's turn and zoom), as actors.lua's.
    local id = factory.create(url, nil, vmath.quat(), nil, vmath.vector3(1, 1, 1))
    go.set_parent(id, root, false)
    return {id = id, url = msg.url(nil, id, "sprite"), on = true}
end
local function show(a, on)
    if a.on ~= on then
        msg.post(a.url, on and "enable" or "disable")
        a.on = on
    end
end

local function place(a, atlas, q, x, y, z)
    if q.anim and (a.anim ~= q.anim or a.frame ~= q.frame) then
        if not a.anim then go.set(a.url, "image", atlas.image) end
        sprite.play_flipbook(a.url, q.anim, nil, {offset = (q.frame + .5) / #atlas.frames[q.anim], playback_rate = 0})
        a.anim, a.frame = q.anim, q.frame
    end
    go.set_position(vmath.vector3(x, y, z), a.id)
    go.set_rotation(vmath.quat_rotation_z(q.angle), a.id)
    if q.anim then
        local f = atlas.frames[q.anim][q.frame + 1]
        go.set_scale(vmath.vector3(q.w * s.ppm / f[3], q.h * s.ppm / f[4], 1), a.id)
    else -- the men's muzzle flash (actors.lua: 8 x 32 px, its foot at the muzzle)
        go.set_scale(vmath.vector3(q.long / 3 * s.ppm / 8, q.long * s.ppm / 32, 1), a.id)
    end
end

local function drop(id)
    for _, a in pairs(shown[id].sprites) do go.delete(a.id) end
    shown[id] = nil
end

-- Nothing of any tank is kept (a new battle, the tanks turned off).
function M.reset()
    for id in pairs(shown) do drop(id) end
    for _, a in pairs(pooled) do go.delete(a.id) end
    pool, pooled = {hits = {}}, {}
    last = nil
end

function M.factory() return factory_url end

-- What a commander's state is now (checks).
function M.crew(id) return shown[id] and shown[id].crew end

local WHITE, CHAR = vmath and vmath.vector4(1, 1, 1, 1), vmath and vmath.vector4(.36, .33, .31, 1)
local INK = vmath and vmath.vector4(8 / 255, 13 / 255, 8 / 255, .4)
local SHADOW = {prongs = true, left = true, right = true, hull = true, turret = true, barrel = true}

-- list: the tanks' states at battle time `now` (s). Time run back (another battle, a replay's jump) starts every
-- commander anew.
-- hits: the battle's shells that went off since the last call (tank_battle.lua), drawn whoever fired them.
function M.draw(list, now, hits)
    if last and now < last then M.reset() end
    local dt = last and now - last or 0
    last = now
    local seen = {}
    local room = math.min(Z_MOST, Z_ROOM / math.max(1, #list))
    for i, state in ipairs(list) do
        local t = by_name[state.kind]
        if not t then
            if not M.unknown then print("TANKS: no pictures for " .. tostring(state.kind)) end
            M.unknown = true
        else
            seen[state.id] = true
            local e = shown[state.id]
            if e and e.kind ~= state.kind then drop(state.id); e = nil end
            if not e then
                e = {kind = state.kind, crew = crew.new(data), sprites = {}}
                shown[state.id] = e
            end
            local atlas = atlas_of(t.side)
            local roofed = M.has_roof(t, state) and not state.wreck
            -- Burnt out: whoever was in it is gone, and his state with him.
            if state.wreck then e.crew = crew.new(data) end
            M.shot(e, state, dt)
            -- BRAID's headings are clockwise, Defold's angles anticlockwise: turned round here, once.
            local hull, turret = -state.heading, -state.turret
            local w = {}
            for k, v in pairs(state.crew) do w[k] = v end
            w.look, w.aim, w.turret, w.roof = -(w.look or state.turret), -(w.aim or state.turret), turret, roofed
            if not state.wreck then crew.step(e.crew, dt, w) end
            local x0, y0 = state.x * s.ppm - 512, state.z * s.ppm - 512
            -- Toward the low sun on the screen, as the men's (actors.lua SH).
            local d = .42 * s.ppm
            local sx, sy = rotate(.8 * d, -d, -s.camrot)
            local used = {}
            destruction.step(e, state, now)
            local parts = state.wreck and {} or M.layout(t, state, hull, turret, crew.pose(e.crew), roofed, e.shot)
            if state.wreck then shed(parts, t, state, now) end
            destruction.draw(parts, e, state, t, data.destruction.mounts[t.name], now)
            for _, q in ipairs(parts) do
                local x, y = x0 + q.x * s.ppm, y0 + q.y * s.ppm
                local a = e.sprites[q.part] or sprite_go(q.anim and factory_url or flash_url)
                e.sprites[q.part], used[q.part] = a, true
                if not q.anim then
                    q.long = .42
                    local ux, uy = rotate(0, q.long / 2 * s.ppm, q.angle)
                    x, y = x + ux, y + uy
                end
                local sheet = q.destruction and atlas_of("destruction") or atlas
                place(a, sheet, q, x, y, Z0 + (i - 1) * room + (q.layer or ORDER[q.part]) * room / 10)
                show(a, true)
                local tint = state.wreck and CHAR or WHITE
                if q.alpha or state.ghost then -- (ghost: where an enemy was last seen, tank_battle.lua)
                    go.set(a.url, "tint", vmath.vector4(1, 1, 1, (q.alpha or 1) * (state.ghost or 1)))
                elseif q.anim and (a.tint or WHITE) ~= tint then
                    go.set(a.url, "tint", tint)
                    a.tint = tint
                end
                if SHADOW[q.part] and not state.ghost then
                    local name = q.part .. " shadow"
                    local b = e.sprites[name]
                    if not b then
                        b = sprite_go(factory_url)
                        go.set(b.url, "tint", INK)
                        e.sprites[name] = b
                    end
                    used[name] = true
                    place(b, atlas, q, x + sx, y + sy, SHADOW_Z)
                    show(b, true)
                end
            end
            for name, a in pairs(e.sprites) do if not used[name] then show(a, false) end end
        end
    end
    for id in pairs(shown) do if not seen[id] then drop(id) end end
    for _, e in ipairs(hits or {}) do destruction.add(pool, e) end
    local parts, used = {}, {}
    destruction.rounds(parts, pool, now)
    for _, q in ipairs(parts) do
        local a = pooled[q.part] or sprite_go(factory_url)
        pooled[q.part], used[q.part] = a, true
        -- Preserve the order of a shell burst and its incoming exposure in the shared pool.
        local z = q.layer < 1 and Z_HOLE or Z_BURST + (q.layer - 9.6) * .001
        place(a, atlas_of("destruction"), q, q.x * s.ppm - 512, q.y * s.ppm - 512, z)
        go.set(a.url, "tint", vmath.vector4(1, 1, 1, q.alpha))
        show(a, true)
    end
    for part, a in pairs(pooled) do if not used[part] then show(a, false) end end
end

-- The tanks' textures and their bytes.
function M.stats()
    local n, bytes = 0, 0
    for _, a in pairs(atlases) do n, bytes = n + 1, bytes + a.bytes end
    return n, bytes
end

-- What nests.lua draws with.
M.kit = {atlas_of = atlas_of, sprite_go = sprite_go, show = show, place = place, CHAR = CHAR, INK = INK,
    nests = function() return data.nests end}

M.gore = true
M.prongs = true -- ?prongs=0
return M
