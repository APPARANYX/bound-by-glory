-- ?perf=1 (braid.perf=1): where a frame's time goes, so the game's lag can be measured on real hardware.
-- Over each second: the frame rate and the longest frame; the Lua time of the frame's parts (decoding the
-- tick, the men, the effects, the fog shade, the ground); per tick the battle's own time in its runtime
-- (sim: the step, views: the draw lists and effects, json: their text, as battle.js measures them), its
-- text's size, the effects' meshes made from it (mesh), how long a tick takes from asking to having it
-- (turn) and how long the frame stood waiting for one (wait), the kept crowns' and plants' share of mesh
-- (kept: making new ones' buffers + joining them into one mesh) and the three costliest effect layers (layers); and the mesh uploads (made and skipped).
-- The ground (ground.lua, in the browser): paint, the page's time asking for a picture (with ?paintWorker=0
-- painting it too), and picture, decoding one and giving it to the GPU: how many, ms each and the worst.
-- sheet: the soldiers' sheets loaded (actors.lua), the same.
-- slow: the frames over 17 and 33 ms, and the slowest frame's own parts (Lua's share of it by part, and the
-- rest: the engine, rendering, garbage collection and waiting for the display), each printed as "BRAID SLOW"
-- when over 33 ms, so a hitch can be traced to its cause rather than to a second's average. gc: Lua's heap
-- growth a second (MB) and how often it shrank (a collection ran). The clock (clock.lua): time owed to the
-- battle (owed, ms at a frame's end), dropped past its backlog and capped (real frame time over the frame cap,
-- engine's and Lua's, while the battle runs), each ms a second; ask: asking for the next tick; pickup: from the
-- worker's answer reaching the page to Lua taking it (turn ends at that arrival in every arm).
-- Shown over the game (hud.gui_script) and printed every 2 s as "BRAID PERF ..." for the console. Off,
-- every call here is a no-op.
local M = {on = false, text = "", lines = {"", ""}}

local sums, peaks, counts = {}, {}, {}
local frames, start, last_print = 0, nil, 0
local frame_max, last_frame = 0, nil
-- This frame's parts (since the last M.frame), and the slowest frame of the second with its parts.
local cur, worst, over17, over33 = {}, nil, 0, 0
local heap, grown, shrank = nil, 0, 0

function M.init(on)
    M.on = on
    sums, peaks, counts, frames, frame_max = {}, {}, {}, 0, 0
    cur, worst, over17, over33, heap, grown, shrank = {}, nil, 0, 0, nil, 0, 0
    start = socket.gettime()
end

-- A clock in ms (0 when off, so timing costs nothing).
function M.now()
    return M.on and socket.gettime() * 1000 or 0
end

-- Time since t0 (M.now) to part `name`, or ms given directly with t0 = nil.
function M.add(name, t0, ms)
    if not M.on then return end
    ms = ms or (socket.gettime() * 1000 - t0)
    sums[name] = (sums[name] or 0) + ms
    counts[name] = (counts[name] or 0) + 1
    if ms > (peaks[name] or 0) then peaks[name] = ms end
    cur[name] = (cur[name] or 0) + ms
end

-- A frame's parts as text, costliest first ("lua" itself and the per tick figures that are not time left out).
local NOT_TIME = {lua = true, kept_make = true, kept_join = true, kb = true, sim = true, views = true, json = true, owed = true, dropped = true, capped = true, turn = true, pickup = true}
local function parts_text(parts, total)
    local list = {}
    for name, ms in pairs(parts) do
        if not NOT_TIME[name] and name:sub(1, 3) ~= "fx_" and ms >= .5 then list[#list + 1] = {name, ms} end
    end
    table.sort(list, function(a, b) return a[2] > b[2] end)
    local out = {}
    for i = 1, math.min(5, #list) do out[i] = string.format("%s %.0f", list[i][1], list[i][2]) end
    local lua_ms = parts.lua or 0
    return string.format("%.0f ms = lua %.0f (%s) rest %.0f", total, lua_ms, table.concat(out, " "),
        math.max(0, total - lua_ms))
end

-- One more of `name` (an upload made, one skipped, a late tick).
function M.count(name, n)
    if not M.on then return end
    counts[name] = (counts[name] or 0) + (n or 1)
end

local function per_frame(name)
    return (sums[name] or 0) / math.max(1, frames)
end
local function per_tick(name)
    return (sums[name] or 0) / math.max(1, counts[name] or 0)
end

-- The end of a frame: every second the text is made again. The longest frame by the clock, not the engine's dt,
-- which it caps (33 ms), so that a longer hitch never showed.
function M.frame()
    if not M.on then return end
    frames = frames + 1
    local now = socket.gettime()
    local this_ms = (now - (last_frame or now)) * 1000
    frame_max = math.max(frame_max, this_ms)
    last_frame = now
    if this_ms > 1000 / 60 then over17 = over17 + 1 end
    if this_ms > 1000 / 30 then
        over33 = over33 + 1
        print("BRAID SLOW " .. parts_text(cur, this_ms))
    end
    if not worst or this_ms > worst.ms then worst = {ms = this_ms, parts = cur} end
    cur = {}
    local kb = collectgarbage("count")
    if heap then
        if kb < heap then shrank = shrank + 1 else grown = grown + kb - heap end
    end
    heap = kb
    local span = now - start
    if span < 1 then return end
    local ticks = counts.decode or 0
    M.lines = {
        string.format("FPS %.0f  max %.0f ms | lua/frame %.1f ms: decode %.1f men %.1f fx %.1f fog %.1f ground %.1f | paint x%d %.1f worst %.0f picture x%d %.1f worst %.0f sheet x%d %.1f worst %.0f",
            frames / span, frame_max, per_frame("lua"), per_frame("decode"), per_frame("men"), per_frame("fx"),
            per_frame("fog"), per_frame("ground"), counts.paint or 0, per_tick("paint"), peaks.paint or 0,
            counts.picture or 0, per_tick("picture"), peaks.picture or 0,
            counts.sheet or 0, per_tick("sheet"), peaks.sheet or 0),
        string.format("tick x%d: sim %.1f views %.1f json %.1f ms %.0f KB mesh %.1f (kept %.1f + %.1f) turn %.0f wait %.1f late %d | up %d skip %d",
            ticks, per_tick("sim"), per_tick("views"), per_tick("json"), per_tick("kb"), per_tick("mesh"),
            (sums.kept_make or 0) / math.max(1, ticks), (sums.kept_join or 0) / math.max(1, ticks), per_tick("turn"),
            per_tick("wait"), counts.late or 0, counts.upload or 0, counts.skip or 0)
    }
    M.lines[1] = M.lines[1] .. string.format(" | slow >17 x%d >33 x%d worst %s | gc %.1f MB/s x%d",
        over17, over33, worst and parts_text(worst.parts, worst.ms) or "-", grown / 1024 / span, shrank)
    M.lines[2] = M.lines[2] .. string.format(" | owed %.0f dropped %.0f capped %.0f ask %.1f pickup %.1f",
        (peaks.owed or 0), (sums.dropped or 0), (sums.capped or 0), per_tick("ask"), per_tick("pickup"))
    -- The three effect layers that took longest per tick (fx.lua: making a layer's vertices + its upload).
    local top = {}
    for name, ms in pairs(sums) do
        if name:sub(1, 3) == "fx_" then top[#top + 1] = {name:sub(4), ms / math.max(1, ticks)} end
    end
    table.sort(top, function(a, b) return a[2] > b[2] end)
    local parts = {}
    for i = 1, math.min(3, #top) do parts[i] = string.format("%s %.1f", top[i][1], top[i][2]) end
    if #parts > 0 then M.lines[2] = M.lines[2] .. " | layers " .. table.concat(parts, " ") end
    M.text = M.lines[1] .. " | " .. M.lines[2]
    if now - last_print >= 2 then
        last_print = now
        print("BRAID PERF " .. M.text)
    end
    sums, peaks, counts, frames, frame_max = {}, {}, {}, 0, 0
    worst, over17, over33, grown, shrank = nil, 0, 0, 0, 0
    start = now
end

return M
