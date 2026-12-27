-- The troop trucks of the battle (braid/trucks.js, ?trucks=1 to 4 a side): battle.js's records of them (trucksFrame),
-- each at its place between the last two ticks, drawn from truck-pack.cjs's pictures: its wheels (rolling, the front
-- ones steering), its body, the men sitting on its benches and, once it is lost, its burnt-out wreck. Only drawing:
-- nothing here is read by the battle.
local s = require "state"
local tanks = require "tanks" -- its sprite kit: sprite_go, show, place, the destruction pictures
local M = {on = false}

local data -- data/trucks.json
local atlas -- its picture, once a truck is drawn
local shown = {} -- id -> its sprites
local before, now_ = {}, nil
local TICK = .1
-- battle.js trucksFrame's order.
local KEYS = {"id", "side", "x", "z", "heading", "steer", "roll", "v", "wreck", "destroyedAt", "seats", "seen", "roles"}
-- Each seat's man by his role code (battle.js trucksFrame roles; atlas.js), drawn as his own class (Ivan 2026-12-25).
local ROLES = {["0"] = "rifleman", ["1"] = "gunner", ["2"] = "scout", ["3"] = "sergeant", ["4"] = "medic"}
local SIDES = {[0] = "us", [1] = "ge"}
-- Each bench seat's take (main's seats, 59-strategic-truck-visual.js), so the men do not all sit alike.
local TAKES = {"sit-1", "sit-2", "sit-3", "sit-1", "sit-3", "sit-2", "sit-1", "sit-3"}
local RIDER_FPS = 5
-- With the tanks (tanks.lua Z0 .131), over the living men (.13).
local Z0, Z_ROOM = .1302, .0006
local ORDER = {scorch = .5, dust = .7, rear = 1, front = 1.2, body = 2, rider = 3, fire = 7, soot = 8, boom = 9}
local SHADOW_Z = .071 -- with the men's shadows
local BURN_S = 25

local function rotate(x, y, a)
    local c, si = math.cos(a), math.sin(a)
    return x * c - y * si, x * si + y * c
end
local function mix(a, b, t) return a + (b - a) * t end
local function turn(a, b, t) return a + math.atan2(math.sin(b - a), math.cos(b - a)) * t end

function M.init()
    data = json.decode(sys.load_resource("/data/trucks.json"))
end

local function atlas_of()
    if atlas then return atlas end
    local img = image.load_buffer(sys.load_resource(data.png), {premultiply_alpha = true, flip_vertically = true})
    local path = "/braid/trucks"
    local tex = resource.create_texture(path .. ".texturec", {type = graphics.TEXTURE_TYPE_2D, width = img.width,
        height = img.height, format = graphics.TEXTURE_FORMAT_RGBA}, img.buffer)
    local geometries, animations, frames = {}, {}, {}
    for name, f in pairs(data.frames) do
        local from = #geometries + 1
        frames[name] = f.rects
        for _, r in ipairs(f.rects) do
            local x, y, w, h = r[1], r[2], r[3], r[4]
            geometries[#geometries + 1] = {vertices = {0, h, 0, 0, w, 0, w, h},
                uvs = {x, y, x, y + h, x + w, y + h, x + w, y}, indices = {0, 1, 2, 0, 2, 3},
                width = w, height = h, pivot_x = .5, pivot_y = .5}
        end
        animations[#animations + 1] = {id = name, width = f.rects[1][3], height = f.rects[1][4], frame_start = from,
            frame_end = #geometries + 1, fps = 0, playback = go.PLAYBACK_NONE}
    end
    atlas = {image = resource.create_atlas(path .. ".texturesetc", {texture = tex, geometries = geometries,
        animations = animations}), frames = frames, bytes = img.width * img.height * 4}
    return atlas
end

function M.reset()
    for id in pairs(shown) do M.drop(id) end
    M.on, before, now_ = false, {}, nil
end
function M.drop(id)
    for _, a in pairs(shown[id].sprites) do go.delete(a.id) end
    shown[id] = nil
end

-- A tick's records (frame.trucks), or nil: a battle without trucks.
function M.take(trucks)
    M.on = trucks ~= nil
    if not trucks then return end
    before = now_ or {}
    now_ = {}
    for _, r in ipairs(trucks.t) do
        local k = {}
        for i, key in ipairs(KEYS) do k[key] = r[i] end
        now_[#now_ + 1] = k
        now_[k.id] = k
    end
end

-- Their states, alpha (0 to 1) of the way through the tick: those he sees.
function M.states(alpha)
    local out = {}
    for _, k in ipairs(now_ or {}) do
        local p = before[k.id] or k
        if k.seen == 1 then
            out[#out + 1] = {id = k.id, side = SIDES[k.side], x = mix(p.x, k.x, alpha), z = mix(p.z, k.z, alpha),
                heading = turn(p.heading, k.heading, alpha), steer = mix(p.steer, k.steer, alpha),
                -- Signed travel, including when blocked or backing up with a positive target speed.
                wheelSpeed = (k.roll - p.roll) / TICK,
                roll = mix(p.roll, k.roll, alpha), v = k.v, wreck = k.wreck == 1, destroyedAt = k.destroyedAt,
                seats = k.seats, roles = k.roles}
        end
    end
    return out
end

-- Where a truck's pictures go: {part, anim, frame, x, y (metres from its middle, y north), angle (anticlockwise),
-- w, h (metres), shadow, destruction}, from the bottom up. now: battle time (s).
function M.layout(st, now)
    local out = {}
    local hull = -st.heading
    local function put(part, anim, frame, x, y, angle, w, h, extra)
        local q = {part = part, anim = anim, frame = frame, x = x, y = y, angle = angle, w = w, h = h}
        for k, v in pairs(extra or {}) do q[k] = v end
        out[#out + 1] = q
    end
    local function about(part, anim, frame, px, py, f, angle, extra)
        local x, y = rotate(f.centre[1] - px, f.centre[2] - py, angle)
        local ax, ay = rotate(px, py, hull)
        put(part, anim, frame, ax + x, ay + y, angle, f.size[1], f.size[2], extra)
    end
    if not st.wreck then
        local rear, front = data.frames["rear wheels"], data.frames["front wheels"]
        local distance, speed = st.roll or 0, st.wheelSpeed or 0
        local roll = math.floor((distance / (2 * math.pi * data.axles.rear.radius / 8) % 1) * #rear.rects)
        local c = s.climate
        local wet = c and (c.season == "winter" or c.weather == "rain" or c.weather == "storm" or c.weather == "snow")
        if speed > .6 and not wet then
            -- Stagger the puffs. Each metre of travel puts them a metre
            -- behind the axle so they spread out along the tyre tracks.
            local spacing = 2.8
            local strength = .44 * math.min(1, (speed - .6) / 5.8)
            for i = 1, 2 do
                local side = i == 1 and -1 or 1
                local p = (distance / spacing + (i - 1) * .5) % 1
                local x, y = rotate(side * (1 + .18 * p), data.axles.rear.at[2] - .45 - spacing * p, hull)
                put("dust" .. i, "road dust", 0, x, y, hull + side * .13,
                    .86 + 1.4 * p, 1.1 + 1.65 * p, {alpha = strength * math.sin(p * math.pi)})
            end
        end
        about("rear", "rear wheels", roll, 0, 0, rear, hull, {shadow = true})
        -- The front wheels turn about their axle: BRAID's lock is clockwise, Defold's angles anticlockwise.
        local ax = data.axles.front.at
        about("front", "front wheels", roll, ax[1], ax[2], front, hull - (st.steer or 0), {shadow = true})
    else
        local age = math.max(0, now - (st.destroyedAt or now))
        put("scorch", "scorch", 0, 0, 0, hull, data.length * 1.4, data.length * 1.4, {destruction = true, alpha = .9})
        if age < .65 then
            local t = age / .65
            local f = t < .075 and 0 or t < .24 and 1 or t < .52 and 2 or 3
            local w = data.length * (.75 + .5 * math.sqrt(t))
            put("boom", "he", f, 0, 0, 0, w, w, {destruction = true, alpha = math.min(1, 1.95 * (1 - t))})
        end
        if age < BURN_S then
            local fade = math.min(1, (BURN_S - age) / 6)
            for i = 1, 2 do
                local r = data.length * (i == 1 and .25 or -.2)
                local fx, fy = rotate(0, r, hull)
                -- Fire catches under the bonnet first, then in the bed. Each
                -- plume starts at its source, after the flame has taken hold.
                local lit = age - (i == 1 and .08 or .26)
                if lit > 0 then
                    local rise = math.min(1, lit / .35)
                    local flicker = .065 * math.sin(lit * 13) + .045 * math.sin(lit * 20.7)
                    local w = data.length * .45 * (.55 + .45 * rise + flicker)
                    put("fire" .. i, "flame", (math.floor(lit * 11) + i) % 4, fx, fy, i * 2.4 + flicker,
                        w, w, {destruction = true, alpha = fade * rise})
                end
                local smoke = (age - (i == 1 and .33 or 1.85)) * .29
                if smoke > 0 then
                    local p = smoke % 1
                    put("soot" .. i, "soot", (math.floor(smoke) + i) % 4, fx + p * 3, fy + p * 3.7,
                        i * 1.9 + p * .5, data.length * (.35 + p), data.length * (.35 + p),
                        {destruction = true, alpha = fade * math.sin(p * math.pi) * .83})
                end
            end
        end
    end
    local body = data.frames[st.side .. " body"]
    about("body", st.side .. " body", 0, 0, 0, body, hull, {shadow = not st.wreck, char = st.wreck})
    if not st.wreck then
        for i, seat in ipairs(data.seats) do
            if math.floor((st.seats or 0) / 2 ^ (i - 1)) % 2 == 1 then
                local role = ROLES[(st.roles or ""):sub(i, i)] or "rifleman"
                local anim = "rider " .. st.side .. " " .. role .. " " .. TAKES[i]
                local n = #data.frames[anim].rects
                local f = math.floor(now * RIDER_FPS + i * 1.7) % n
                local x, y = rotate(seat[1], seat[2], hull)
                local size = data.frames[anim].size
                put("rider" .. i, anim, f, x, y, hull - seat[3], size[1], size[2])
            end
        end
    end
    return out
end

local WHITE, INK = vmath and vmath.vector4(1, 1, 1, 1), vmath and vmath.vector4(8 / 255, 13 / 255, 8 / 255, .4)
local CHAR = vmath and vmath.vector4(.36, .33, .31, 1)

-- list: M.states(alpha); now: battle time (s).
function M.draw(list, now)
    local kit = tanks.kit
    local seen = {}
    for i, st in ipairs(list) do
        seen[st.id] = true
        local e = shown[st.id]
        if not e then
            e = {sprites = {}}
            shown[st.id] = e
        end
        local mine = atlas_of()
        local fire = kit.atlas_of("destruction")
        local x0, y0 = st.x * s.ppm - 512, st.z * s.ppm - 512
        -- Toward the low sun on the screen, as the men's (actors.lua SH).
        local d = .3 * s.ppm
        local sx, sy = rotate(.8 * d, -d, -s.camrot)
        local used = {}
        for _, q in ipairs(M.layout(st, now)) do
            local key = q.part
            local a = e.sprites[key] or kit.sprite_go(tanks.factory())
            e.sprites[key], used[key] = a, true
            local x, y = x0 + q.x * s.ppm, y0 + q.y * s.ppm
            local layer = (q.part:match("^%a+") and ORDER[q.part:match("^%a+")]) or 2
            kit.place(a, q.destruction and fire or mine, q, x, y, Z0 + (i - 1) * Z_ROOM + layer * Z_ROOM / 10)
            kit.show(a, true)
            local tint = q.alpha and math.floor(q.alpha * 50 + .5) or q.char and "char" or "white"
            if a.tint ~= tint then
                go.set(a.url, "tint", q.alpha and vmath.vector4(1, 1, 1, tint / 50) or q.char and CHAR or WHITE)
                a.tint = tint
            end
            if q.shadow then
                local name = key .. " shadow"
                local b = e.sprites[name]
                if not b then
                    b = kit.sprite_go(tanks.factory())
                    go.set(b.url, "tint", INK)
                    e.sprites[name] = b
                end
                used[name] = true
                kit.place(b, mine, q, x + sx, y + sy, SHADOW_Z)
                kit.show(b, true)
            end
        end
        for name, a in pairs(e.sprites) do if not used[name] then kit.show(a, false) end end
    end
    for id in pairs(shown) do if not seen[id] then M.drop(id) end end
end

-- The ids of the trucks drawn now.
function M.shown_ids() return shown end

-- The trucks' texture and its bytes.
function M.stats()
    if not atlas then return 0, 0 end
    return 1, atlas.bytes
end

return M
