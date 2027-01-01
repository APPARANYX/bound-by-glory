-- Overhead air impacts. Sample from the current packet plus the same fraction
-- of a tick as the rest of the sky. No timers, simulation writes or live RNG.
-- Two 1.5 s-spaced mortar bursts per side fit the two-second art window.
local mortar_cap = 4
local M = {capacity = (6 + mortar_cap) * 26 + 4 * 100 + 8 * 16}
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

local function impact(rows, n, b, t)
    local x, z = b.x, b.z
    if t < 0 or t >= 3.6 then return n end
    -- Each group uses a separate sequence so skipping a faded layer never
    -- changes a later layer's angle. The same point replays the same plume.
    local seed = (floor(x * 64) * 719 + floor(z * 64) * 3181 + (b.variant or 0) * 20173) % 65521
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

-- A compact, fast flash surrounded by an uneven low skirt. This is also
-- the ignition at the centre of a lane. No aircraft or impact clock needed.
local function satchel(rows, n, x, z, t, turn)
    if t < 0 or t >= 2 then return n end
    local spread = 1 - exp(-10 * t)
    local fade = 1 - ease((t - 0.44) / 1.56)
    local w = 3 + 10 * spread + t * 2
    n = add(rows, n, 12, x + 0.45, z - 0.45, 0, w, w, fade * 0.82)
    for i = 1, 5 do
        local a = turn + 1.26 * i + 0.3 * sin(i * 5 + turn)
        local d = (3.6 + sin(3 * a)) * spread + t
        local size = (1 + 4 * spread + t * 2.5) * (1 + 0.22 * cos(a * 4))
        n = add(rows, n, 6 + i % 2, x + sin(a)*d, z + cos(a)*d, a, size, size * 0.81,
            0.85 * (1 - ease((t - 0.15) / 1.05)))
    end
    for i = 1, 4 do
        local a = turn + i * 1.57
        local d = (1.5 + 0.7 * sin(3 * a)) * spread
        local size = 0.9 + 5 * spread + t * (2 + cos(a))
        n = add(rows, n, i % 4, x + d*sin(a) + t*1.1, z + d*cos(a) + t*0.7,
            sin(a)*(0.28 + t*0.45), size, size, ease(t/0.13)*fade)
    end
    for i = 1, 3 do
        local a = turn + 2.1 * i
        local d = spread * (1.4 + sin(a))
        local size = 1 + 3.6 * spread
        n = add(rows, n, i % 2 + 4, x + sin(a)*d, z + cos(a)*d, a, size, size,
            1 - ease((t - 0.15) / 0.54))
    end
    n = add(rows, n, 13, x, z, turn, 2 + spread*5, 2 + spread*5, 1 - ease((t - 0.045)/0.25))
    n = add(rows, n, 14, x, z, 0, w*1.65, w*1.65, 1 - ease(t/0.17))
    local debris = 2 + 18 * (1 - exp(-4 * t))
    return add(rows, n, 15, x, z, turn, debris, debris, 1 - ease((t - 0.25)/0.64))
end

-- The retained scenery sprite retires at completion. Hold the untouched
-- ends in place using the very same painted lane, cropped at tooth seams.
-- Only the four straight 20 m Shingle sites have these atlas strips.
local function barrier(rows, n, x, z, t, lane)
    local pitch = 20 / 12
    local removed = math.min(6, 1 + floor(t / 0.078))
    local intact = (6 - removed) * pitch
    local left = 200 + ((lane-1) % 2) * 400
    local top = 1024 + floor((lane-1) / 2) * 128
    for sign = -1, 1, 2 do
        if intact > 0 then
            local edge = 10 - intact
            local w = intact + 2.5
            n = add(rows, n, 0, x + sign * (edge + w/2), z, 0, w, 8, 1)
            local r = rows[n]
            r[7], r[8], r[9], r[10] = left + (sign < 0 and -200 or edge*16), top, w*16, 128
        end
        for i = 1, removed do
            local age = t - (i-1)*0.078
            local phase = i*2.718 + sign*3.75 + lane*1.27
            local dx = x + sign*(i-0.5)*pitch
            local spread = 1 - exp(-8*age)
            local fade = 1 - ease((age - 0.38)/1.81)
            local d = 1.15 + 0.86*sin(phase)
            local size = 1.2 + spread*(4.4 + sin(phase)) + age*1.9
            -- A darker underside beneath a chalky billow on each casting.
            n = add(rows, n, i%4, dx + age*0.8, z - spread*d*0.58, 0.48*cos(phase+age),
                size, size*1.13, 0.8*fade)
            n = add(rows, n, 6 + i%2, dx + age*0.5, z + spread*d, sin(phase+age*0.47),
                size*1.1, size*1.45, 0.96*fade)
            n = add(rows, n, 14, dx, z, 0, 4, 3, 0.85*(1-ease(age/0.13)))
            if age < 1.28 then
                for j = 1, 2 do
                    local dir = j==1 and -1 or 1
                    local p = phase + 5.1*j
                    local u = math.min(1, age / (0.48 + 0.16*cos(p)))
                    local travel = u*(1.56 - 0.56*u)
                    local lift = 4*u*(1-u)
                    local px = dx + sign*travel*(0.95 + sin(p)*1.35)
                    local pz = z + dir*travel*(3.55 + 2.1*cos(p*3))
                    local w = (0.78 + 0.42*sin(3*p)) * (1 + lift*0.55)
                    local alpha = 1 - ease((age - 0.7)/0.58)
                    n = add(rows, n, 12, px+lift*0.84, pz-lift*0.97, 0, w*1.87, w*1.6, alpha*0.89)
                    if alpha >= 0.002 then
                        n = add(rows, n, 0, px, pz, p + u*dir*5, w, w*(1 - 0.31*sin(u*9)^2), alpha)
                        local r, k = rows[n], (i*5+j+lane+(sign+1)*3)%16
                        r[7], r[8], r[9], r[10] = 800 + k%4*56, 1024 + floor(k/4)*64, 56, 64
                    end
                end
            end
        end
    end
    return n
end

-- A tighter, faster strike with the same rolling smoke and soil layers.
-- Scale around the impact, never the camera. Keep the full two-second fade.
local function mortar(rows, n, b, dt)
    local age = b.age + dt
    if age < 0 or age >= 2 then return n end
    local last = impact(rows, n, b, age * 1.8)
    local scale = 0.48 + b.variant * 0.025
    for i = n + 1, last do
        local r = rows[i]
        r[1], r[2] = b.x + (r[1] - b.x) * scale, b.z + (r[2] - b.z) * scale
        r[4], r[5] = r[4] * scale, r[5] * scale
    end
    return last
end

function M.sample(rows, events, dt, charges, mortars)
    local n = 0
    for i = 1, math.min(6, events and #events or 0) do
        local b = events[i]
        n = impact(rows, n, b, b.progress * 3.6 + dt)
    end
    local count = mortars and #mortars or 0
    for i = math.max(1, count - mortar_cap + 1), count do
        n = mortar(rows, n, mortars[i], dt)
    end
    local lanes, bags = 0, 0
    for i = 1, charges and #charges or 0 do
        local b = charges[i]
        local t = b.age + dt
        local lane = b.lane or 0
        if lane >= 1 and lane <= 4 and lanes < 4 and t >= 0 and t < 2.6 then
            lanes = lanes + 1
            n = barrier(rows, n, b.x, b.z, t, lane)
            n = satchel(rows, n, b.x, b.z, t, b.x*0.74 + b.z)
        elseif lane == 0 and bags < 8 then
            bags = bags + 1
            n = satchel(rows, n, b.x, b.z, t, b.x*0.74 + b.z)
        end
    end
    return n
end
return M
