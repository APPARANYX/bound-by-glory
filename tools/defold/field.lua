-- Web menu. This state belongs to one live.script instance. The normal game and
-- native build do not poll JS. Only a covered, paused screen takes commands.
local s = require "state"
local M = {}

local function page(method, arg)
    return html5.run("window.braidMenu." .. method .. "(" .. (arg or "") .. ")")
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
function M.update(self, submit, arrived, advance, reset, resetInput, unlock, tick)
    local m = self.field
    if m.phase == "drain" then
        if self.inflight then
            if not arrived(self) then return end
            advance(self)
        end
        m.phase = "read"
    end
    if m.phase == "read" then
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
        if page("receive", raw) == "deploy" then
            clear(self, resetInput, unlock)
            self.acc, self.asked_early = 0, false
            s.fog_before, s.fog_shown, s.dist_before = nil, nil, nil
            self.feel = {shake = 0, grey = 0, at = 0, marks = {}}
            s.fps = true -- ask for the controlled soldier's fog on the first tick
            tick(self)
            m.phase = "first"
        else m.phase = "idle" end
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
    if not raw or raw == "" then return end
    local q = json.decode(raw)
    if q.action == "settings" then
        s.sound_on, s.guides = q.sound == true, q.guides == true
        if q.aa ~= s.aa then s.set_aa(q.aa) end
    elseif q.action == "resume" and s.frame.player > 0 and s.frame.lost ~= 1 and not s.frame.ended then
        clear(self, resetInput, unlock)
        m.phase = "draw"
        return true
    elseif q.action == "new" then
        for _, sc in ipairs(s.scenarios) do
            if sc.id == q.scenario then
                local options = {scenario = sc.id, seed = q.seed, scenery = q.scenery or s.options.scenery}
                if q.armor then s.armor = math.max(0, math.min(3, math.floor(q.armor))) end
                if q.trucks then s.trucks = math.max(0, math.min(4, math.floor(q.trucks))) end
                for k, v in pairs(sc.force) do options[k] = v end
                self.fieldSide = q.side
                reset(self, options)
                s.paused = true
                m.phase = "read"
                return
            end
        end
    elseif q.action == "field" then
        self.fieldSide = q.side
        submit(self, {field = {side = q.side, id = q.id, group = q.group}})
        m.phase = "reply"
    end
end

return M
