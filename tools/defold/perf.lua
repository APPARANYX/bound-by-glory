-- ?perf=1 (braid.perf=1): where a frame's time goes, so the game's lag can be measured on real hardware.
-- Every window (about one second): its wall and battle seconds, frame rate, p99 and longest frame; Lua per frame
-- and per decoded tick, split into decoding, men, effects, fog and ground. Per tick: the battle runtime's step,
-- views and JSON time; packet bytes by actors, fog, effects, men and the rest; the corresponding JS generation
-- time; effect meshes, worker turnaround and waiting. Kept meshes and the three costliest effect layers follow.
-- Ground painting/picture upload and sheet loading report count, mean and worst. Slow frames name their own Lua
-- parts versus engine/render/GC/vsync rest. The clock reports owed, dropped and capped time. GC reports heap growth
-- and collections. Off, every call here is a no-op.
local M = {on = false, text = "", lines = {"", ""}}

local sums, peaks, counts = {}, {}, {}
local frames, start = 0, nil
local frame_max, frame_times, last_frame = 0, {}, nil
-- This frame's parts (since the last M.frame), and the slowest frame of the window with its parts.
local cur, worst, over17, over33 = {}, nil, 0, 0
local heap, grown, shrank = nil, 0, 0
local battle_start, battle_last = nil, nil

-- PROBE ONLY (kiro/braid-defold-alloc-probe, not for merge): ?perf=1&allocProbe=1 stops Lua's collector and
-- counts, by the same sections perf times, the KB of Lua heap each allocates; every 120 frames "BRAID ALLOC ...".
local ALLOC, kat, akb, afr, last_k, aticks = false, {}, {}, 0, nil, 0
function M.alloc_tick() if ALLOC then aticks = aticks + 1 end end
function M.init(on)
    M.on = on
    ALLOC = on and require("state").option("allocProbe") == "1"
    if ALLOC then collectgarbage("stop") end
    sums, peaks, counts, frames, frame_max, frame_times = {}, {}, {}, 0, 0, {}
    cur, worst, over17, over33, heap, grown, shrank = {}, nil, 0, 0, nil, 0, 0
    battle_start, battle_last, last_frame = nil, nil, nil
    start = socket.gettime()
end

-- A clock in ms (0 when off, so timing costs nothing).
function M.now()
    if ALLOC then
        local t = socket.gettime() * 1000
        kat[t] = collectgarbage("count")
        return t
    end
    return M.on and socket.gettime() * 1000 or 0
end

-- Time since t0 (M.now) to part `name`, or ms given directly with t0 = nil.
function M.add(name, t0, ms)
    if not M.on then return end
    if ALLOC and t0 and kat[t0] then akb[name] = (akb[name] or 0) + collectgarbage("count") - kat[t0] end
    ms = ms or (socket.gettime() * 1000 - t0)
    sums[name] = (sums[name] or 0) + ms
    counts[name] = (counts[name] or 0) + 1
    if ms > (peaks[name] or 0) then peaks[name] = ms end
    cur[name] = (cur[name] or 0) + ms
end

-- A frame's parts as text, costliest first (excluding totals and per-tick worker figures).
local NOT_TIME = {lua = true, kept_make = true, kept_join = true, kb = true, sim = true, views = true, json = true,
    owed = true, dropped = true, capped = true, turn = true, pickup = true, byte_actors = true, byte_fog = true,
    byte_fx = true, byte_men = true, byte_other = true, make_core = true, make_views = true, make_fog = true,
    make_fx = true, profile = true}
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
local function per_decoded(name, ticks)
    return ticks > 0 and (sums[name] or 0) / ticks or 0
end
local function percentile(list, p)
    if #list == 0 then return 0 end
    table.sort(list)
    local rank = 1 + (#list - 1) * p
    local lo, hi = math.floor(rank), math.ceil(rank)
    if lo == hi then return list[lo] end
    return list[lo] + (list[hi] - list[lo]) * (rank - lo)
end

-- The end of the preceding frame. battle is the authoritative battle time currently shown; passing it here keeps
-- each printed window's battle advance aligned with the frame timings in that same window.
function M.frame(battle)
    if not M.on then return end
    if ALLOC then
        local k = collectgarbage("count")
        if last_k then akb.frame = (akb.frame or 0) + (k - last_k) end
        afr = afr + 1
        kat = {}
        if afr % 120 == 0 then
            local list = {}
            for name, kb in pairs(akb) do list[#list + 1] = {name, kb} end
            table.sort(list, function(a, b) return a[2] > b[2] end)
            local out = {}
            for _, e in ipairs(list) do out[#out + 1] = string.format("%s %.1f", e[1], e[2] / 120) end
            print(string.format("BRAID ALLOC frames %d ticks %d KB/frame: %s", afr, aticks, table.concat(out, " ")))
            akb, aticks = {}, 0
            collectgarbage("collect")
            collectgarbage("stop")
        end
        last_k = collectgarbage("count")
    end
    if type(battle) == "number" then
        if battle_last and battle < battle_last then battle_start = battle end -- a restarted battle
        battle_start = battle_start or battle
        battle_last = battle
    end
    frames = frames + 1
    local now = socket.gettime()
    local this_ms = last_frame and (now - last_frame) * 1000 or 0
    last_frame = now
    frame_max = math.max(frame_max, this_ms)
    if this_ms > 0 then frame_times[#frame_times + 1] = this_ms end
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
    local battle_span = battle_start and battle_last and math.max(0, battle_last - battle_start) or 0
    local p99 = percentile(frame_times, .99)
    M.lines = {
        string.format("FPS %.0f p99 %.0f max %.0f ms | lua/frame %.1f lua/tick %.1f ms: decode %.1f men %.1f fx %.1f fog %.1f ground %.1f | paint x%d %.1f worst %.0f picture x%d %.1f worst %.0f sheet x%d %.1f worst %.0f",
            frames / span, p99, frame_max, per_frame("lua"), per_decoded("lua", ticks), per_frame("decode"),
            per_frame("men"), per_frame("fx"), per_frame("fog"), per_frame("ground"), counts.paint or 0,
            per_tick("paint"), peaks.paint or 0, counts.picture or 0, per_tick("picture"), peaks.picture or 0,
            counts.sheet or 0, per_tick("sheet"), peaks.sheet or 0),
        string.format("window %.2f s battle %.2f s | tick x%d: sim %.1f views %.1f json %.1f ms %.0f KB mesh %.1f (kept %.1f + %.1f) turn %.0f wait %.1f late %d | up %d skip %d",
            span, battle_span, ticks, per_tick("sim"), per_tick("views"), per_tick("json"), per_tick("kb"),
            per_tick("mesh"), (sums.kept_make or 0) / math.max(1, ticks),
            (sums.kept_join or 0) / math.max(1, ticks), per_tick("turn"), per_tick("wait"), counts.late or 0,
            counts.upload or 0, counts.skip or 0)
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
    local sections = ""
    if (counts.byte_actors or 0) > 0 then
        sections = string.format(" | sections KB/tick actors %.1f fog %.1f fx %.1f men %.1f other %.1f | make ms/tick core %.1f views %.1f fog %.1f fx %.1f profile %.1f",
            per_tick("byte_actors"), per_tick("byte_fog"), per_tick("byte_fx"), per_tick("byte_men"),
            per_tick("byte_other"), per_tick("make_core"), per_tick("make_views"), per_tick("make_fog"),
            per_tick("make_fx"), per_tick("profile"))
    end
    M.text = M.lines[1] .. " | " .. M.lines[2] .. sections
    print("BRAID PERF " .. M.text) -- every window: sums are never discarded between console lines
    sums, peaks, counts, frames, frame_max, frame_times = {}, {}, {}, 0, 0, {}
    worst, over17, over33, grown, shrank = nil, 0, 0, 0, 0
    battle_start = battle_last
    start = now
end

return M
