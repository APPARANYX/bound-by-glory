// Exercise the real Defold menu state machine in Fengari. One worker slot, with
// separately delivered replies, catches overlap between simulation and UI calls.
const fs = require('node:fs');
const path = require('node:path');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const L = lauxlib.luaL_newstate();
lualib.luaL_openlibs(L);

const test = String.raw`
local s = {
    frame = {player = 0}, sound_on = true, guides = false, aa = "fxaa", mobile = true,
    exported = {scenario = "meeting", seed = 7}, options = {scenery = {light = "night"}},
    scenarios = {{id = "meeting", force = {squads = 5}}, {id = "crossing", force = {squads = 3}}},
    armor = 1, trucks = 2, climate_choices = {light = {"day", "night"}}
}
local aaChanges = 0
function s.set_aa(mode) aaChanges, s.aa = aaChanges + 1, mode end
package.loaded.state = s
local field = (function()
${fs.readFileSync(path.join(__dirname, 'field.lua'), 'utf8')}
end)()
local game = {pad = {used = true}}
field.boot(game)
assert(not game.field and not s.fieldMode and not s.paused, "native must bypass the web menu")

-- Opaque tokens stand in for JSON on the page side. Raw worker snapshots
-- bypass this codec so a mistaken decode/encode of an empty list will fail.
local values, queue, replies, cfg = {}, {}, {}, nil
json = {}
function json.encode(v)
    values[#values+1] = v
    return "token" .. #values
end
function json.decode(k) return assert(values[tonumber(k:match("^token(%d+)$"))], k) end
local function enqueue(q) queue[#queue+1] = json.encode(q) end
package.loaded.clock = (function()
${fs.readFileSync(path.join(__dirname, 'clock.lua'), 'utf8')}
end)()
local mode = "wait"
local relief = '{"awaitingRelief":true}'
local accepted = '{"ok":true}'
local roster = '{"side":1,"contacts":[],"groups":[]}'
local rejected = '{"side":1,"error":"Unavailable","contacts":[]}'
local enabled, covered, hides, opens, pads = false, false, 0, 0, 0
html5 = {}
function html5.run(js)
    if js == "window.braidMenu ? 1 : 0" then return enabled and "1" or "0" end
    local method, arg = js:match("^window%.braidMenu%.(%w+)%((.*)%)$")
    if method == "boot" then cfg, covered = json.decode(arg), true
    elseif method == "open" then
        assert(not covered and s.paused and not s.locked)
        assert(json.decode(arg).aa == s.aa)
        opens, covered = opens+1, true
    elseif method == "take" then
        assert(covered and s.paused)
        return table.remove(queue, 1) or ""
    elseif method == "relief" then return mode
    elseif method == "receive" then
        assert(covered and s.paused and not game.ready)
        replies[#replies+1] = arg
        return arg == accepted and "deploy" or arg == relief and "wait" or ""
    elseif method == "hide" then
        assert(covered and s.fps and not s.paused and not game.field and s.menu_shut)
        hides, covered = hides+1, false
    elseif method == "pad" then
        assert(json.decode(arg) == "pad_a")
        pads = pads+1
    else error("unexpected page call " .. js) end
    return ""
end
field.boot(game)
assert(not game.field and not s.fieldMode and not s.paused, "web opt-out")
enabled = true
field.boot(game)
assert(s.fieldMode and s.paused and covered and cfg.mobile)
assert(cfg.scenario == "meeting" and cfg.seed == 7 and cfg.scenarios[2].id == "crossing")
assert(cfg.armor == 1 and cfg.trucks == 2 and cfg.scenery.light == "night" and cfg.climate.light[1] == "day")
assert(cfg.settings.sound and not cfg.settings.guides and cfg.settings.aa == "fxaa")
field.input(game, "pad_a", {pressed = true})
field.input(game, "pad_a", {released = true})
field.input(game, "shoot", {pressed = true})
assert(pads == 1, "only a menu button press should reach the page")

local pending, request, options
local ticks, advances, unlocks = 0, 0, 0
local function clear(self) self.edges = {} end
local function unlock(on)
    assert(not on)
    s.locked, unlocks = false, unlocks + 1
end
local function reset(self, opts)
    assert(not pending and not self.inflight and not self.ready)
    options, s.paused = opts, false -- live.script reset clears the pause flag
    s.frame = {player = 0}
end
local function submit(self, payload)
    assert(not pending and not self.ready and not self.inflight, "worker slot is busy")
    assert(s.paused and covered and payload.field and not payload.pl)
    request, pending = payload.field, "menu"
end
local function arrived(self)
    assert(pending, "poll without request")
    if self.ready and pending == "menu" then pending = nil end
    return self.ready ~= nil
end
local function tick(self)
    assert(not pending and not self.ready and not self.inflight and s.fps)
    assert(self.edges.cancelRun and not self.edges.next and not self.edges.exit)
    assert(not s.fog_before and not s.fog_shown and not s.dist_before and self.feel.shake == 0)
    assert(self.acc == 0 and not self.asked_early)
    ticks, pending, self.inflight = ticks+1, "frame", true
end
local function advance(self)
    assert(pending == "frame" and self.inflight and self.field)
    s.frame, self.ready, self.inflight, pending = self.ready, nil, false, nil
    advances = advances+1
    if s.frame.player == 0 or s.frame.lost == 1 or s.frame.ended then field.open(self, clear, unlock) end
end
local function update(dt)
    local draw = field.update(game, submit, arrived, advance, reset, clear, unlock, tick, dt or 0.1)
    if draw then
        assert(s.frame.player > 0 and not s.frame.ended and s.frame.lost ~= 1, "observer frame revealed")
        s.fps = true
    end
    return draw
end
local function reply(raw)
    assert(pending == "menu")
    game.ready = raw
    assert(not update())
    assert(replies[#replies] == raw and not game.ready, "forward the menu reply unchanged")
end
local function deploy()
    enqueue({action = "field", side = 1, id = "ge-s1-m2", group = "ge-s1"})
    assert(not update())
    assert(request.side == 1 and request.id == "ge-s1-m2" and request.group == "ge-s1")
end

-- A settings change and a new battle arrive consecutively. No commands may
-- jump ahead of the initial roster reply, even if the worker is several frames late.
enqueue({action = "settings", sound = false, guides = true, aa = "off"})
enqueue({action = "new", scenario = "crossing", seed = 41, side = 1, armor = 2, trucks = 3, scenery = {light = "day"}})
assert(not update() and not options)
assert(not s.sound_on and s.guides and s.aa == "off" and aaChanges == 1)
assert(not update() and s.paused and covered and not pending)
assert(options.scenario == "crossing" and options.seed == 41 and options.squads == 3)
assert(options.scenery.light == "day" and game.fieldSide == 1 and s.armor == 2 and s.trucks == 3)
assert(not update() and request.side == 1 and not request.id)
enqueue({action = "resume"})
assert(not update() and not update() and #queue == 1 and ticks == 0)
reply(roster)
assert(not update() and #queue == 0 and covered and s.paused, "resume with no player")
deploy()
reply(rejected)
assert(not pending and ticks == 0 and covered and s.paused and hides == 0)
deploy()
game.acc, game.asked_early = 1, true
s.fog_before, s.fog_shown, s.dist_before = 1, 2, 3
reply(accepted)
assert(not update() and covered and s.paused and ticks == 1)
game.ready = {player = 12}
assert(update() and covered and s.paused and advances == 1, "first frame must draw under cover")
assert(update() and not covered and hides == 1 and not game.field and not s.paused)

-- Pause with held controls and a gameplay tick already in flight. No second
-- menu, stale trigger, accidental run or premature snapshot is allowed.
s.locked, s.help, s.menu_shut = true, true, nil
game.take_mouse, game.pinched, game.play_id = true, 5, "old"
game.keys, game.pad, game.edges = {shoot = true}, {used = true, pad_rt = 1}, {next = true}
game.pointers, game.fingers, s.touch = {1}, {1}, {mx = 1, mz = 1, run = true}
game.inflight, pending = true, "frame"
field.open(game, clear, unlock)
field.open(game, clear, unlock)
assert(opens == 1 and unlocks == 1 and covered and s.paused and not s.help)
assert(not game.take_mouse and not game.play_id and not game.pinched and not next(game.keys))
assert(game.pad.used and not game.pad.pad_rt and game.edges.cancelRun and not game.edges.next)
assert(not next(game.pointers) and not next(game.fingers) and s.touch.mx == 0 and not s.touch.run)
assert(not update() and not update() and pending == "frame" and advances == 1)
game.ready = {player = 12}
assert(not update() and advances == 2 and pending == "menu" and not request.id and request.side == 1)
reply(roster)
deploy()
reply(rejected)
assert(covered and s.frame.player == 12 and ticks == 1)
enqueue({action = "resume"})
assert(update() and covered and s.paused)
assert(update() and not covered and hides == 2 and ticks == 1, "resume must not run a second deployment")

-- A replacement who goes down in his first tick must never reveal the world.
-- Also cover a finished battle and a missing player without the lost marker.
field.open(game, clear, unlock)
assert(not update())
reply(roster)
for _, frame in ipairs({{player = 0, lost = 1}, {player = 0}, {player = 12, ended = true}}) do
    deploy()
    reply(accepted)
    game.ready = frame
    assert(not update() and covered and s.paused and hides == 2)
    assert(not update() and pending == "menu" and request.side == 1 and not request.id)
    reply(roster)
    enqueue({action = "resume"})
    assert(not update() and s.paused and covered and hides == 2, "invalid resume")
end
assert(ticks == 4 and advances == 5 and opens == 2)
-- Automatic relief uses the existing clock, hides every spectator frame and
-- reads the roster again after a new arrival. A leave prompt suspends it.
s.frame = {time=0.2, player=0, lost=1}
game.field.phase = "read"
assert(not update())
reply(relief)
mode = "hold"
assert(not update() and not pending)
mode = "wait"
assert(not update(0.05) and not pending)
assert(not update(0.05) and pending == "frame")
assert(not update(0) and pending == "frame")
game.ready = {time=0.3, player=0, joined={1,1,1,1}}
assert(not update(0) and pending == "menu" and covered)
reply(roster)
assert(not update() and not pending and ticks == 5 and hides == 2)
game.field.phase = "read"
assert(not update())
reply(relief)
assert(not update() and pending == "frame")
game.ready = {time=0.4, player=0, ended=true}
assert(not update(0) and pending == "menu")
reply(roster)
assert(not update() and not pending and covered)
game.field.phase = "read"
assert(not update())
reply(relief)
mode = "stop"
assert(not update() and game.field.phase == "idle" and not pending)
enqueue({action = "new", scenario = "meeting", seed = 5, side = 0, armor = 8, trucks = -1})
assert(not update() and s.armor == 3 and s.trucks == 0 and game.fieldSide == 0)
assert(not update() and request.side == 0 and not request.id and not request.group, "stale deployment")
`;
if (lauxlib.luaL_dostring(L, to_luastring(test))) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
console.log(
  'Field bridge passed: boot, settings, worker sequencing, takeover, pause, resume and casualty cover'
);
