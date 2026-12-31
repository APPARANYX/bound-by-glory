-- Overhead air impacts. Sample from the current packet plus the same fraction
-- of a tick as the rest of the sky. No timers, simulation writes or live RNG.
local M = {capacity = 6 * 26}
local sin, cos, exp, floor = math.sin, math.cos, math.exp, math.floor
local tau = 2 * math.pi
local function ease(x)
    x = math.max(0, math.min(1, x))
    return x * x * (3 - 2 * x)
end

-- Reuse the mesh's rows. The atlas has a clear border on every 256 px cell.
local function add(rows, n, id, x, z, angle, w, h, alpha)
    if alpha < 0.002 then return n end
    n = n + 1
    local r = rows[n]
    if not r then r = {}; rows[n] = r end
    r[1], r[2], r[3], r[4], r[5], r[6] = x, z, angle, w, h, alpha
    r[7], r[8], r[9], r[10] = (id % 4) * 256, floor(id / 4) * 256, 256, 256
    return n
end

local function impact(rows, n, b, dt)
    local x, z, t = b.x, b.z, b.progress * 3.6 + dt
    if t < 0 or t >= 3.6 then return n end
    -- Each group uses a separate sequence so skipping a faded layer never
    -- changes a later layer's angle. The same point replays the same plume.
    local seed = (floor(x * 64) * 719 + floor(z * 64) * 3181) % 65521
    local turn = tau * seed / 65521
    local lift = 1 - exp(-5 * t)
    local spread = 1 - exp(-9 * t)
    local fade = 1 - ease((t - 0.85) / 2.75)
    local drift = t * (1.3 + 0.4 * cos(turn))
    local span = 9 + 28 * spread + 5 * t
    n = add(rows, n, 12, x + drift + lift * 2, z - lift * 2, 0, span, span, 0.88 * fade)

    -- Low, light-coloured skirt reaches the ground first. Leave open gaps.
    if t < 2.1 then
        local radius = 13.5 * spread + 1.6 * t
        for i = 1, 5 do
            local a = turn + i * 1.24 + 0.24 * sin(i + turn)
            local d = radius * (0.89 + 0.11 * cos(a * 3))
            local w = (3 + 14 * lift + 5 * t) * (1 + 0.28 * sin(a * 5))
            n = add(rows, n, 6 + i % 2, x + d * sin(a), z + d * cos(a), a, w, w * 0.76,
                0.76 * (1 - ease((t - 0.26) / 1.84)))
        end
    end

    -- Heavy rolling smoke. Deeper lobes part slowly as the crown drifts.
    local state = seed
    for i = 1, 6 do
        state = (state * 251 + 97) % 65521
        local r = state / 65521
        local a = turn + tau * i / 6 + 0.6 * r
        local d = (4 + r * 6) * lift + t * 0.62
        local w = (3 + 12 * (1 - exp(-t * (3 + 6 * r))) + 5 * t) * (0.84 + r * 0.32)
        n = add(rows, n, state % 4, x + drift + d * sin(a), z + d * cos(a) + t * 0.52,
            (r - 0.5) * (0.8 + t), w, w * (1.12 - 0.22 * r),
            ease(t / 0.16) * (1 - ease((t - 0.55 - 0.5 * r) / 2.55)))
    end

    -- Directional earth fans. The narrow ends stay at the impact while
    -- the tips race ahead, break up and subside at different times.
    if t < 1.25 then
        state = (seed + 1973) % 65521
        for i = 1, 6 do
            state = (state * 251 + 97) % 65521
            local r = state / 65521
            local a = turn + i * 2.4 + r * 0.96 + t * 0.13 * sin(i * 7 + turn)
            local h = (12 + 15 * r) * (1 - exp(-t * (7 + r * 6))) + 2
            local d = h * (0.37 + 0.13 * t)
            n = add(rows, n, 8 + state % 3, x + sin(a) * d, z + cos(a) * d, a,
                h * (0.5 + 0.17 * sin(a * 3) + t * 0.43), h, 1 - ease((t - 0.18 - r * 0.31) / 0.7))
        end
    end
    for i = 1, 3 do
        local a = turn + 2.1 * i
        local w = (4 + 11 * spread + 3 * t) * (0.9 + 0.18 * cos(a))
        local d = 3.7 * lift
        local smoke = i == 3
        n = add(rows, n, smoke and seed % 4 or 4 + i % 2,
            x + d * sin(a) + drift, z + d * cos(a) + 1.3 * t, sin(a) * (0.45 + 0.42 * t), w, w,
            smoke and ease((t - 0.34) / 0.65) * fade or (1 - ease((t - 0.37) / 1.28)))
    end
    if t < 0.43 then
        local heat = 1 - ease((t - 0.04) / 0.39)
        local w = 6 + 12 * spread
        n = add(rows, n, 13, x, z, turn, w, w, heat)
        n = add(rows, n, 13, x + sin(turn) * 4 * spread, z + cos(turn) * 4 * spread,
            turn + 2, w * 0.68, w * 0.72, heat)
        n = add(rows, n, 14, x, z, 0, 25 + 37 * spread, 25 + 37 * spread, 1 - ease(t / 0.22))
    end
    if t < 1.55 then
        local near = 4 + 54 * (1 - exp(-3.1 * t))
        local far = 5 + 64 * (1 - exp(-4.6 * t))
        n = add(rows, n, 11, x, z, turn, near, near, 1 - ease((t - 0.65) / 0.9))
        n = add(rows, n, 15, x, z, -turn, far, far, 1 - ease((t - 0.33) / 0.72))
    end
    return n
end

function M.sample(rows, events, dt)
    local n = 0
    for i = 1, math.min(6, #events) do
        n = impact(rows, n, events[i], dt)
    end
    return n
end
return M
