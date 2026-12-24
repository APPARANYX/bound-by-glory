-- What the tanks sound like, from the same states tanks.lua draws: engines and tracks that run on (loops), and the
-- clank of a turn, hatches, guns, shells and a tank blowing up (once each). The clips are ElevenLabs' (Assets/audio/
-- combat-sfx-manifest.json, group vehicles), in the site's build of this game, never in the repo; the roof guns are
-- the squads' own M1919 and MG 42. listen.lua plays them; the levels, delays and dulling follow audio.js.
local M = {}

local V = "tank/"
local ENGINE = {us = {V .. "tank-engine-idle-us-01.mp3", V .. "tank-engine-move-us-01.mp3"},
    ge = {V .. "tank-engine-idle-ge-01.mp3", V .. "tank-engine-move-ge-01.mp3"}}
local ROLL = V .. "tank-tread-roll-01.mp3"
local function takes(name, n)
    local out = {}
    for i = 1, n do out[i] = ("%s%s-%02d.mp3"):format(V, name, i) end
    return out
end
local SQUEAL, OPEN, CLOSE = takes("tank-tread-squeal", 3), takes("tank-hatch-open", 2), takes("tank-hatch-close", 2)
local STRIKE, BURST, DEATH = takes("tank-hit", 3), takes("tank-shell-burst", 3), takes("tank-destroyed", 2)
local CANNON = {light = takes("tank-cannon-light", 1), medium = takes("tank-cannon-medium", 2),
    heavy = takes("tank-cannon-heavy", 2)}
local ROOF = {us = {}, ge = {}}
for i = 1, 3 do
    ROOF.us[i] = ("audio/weapons/m1919a6/fire-%02d.mp3"):format(i)
    ROOF.ge[i] = ("audio/weapons/mg42/fire-%02d.mp3"):format(i)
end

-- Measured on the mastered takes: the near silence some begin with (s), skipped so that a gun is heard with its flash
-- and a lid as it moves; and how much louder the quiet takes are played, so that the takes of one thing match
-- (a native build stops at gain 1).
local LEAD = {[OPEN[1]] = .02, [OPEN[2]] = .09, [CANNON.medium[2]] = .3}
local LOUD = {[CANNON.light[1]] = 2.8, [CANNON.heavy[2]] = 2, [STRIKE[1]] = 1.8, [STRIKE[2]] = 2.8, [STRIKE[3]] = 1.1}

-- Every clip above.
function M.clips()
    local out = {ENGINE.us[1], ENGINE.us[2], ENGINE.ge[1], ENGINE.ge[2], ROLL}
    for _, list in ipairs({SQUEAL, OPEN, CLOSE, STRIKE, BURST, DEATH, CANNON.light, CANNON.medium, CANNON.heavy,
        ROOF.us, ROOF.ge}) do
        for _, name in ipairs(list) do out[#out + 1] = name end
    end
    return out
end

local STEP = .1 -- s between two looks at the tanks
local PITCH = {light = 1.14, medium = 1, heavy = .87} -- a big engine turns slower
local FULL = .7 -- m/s at which an engine is heard working and the tracks at their loudest
local TURNING = .25 -- m/s between the tracks: a turn under load
-- level, and the metres it carries (audio.js linear)
local LEVEL = {engine = {.42, 260}, roll = {.34, 160}, clank = {.21, 95}, hatch = {.6, 40}, cannon = {1.3, 1500},
    strike = {1, 300}, burst = {1.1, 1000}, death = {1.4, 1500}, roof = {.32, 145}}

local was, last, next_clank, waiting

function M.reset() was, last, next_clank, waiting = {}, nil, 0, {} end
M.reset()

-- list: the tanks' states; phase(id): its commander's (tank_crew.lua); spec(kind): tanks.json's; ear: x, z, alt
-- (metres) and rot (the view's turn). What to start now ({clip, gain, pan, rate, delay, low-pass, s skipped}) and what runs on
-- ({key, clip, gain, pan, rate, low-pass}); nil between two looks.
-- hits: the battle's shells gone off since the last call (tank_battle.lua): {x, z, kind, on, n}.
function M.step(list, now, phase, spec, ear, hits)
    for _, h in ipairs(hits or {}) do waiting[#waiting + 1] = h end
    if last and now >= last and now - last < STEP then return nil end
    local dt = last and now - last or 0
    if dt < 0 or dt > 2 then was, dt, next_clank = {}, 0, 0 end -- another battle, or long silent: nothing is made up for
    last = now
    local plays, loops, seen = {}, {}, {}
    local co, si = math.cos(ear.rot or 0), math.sin(ear.rot or 0)
    local function at(kind, x, z)
        local dx, dz = x - ear.x, z - ear.z
        local d = math.sqrt(dx * dx + dz * dz + ear.alt * ear.alt)
        local q = LEVEL[kind]
        local pan = math.max(-.85, math.min(.85, (dx * co - dz * si) / math.max(25, ear.alt * 1.4)))
        return q[1] * math.max(0, 1 - math.max(0, d - 1) / (q[2] - 1)), pan, math.max(900, 20000 * math.exp(-d / 420)), d
    end
    local function once(kind, takes_, n, x, z, rate, skip)
        local gain, pan, low, d = at(kind, x, z)
        if gain > .002 then
            local clip = takes_[n % #takes_ + 1]
            plays[#plays + 1] = {clip, gain * (LOUD[clip] or 1), pan, rate or 1, math.min(3, d / 343), low, skip or LEAD[clip] or 0}
        end
    end
    for i, st in ipairs(list) do
        local t, p = spec(st.kind), phase(st.id)
        local e = was[st.id]
        seen[st.id] = true
        local burst = st.burst or {n = 0}
        if e and dt > 0 then
            local vl, vr = (st.left - e.left) / dt, (st.right - e.right) / dt
            e.speed = math.max(math.abs(vl), math.abs(vr))
            local turning = math.abs(vl - vr) > TURNING and not st.wreck
            -- The three long squeals sound like bowed strings. Use the last two
            -- link strikes of the eight-second tread recording on turn entry.
            if turning and not e.turning and now >= next_clank and now >= (e.ready or 0) then
                local gain = at("clank", st.x, st.z)
                if gain > .002 then
                    once("clank", {ROLL}, 0, st.x, st.z, .86, 7.61)
                    e.ready, next_clank = now + 2.6, now + .65
                end
            end
            e.turning = turning
            if p ~= e.phase and not st.wreck then
                if p == "opening" then once("hatch", OPEN, i, st.x, st.z)
                elseif p == "closed" then once("hatch", CLOSE, i, st.x, st.z) end
            end
            if (st.cannon or 0) > e.cannon and not st.wreck then once("cannon", CANNON[t.class], st.cannon, st.x, st.z) end
            if (st.strikes or 0) > e.strikes and not st.mg then once("strike", STRIKE, st.strikes + i, st.x, st.z) end
            -- What it fired goes off: high explosive booms, solid shot cracks on what it meets, smoke only pops open.
            if burst.n > e.bursts and burst.ammo ~= "smoke" then
                if burst.ammo == "ap" then once("strike", STRIKE, burst.n + i, burst.x, burst.z)
                else once("burst", BURST, burst.n + i, burst.x, burst.z) end
            end
            if st.wreck and not e.wreck then once("death", DEATH, i, st.x, st.z) end
            -- (In the battle every machine gun round counts, the gun beside the main one's too: st.mg.)
            if st.mg then
                if st.mg > e.mg then once("roof", ROOF[t.side], st.mg, st.x, st.z) end
            elseif p == "gun" and st.crew.shots > e.shots then once("roof", ROOF[t.side], st.crew.shots, st.x, st.z) end
        end
        e = e or {speed = 0}
        e.left, e.right, e.phase, e.cannon, e.strikes = st.left, st.right, p, st.cannon or 0, st.strikes or 0
        e.bursts, e.wreck, e.shots, e.mg = burst.n, st.wreck, st.crew.shots or 0, st.mg or 0
        was[st.id] = e
        if not st.wreck then
            local work = math.min(1, e.speed / FULL)
            local function runs(name, clip, kind, share, rate)
                local gain, pan, low = at(kind, st.x, st.z)
                gain = gain * share
                if gain > .004 then loops[#loops + 1] = {st.id .. name, clip, gain, pan, rate, low} end
            end
            -- Equal power between standing and working; no two engines quite alike.
            local pitch = PITCH[t.class] * (1 + .015 * (i % 3 - 1))
            -- Keep the low rumble under the German drive whine even at full load.
            local german = t.side == "ge"
            local blend = work * (german and .34 or 1) * math.pi / 2
            runs("idle", ENGINE[t.side][1], "engine", math.cos(blend), pitch * (german and (1 + .18 * work) or 1))
            runs("move", ENGINE[t.side][2], "engine", math.sin(blend) * (german and .46 or 1), pitch * (.94 + .1 * work))
            runs("roll", ROLL, "roll", work, .85 + .25 * work)
        end
    end
    -- Solid shot rings on armor and cracks on a wall; into the earth it only thuds, unheard among the rest.
    for _, h in ipairs(waiting) do
        if h.kind == "he" then once("burst", BURST, h.n, h.x, h.z)
        elseif h.kind == "ap" and (h.on == "armor" or h.on == "solid") then once("strike", STRIKE, h.n, h.x, h.z) end
    end
    waiting = {}
    for id in pairs(was) do if not seen[id] then was[id] = nil end end
    return plays, loops
end

return M
