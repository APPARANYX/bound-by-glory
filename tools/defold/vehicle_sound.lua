-- Both listen.lua backends replace the entire loop set on each call. Use one
-- submission for the vehicles, even when the battle has trucks and no armor.
local snd = require "listen"
local tanks = require "tanks"
local tank_sound = require "tank_sound"
local truck_sound = require "truck_sound"
local M = {}
local armor_ready, trucks_ready
local empty = {}

local function phase(id)
    local c = tanks.crew(id)
    return c and c.phase or "closed"
end

function M.reset()
    if not armor_ready and not trucks_ready then return end
    snd.tanks({}, {})
    armor_ready, trucks_ready = false, false
    tank_sound.reset()
    truck_sound.reset()
end

-- ear is nil while paused, in the menu, at battle end or when sound is off.
function M.update(armor, trucks, now, ear, hits)
    local visible = trucks and #trucks > 0
    if not ear or not (armor or visible) then return M.reset() end
    if armor and not armor_ready then snd.want(tank_sound.clips()); armor_ready = true end
    if visible and not trucks_ready then snd.want(truck_sound.clips()); trucks_ready = true end
    -- tank_sound owns the 100 ms sampling interval and holds impacts between samples.
    local plays, loops = tank_sound.step(armor or empty, now, phase, tanks.spec, ear, hits)
    if not plays then return end
    if trucks_ready then truck_sound.append(plays, loops, trucks or empty, now, ear) end
    snd.tanks(plays, loops)
end

return M
