-- Audible troop trucks, from the same visible records as trucks.draw. Vehicle clips
-- share the tank-audio directory. The mixer submits these alongside any armor.
local M = {}
local IDLE = {us = "tank/truck-engine-idle-us-01.mp3", ge = "tank/truck-engine-idle-ge-01.mp3"}
local DRIVE = {us = "tank/truck-engine-move-us-01.mp3", ge = "tank/truck-engine-move-ge-01.mp3"}
local ROAD, FIRE, DEATH = "tank/truck-road-01.mp3", "tank/truck-wreck-fire-01.mp3", "tank/truck-destroyed-01.mp3"
local BURN_S = 25 -- trucks.lua
local FAST = 12 -- m/s, fastest road relief in braid/trucks.js

function M.clips() return {IDLE.us, IDLE.ge, DRIVE.us, DRIVE.ge, ROAD, FIRE, DEATH} end

local was, last = {}, nil
function M.reset() was, last = {}, nil end

-- Keep motion history for live trucks only. Wrecks remain on the map after their fire goes out.
local function mix(plays, loops, st, now, ear, co, si, dt, e)
    local age = st.wreck and now - st.destroyedAt
    if age and age >= BURN_S then return end
    local dx, dz = st.x - ear.x, st.z - ear.z
    local d = math.sqrt(dx * dx + dz * dz + ear.alt * ear.alt)
    local pan = math.max(-.85, math.min(.85, (dx * co - dz * si) / math.max(25, ear.alt * 1.4)))
    local low = math.max(900, 20000 * math.exp(-d / 420))
    local function level(gain, reach)
        return gain * math.max(0, 1 - math.max(0, d - 1) / (reach - 1))
    end
    local function run(layer, clip, gain, rate)
        if gain > .004 then
            loops[#loops + 1] = {"truck/" .. st.id .. "/" .. layer, clip, gain, pan, rate, low}
        end
    end
    if st.wreck then
        local gain = level(.48, 800)
        if e and gain > .002 and age >= 0 then
            plays[#plays + 1] = {DEATH, gain, pan, 1, d / 343, low, 0}
        end
        -- Fade with the fire in trucks.lua. A wreck first seen late never explodes again.
        if age > 0 then
            run("fire", FIRE, level(.21, 60) * math.min(1, age * 2, (BURN_S - age) / 6), 1)
        end
        return
    end
    -- In reverse the truck's target speed can be positive. Its wheels record
    -- signed travel, including the actual stop when a road is blocked.
    local speed = e and math.abs(st.roll - e.roll) / dt or math.abs(st.v)
    local pace = math.sqrt(math.min(1, speed / FAST))
    local push = e and math.max(-1, math.min(1, (speed - e.speed) / (2 * dt))) or 0
    local target = math.min(1, pace * (1 + .34 * push))
    local load = e and e.load + (target - e.load) * (1 - math.exp(-dt / .18)) or target
    local blend = load * 1.45
    if not e then
        -- Nearby engines starting together should not run in lockstep. Keep the
        -- pitch stable as trucks enter and leave sight (ids end in a serial).
        local serial = tonumber(tostring(st.id):match("%d+$")) or 1
        e = {pitch = 1 + ((serial + 1) % 5 - 2) * .01}
    end
    run("idle", IDLE[st.side], level(.18, 115) * math.cos(blend), e.pitch * (.96 + .16 * load))
    run("drive", DRIVE[st.side], level(.31, 175) * math.sin(blend), e.pitch * (.78 + .39 * load))
    run("road", ROAD, level(.125, 85) * pace, .56 + .64 * pace)
    e.roll, e.speed, e.load = st.roll, speed, load
    return e
end

-- Called on the same sample as tank_sound.step. No independent playback or clock.
function M.append(plays, loops, list, now, ear)
    local dt = last and now - last or 0
    if dt <= 0 or dt > 2 then was, dt = {}, 0 end
    local seen = {}
    local co, si = math.cos(ear.rot or 0), math.sin(ear.rot or 0)
    for _, st in ipairs(list) do
        seen[st.id] = mix(plays, loops, st, now, ear, co, si, dt, was[st.id])
    end
    was, last = seen, now
end

return M
