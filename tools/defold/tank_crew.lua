-- A tank commander's animation: from what the simulation says of him (want) to which picture shows. It decides
-- nothing about the battle and tells it nothing: no shot, round or wound comes from here.
--
-- want (given every step; angles in radians, anticlockwise from north, in the world):
--   crew      who he is: another value is another man (a replacement, or he has recovered)
--   exposed   ordered up out of the hatch
--   role      "scan", "observe" (binoculars) or "gun" (the roof gun)
--   look      where he looks; aim: where the roof gun points
--   shots     rounds the roof gun has fired so far (a count)
--   down      he is a casualty; bleeding: and bleeds
-- and turret, the turret's heading; roof, whether the tank carries its roof gun.
--
-- He starts buttoned up. Every phase below runs on the battle's time, any length of step, and there are no
-- callbacks: a phase that was left cannot finish later.
local M = {}

local SINK = 1.5 -- a rise broken off is played back this much faster (the duck's rate over the rise's)
local TURN = 4 -- rad/s he and the roof gun turn at, at most
local OUT = 4 -- the first frame of the rise that shows him whole, over the hatch
local INSIDE = 2 -- the first frame of the duck that shows him under its rim
local GRIP = 3 -- the frame of "operate" that closes his hands on the grips
local ALIGNED = .03
local FLASH = .05 -- s a round's flash shows

local function wrap(a) return math.atan2(math.sin(a), math.cos(a)) end
local function toward(a, b, most)
    local d = wrap(b - a)
    return math.abs(d) <= most and wrap(b) or wrap(a + (d > 0 and most or -most))
end

-- data: tanks.json (clips, hatch, pool).
function M.new(data)
    return {data = data, phase = "closed", t = 0, hatch = 0, yaw = 0, roof = 0, shots = nil, shot_at = nil}
end

local function length(c, clip)
    local k = c.data.clips[clip]
    return k.count / k.fps
end
local function frame_of(c, clip, t)
    local k = c.data.clips[clip]
    return math.max(0, math.min(k.count - 1, math.floor(t * k.fps + 1e-6)))
end
local function go_to(c, phase, t)
    c.phase, c.t = phase, t or 0
end

-- The man out of the hatch is hit: he slumps as he faced, on the turret.
local function slump(c)
    go_to(c, "slump")
    c.lost, c.shot_at = true, nil
end

-- What the orders change at once.
local function decide(c, want, roofed)
    local p = c.phase
    local up = want.exposed and not c.lost
    local gun = up and want.role == "gun" and roofed
    if want.down and not c.lost then
        local whole = p == "scan" or p == "raise" or p == "lower" or p == "operate" or p == "release" or p == "gun"
            or (p == "rise" or p == "sink") and frame_of(c, "emerge", c.t) >= OUT
            or p == "duck" and frame_of(c, "duck", c.t) < INSIDE
        if whole then slump(c) return end
        -- Hit inside: nobody sees him, and nobody comes up until he is replaced.
        c.lost, up, gun = true, false, false
    end
    if p == "closed" or p == "closing" then
        if up then go_to(c, "opening") end
    elseif p == "opening" then
        if not up then go_to(c, "closing") end
    elseif p == "rise" then
        if not up then go_to(c, "sink", c.t) end
    elseif p == "sink" then
        if up then go_to(c, "rise", c.t) end
    elseif p == "scan" then
        if not up then go_to(c, "duck")
        elseif gun then
            -- First he turns to the gun where it stands, then takes it.
            if math.abs(wrap(c.yaw - c.roof)) < ALIGNED then go_to(c, "operate") end
        elseif want.role == "observe" then go_to(c, "raise") end
    elseif p == "raise" or p == "lower" then
        if not up then go_to(c, "duck")
        elseif p == "raise" and want.role ~= "observe" then
            go_to(c, "lower", math.min(c.t, length(c, "binoculars")))
        elseif p == "lower" and want.role == "observe" then go_to(c, "raise", c.t) end
    elseif p == "operate" or p == "gun" or p == "release" then
        if not up then go_to(c, "duck")
        elseif p ~= "release" and not gun then
            go_to(c, "release", p == "gun" and length(c, "operate") or c.t)
        elseif p == "release" and gun then go_to(c, "operate", c.t) end
    end
end

-- How long the phase has left to run, s (nil: until an order), and what follows it.
local function remaining(c)
    local p = c.phase
    if p == "opening" then
        local h = c.data.hatch
        return (h.count - 1) / h.fps - c.hatch, "rise"
    elseif p == "closing" then return c.hatch, "closed"
    elseif p == "rise" then return length(c, "emerge") - c.t, "scan"
    elseif p == "sink" then return c.t / SINK, "closing"
    elseif p == "lower" then return c.t, "scan"
    elseif p == "operate" then return length(c, "operate") - c.t, "gun"
    elseif p == "release" then return c.t, "scan"
    elseif p == "duck" then return length(c, "duck") - c.t, "closing" end
end

local function run(c, dt)
    local p = c.phase
    if p == "opening" then c.hatch = c.hatch + dt
    elseif p == "closing" then c.hatch = math.max(0, c.hatch - dt)
    elseif p == "sink" then c.t = math.max(0, c.t - dt * SINK)
    elseif p == "lower" or p == "release" then c.t = math.max(0, c.t - dt)
    else c.t = c.t + dt end
end

-- The next dt seconds of the battle.
function M.step(c, dt, want)
    if want.crew ~= c.crew then
        -- Another man: the last one is gone, and the hatch closes before the new one comes up.
        local first = c.crew == nil
        c.crew, c.lost, c.pool, c.shots, c.shot_at = want.crew, false, nil, want.shots, nil
        if not first then go_to(c, c.hatch > 0 and "closing" or "closed") end
    end
    local left = dt
    for _ = 1, 32 do -- (a long step passes through several phases)
        decide(c, want, want.roof)
        local most, after = remaining(c)
        if not most or most > left then
            run(c, left)
            break
        end
        run(c, math.max(0, most))
        left = left - math.max(0, most)
        go_to(c, after)
    end
    -- Which way he and the gun face, on the turret. Under the lid he is already turned to where he will look.
    local p, most = c.phase, TURN * dt
    local turret = want.turret
    local look, aim = wrap(want.look - turret), wrap(want.aim - turret)
    if p == "closed" or p == "opening" or p == "closing" then c.yaw = look
    elseif p == "gun" or p == "operate" then
        -- The gun turns on its own ring, in his hands from the start: where it points in the world is his choice, and the
        -- turret turning under it does not carry it along.
        c.roof = toward(wrap(c.roof - wrap(turret - (c.turret or turret))), aim, most)
        c.yaw = c.roof
    elseif p == "release" then c.yaw = c.roof
    elseif p == "rise" or p == "scan" or p == "raise" or p == "lower" then
        local to_gun = want.role == "gun" and want.roof
        c.yaw = toward(c.yaw, to_gun and c.roof or look, to_gun and 2 * most or most)
    end -- (ducking and slumped he keeps his heading on the turret)
    c.turret = turret
    -- A confirmed round kicks him; one fired while he is not on the gun is not his.
    if c.shot_at then c.shot_at = c.shot_at + dt end
    local shots = want.shots or 0
    if p == "gun" and c.shots and shots > c.shots then c.shot_at = 0 end
    if p ~= "gun" then c.shot_at = nil end
    c.shots = shots
    -- The blood starts a moment into the fall, or when he is first known to bleed.
    if p == "slump" then
        if c.pool then c.pool = c.pool + dt
        elseif want.bleeding and c.t >= c.data.pool.delay then c.pool = math.min(dt, c.t - c.data.pool.delay) end
    end
end

-- What shows: hatch frame, his clip and frame (none: inside), headings on the turret, how far the roof gun is
-- drawn in to his hands (0 parked .. 1), its recoil (of his cell), a round's flash and the pool's frame.
function M.pose(c)
    local p, t = c.phase, c.t
    local out = {hatch = math.max(0, math.min(c.data.hatch.count - 1, math.floor(c.hatch * c.data.hatch.fps + 1e-6))),
        yaw = c.yaw, roof = c.roof, hold = 0, recoil = 0, flash = false}
    local function show(clip, at) out.clip, out.frame = clip, frame_of(c, clip, at) end
    if p == "rise" or p == "sink" then show("emerge", t)
    elseif p == "scan" then
        out.clip = "scan"
        out.frame = math.floor(t * c.data.clips.scan.fps + 1e-6) % c.data.clips.scan.count
    elseif p == "raise" or p == "lower" then show("binoculars", t)
    elseif p == "operate" or p == "release" then
        show("operate", t)
        out.hold = math.min(1, t * c.data.clips.operate.fps / GRIP)
    elseif p == "gun" then
        out.hold = 1
        show("operate", length(c, "operate"))
        if c.shot_at then
            out.flash = c.shot_at < FLASH
            if c.shot_at < length(c, "recoil") then
                show("recoil", c.shot_at)
                out.recoil = c.data.recoil[out.frame + 1]
            end
        end
    elseif p == "duck" then show("duck", t)
    elseif p == "slump" then
        show("slump", t)
        if c.pool then
            out.pool = math.min(c.data.pool.count - 1, math.floor(c.pool * c.data.pool.fps + 1e-6))
        end
    end
    return out
end

return M
