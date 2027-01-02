-- Web menu. This state belongs to one live.script instance. Only a covered,
-- paused screen takes menu commands. The engineer prompt belongs to campaign play.
local s = require "state"
local M = {}

local function page(method, arg)
    return html5.run("window.braidMenu." .. method .. "(" .. (arg or "") .. ")")
end

-- One input route for all controls. A held action is renewed on each tick.
-- Outside the worker's reach check, E and D-pad right still roll as usual.
function M.roadInput(self, input)
    local job = self.road
    if not (job.ready or job.working) then return end
    input.rollRight = nil
    input.engineer = self.keys.E or self.keys.pad_dright or html5.run("window.braidMenu.roadHeld() ? 1 : 0") == "1"
end

-- Project the nearest worksite with the same view as the tile painter. The
-- page uses normalized screen coordinates so its CSS pixel ratio is irrelevant.
function M.roadMarker(job, anchor, ww, wh, fit, ox, oy, co, si)
    if not job.x or job.ready or job.working or (job.fuse or 0) > 0 then return end
    local dx, dy = job.x * s.ppm - s.cx, job.z * s.ppm - s.cy
    local u, v = co * dx - si * dy, si * dx + co * dy
    local x = ((anchor.x + s.zoom * u) * fit + ox) / ww
    local y = 1 - ((anchor.y + s.zoom * v) * fit + oy) / wh
    page("roadMark", ("%.5f,%.5f,%.5f"):format(x, y, math.atan2(u, v)))
end

local function preferences()
    return {sound = s.sound_on, guides = s.guides, aa = s.aa}
end

function M.boot(self)
    if not html5 or html5.run("window.braidMenu ? 1 : 0") ~= "1" then return end
    s.fieldMode = true
    self.field = {phase = "idle"}
    s.paused = true
    page("boot", json.encode({scenarios = s.scenarios, scenario = s.options.scenario or s.exported.scenario,
        seed = s.options.seed or s.exported.seed, settings = preferences(), mobile = s.mobile,
        armor = s.armor, trucks = s.trucks, climate = s.climate_choices, scenery = s.options.scenery}))
end

local function clear(self, resetInput, unlock)
    if s.locked then unlock(false) end
    self.take_mouse, self.pinched, self.play_id = nil, nil, nil
    self.pointers, self.fingers, self.keys, self.pad = {}, {}, {}, {used = self.pad.used}
    s.touch = {mx = 0, mz = 0}
    resetInput(self)
    self.edges.cancelRun = true
    s.help = false
end

function M.open(self, resetInput, unlock)
    if self.field then return end
    clear(self, resetInput, unlock)
    s.paused = true
    self.field = {phase = "drain"}
    page("open", json.encode(preferences()))
end

function M.input(self, name, action)
    if not action.pressed then return end
    if name == "pad_dup" or name == "pad_ddown" or name == "pad_dleft" or name == "pad_dright"
        or name == "pad_a" or name == "pad_b" or name == "pad_start" or name == "pad_back" then
        page("pad", json.encode(name))
    end
end

-- A menu query and an ordinary tick share the worker's single request slot.
-- Consume any pending gameplay result first, with early scheduling suppressed.
function M.update(self, submit, arrived, advance, reset, resetInput, unlock, tick, dt)
    local m = self.field
    -- No playable member on a locked side. Use normal gameplay ticks, one worker
    -- request at a time. Keep the page covering the observer view until deployment.
    if m.relief then
        local clock = require "clock"
        local mode = page("relief")
        if m.phase == "relief" then
            if mode == "wait" then self.acc = clock.settle(clock.credit(self.acc, dt, true), true) end
            if self.inflight then
                if not arrived(self) then return end
                local before = s.frame.time
                advance(self)
                -- Refresh immediately on arrival or defeat, and once a second for recoveries.
                if s.frame.ended or (s.frame.joined and #s.frame.joined > 0)
                    or math.floor(s.frame.time) ~= math.floor(before) then m.phase = "read" end
            end
        end
        if mode ~= "wait" then
            if mode == "hold" then return end
            if m.phase == "reply" then
                if not arrived(self) then return end
                self.ready = nil
            end
            m.relief, m.phase = nil, "idle"
            return
        end
        if m.phase == "relief" then
            if clock.may_step(self.acc, 0, true) then
                self.acc = self.acc - clock.TICK
                tick(self)
            end
            return
        end
    end
    if m.phase == "drain" then
        if self.inflight then
            if not arrived(self) then return end
            advance(self)
        end
        m.phase = "read"
    end
    -- Start the hull fetch during roster selection. Pump the normal painter
    -- behind the menu without advancing the simulation or consuming input.
    local pumped = m.hull
    if pumped then
        require("ground").update(nil, 1)
        if require("fx").prepare_art("higgins") then m.hull = nil end
    end
    if m.phase == "read" then
        if m.landing then
            m.landing = nil
            m.hull = not require("fx").prepare_art("higgins", true)
            -- Warm the wash too, but only the hull can hold deployment.
            require("fx").prepare_art("normandy-tide", true)
        end
        submit(self, {field = {side = self.fieldSide}})
        m.phase = "reply"
        return
    end
    if m.phase == "reply" then
        if not arrived(self) then return end
        -- Forward the worker's purpose-built JSON only. Avoid rebuilding large
        -- terrain arrays in Lua, which also turns empty arrays into objects.
        local raw = self.ready
        self.ready = nil
        local result = page("receive", raw)
        if result == "wait" then
            if not m.relief then self.acc, self.asked_early = 0, false end
            m.relief, m.phase = true, "relief"
            return
        end
        m.relief = nil
        if result == "deploy" then
            clear(self, resetInput, unlock)
            self.acc, self.asked_early = 0, false
            s.fog_before, s.fog_shown, s.dist_before = nil, nil, nil
            self.feel = {shake = 0, grey = 0, at = 0, marks = {}}
            s.fps = true -- ask for the controlled soldier's fog on the first tick
            m.phase = "launch"
            if m.hull then m.waitUntil = socket.gettime() + 8 end
        else m.phase = "idle"; return end
    end
    if m.phase == "launch" then
        if m.hull and socket.gettime() < m.waitUntil then return end
        -- A failed download must not trap the player in deployment.
        if m.hull then print("BRAID hull preload timed out, retrying in play") end
        m.hull = nil
        tick(self)
        m.phase = "first"
        return
    end
    if m.phase == "first" then
        if not arrived(self) then return end
        advance(self)
        s.fog_before, s.dist_before = nil, nil
        if s.frame.player == 0 or s.frame.lost == 1 or s.frame.ended then
            m.phase = "read"
            return
        end
        m.phase = "draw"
        return true
    end
    if m.phase == "draw" then
        -- One covered draw before returning focus prevents an observer flash.
        if not s.fps then m.phase = "read"; return end
        self.field, s.paused = nil, false
        s.menu_shut = true
        page("hide")
        return true
    end
    local raw = page("take")
    if not raw or raw == "" then
        require("ground").explorer(nil, pumped)
        return
    end
    local q = json.decode(raw)
    if q.action == "explorerTile" or q.action == "explorerClose" then
        require("ground").explorer(q)
    elseif q.action == "settings" then
        s.sound_on, s.guides = q.sound == true, q.guides == true
        if q.aa ~= s.aa then s.set_aa(q.aa) end
    elseif q.action == "resume" and s.frame.player > 0 and s.frame.lost ~= 1 and not s.frame.ended then
        clear(self, resetInput, unlock)
        m.phase = "draw"
        return true
    elseif q.action == "mission" then
        -- Pass the versioned file intact. Never re-encode empty arrays in Lua.
        if (q.side == 0 or q.side == 1) and type(q.mission) == "string"
            and #q.mission > 0 and #q.mission <= 1000000 then
            self.fieldSide = q.side
            m.hull, m.landing = nil, nil
            reset(self, {scenario = "mission", seed = q.seed, mission = q.mission})
            s.paused = true
            m.phase = "read"
        end
    elseif q.action == "road" then
        -- The two workers resolve this same chapter in the exported campaign.
        -- The page cannot replace the authored forces, geometry or victory rule.
        local n = q.road
        if type(n) == "number" and n >= 1 and n <= 6 and n == math.floor(n) then
            self.fieldSide = 0
            m.hull, m.landing = nil, n == 1 and s.flag("higgins", true)
            reset(self, {scenario = "mission", road = n})
            s.paused = true
            m.phase = "read"
        end
    elseif q.action == "new" then
        for _, sc in ipairs(s.scenarios) do
            if sc.id == q.scenario then
                local options = {scenario = sc.id, seed = q.seed, scenery = q.scenery or s.options.scenery}
                if q.armor then s.armor = math.max(0, math.min(3, math.floor(q.armor))) end
                if q.trucks then s.trucks = math.max(0, math.min(4, math.floor(q.trucks))) end
                for k, v in pairs(sc.force) do options[k] = v end
                self.fieldSide = q.side
                m.hull, m.landing = nil, nil
                reset(self, options)
                s.paused = true
                m.phase = "read"
                return
            end
        end
    elseif q.action == "field" then
        self.fieldSide = s.options.road and 0 or q.side
        submit(self, {field = {side = self.fieldSide, id = q.id, group = q.group}})
        m.phase = "reply"
    end
end

return M
