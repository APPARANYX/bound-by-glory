-- The tank range (?tanks=1, or RANGE in the battle menu): the six tanks on open ground, given made-up states
-- (tanks.lua), to see and check what is drawn. The battle's own tanks are another thing (tank_battle.lua, ?armor=1).
-- These are pictures: nobody in the battle sees, hits or walks round them, and nothing here is told to it.
--
-- By itself (each tank a little after the last): buttoned up, up and scanning, binoculars, the roof gun with
-- bursts, take cover from it, a rise broken off, up again, binoculars, hit there; the tank blows up, and stands anew
-- with a new commander; the roof guns as each tank has them, then on all, then on none. Its main gun fires at open
-- ground, and shells strike its armor (tank_sound.lua). The keys (KEYS) take over; 0 gives it back.
local M = {on = false}

M.KEYS = {["1"] = "exposed", ["2"] = "observe", ["3"] = "gun", ["4"] = "fire", ["5"] = "down", ["6"] = "crew",
    ["7"] = "roofs", ["8"] = "drive", ["9"] = "close", ["0"] = "auto",
    ["J"] = "strike", ["K"] = "cannon", ["L"] = "wreck"}
M.HELP = "TANKS  1 up/cover  2 binoculars  3 roof gun  4 fire  5 hit  6 replace  7 guns  8 drive  9 closer  0 auto  J strike  K cannon  L destroy"
local ROOFS = {"own", "on", "off"}
local PERIOD, STAGGER = 48, 1.3
local CANNON, STRIKES, DEATH = {6.5, 12, 31}, {10.5, 34}, 42 -- s into its run
local FLIGHT, RANGE = .12, 16 -- its shell: s, metres to where it bursts
local AMMO = {"he","ap","smoke"}
local RATE = 8 -- rounds a second
local ACROSS, DOWN = 9, 13 -- metres between them

function M.start(names, spot, now)
    M.on = true
    M.t0, M.last = now, now
    M.auto, M.drive, M.roofs, M.exposed, M.role, M.down, M.crew = true, true, 1, false, "scan", false, 1
    M.firing, M.shots = false, {}
    M.cannon, M.strikes, M.wreck, M.shells = 0, 0, false, {}
    M.names, M.spot = names, spot
    M.driven = {}
end
function M.stop() M.on = false end

-- What the menu and ?tanks= show: "off", "range" (all of them) or one tank's name, close up.
function M.views(names)
    local out = {"off", "range"}
    for _, name in ipairs(names) do out[#out + 1] = name end
    return out
end
-- ... and which of them some text means: 1 the range, 0 or nothing off, else the tank whose name has it.
function M.view(names, text)
    if text == "" or text == "0" then return "off" end
    for _, name in ipairs(names) do
        if name:lower():find(text:lower(), 1, true) and text ~= "1" then return name end
    end
    return "range"
end

-- A key of the range's, pressed or let go: what to say of it.
function M.key(name, pressed)
    local k = M.KEYS[name]
    if k == "fire" then
        M.firing = pressed
        if not pressed then return nil end
    elseif not pressed then return nil end
    if k == "auto" then
        M.auto, M.drive, M.t0, M.crew, M.wreck = true, true, M.last, M.crew + 1000, false
        return "Tanks: by themselves"
    end
    if k == "drive" then
        M.drive = not M.drive
        return M.drive and "Tanks: driving" or "Tanks: halted"
    end
    if k == "roofs" then
        M.roofs = M.roofs % #ROOFS + 1
        return "Roof guns: " .. ({own = "as each tank has them", on = "all that can", off = "none"})[ROOFS[M.roofs]]
    end
    M.auto = false
    if k == "exposed" then
        M.exposed = not M.exposed
        return M.exposed and "Commanders up" or "Take cover"
    elseif k == "observe" or k == "gun" then
        M.role = M.role == k and "scan" or k
        M.exposed = true
        return ({scan = "Scanning", observe = "Binoculars", gun = "On the roof gun"})[M.role]
    elseif k == "down" then
        M.down = true
        return "Commanders hit"
    elseif k == "crew" then
        M.crew, M.down, M.exposed, M.role, M.wreck = M.crew + 1, false, false, "scan", false
        return "New commanders"
    elseif k == "cannon" then M.cannon = M.cannon + 1
    elseif k == "strike" then M.strikes = M.strikes + 1
    elseif k == "wreck" then
        M.wreck = not M.wreck
        if not M.wreck then M.crew, M.down, M.exposed = M.crew + 1, false, false end
        return M.wreck and "Tanks destroyed" or "Tanks stand again"
    end
end

-- A tank's own run at c seconds into it: exposed, role, firing, down.
function M.script(c)
    if c < 2 then return false, "scan" end
    if c < 9 then return true, "scan" end
    if c < 14 then return true, "observe" end
    if c < 25 then return true, "gun", c > 17 and c < 24.5 and c % 1.6 < .8 end
    if c < 27 then return false, "scan" end -- off the gun, under cover
    if c < 27.3 then return true, "scan" end -- a rise broken off before he shows
    if c < 29 then return false, "scan" end
    if c < 33 then return true, "scan" end
    if c < 36 then return true, "observe" end
    return true, "observe", false, true
end

-- Its drive, d seconds into it: turn on the spot, out, back, turn back, wait. Metres along and to a side from its
-- place, its heading, and each track's metres run (half the tracks' gauge g): all back where they were each time.
local TURN, OUT, WAIT = 2, 4, 2
function M.path(d, g)
    d = d % (2 * TURN + 2 * OUT + WAIT)
    local turn = math.min(1, d / TURN) - math.max(0, math.min(1, (d - TURN - 2 * OUT) / TURN))
    local out = math.max(0, math.min(OUT, d - TURN)) - math.max(0, math.min(OUT, d - TURN - OUT))
    local heading, run = .6 * turn, .7 * out
    return math.sin(heading) * run, math.cos(heading) * run, heading, run + heading * g, run - heading * g
end

local function passed(times, c)
    local n = 0
    for _, t in ipairs(times) do if c >= t then n = n + 1 end end
    return n
end

-- The tanks' states at battle time `now`.
function M.states(now, spec)
    local dt = math.max(0, now - M.last)
    M.last = now
    local out = {}
    for i, name in ipairs(M.names) do
        local t = spec(name)
        local col, row = (i - 1) % 3 - 1, i <= 3 and .5 or -.5
        local run = now - M.t0 - (i - 1) * STAGGER
        local lap = math.max(0, math.floor(run / PERIOD))
        local exposed, role, firing, down, id, roofs = M.exposed, M.role, M.firing, M.down, M.crew, M.roofs
        if M.auto then
            exposed, role, firing, down = M.script(math.max(0, run) % PERIOD)
            id = M.crew + lap
            roofs = (M.roofs - 1 + lap) % #ROOFS + 1
        end
        -- What it has fired and been struck by so far, and whether it is burnt out.
        local cannon, strikes, wreck = M.cannon, M.strikes, M.wreck
        if M.auto then
            local c = math.max(0, run) % PERIOD
            cannon, strikes = lap * #CANNON + passed(CANNON, c), lap * #STRIKES + passed(STRIKES, c)
            wreck = c >= DEATH
        end
        local g = math.abs(t.left.at[1]) / t.metre
        -- (A wreck stays as it stopped, and goes on from there once it stands anew.)
        local driven = (M.driven[i] or 0) + ((M.drive and not wreck) and dt or 0)
        M.driven[i] = driven
        local x, z, heading, left, right = M.path(driven + i, g)
        -- The turret swings against the hull; he looks about, and the gun follows a target, on their own.
        local turret = -.9 * heading + .5 * math.sin(driven * .4 + i)
        local fires = role == "gun" and firing and not down
        M.shots[i] = (M.shots[i] or 0) + (fires and dt * RATE or 0)
        local shell = M.shells[i] or {n = 0, fired = cannon}
        M.shells[i] = shell
        shell.destroyedAt = wreck and (shell.destroyedAt or now) or nil
        if cannon > shell.fired and not wreck then
            shell.due = now + FLIGHT
            shell.pending = {x=M.spot[1] + col * ACROSS + x + math.sin(turret) * RANGE,
                z=M.spot[2] + row * DOWN + z + math.cos(turret) * RANGE,
                ammo=AMMO[(cannon-1)%3+1], heading=turret}
        end
        shell.fired = cannon
        if shell.due and now >= shell.due then
            shell.n, shell.due, shell.last = shell.n + 1, nil, shell.pending
        end
        local hit = shell.last or {}
        local roof
        if ROOFS[roofs] ~= "own" then roof = ROOFS[roofs] == "on" end
        out[i] = {id = "range" .. i, kind = name, x = M.spot[1] + col * ACROSS + x, z = M.spot[2] + row * DOWN + z,
            heading = heading, turret = turret, left = left, right = right, roof = roof,
            cannon = cannon, strikes = strikes, wreck = wreck, loss = i%3==1 and "cookoff" or i%3==2 and "burn" or "cold",
            destroyedAt = shell.destroyedAt, throwSide = i%2==0 and 1 or -1,
            burst = {n=shell.n, x=hit.x, z=hit.z, ammo=hit.ammo, heading=hit.heading},
            crew = {crew = id, exposed = exposed or false, role = role, down = down or false, bleeding = down or false,
                look = .9 * math.sin(now * .35 + i * 2), aim = .7 * math.sin(now * .5 + i), shots = math.floor(M.shots[i])}}
    end
    return out
end

return M
