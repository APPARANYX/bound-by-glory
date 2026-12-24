-- The battle's own tanks (braid/armor.js, ?armor=1 to 3 a side; none by default): battle.js's records of them, as the
-- states tanks.lua draws and tank_sound.lua plays, each at its place between the last two ticks. Nothing is decided
-- here: a tank he does not see is only heard, and one the battle no longer lists is gone.
local M = {on = false}
local before, now_, hits = {}, nil, {}
-- battle.js armorFrame's order.
local KEYS = {"id", "kind", "x", "z", "heading", "turret", "left", "right", "cannon", "strikes", "wreck", "loss",
    "destroyedAt", "throwSide", "land_x", "land_z", "crew", "exposed", "role", "down", "look", "aim", "shots", "mg", "seen"}

function M.reset() M.on, before, now_, hits = false, {}, nil, {} end
M.reset()

-- A tick's records (frame.armor), or nil: a battle without tanks.
function M.take(armor)
    M.on = armor ~= nil
    if not armor then return end
    before = now_ or {}
    now_ = {}
    for _, r in ipairs(armor.t) do
        local k = {}
        for i, key in ipairs(KEYS) do k[key] = r[i] end
        now_[#now_ + 1] = k
        now_[k.id] = k
    end
    for _, e in ipairs(armor.e or {}) do
        hits[#hits + 1] = {n = e[1], at = e[2], x = e[3], z = e[4], kind = e[5], a = math.pi / 2 - e[6], on = e[7],
            seen = e[8] == 1, size = e[9]}
    end
end

-- What went off since the last call: once each, whoever fired it. The first to draw, all of them to hear.
function M.hits()
    local seen, all = {}, hits
    for _, h in ipairs(all) do if h.seen then seen[#seen + 1] = h end end
    hits = {}
    return seen, all
end

local function mix(a, b, t) return a + (b - a) * t end
local function turn(a, b, t) return a + math.atan2(math.sin(b - a), math.cos(b - a)) * t end

-- Their states, alpha (0 to 1) of the way through the tick: those he sees, and all of them (to hear).
function M.states(alpha)
    local seen, all = {}, {}
    for i, k in ipairs(now_ or {}) do
        local p = before[k.id] or k
        local st = {id = k.id, kind = k.kind, x = mix(p.x, k.x, alpha), z = mix(p.z, k.z, alpha),
            heading = turn(p.heading, k.heading, alpha), turret = turn(p.turret, k.turret, alpha),
            left = mix(p.left, k.left, alpha), right = mix(p.right, k.right, alpha),
            cannon = k.cannon, strikes = k.strikes, mg = k.mg, wreck = k.wreck == 1, loss = k.loss, throwSide = k.throwSide,
            destroyedAt = k.wreck == 1 and k.destroyedAt or nil,
            land = k.loss == "cookoff" and {x = k.land_x, z = k.land_z} or nil,
            crew = {crew = k.crew, exposed = k.exposed == 1, role = k.role, down = k.down == 1, bleeding = k.down == 1,
                look = turn(p.look, k.look, alpha), aim = turn(p.aim, k.aim, alpha), shots = k.shots}}
        all[i] = st
        if k.seen == 1 then seen[#seen + 1] = st end
    end
    return seen, all
end

return M
