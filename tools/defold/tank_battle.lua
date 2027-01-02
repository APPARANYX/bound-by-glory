-- The battle's own tanks (braid/armor.js, ?armor=1 to 3 a side; none by default): battle.js's records of them, as the
-- states tanks.lua draws and tank_sound.lua plays, each at its place between the last two ticks. Nothing is decided
-- here: a tank he does not see is only heard, and one the battle no longer lists is gone.
local M = {on = false}
local before, now_, hits = {}, nil, {}
local rounds, blasts = {}, {}
local ghosts = {}
local nests, nests_before -- the machine guns' nests (nests.lua), this tick's and the last's
M.ghosts = true -- ?tankGhosts=0: an enemy tank he loses sight of is simply gone
local TICK = .1
local BLAST_R = 8 -- metres: how wide a 75 mm shell's shock ring starts from (a grenade's is 4 or 5)
M.GLOW = .28 -- s a tracer's track glows on after the shell
-- battle.js armorFrame's order.
local KEYS = {"id", "kind", "x", "z", "heading", "turret", "left", "right", "cannon", "strikes", "wreck", "loss",
    "destroyedAt", "throwSide", "land_x", "land_z", "crew", "exposed", "role", "down", "look", "aim", "shots", "mg", "seen"}

function M.reset()
    M.on, before, now_, hits = false, {}, nil, {}
    rounds, blasts, ghosts = {}, {}, {}
    nests, nests_before = nil, nil
end
M.reset()

-- A tick's records (frame.armor), or nil: a battle without tanks. time: the battle's, at that tick.
function M.take(armor, time)
    M.on = armor ~= nil
    nests_before, nests = nests, armor and armor.n
    if not armor then return end
    ghosts = {}
    for _, g in ipairs(M.ghosts and armor.g or {}) do
        ghosts[#ghosts + 1] = {id = g[1] .. " last seen", kind = g[2], x = g[3], z = g[4], heading = g[5], turret = g[6],
            ghost = g[7], left = 0, right = 0, cannon = 0, strikes = 0, wreck = false,
            crew = {crew = 1, exposed = false, role = "scan", look = g[6], aim = g[6], shots = 0}}
    end
    before = now_ or {}
    now_ = {}
    for _, r in ipairs(armor.t) do
        local k = {}
        for i, key in ipairs(KEYS) do k[key] = r[i] end
        now_[#now_ + 1] = k
        now_[k.id] = k
        -- One that blows up with its ammunition: a shock ring of its own.
        local was = before[k.id]
        if k.loss == "cookoff" and was and was.wreck == 0 and k.seen == 1 then
            blasts[#blasts + 1] = {at = time or 0, x = k.x, z = k.z, r = 1.5 * BLAST_R}
        end
    end
    for _, p in ipairs(armor.s or {}) do
        rounds[#rounds + 1] = {x0 = p[1], z0 = p[2], x1 = p[3], z1 = p[4], t0 = (time or 0) + p[5] * TICK,
            t1 = (time or 0) + p[6] * TICK, side = p[7], ammo = p[8],
            h0 = p[9], h1 = p[10]}
    end
    for _, e in ipairs(armor.e or {}) do
        hits[#hits + 1] = {n = e[1], at = e[2], x = e[3], z = e[4], kind = e[5], a = math.pi / 2 - e[6], on = e[7],
            seen = e[8] == 1, size = e[9], satchel = e[10] == 1}
        if e[8] == 1 and e[5] == "he" then blasts[#blasts + 1] = {at = e[2], x = e[3], z = e[4], r = BLAST_R * e[9]} end
    end
end

-- What went off since the last call: once each, whoever fired it. The first to draw, all of them to hear.
function M.hits()
    local seen, all = {}, hits
    for _, h in ipairs(all) do if h.seen then seen[#seen + 1] = h end end
    hits = {}
    return seen, all
end

-- What of a list is not over yet, `life` s after its time under `key`.
local function live(list, key, now, life)
    local out = {}
    for _, e in ipairs(list) do if now < e[key] + life then out[#out + 1] = e end end
    return out
end
-- The shells' tracks to draw now (fx.lua): {x0, z0, x1, z1, t0, t1, side, ammo, h0, h1 (a rifle
-- grenade's height)}, M.GLOW s after them too.
-- bare: without tracers (?shellTracers=0), the rifle grenades alone.
function M.rounds(now, bare)
    rounds = live(rounds, "t1", now, M.GLOW)
    if not bare then return rounds end
    local out = {}
    for _, r in ipairs(rounds) do if r.ammo == "heat" then out[#out + 1] = r end end
    return out
end
-- The shock rings running now, `life` s each: {at, x, z, r (m)}.
function M.blasts(now, life)
    blasts = live(blasts, "at", now, life)
    return blasts
end

-- How much the ground shakes at (x, z), 0 to 1: every tank on the move within REACH metres, the nearer, faster and
-- heavier the more, whether he sees it or not.
local REACH, FULL = 100, 2.5 -- m; m/s from which one shakes it fully
local HEFT = {["M5A1 Stuart"] = .6, ["Panzer II Luchs"] = .6, ["M4A3 Sherman"] = .85, ["Panzer IV H"] = .85}
function M.tremor(x, z)
    local sum = 0
    for _, k in ipairs(now_ or {}) do
        local p = before[k.id]
        if p and k.wreck == 0 then
            local d = math.sqrt((k.x - x) ^ 2 + (k.z - z) ^ 2)
            local v = (math.abs(k.left - p.left) + math.abs(k.right - p.right)) / 2 / TICK
            if d < REACH then sum = sum + ((1 - d / REACH) * math.min(1, v / FULL) * (HEFT[k.kind] or 1)) ^ 2 end
        end
    end
    return math.min(1, math.sqrt(sum))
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
    -- Where he last saw those he has lost: to draw only.
    for _, g in ipairs(ghosts) do seen[#seen + 1] = g end
    return seen, all
end

-- The nests, alpha of the way through the tick, or nil.
function M.nests(alpha)
    if not nests then return nil end
    local out = {}
    for i, n in ipairs(nests) do
        local p = nests_before and nests_before[i] or n
        out[i] = {id = n[1], x = n[2], z = n[3], a = n[4], side = n[5], heading = turn(p[6], n[6], alpha), wreck = n[7] == 1}
    end
    return out
end

return M
