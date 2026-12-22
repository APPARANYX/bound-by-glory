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
-- Shown over the game (hud.gui_script) and printed every 2 s as "BRAID PERF ..." for the console. Off,
-- every call here is a no-op.
local M = {on = false, text = "", lines = {"", ""}}

local sums, peaks, counts = {}, {}, {}
local frames, start, last_print = 0, nil, 0
local frame_max, last_frame = 0, nil

function M.init(on)
    M.on = on
    sums, peaks, counts, frames, frame_max = {}, {}, {}, 0, 0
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
    frame_max = math.max(frame_max, (now - (last_frame or now)) * 1000)
    last_frame = now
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
    start = now
end

return M
