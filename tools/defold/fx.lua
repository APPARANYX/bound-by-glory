-- The Lab's battle effects (battle.js data.fx, drawn by fx.js with lab.js's own code) in the game's meshes.
-- Each tick: the layers fx.js recorded (triangles, discs and rings, metres) into their meshes, each at its
-- place among the tiles and the men (project.cjs: fxu under the 'over' tiles, fxe over them, fxs over the
-- men, fxw over the tops, fxa added light; fxx and fxy the sky's air and lights). Each frame: the tracers in
-- flight and the earth they throw up (lab.js drawTracers, from fx.js launchTracer's flights), the marks over
-- the men (drawManMarks), at the men's places as they are drawn, and the sky's moving parts: lab.js
-- drawDaylight's cloud shadows and climate.js's atmosphere and film, which move every frame in the Lab.
local s = require "state"
local actors = require "actors"
local ground = require "ground"
local perf = require "perf"
local REUSE -- set in init

local M = {}

local STREAMS = {
    {name = hash("position"), type = buffer.VALUE_TYPE_FLOAT32, count = 3},
    {name = hash("texcoord0"), type = buffer.VALUE_TYPE_FLOAT32, count = 2},
    {name = hash("rgba"), type = buffer.VALUE_TYPE_FLOAT32, count = 4}
}
-- fx.js FX_ATLAS: 1744 x 2048; its white block's middle (x 1384, y 512 from the top; loaded bottom-up).
local ATLAS_W, ATLAS_H = 1744, 2048
local WU, WV = 1384 / ATLAS_W, 1 - 512 / ATLAS_H

local meshes, texture = {}, nil
-- The Lab's sprite sheets the scenery draws (fx.js record 3; key: name, or name|grade|args), each made by the
-- painter at ART_SLOT px and kept in a slot of one shared texture (ART px square, ART_SLOTS a side), which the
-- effects' meshes take as their second: a vertex's u past 2 reads it (fx/fx.fp).
local ART, ART_SLOTS = 2048, 3
local ART_SLOT = math.floor(ART / ART_SLOTS)
local art, art_used = {}, 0
local art_texture
local ART_SLOT_FIX = true
local flying, puffs = {}, {}
-- The lighthouse's beam (fx.js harborBeam): {its triangles at rest, x, z, turn a second, turn at time 0}.
local beam
local marks, labels = {}, {}

-- The off switches init reads: declared before it (after it, it would set globals nobody reads).
local FADE = true -- footprints faded by fx/breeze.vp
local APPEND = true -- kept meshes grown in place (?fxAppend=0: joined again from every part at each change)
local KEPT_MS = 6
local glide_on = true -- what the Lab moves every frame glides between ticks (GLIDE)

local DUST_LAG = false -- ?dustLag=1 (diagnostics only: M.init, M.frame)
function M.init(urls, atlas_texture, sun_texture)
    REUSE = s.flag("fxReuse", true)
    meshes = urls
    ART_SLOT_FIX = require("state").flag("artSlotFix", true)
    KEPT_MS = tonumber(s.option("keptMs")) or 6
    FADE = s.flag("fxFade", true)
    glide_on = s.flag("fxGlide", true)
    -- ?dustLag=1 (diagnostics only, off by default; #1116): the desert's dust a tick behind the battle time drawn, where
    -- the glided 'x' layer's dust was (fx/glide.vp: last tick's vertices to this tick's), for screen parity with
    -- ?dustGpu=0 paused; never for play.
    DUST_LAG = s.option("dustLag") == "1"
    APPEND = s.flag("fxAppend", true)
    local blank = buffer.create(ART * ART, {{name = hash("rgba"), type = buffer.VALUE_TYPE_UINT8, count = 4}})
    local bytes = buffer.get_stream(blank, "rgba")
    for i = 1, ART * ART * 4 do bytes[i] = 0 end
    art_texture = resource.create_texture("/braid/fx_art.texturec", {type = graphics.TEXTURE_TYPE_2D, width = ART,
        height = ART, format = graphics.TEXTURE_FORMAT_RGBA}, blank)
    texture = atlas_texture
    for k, url in pairs(meshes) do
        if k ~= "z" and k ~= "i" and k ~= "decals" then -- (the chimneys' smoke and the desert's dust draw no texture)
            go.set(url, "texture0", k == "d" and sun_texture or texture)
            if k ~= "d" then go.set(url, "texture1", art_texture) end
        end
    end
end

-- The footprints kept here (fx.js keptTraces): id -> {stamp, life, fade, records, buf, n}; their own mesh
-- (fxn), faded by fx/breeze.vp (FADE; ?fxFade=0: drawn into the ground layer again every tick).
local traces, traces_dirty = {}, false
-- Each layer as last made: {list, px a metre, round: has curves, waiting: wants a sheet still coming}.
local last = {}
-- The crowns kept here (fx.js keptCrowns): id -> {x, z, r, leaves, wind, light, dark, records, buf, n};
-- crowns_dirty: their mesh (fxb) wants making again.
local crowns, crowns_dirty = {}, false
-- The woodland floor's plants kept here (fx.js keptWoods), and the bends this tick (fx/breeze.vp u_press).
local woods, woods_dirty, bends = {}, false, {}
local BENDS = 16 -- fx/breeze.vp u_press
local bends_ok = true
local LEAF_POINTS = 8 -- each leaf a fan of 8 (fx/breeze.vp LEAF_POINTS)
local BREEZE_STREAMS = {
    {name = hash("position"), type = buffer.VALUE_TYPE_FLOAT32, count = 3},
    {name = hash("texcoord0"), type = buffer.VALUE_TYPE_FLOAT32, count = 2},
    {name = hash("rgba"), type = buffer.VALUE_TYPE_FLOAT32, count = 4},
    {name = hash("sway"), type = buffer.VALUE_TYPE_FLOAT32, count = 4},
    {name = hash("leaf"), type = buffer.VALUE_TYPE_FLOAT32, count = 4}
}

-- A mesh's vertices from a flat list (x, y local px; u, v; r, g, b, a), at least one empty triangle.
-- Each mesh keeps its buffer (grown when a list outgrows it, the rest of it empty triangles) and an empty
-- list after an empty one is not uploaded again; ?fxReuse=0 (braid.fxReuse=0): a new buffer every upload.
local kept = {} -- url -> {buf, cap: vertices, n: vertices last written}
local function upload(url, v)
    local n = math.floor(#v / 8)
    local k = REUSE and kept[url]
    if k and n == 0 and k.n == 0 then
        perf.count("skip")
        return
    end
    local buf, from
    if k and n <= k.cap then
        buf, from = k.buf, n
    else
        local cap = math.max(3, n)
        if REUSE and k then cap = math.max(cap, math.floor(k.cap * 1.5)) end
        buf, from = buffer.create(cap, STREAMS), n
        if REUSE then
            k = {buf = buf, cap = cap, n = cap} -- a new buffer's memory is not cleared: all of it is written
            kept[url] = k
        else
            k = {n = cap}
        end
    end
    local pos = buffer.get_stream(buf, "position")
    local tc = buffer.get_stream(buf, "texcoord0")
    local col = buffer.get_stream(buf, "rgba")
    -- What the last upload wrote past this list: empty triangles (no area, nothing drawn).
    for i = from, math.max(from, k.n, n == 0 and 3 or 0) - 1 do
        pos[i * 3 + 1], pos[i * 3 + 2], pos[i * 3 + 3] = 0, 0, 0
        tc[i * 2 + 1], tc[i * 2 + 2] = 0, 0
        col[i * 4 + 1], col[i * 4 + 2], col[i * 4 + 3], col[i * 4 + 4] = 0, 0, 0, 0
    end
    for i = 0, n - 1 do
        local o = i * 8
        pos[i * 3 + 1], pos[i * 3 + 2], pos[i * 3 + 3] = v[o + 1], v[o + 2], 0
        tc[i * 2 + 1], tc[i * 2 + 2] = v[o + 3], v[o + 4]
        col[i * 4 + 1], col[i * 4 + 2], col[i * 4 + 3], col[i * 4 + 4] = v[o + 5], v[o + 6], v[o + 7], v[o + 8]
    end
    k.n = n
    resource.set_buffer(go.get(url, "vertices"), buf)
    perf.count("upload")
end

-- Dirty slots accumulate across simulation ticks up to the next drawn frame.
local pending, placed = {}, false
local function clear_decals()
    if not placed then return end
    placed, pending = false, {}
    upload(meshes.fresh, {})
    last.fresh = nil
    upload(meshes.decals, {})
    upload(meshes.paint, {})
    msg.post("@render:", "braid_decals", {dirty = 0})
end

function M.reset()
    clear_decals()
    if last.boat then upload(meshes.boat, {}) end
    -- The new painter has no outstanding requests. Keep uploaded textures and
    -- retry each unfinished sheet in its own slot on first use.
    for _, slot in pairs(art) do
        if not slot.ready then slot.failed = true end
    end
    flying, puffs, marks, labels = {}, {}, {}, {}
    traces, traces_dirty, last = {}, true, {}
    crowns, crowns_dirty = {}, true
    woods, woods_dirty, bends = {}, true, {}
    beam = nil
end

local function push(v, x, y, u, w, r, g, b, a)
    local n = #v
    v[n + 1], v[n + 2], v[n + 3], v[n + 4], v[n + 5], v[n + 6], v[n + 7], v[n + 8] = x, y, u, w, r, g, b, a
end

-- Segments for a curve of r screen px, so it is never more than a third of a px off.
local function segments(rpx)
    if rpx <= .35 then return 10 end
    return math.max(10, math.min(64, math.ceil(math.pi / math.acos(1 - .35 / rpx))))
end

-- fx.js disc: an ellipse (rx, ry, turn) in rings at its stops' radii, the colour between them as the canvas's.
-- corners: how many round it (otherwise as many as its size on the screen wants).
local function disc(v, rec, U, px, corners)
    local cx, cz, rx, ry, rot = rec[2] * U - 512, rec[3] * U - 512, rec[4], rec[5], rec[6]
    local R = math.max(rx, ry)
    if R <= 0 then return end
    local stops = {}
    for i = 7, #rec, 5 do stops[#stops + 1] = {rec[i], rec[i + 1], rec[i + 2], rec[i + 3], rec[i + 4]} end
    local function at(d)
        if d <= stops[1][1] then return stops[1] end
        for i = 2, #stops do
            local a, b = stops[i - 1], stops[i]
            if d <= b[1] then
                local k = (d - a[1]) / math.max(1e-9, b[1] - a[1])
                return {d, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k, a[4] + (b[4] - a[4]) * k, a[5] + (b[5] - a[5]) * k}
            end
        end
        return stops[#stops]
    end
    local radii = {}
    for _, st in ipairs(stops) do
        if st[1] > R * .002 and st[1] < R * .998 then radii[#radii + 1] = st[1] end
    end
    radii[#radii + 1] = R
    local n = corners or segments(R * px)
    local co, si = math.cos(rot), math.sin(rot)
    local function point(k, f)
        local a = 2 * math.pi * k / n
        local ex, ey = math.cos(a) * rx * f, math.sin(a) * ry * f
        return cx + (ex * co - ey * si) * U, cz + (ex * si + ey * co) * U
    end
    local c0 = at(0)
    local f0, c_in = 0, c0
    for _, d in ipairs(radii) do
        local f = d / R
        local c1 = at(d)
        for k = 0, n - 1 do
            local x1, y1 = point(k, f)
            local x2, y2 = point(k + 1, f)
            if f0 == 0 then
                push(v, cx, cz, WU, WV, c0[2], c0[3], c0[4], c0[5])
                push(v, x1, y1, WU, WV, c1[2], c1[3], c1[4], c1[5])
                push(v, x2, y2, WU, WV, c1[2], c1[3], c1[4], c1[5])
            else
                local a1, b1 = point(k, f0)
                local a2, b2 = point(k + 1, f0)
                push(v, a1, b1, WU, WV, c_in[2], c_in[3], c_in[4], c_in[5])
                push(v, x1, y1, WU, WV, c1[2], c1[3], c1[4], c1[5])
                push(v, x2, y2, WU, WV, c1[2], c1[3], c1[4], c1[5])
                push(v, a1, b1, WU, WV, c_in[2], c_in[3], c_in[4], c_in[5])
                push(v, x2, y2, WU, WV, c1[2], c1[3], c1[4], c1[5])
                push(v, a2, b2, WU, WV, c_in[2], c_in[3], c_in[4], c_in[5])
            end
        end
        f0, c_in = f, c1
    end
end

-- An annulus: a circle of radius r (local px) stroked w wide, from angle a0 through sweep.
local function annulus(v, cx, cy, r, w, px_per_unit, r_, g, b, a, a0, sweep, corners)
    a0, sweep = a0 or 0, sweep or 2 * math.pi
    local n = corners or math.max(4, math.ceil(segments(r * px_per_unit) * math.abs(sweep) / (2 * math.pi)))
    local ri, ro = math.max(0, r - w / 2), r + w / 2
    for k = 0, n - 1 do
        local t1, t2 = a0 + sweep * k / n, a0 + sweep * (k + 1) / n
        local c1, s1, c2, s2 = math.cos(t1), math.sin(t1), math.cos(t2), math.sin(t2)
        push(v, cx + c1 * ri, cy + s1 * ri, WU, WV, r_, g, b, a)
        push(v, cx + c1 * ro, cy + s1 * ro, WU, WV, r_, g, b, a)
        push(v, cx + c2 * ro, cy + s2 * ro, WU, WV, r_, g, b, a)
        push(v, cx + c1 * ri, cy + s1 * ri, WU, WV, r_, g, b, a)
        push(v, cx + c2 * ro, cy + s2 * ro, WU, WV, r_, g, b, a)
        push(v, cx + c2 * ri, cy + s2 * ri, WU, WV, r_, g, b, a)
    end
end

-- A sprite sheet's slot in the shared texture, asked of the painter (ground.lua) the first time it is wanted;
-- nil until it is there.
local function art_slot(key)
    local a = art[key]
    if a then
        -- Its picture did not come (the painter was still loading the sheet): asked again, into its own slot.
        if a.failed then
            a.failed = false
            ground.ask_art(a.ask)
        end
        return a.ready and a or nil
    end
    if art_used >= ART_SLOTS * ART_SLOTS then return nil end -- full: not drawn (printed once)
    local name, grade, bits = key:match("^([^|]+)|([^|]+)|(%d*)$")
    local args = {}
    if bits then for b in bits:gmatch("%d") do args[#args + 1] = b == "1" end end
    art_used = art_used + 1
    local i = art_used - 1
    local ask = {name = name or key, grade = grade, args = args, key = key, size = ART_SLOT}
    art[key] = {x = (i % ART_SLOTS) * ART_SLOT, y = math.floor(i / ART_SLOTS) * ART_SLOT, ask = ask}
    if art_used == ART_SLOTS * ART_SLOTS then print("BRAID art: all slots used") end
    ground.ask_art(ask)
    return nil
end

-- Request critical scenery before its first mesh. A fresh painter cannot finish
-- an outstanding request from the previous battle, but uploaded slots persist.
function M.prepare_art(key, fresh)
    local slot = art[key]
    if fresh and slot and not slot.ready then slot.failed = true end
    return art_slot(key) ~= nil
end

-- The painter's sheet (premultiplied, rows from the bottom, at most ART_SLOT a side) into its slot; none yet:
-- asked again when next wanted.
function M.art_arrived(a, pixels, size)
    local slot = a and art[a.key]
    if not slot then return end
    if not pixels or not size then
        -- Asked again when next wanted, into the same slot. (Freeing it here gave its index back by counting
        -- down, which handed a later sheet's slot to the next sheet asked: two sheets in one slot drew one
        -- in the other's place. ?artSlotFix=0: the old way.)
        if ART_SLOT_FIX then slot.failed = true
        else
            art[a.key] = nil
            art_used = art_used - 1
        end
        return
    end
    resource.set_texture(art_texture, {type = graphics.TEXTURE_TYPE_2D, width = size.w, height = size.h,
        format = graphics.TEXTURE_FORMAT_RGBA, x = slot.x, y = slot.y}, pixels)
    slot.w, slot.h, slot.ready = size.w, size.h, true
end

-- The kept footprints at battle time `now` into v: each mark's triangles (records kind 0 and 4), their
-- alpha times its fade at its age (field-traces.js: 1 - k² for a footprint, 1 - k for grass), those past
-- their life left out (fx.js also sends them as gone).
local function kept_traces(v, U, now)
    local ids = {}
    for id in pairs(traces) do ids[#ids + 1] = id end
    table.sort(ids) -- in the order fx.js first drew them
    for _, id in ipairs(ids) do
        local t = traces[id]
        local k = (now - t[1]) / t[2]
        if k >= 1 then traces[id] = nil
        elseif k >= 0 then
            local f = t[3] == 1 and 1 - k or 1 - k * k
            for _, rec in ipairs(t[4]) do
                if rec[1] == 0 then
                    for i = 2, #rec, 8 do
                        push(v, rec[i] * U - 512, rec[i + 1] * U - 512, rec[i + 2], rec[i + 3], rec[i + 4], rec[i + 5], rec[i + 6], rec[i + 7] * f)
                    end
                else
                    for i = 2, #rec, 6 do
                        push(v, rec[i] * U - 512, rec[i + 1] * U - 512, WU, WV, rec[i + 2], rec[i + 3], rec[i + 4], rec[i + 5] * f)
                    end
                end
            end
        end
    end
end

-- One crown's vertices into its own buffer: its picture at rest (records kind 0, 3, 4: kind 0 leaf), then
-- its leaf clusters (six leaves each, a fan of LEAF_POINTS); nil while a picture's sheet is still coming.
local KEPT_PX = 60
-- A kept picture's records (kind 0, 1, 3, 4) into v as flat vertices; false while a sheet it uses is coming.
local function kept_records(v, recs, U)
    for _, rec in ipairs(recs) do
        local kind = rec[1]
        if kind == 3 then
            local slot = art_slot(rec[2])
            -- Asked for and not here yet: wait for it; no slot left for it: drawn without it, as layer does.
            if not slot and art[rec[2]] then return false end
            if slot then
                local ku, kv = slot.w / ART, slot.h / ART
                local ou, ov = 2 + slot.x / ART, slot.y / ART
                for i = 3, #rec, 8 do
                    push(v, rec[i] * U - 512, rec[i + 1] * U - 512, ou + rec[i + 2] * ku, ov + rec[i + 3] * kv, rec[i + 4], rec[i + 5], rec[i + 6], rec[i + 7])
                end
            end
        elseif kind == 0 then
            for i = 2, #rec, 8 do push(v, rec[i] * U - 512, rec[i + 1] * U - 512, rec[i + 2], rec[i + 3], rec[i + 4], rec[i + 5], rec[i + 6], rec[i + 7]) end
        elseif kind == 4 then
            for i = 2, #rec, 6 do push(v, rec[i] * U - 512, rec[i + 1] * U - 512, WU, WV, rec[i + 2], rec[i + 3], rec[i + 4], rec[i + 5]) end
        elseif kind == 1 then
            -- Round enough for the nearest view, as it is kept through every zoom.
            disc(v, rec, U, math.max(KEPT_PX, U * s.zoom))
        end
    end
    return true
end

-- A buffer of the breeze shader's streams for n vertices, and a writer for vertex i (0-based).
local function breeze_buffer(n)
    local buf = buffer.create(n, BREEZE_STREAMS)
    local pos, tc, col = buffer.get_stream(buf, "position"), buffer.get_stream(buf, "texcoord0"), buffer.get_stream(buf, "rgba")
    local sw, lf = buffer.get_stream(buf, "sway"), buffer.get_stream(buf, "leaf")
    return buf, function(i, px, py, u, w, cr, cg, cb, ca, s1, s2, s3, s4, l1, l2, l3, l4)
        pos[i * 3 + 1], pos[i * 3 + 2], pos[i * 3 + 3] = px, py, 0
        tc[i * 2 + 1], tc[i * 2 + 2] = u, w
        col[i * 4 + 1], col[i * 4 + 2], col[i * 4 + 3], col[i * 4 + 4] = cr, cg, cb, ca
        sw[i * 4 + 1], sw[i * 4 + 2], sw[i * 4 + 3], sw[i * 4 + 4] = s1, s2, s3, s4
        lf[i * 4 + 1], lf[i * 4 + 2], lf[i * 4 + 3], lf[i * 4 + 4] = l1, l2, l3, l4
    end
end

-- One woodland plant (fx.js keptWoods: {x, z, a, plant, amp, still, [litter, plant, glow records]}) into its
-- own buffer, each vertex tagged with its part for fx/breeze.vp (kind 2).
local QUAD, CORNER = {1, 2, 3, 1, 3, 4}, {{-1, -1}, {1, -1}, {1, 1}, {-1, 1}}
local function plant_buffer(c, U)
    local parts, n = {}, 0
    -- The litter as one quad (fx.js litterQuad: [7, sheet, x, z, u, v a corner, alpha]), feathered by breeze.fp.
    local quad = c[7][1][1]
    quad = quad and quad[1] == 7 and quad or nil
    for part = 1, 3 do
        local v = {}
        if part == 1 and quad then
            local slot = art_slot(quad[2])
            if not slot and art[quad[2]] then return nil end
            if slot then
                for _, k in ipairs(QUAD) do
                    local o = 2 + (k - 1) * 4
                    push(v, quad[o + 1] * U - 512, quad[o + 2] * U - 512, 2 + (slot.x + quad[o + 3] * slot.w) / ART,
                        (slot.y + quad[o + 4] * slot.h) / ART, 1, 1, 1, quad[19])
                end
            end
        elseif not kept_records(v, c[7][part], U) then return nil end
        parts[part] = v
        n = n + #v / 8
    end
    if n == 0 then return nil, 0 end
    local buf, put = breeze_buffer(n)
    local i = 0
    for part = 1, 3 do
        local v = parts[part]
        for o = 0, #v - 1, 8 do
            local l1, l2, l3 = part - 1, c[4], c[6]
            if part == 1 and quad then
                local k = QUAD[o / 8 + 1]
                l1, l2, l3 = -1, CORNER[k][1], CORNER[k][2]
            end
            put(i, v[o + 1], v[o + 2], v[o + 3], v[o + 4], v[o + 5], v[o + 6], v[o + 7], v[o + 8],
                c[1], c[2], c[3], c[5], l1, l2, l3, 2)
            i = i + 1
        end
    end
    return buf, n
end

local function crown_buffer(c, U)
    local v = {}
    if not kept_records(v, c[8], U) then return nil end
    local pictures = #v / 8
    local leaves = c[4] * 6 * LEAF_POINTS * 3
    local n = pictures + leaves
    if n == 0 then return nil, 0 end
    local buf, write = breeze_buffer(n)
    local x, z, r, wind = c[1], c[2], c[3], c[5]
    local function put(i, px, py, u, w, cr, cg, cb, ca, k, j, p, kind)
        write(i, px, py, u, w, cr, cg, cb, ca, x, z, r, wind, k, j, p, kind)
    end
    for i = 0, pictures - 1 do
        local o = i * 8
        put(i, v[o + 1], v[o + 2], v[o + 3], v[o + 4], v[o + 5], v[o + 6], v[o + 7], v[o + 8], 0, 0, 0, 0)
    end
    local cx, cz = x * U - 512, z * U - 512
    local i = pictures
    for k = 0, c[4] - 1 do
        local rgb = k % 3 == 0 and c[7] or c[6]
        for j = 0, 5 do
            for p = 0, LEAF_POINTS - 1 do
                put(i, cx, cz, WU, WV, rgb[1], rgb[2], rgb[3], 1, k, j, -1, 1)
                put(i + 1, cx, cz, WU, WV, rgb[1], rgb[2], rgb[3], 1, k, j, p, 1)
                put(i + 2, cx, cz, WU, WV, rgb[1], rgb[2], rgb[3], 1, k, j, p + 1, 1)
                i = i + 3
            end
        end
    end
    return buf, n
end

-- One footprint (fx.js keptTraces) into its own buffer, each vertex tagged with its age's numbers (kind 3).
local function trace_buffer(c, U)
    local v = {}
    if not kept_records(v, c[4], U) then return nil end
    local n = #v / 8
    if n == 0 then return nil, 0 end
    local buf, put = breeze_buffer(n)
    for i = 0, n - 1 do
        local o = i * 8
        put(i, v[o + 1], v[o + 2], v[o + 3], v[o + 4], v[o + 5], v[o + 6], v[o + 7], v[o + 8], c[1], c[2], c[3], 0, 0, 0, 0, 3)
    end
    return buf, n
end

-- A kept mesh (crowns fxb, plants fxv, footprints fxn) from each part's buffer (made once, while its sheets
-- are all there), in the order fx.js first drew them; parts still waiting for a sheet keep it wanting making.
local KEPT_BUDGET = 400
-- And at most KEPT_MS of making them a tick (?keptMs=N; 0: the count alone, as before).
local function joined_mesh(set, make, url)
    local U = s.ppm
    local ids = {}
    for id in pairs(set) do ids[#ids + 1] = id end
    table.sort(ids)
    -- At most KEPT_BUDGET new buffers a tick (a forest's thousands of plants come in over a few ticks
    -- instead of one long frame); the rest wait for the next.
    local total, waiting, made = 0, false, 0
    local t0 = socket.gettime() * 1000
    local stop = KEPT_MS > 0 and t0 + KEPT_MS or math.huge
    for _, id in ipairs(ids) do
        local c = set[id]
        if not c.buf then
            if made < KEPT_BUDGET and (made == 0 or socket.gettime() * 1000 < stop) then
                made = made + 1
                c.buf, c.n = make(c, U)
                if not c.buf and c.n == nil then waiting = true end
            else
                waiting = true
            end
        end
        total = total + (c.n or 0)
    end
    local t1 = socket.gettime() * 1000
    perf.add("kept_make", nil, t1 - t0)
    local all = buffer.create(math.max(3, total), BREEZE_STREAMS)
    if total == 0 then
        -- One empty triangle (a new buffer's memory is not cleared: every stream is written).
        for _, st in ipairs(BREEZE_STREAMS) do
            local values = buffer.get_stream(all, st.name)
            for i = 1, 3 * st.count do values[i] = 0 end
        end
    else
        local at = 0
        for _, id in ipairs(ids) do
            local c = set[id]
            if c.buf then
                -- Whole vertices, every stream at once (both buffers share BREEZE_STREAMS).
                buffer.copy_buffer(all, at, c.buf, 0, c.n)
                at = at + c.n
            end
        end
    end
    resource.set_buffer(go.get(url, "vertices"), all)
    perf.add("kept_join", t1)
    perf.count("upload")
    return waiting
end
-- Empty triangles, to copy over what a kept mesh no longer holds (a new buffer's memory is not cleared).
local ZEROS = 1536
local zeros
local function clear(buf, from, n)
    if not zeros then
        zeros = buffer.create(ZEROS, BREEZE_STREAMS)
        for _, st in ipairs(BREEZE_STREAMS) do
            local values = buffer.get_stream(zeros, st.name)
            for i = 1, ZEROS * st.count do values[i] = 0 end
        end
    end
    while n > 0 do
        local k = math.min(n, ZEROS)
        buffer.copy_buffer(buf, from, zeros, 0, k)
        from, n = from + k, n - k
    end
end

-- joined_mesh with one buffer a mesh, grown in place: new parts are added after the others and parts gone are
-- emptied where they are, so a step in a forest costs its new plants, not every plant. Ids only grow, so
-- adding at the end keeps the drawing order; a part that comes late (its sheet was still loading), a full
-- buffer, or one more than half empty joins it all again, with half as much room to grow.
local grown = {} -- url -> {buf, cap, used, dead, last: highest id in it, at: id -> {from, n, buf}}
local function kept_mesh(set, make, url)
    if not APPEND then return joined_mesh(set, make, url) end
    local U = s.ppm
    local t0 = socket.gettime() * 1000
    local stop = KEPT_MS > 0 and t0 + KEPT_MS or math.huge
    local g = grown[url]
    if not g then
        g = {cap = 0, used = 0, dead = 0, last = 0, at = {}}
        grown[url] = g
    end
    local fresh = {}
    for id, c in pairs(set) do
        local p = g.at[id]
        if not (p and p.buf == c.buf) and (c.buf or c.n ~= 0) then fresh[#fresh + 1] = id end
    end
    table.sort(fresh)
    local waiting, made, more, late = false, 0, 0, false
    local add = {}
    for _, id in ipairs(fresh) do
        local c = set[id]
        if not c.buf then
            if made < KEPT_BUDGET and (made == 0 or socket.gettime() * 1000 < stop) then
                made = made + 1
                c.buf, c.n = make(c, U)
                if not c.buf and c.n == nil then waiting = true end
            else
                waiting = true
            end
        end
        if c.buf then
            add[#add + 1] = id
            more = more + c.n
            if id <= g.last then late = true end
        end
    end
    local gone = {}
    for id, p in pairs(g.at) do
        local c = set[id]
        if not c or c.buf ~= p.buf then
            gone[#gone + 1] = id
            g.dead = g.dead + p.n
        end
    end
    local t1 = socket.gettime() * 1000
    perf.add("kept_make", nil, t1 - t0)
    if #add == 0 and #gone == 0 then return waiting end
    if late or g.used + more > g.cap or g.dead * 2 > g.used then
        local ids, total = {}, 0
        for id, c in pairs(set) do
            if c.buf then
                ids[#ids + 1] = id
                total = total + c.n
            end
        end
        table.sort(ids)
        g.cap = math.max(3, math.ceil(total * 1.5))
        g.buf = buffer.create(g.cap, BREEZE_STREAMS)
        g.used, g.dead, g.last, g.at = 0, 0, 0, {}
        add = ids
        clear(g.buf, total, g.cap - total)
    else
        for _, id in ipairs(gone) do
            clear(g.buf, g.at[id].from, g.at[id].n)
            g.at[id] = nil
        end
    end
    for _, id in ipairs(add) do
        local c = set[id]
        buffer.copy_buffer(g.buf, g.used, c.buf, 0, c.n)
        g.at[id] = {from = g.used, n = c.n, buf = c.buf}
        g.used, g.last = g.used + c.n, id
    end
    resource.set_buffer(go.get(url, "vertices"), g.buf)
    perf.add("kept_join", t1)
    perf.count("upload")
    return waiting
end
local function traces_mesh()
    traces_dirty = kept_mesh(traces, trace_buffer, meshes.n)
end
local function crowns_mesh()
    crowns_dirty = kept_mesh(crowns, crown_buffer, meshes.b)
end
local function woods_mesh()
    woods_dirty = kept_mesh(woods, plant_buffer, meshes.v)
end

-- fxSmoke emits circular, three-stop gradients. A unit square with the
-- exact normalized stops and alpha values replaces its triangle rings.
-- Only the smoke material interprets this reserved UV range.
local function color_at(rec, i, r, g, b)
    -- Buffer decoders can round the serialized decimals to float32.
    return math.abs(rec[i]-r)<.00001 and math.abs(rec[i+1]-g)<.00001 and math.abs(rec[i+2]-b)<.00001
end
local function cloud(v, rec, U)
    local r = rec[4]
    if #rec ~= 21 or r <= 0 or r ~= rec[5] or rec[17] ~= r or rec[21] ~= 0
        or not color_at(rec, 8, .839, .851, .816)
        or not color_at(rec, 13, .769, .784, .745)
        or not color_at(rec, 18, .745, .765, .725) then return false end
    for _, i in ipairs(QUAD) do
        local x, y = CORNER[i][1], CORNER[i][2]
        push(v, (rec[2]+x*r)*U-512, (rec[3]+y*r)*U-512, x-4, y,
            rec[7]/r, rec[12]/r, rec[11], rec[16])
    end
    return true
end

-- A layer's vertices; and whether it has curves (made for this zoom), and whether it wants a sheet still coming.
-- into: a list to add them to.
local function layer(list, U, px, now, into, smoke)
    local v = into or {}
    local round, waiting = false, false
    for _, rec in ipairs(list or {}) do
        local kind = rec[1]
        if kind == 5 then
            kept_traces(v, U, now)
        elseif kind == 3 then
            -- A sprite sheet's part: its uv (0-1 over the sheet, v up) into its slot, u past 2.
            local slot = art_slot(rec[2])
            if not slot then waiting = true end
            if slot then
                local ku, kv = slot.w / ART, slot.h / ART
                local ou, ov = 2 + slot.x / ART, slot.y / ART
                for i = 3, #rec, 8 do
                    push(v, rec[i] * U - 512, rec[i + 1] * U - 512, ou + rec[i + 2] * ku, ov + rec[i + 3] * kv, rec[i + 4], rec[i + 5], rec[i + 6], rec[i + 7])
                end
            end
        elseif kind == 0 then
            for i = 2, #rec, 8 do
                push(v, rec[i] * U - 512, rec[i + 1] * U - 512, rec[i + 2], rec[i + 3], rec[i + 4], rec[i + 5], rec[i + 6], rec[i + 7])
            end
        elseif kind == 10 and smoke then
            -- One world-space quad. The reserved UV range is disjoint from the legacy discs.
            local c, sn = math.cos(rec[10]), math.sin(rec[10])
            for _, k in ipairs(QUAD) do
                local x, z = CORNER[k][1], CORNER[k][2]
                local dx, dz = x * rec[4], z * rec[9]
                push(v, (rec[2] + c*dx - sn*dz)*U - 512, (rec[3] + sn*dx + c*dz)*U - 512,
                    x - 8, -z, rec[5], rec[6], rec[7], rec[8])
            end
        elseif kind == 9 then
            -- Higgins wash. UV packs berth and metres relative to the hull;
            -- rgba locates climate.js tile 11 (bottom left, inset by 4 px).
            local slot = art_slot(rec[2])
            if not slot then waiting = true
            else
                local size = slot.w / ART / 1254
                local u, t = slot.x / ART + 5 * size, slot.y / ART + 5 * size
                for _, k in ipairs(QUAD) do
                    local dx, dz = CORNER[k][1] * 6.5, 7 + CORNER[k][2] * 13
                    push(v, (rec[3] + dx) * U - 512, (rec[4] + dz) * U - 512,
                        12 + dx + 16 * rec[5], dz, u, t, size * 617, size * 617)
                end
            end
        elseif kind == 8 then
            -- Atlas stamp: u0, v0, u1, v1, opacity, then four (x, z) corners in centimetres.
            for _, k in ipairs(QUAD) do
                local i = 7 + (k - 1) * 2
                local u = CORNER[k][1] < 0 and rec[2] or rec[4]
                local t = CORNER[k][2] < 0 and rec[3] or rec[5]
                push(v, rec[i] / 100 * U - 512, rec[i + 1] / 100 * U - 512, u, t, 1, 1, 1, rec[6])
            end
        elseif kind == 4 then
            -- fx.js pack: flat colour on the white block (x, z, r, g, b, a a vertex).
            for i = 2, #rec, 6 do
                push(v, rec[i] * U - 512, rec[i + 1] * U - 512, WU, WV, rec[i + 2], rec[i + 3], rec[i + 4], rec[i + 5])
            end
        elseif kind == 1 then
            if not (smoke and cloud(v, rec, U)) then
                round = true
                disc(v, rec, U, px)
            end
        elseif kind == 2 then
            round = true
            annulus(v, rec[2] * U - 512, rec[3] * U - 512, rec[4] * U, rec[5] * U, px / U, rec[6], rec[7], rec[8], rec[9])
        end
    end
    return v, round, waiting
end

-- One persistent quad per 32 m cell. A one-pixel apron on each edge lets
-- neighbouring cells sample the same paint with linear filtering.
local function take_decals(change, U)
    if not change then return end
    if change.clear then clear_decals(); return end
    if change.layout then
        local v, keep = {}, {}
        for _, cell in ipairs(change.layout) do
            local slot, x, z = cell[1], cell[2], cell[3]
            keep[slot] = pending[slot]
            for _, k in ipairs(QUAD) do
                local a, b = (CORNER[k][1]+1)/2, (CORNER[k][2]+1)/2
                push(v, (x+a*32)*U-512, (z+b*32)*U-512,
                    ((slot%4)*256+1+a*254)/1024, (math.floor(slot/4)*256+1+b*254)/1024, 1,1,1,1)
            end
        end
        pending, placed = keep, true
        upload(meshes.decals, v)
    end
    for _, cell in ipairs(change.paint) do
        local old = pending[cell[1]]
        if old and cell[5] then
            -- Two or more ticks before the draw. Preserve the earlier clear.
            for _, rec in ipairs(cell[4]) do old[4][#old[4]+1] = rec end
        else
            pending[cell[1]] = cell
        end
    end
end

function M.flush_decals()
    if not next(pending) then return end
    local v, dirty, replace = {}, 0, 0
    for slot, cell in pairs(pending) do
        local start = #v + 1
        layer(cell[4], 1, 254/32, 0, v)
        -- Leave space between islands. The orthographic viewport clips the art
        -- to the requested cell plus its gutter, including cross-border marks.
        for i = start, #v, 8 do
            v[i] = v[i]+512-cell[2]+128*slot
            v[i+1] = v[i+1]+512-cell[3]
        end
        dirty = dirty + 2^slot
        if not cell[5] then replace = replace + 2^slot end
    end
    pending = {}
    upload(meshes.paint, v)
    msg.post("@render:", "braid_decals", {dirty = dirty, replace = replace})
end

-- The layers the Lab moves every frame but the battle redraws once a tick: birds, chimney smoke and pollen (x),
-- flying debris and its dust (w), and what climate.js air draws after the chimneys' smoke the GPU draws (j: the
-- hedges' sun rays, glints and pollen, ?airGpu). Each vertex also carries where it was a tick ago (stream "from": x, y, alpha) and
-- fx/glide.vp moves it between the two. ?fxGlide=0: they step once a tick, as before.
local GLIDE = {x = true, w = true, j = true}
local GLIDE_FAR = 1.5 -- metres a tick: farther is a new puff or speck begun again, not one moving
local glide_kept, glide_was, gliding = {}, {}, {}
local GLIDE_STREAMS = {
    {name = hash("position"), type = buffer.VALUE_TYPE_FLOAT32, count = 3},
    {name = hash("texcoord0"), type = buffer.VALUE_TYPE_FLOAT32, count = 2},
    {name = hash("rgba"), type = buffer.VALUE_TYPE_FLOAT32, count = 4},
    {name = hash("from"), type = buffer.VALUE_TYPE_FLOAT32, count = 3}
}
-- Which of m things last tick each of n now was: {index then, or false}. Both are drawn in the same order, so it is
-- the same place in the list, moved along where some went (a landed fragment) or came: found again where most of the
-- next few fit. near(i, j): i now can be j then.
local function glide_match(n, m, near)
    local out, off = {}, 0
    local function fits(i, by)
        local good, of = 0, math.min(6, n - i + 1)
        for k = i, i + of - 1 do
            if k + by >= 1 and k + by <= m and near(k, k + by) then good = good + 1 end
        end
        return good * 3 >= of * 2
    end
    for i = 1, n do
        local j = i + off
        if not (j >= 1 and j <= m and near(i, j)) and n ~= m and not fits(i, off) then
            for step = 1, 60 do
                local by = fits(i, off + step) and off + step or fits(i, off - step) and off - step
                if by then
                    off, j = by, i + by
                    break
                end
            end
        end
        out[i] = j >= 1 and j <= m and near(i, j) and j
    end
    return out
end
M.glide_match = glide_match -- (checks)

-- A layer's vertices now, and the same vertices a tick ago (themselves where there was none): triangle by triangle,
-- and curves record by record, last tick's made with as many corners as now.
local function glide_layer(k, list, U, px, now)
    local flat, round, order, waiting = {}, {}, {}, false
    local run = {} -- records without curves, one after another
    local function flush()
        if #run == 0 then return end
        local at = #flat
        local _, _, wait = layer(run, U, px, now, flat)
        waiting = waiting or wait
        order[#order + 1] = {flat = at, n = #flat - at}
        run = {}
    end
    for _, rec in ipairs(list) do
        if rec[1] == 1 or rec[1] == 2 then
            flush()
            round[#round + 1] = rec
            order[#order + 1] = rec
        else run[#run + 1] = rec end
    end
    flush()
    local was = glide_was[k]
    if not was or was.U ~= U then was = {flat = {}, round = {}} end
    glide_was[k] = {flat = flat, round = round, U = U}
    local far = GLIDE_FAR * U
    local tri = glide_match(#flat / 24, #was.flat / 24, function(i, j)
        -- Two of its corners are enough: the same picture there, and near.
        local a, b, f, w = (i - 1) * 24, (j - 1) * 24, flat, was.flat
        local x, y, x2, y2 = f[a + 1] - w[b + 1], f[a + 2] - w[b + 2], f[a + 9] - w[b + 9], f[a + 10] - w[b + 10]
        return x < far and -x < far and y < far and -y < far and x2 < far and -x2 < far and y2 < far and -y2 < far
            and f[a + 3] == w[b + 3] and f[a + 4] == w[b + 4] and f[a + 11] == w[b + 11] and f[a + 12] == w[b + 12]
    end)
    local mate = glide_match(#round, #was.round, function(i, j)
        local a, b = round[i], was.round[j]
        if a[1] ~= b[1] or #a ~= #b then return false end
        for c = 2, 5 do
            if math.abs(a[c] - b[c]) > GLIDE_FAR then return false end
        end
        return true
    end)
    local v, from, at = {}, {}, 0
    local function shape(into, rec, n)
        if rec[1] == 1 then disc(into, rec, U, px, n)
        else annulus(into, rec[2] * U - 512, rec[3] * U - 512, rec[4] * U, rec[5] * U, px / U, rec[6], rec[7], rec[8], rec[9], nil, nil, n) end
    end
    for _, o in ipairs(order) do
        if o.flat then
            local n, old = #v, was.flat
            for i = 0, o.n - 24, 24 do
                local a = o.flat + i
                local j = tri[a / 24 + 1]
                local src, b = j and old or flat, j and (j - 1) * 24 or a
                for c = 1, 24 do
                    v[n + i + c] = flat[a + c]
                    from[n + i + c] = src[b + c]
                end
            end
        else
            at = at + 1
            local start, old = #v, mate[at] and was.round[mate[at]] or o
            local n = segments((o[1] == 1 and math.max(o[4], o[5]) or o[4]) * px)
            shape(v, o, n)
            shape(from, old, n)
            if #from ~= #v then -- other stops than it had: it starts where it is
                for i = #from, start + 1, -1 do from[i] = nil end
                for i = start + 1, #v do from[i] = v[i] end
            end
        end
    end
    return v, from, #round > 0, waiting
end
local function glide_upload(k, v, from)
    local n = math.floor(#v / 8)
    local b = glide_kept[k]
    if b and n == 0 and b.n == 0 then
        perf.count("skip")
        return
    end
    if not b or n > b.cap then
        local cap = math.max(3, math.floor(n * 1.5))
        b = {cap = cap, n = cap, buf = buffer.create(cap, GLIDE_STREAMS)} -- junk until written: all of it is
        glide_kept[k] = b
    end
    local pos, tc = buffer.get_stream(b.buf, "position"), buffer.get_stream(b.buf, "texcoord0")
    local col, old = buffer.get_stream(b.buf, "rgba"), buffer.get_stream(b.buf, "from")
    for i = 0, n - 1 do
        local o = i * 8
        pos[i * 3 + 1], pos[i * 3 + 2], pos[i * 3 + 3] = v[o + 1], v[o + 2], 0
        tc[i * 2 + 1], tc[i * 2 + 2] = v[o + 3], v[o + 4]
        for c = 1, 4 do col[i * 4 + c] = v[o + 4 + c] end
        old[i * 3 + 1], old[i * 3 + 2], old[i * 3 + 3] = from[o + 1], from[o + 2], from[o + 8]
    end
    for i = n, b.n - 1 do -- what the last one wrote past this: empty triangles
        for c = 1, 3 do pos[i * 3 + c], old[i * 3 + c] = 0, 0 end
        tc[i * 2 + 1], tc[i * 2 + 2] = 0, 0
        for c = 1, 4 do col[i * 4 + c] = 0 end
    end
    b.n = n
    perf.count("upload")
    resource.set_buffer(go.get(meshes[k], "vertices"), b.buf)
end

-- A layer cut in two at its first record of this kind (fx.js's marker for kept parts), which is left out.
local function cut(list, kind)
    for i, rec in ipairs(list) do
        if rec[1] == kind then
            local before, after = {}, {}
            for j = 1, i - 1 do before[j] = list[j] end
            for j = i + 1, #list do after[j - i] = list[j] end
            return before, after
        end
    end
    return list, {}
end

-- climate.js air's chimney smoke, drawn by fx/smoke.vp from the battle time every frame (fx.js chimneys: [x, z,
-- ember] a chimney, sent when the list changes; ?airGpu=0: in the 'x' layer, never sent). Each chimney's 14 puffs in
-- the Lab's order: a quad its radial gradient fills, then the puff's ember where air lights them.
local SMOKE_STREAMS = {
    {name = hash("position"), type = buffer.VALUE_TYPE_FLOAT32, count = 3},
    {name = hash("smoke"), type = buffer.VALUE_TYPE_FLOAT32, count = 4},
    {name = hash("corner"), type = buffer.VALUE_TYPE_FLOAT32, count = 2}
}
local CLOUD = {{-1, -1}, {1, -1}, {1, 1}, {-1, -1}, {1, 1}, {-1, 1}}
local SPARK = {{0, 0}, {1, 0}, {1, 1}, {0, 0}, {1, 1}, {0, 1}}
local PUFFS = 14
local smoke_on = false -- any chimney to draw
local function smoke_mesh(list)
    local n = 0
    for _, c in ipairs(list) do n = n + PUFFS * (c[3] == 1 and 12 or 6) end
    local buf = buffer.create(math.max(3, n), SMOKE_STREAMS)
    local pos, sm, co = buffer.get_stream(buf, "position"), buffer.get_stream(buf, "smoke"), buffer.get_stream(buf, "corner")
    for i = 1, 9 do pos[i] = 0 end -- none: one triangle with no area (a new buffer's memory is not cleared)
    for i = 1, 12 do sm[i] = 0 end
    for i = 1, 6 do co[i] = 0 end
    local U, v = s.ppm, 0
    local function quad(c, i, part, corners)
        for _, q in ipairs(corners) do
            -- (Its place is not drawn by: fx/smoke.vp works each corner out. It spans the puff's flight, 2 m before
            -- it to 10 m on, should a mesh's bounds ever be read from it.)
            pos[v * 3 + 1], pos[v * 3 + 2], pos[v * 3 + 3] = (c[1] + 4 + 6 * q[1]) * U - 512, (c[2] + 4 + 6 * q[2]) * U - 512, 0
            sm[v * 4 + 1], sm[v * 4 + 2], sm[v * 4 + 3], sm[v * 4 + 4] = c[1], c[2], i, part
            co[v * 2 + 1], co[v * 2 + 2] = q[1], q[2]
            v = v + 1
        end
    end
    for _, c in ipairs(list) do
        for i = 0, PUFFS - 1 do
            quad(c, i, 0, CLOUD)
            if c[3] == 1 then quad(c, i, 1, SPARK) end
        end
    end
    resource.set_buffer(go.get(meshes.z, "vertices"), buf)
    smoke_on = n > 0
    perf.count("upload")
end
M.smoke_mesh = smoke_mesh -- (checks)

-- climate.js air's desert dust, drawn by fx/dust.vp from the battle time every frame (fx.js dustCells: the cells air
-- draws for the tick's view, {lo, hi, jlo, jhi}, or 0 for none, sent when they change; ?dustGpu=0: in the 'x' layer,
-- never sent). Cell i, j is one puff: a quad 5.657 m each way from its centre, with climate.js random(931 i + j)
-- and random(931 i + j + 15) worked out here (in doubles: a shader's sin of thousands of radians is not air's). The
-- mesh holds every cell seen this battle (with the map and 192 m round it at first) and grows only when a view
-- needs a cell it does not hold; fx/dust.vp draws those of the tick's view, as air does.
local DUST_STREAMS = {
    {name = hash("position"), type = buffer.VALUE_TYPE_FLOAT32, count = 3},
    {name = hash("dust"), type = buffer.VALUE_TYPE_FLOAT32, count = 4},
    {name = hash("corner"), type = buffer.VALUE_TYPE_FLOAT32, count = 2}
}
local DUST_QUAD = {{-1, -1}, {1, -1}, {1, 1}, {-1, -1}, {1, 1}, {-1, 1}}
local DUST_ROUND = 192 -- metres round the map the first mesh holds
local dust_built, dust_cells = nil, nil -- the mesh's cells; the tick's (nil: none drawn)
local DUST_TICK = .1 -- the battle's tick, s (live.script TICK)
local function dust_random(n) -- climate.js random
    local v = math.sin(n * 78.233 + 4.35) * 43758.5453
    return v - math.floor(v)
end
-- The mesh of cells c ({lo, hi, jlo, jhi}; nil: none).
local function dust_mesh(c)
    local n = c and (c[2] - c[1] + 1) * (c[4] - c[3] + 1) * 6 or 0
    local buf = buffer.create(math.max(3, n), DUST_STREAMS)
    local pos, du, co = buffer.get_stream(buf, "position"), buffer.get_stream(buf, "dust"), buffer.get_stream(buf, "corner")
    for i = 1, 9 do pos[i] = 0 end -- none: one triangle with no area (a new buffer's memory is not cleared)
    for i = 1, 12 do du[i] = 0 end
    for i = 1, 6 do co[i] = 0 end
    local U, v = s.ppm, 0
    if c then
        for i = c[1], c[2] do
            for j = c[3], c[4] do
                local k = i * 931 + j
                local r1, r2 = dust_random(k), dust_random(k + 15)
                for _, q in ipairs(DUST_QUAD) do
                    -- (Not drawn by: fx/dust.vp works each corner out. It spans the cell's puff.)
                    pos[v * 3 + 1], pos[v * 3 + 2], pos[v * 3 + 3] = (i * 32 + 12 + 18 * q[1]) * U - 512, (j * 16 + 9 + 15 * q[2]) * U - 512, 0
                    du[v * 4 + 1], du[v * 4 + 2], du[v * 4 + 3], du[v * 4 + 4] = i, j, r1, r2
                    co[v * 2 + 1], co[v * 2 + 2] = q[1], q[2]
                    v = v + 1
                end
            end
        end
    end
    resource.set_buffer(go.get(meshes.i, "vertices"), buf)
    dust_built = c
    perf.count("upload")
end
-- A tick's cells (fx.dd).
local function dust_take(dd)
    if type(dd) ~= "table" then
        dust_cells = nil
        return
    end
    local b = dust_built
    if not (b and dd[1] >= b[1] and dd[2] <= b[2] and dd[3] >= b[3] and dd[4] <= b[4]) then
        local size = s.size or 500
        local round = {math.floor(-(DUST_ROUND + 25) / 32), math.ceil((size + DUST_ROUND) / 32),
            math.floor(-DUST_ROUND / 16) - 1, math.floor((size + DUST_ROUND) / 16)}
        b = b or round
        dust_mesh({math.min(b[1], round[1], dd[1]), math.max(b[2], round[2], dd[2]),
            math.min(b[3], round[3], dd[3]), math.max(b[4], round[4], dd[4])})
    end
    dust_cells = {dd[1], dd[2], dd[3], dd[4]}
end
M.dust_take = dust_take -- (checks)

-- A new tick's effects (f.fx): the layers into their meshes; new flights join those in the air.
function M.tick(fx)
    if not meshes then return end
    if not fx then
        clear_decals()
        if meshes.z then smoke_mesh({}) end
        if meshes.i then dust_cells = nil; dust_mesh(nil) end
        for _, k in ipairs({"u", "g", "e", "f", "s", "w", "a", "x", "j", "y"}) do
            if GLIDE[k] then glide_upload(k, {}, {}) else upload(meshes[k], {}) end
        end
        if last.boat then upload(meshes.boat, {}) end
        marks, labels, traces, last, glide_was = {}, {}, {}, {}, {}
        traces_mesh()
        crowns, crowns_dirty = {}, false
        crowns_mesh()
        woods, woods_dirty, bends = {}, false, {}
        woods_mesh()
        return
    end
    if fx.zc and meshes.z then smoke_mesh(fx.zc) end
    if fx.dd ~= nil and meshes.i then dust_take(fx.dd) end
    local fw = fx.fw
    if fw then
        for _, id in ipairs(fw.g or {}) do woods[id] = nil end
        for _, n in ipairs(fw.n or {}) do woods[n[1]] = {n[2], n[3], n[4], n[5], n[6], n[7], n[8]} end
        if fw.b then bends = fw.b end
        if #(fw.n or {}) > 0 or #(fw.g or {}) > 0 then woods_dirty = true end
    end
    if woods_dirty then woods_mesh() end
    local fc = fx.fc
    if fc then
        if fc.reset then crowns = {} end
        for _, id in ipairs(fc.g or {}) do crowns[id] = nil end
        for _, n in ipairs(fc.n or {}) do
            crowns[n[1]] = {n[2], n[3], n[4], n[5], n[6], n[7], n[8], n[9]}
        end
        crowns_dirty = true
    end
    if crowns_dirty then crowns_mesh() end
    local ft = fx.ft
    if ft then
        if ft.reset then traces = {} end
        for _, id in ipairs(ft.g or {}) do traces[id] = nil end
        for _, n in ipairs(ft.n or {}) do traces[n[1]] = {n[2], n[3], n[4], n[5]} end
        traces_dirty = true
    end
    if FADE and traces_dirty then traces_mesh() end
    -- The 'e' layer: what it draws before the crowns (fx.js [6]) and after them (fxf, over the crowns); the 'u'
    -- layer the same about the footprints ([5]; fxg after them). Layers that did not change (fx.sm) are not here.
    local same = fx.sm or {}
    same.f, same.g = same.e, same.u
    if fx.e then fx.e, fx.f = cut(fx.e, 6) end
    local U = s.ppm
    take_decals(fx.decals, U)
    -- Split live marks first. Footprints may be disabled or absent on this map.
    if placed then
        same.fresh = same.u
        if fx.u then fx.u, fx.fresh = cut(fx.u, 11) end
    end
    if fx.u and FADE then fx.u, fx.g = cut(fx.u, 5) end
    local px = U * s.zoom -- screen px a metre
    local now = s.frame and s.frame.time or 0
    local keys = {"u", "g", "e", "f", "s", "w", "a", "x", "j", "y"}
    if placed then keys[#keys+1] = "fresh" end
    for _, k in ipairs(keys) do
        local t0 = perf.now()
        local was = same[k] and last[k]
        -- Unchanged: made again only for a new zoom (its curves), a sheet that was missing, or footprints
        -- faded here (?fxFade=0).
        if not was or was.waiting or (was.round and was.px ~= px) or (k == "u" and not FADE) then
            local list = was and was.list or fx[k] or {}
            local v, round, waiting, from
            if glide_on and GLIDE[k] then
                v, from, round, waiting = glide_layer(k, list, U, px, now)
                glide_upload(k, v, from)
                gliding[k] = not was -- the same list made again: it is where it was
            else
                v, round, waiting = layer(list, U, px, now, nil, k == "s")
                -- Their meshes have the stream either way (the engine takes no buffer without it).
                if GLIDE[k] then glide_upload(k, v, v) else upload(meshes[k], v) end
            end
            last[k] = {list = list, px = px, round = round, waiting = waiting}
        else
            gliding[k] = false
            perf.count("skip")
        end
        perf.add("fx_" .. k, t0)
    end
    -- Only The Shingle supplies this layer. Retry a missing sheet even
    -- when the worker has correctly elided an unchanged list.
    if meshes.boat and (fx.boat or same.boat) then
        local cached = same.boat and last.boat
        if not cached or cached.waiting then
            local list = cached and cached.list or fx.boat or {}
            local v, _, waiting = layer(list, U, px, now)
            upload(meshes.boat, v)
            last.boat = {list = list, waiting = waiting}
        end
    end
    for _, t in ipairs(fx.tr or {}) do
        flying[#flying + 1] = {x0 = t[1], z0 = t[2], x1 = t[3], z1 = t[4], u0 = t[5], u1 = t[6], T = t[7],
            battery = t[11] ~= nil, dim = t[11] == 0 or t[11] == 2, cannon = (t[11] or 0) >= 2,
            side = t[8], land = t[9], arc = type(t[10]) == "table" and t[10] or nil}
        if #flying > 240 then table.remove(flying, 1) end
    end
    marks = fx.mm or {}
    labels = fx.ob or {}
    beam = fx.hb or beam
end

function M.labels() return labels end

-- A stroke from (ax, ay) to (bx, by), local units, w wide, its colour from c0 at a to c1 at b; round ends.
local function stroke(v, ax, ay, bx, by, w, c0, c1, round)
    local dx, dy = bx - ax, by - ay
    local L = math.sqrt(dx * dx + dy * dy)
    if L < 1e-6 then return end
    local nx, ny = -dy / L * w / 2, dx / L * w / 2
    push(v, ax + nx, ay + ny, WU, WV, c0[1], c0[2], c0[3], c0[4])
    push(v, ax - nx, ay - ny, WU, WV, c0[1], c0[2], c0[3], c0[4])
    push(v, bx - nx, by - ny, WU, WV, c1[1], c1[2], c1[3], c1[4])
    push(v, ax + nx, ay + ny, WU, WV, c0[1], c0[2], c0[3], c0[4])
    push(v, bx - nx, by - ny, WU, WV, c1[1], c1[2], c1[3], c1[4])
    push(v, bx + nx, by + ny, WU, WV, c1[1], c1[2], c1[3], c1[4])
    if round then
        local base = math.atan2(dy, dx)
        for e = 0, 1 do
            local cx, cy, c = e == 0 and ax or bx, e == 0 and ay or by, e == 0 and c0 or c1
            local from = base + (e == 0 and math.pi / 2 or -math.pi / 2)
            for k = 0, 5 do
                local t1, t2 = from + math.pi * k / 6, from + math.pi * (k + 1) / 6
                push(v, cx, cy, WU, WV, c[1], c[2], c[3], c[4])
                push(v, cx + math.cos(t1) * w / 2, cy + math.sin(t1) * w / 2, WU, WV, c[1], c[2], c[3], c[4])
                push(v, cx + math.cos(t2) * w / 2, cy + math.sin(t2) * w / 2, WU, WV, c[1], c[2], c[3], c[4])
            end
        end
    end
end

local function circle(v, cx, cy, r, n, c)
    for k = 0, n - 1 do
        local t1, t2 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
        push(v, cx, cy, WU, WV, c[1], c[2], c[3], c[4])
        push(v, cx + math.cos(t1) * r, cy + math.sin(t1) * r, WU, WV, c[1], c[2], c[3], c[4])
        push(v, cx + math.cos(t2) * r, cy + math.sin(t2) * r, WU, WV, c[1], c[2], c[3], c[4])
    end
end
local function rect(v, x, y, w, h, c)
    push(v, x, y, WU, WV, c[1], c[2], c[3], c[4])
    push(v, x + w, y, WU, WV, c[1], c[2], c[3], c[4])
    push(v, x + w, y + h, WU, WV, c[1], c[2], c[3], c[4])
    push(v, x, y, WU, WV, c[1], c[2], c[3], c[4])
    push(v, x + w, y + h, WU, WV, c[1], c[2], c[3], c[4])
    push(v, x, y + h, WU, WV, c[1], c[2], c[3], c[4])
end

-- A tank shell's tracer: a wide hot streak where the shell is, and the way it came glowing on for a moment (the shell
-- itself is gone in a few frames). Solid shot burns brightest; a smoke shell shows little.
local SHELL_GLOW = .28 -- tank_battle.lua M.GLOW
local HEAT = {ap = 1, he = .75, smoke = .3}
-- A rifle grenade has none: the grenade itself, nose first, over its shadow, and the thin smoke it leaves.
local function rifle_grenade(v, r, now, U, k, scale)
    local p = math.min(1, (now - r.t0) / math.max(1e-3, r.t1 - r.t0))
    local ax, ay = r.x0 * U - 512, r.z0 * U - 512
    local dx, dy = (r.x1 - r.x0) * U, (r.z1 - r.z0) * U
    local len = math.sqrt(dx * dx + dy * dy)
    if len <= 0 then return end
    local ux, uy = dx / len, dy / len
    local hx, hy = ax + dx * p, ay + dy * p
    local w = math.max(2.2, .07 * scale) * k
    local fade = math.max(0, 1 - math.max(0, now - r.t1) / SHELL_GLOW)
    stroke(v, ax, ay, hx, hy, w * .8, {.85, .85, .8, .16 * fade}, {.85, .85, .8, .34 * fade})
    if p >= 1 then return end
    local l = w * 3.2
    local up = ((r.h0 or 0) + ((r.h1 or 0) - (r.h0 or 0)) * p) * .3 * U
    stroke(v, hx - ux * l + up, hy - uy * l + up, hx + up, hy + up, w, {0, 0, 0, .3}, {0, 0, 0, .3})
    stroke(v, hx - ux * l * 1.15, hy - uy * l * 1.15, hx + ux * w * .5, hy + uy * w * .5, w * 1.5,
        {.08, .08, .06, 1}, {.08, .08, .06, 1})
    local c = r.side == 0 and {.56, .55, .26, 1} or {.55, .58, .52, 1}
    stroke(v, hx - ux * l, hy - uy * l, hx, hy, w * .8, c, c)
    if r.side == 0 then stroke(v, hx - ux * w * .9, hy - uy * w * .9, hx - ux * w * .3, hy - uy * w * .3, w, {.9, .75, .2, 1}, {.9, .75, .2, 1}) end
end
local function shell(v, r, now, U, k, scale)
    if now < r.t0 then return end
    if r.ammo == "heat" then return rifle_grenade(v, r, now, U, k, scale) end
    local T = math.max(1e-3, r.t1 - r.t0)
    local p = math.min(1, (now - r.t0) / T)
    local ax, ay = r.x0 * U - 512, r.z0 * U - 512
    local hx, hy = ax + (r.x1 - r.x0) * U * p, ay + (r.z1 - r.z0) * U * p
    local heat = HEAT[r.ammo] or 1
    local w = math.max(3.2, .3 * scale) * k
    local c = r.side == 0 and {1, 120 / 255, 64 / 255} or {1, 168 / 255, 72 / 255}
    local function of(a) return {c[1], c[2], c[3], a} end
    local from = heat * math.max(0, 1 - (now - r.t0) / SHELL_GLOW)
    local to = heat * math.max(0, 1 - math.max(0, now - r.t1) / SHELL_GLOW)
    stroke(v, ax, ay, hx, hy, w * 3, of(.16 * from), of(.16 * to))
    stroke(v, ax, ay, hx, hy, w * 1.2, of(.5 * from), of(.5 * to))
    if p < 1 then
        local len = math.sqrt((hx - ax) ^ 2 + (hy - ay) ^ 2)
        local q = len > 0 and math.min(1, 12 * U / len) or 0
        local tx, ty = hx - (hx - ax) * q, hy - (hy - ay) * q
        stroke(v, tx, ty, hx, hy, w * 1.5, of(0), of(.9 * heat), true)
        stroke(v, tx, ty, hx, hy, w * .7, {1, .95, .8, 0}, {1, .95, .8, heat}, true)
        circle(v, hx, hy, w * 2.4, 14, of(.22 * heat))
    end
end

-- lab.js drawTracers (tracerFine, tracerZoom, trueFlight) at battle time now, and the puffs where they land.
local TRACER_TRUE_PPM = 11 / 2.6
-- alpha: how far this frame is from the last tick to this one.
-- rounds: the tanks' shells (tank_battle.lua M.rounds), or nil.
function M.frame(now, alpha, rounds)
    if not meshes then return end
    M.flush_decals()
    for k in pairs(GLIDE) do
        go.set(meshes[k], "u_glide", vmath.vector4(glide_on and gliding[k] and alpha or 1, 0, 0, 0))
    end
    if meshes.s and last.s and #last.s.list > 0 then
        -- Fractional simulation seconds only. No independent clock on pause or restart.
        go.set(meshes.s, "u_plume", vmath.vector4(alpha * 0.1, s.ppm * s.zoom, 0, 0))
    end
    -- The chimneys' smoke at the battle time drawn (fx/smoke.vp), as climate.js air: still with the scenery, and
    -- none zoomed out past 2 view units a metre (on a phone's detail 5).
    if meshes.z then
        local c = s.climate
        local on = smoke_on and c and s.ppm * s.zoom >= (c.detail == "mobile" and 5 or 2)
        go.set(meshes.z, "u_smoke", vmath.vector4(c and c.still and 0 or now, s.ppm, on and 1 or 0, 0))
    end
    -- The desert's dust at the battle time drawn (fx/dust.vp): the tick's cells, none zoomed out past air's 2 (5).
    if meshes.i then
        local c, d = s.climate, dust_cells
        local on = d and c and s.ppm * s.zoom >= (c.detail == "mobile" and 5 or 2)
        local t = DUST_LAG and math.max(0, now - DUST_TICK) or now
        go.set(meshes.i, "u_dust", vmath.vector4(t * .135 % 1, s.ppm, on and 1 or 0, 0))
        if d then go.set(meshes.i, "u_cells", vmath.vector4(d[1], d[2], d[3], d[4])) end
    end
    -- The crowns sway at the battle time drawn (fx/breeze.vp).
    local sway = vmath.vector4(now, s.ppm, 0, 0)
    go.set(meshes.b, "u_breeze", sway)
    go.set(meshes.v, "u_breeze", sway)
    go.set(meshes.n, "u_breeze", sway)
    -- The woodland's bends this tick (woodland.js pressure: cell x, z and weight), the rest empty.
    if bends_ok then
        bends_ok = pcall(function()
            for i = 1, BENDS do
                local b = bends[i]
                go.set(meshes.v, "u_press", b and vmath.vector4(b[1], b[2], b[3], 0) or vmath.vector4(0, 0, -1, 0), {index = i})
            end
        end)
        if not bends_ok then print("BRAID woodland bends: u_press could not be set; plants sway without bending") end
    end
    local U = s.ppm
    local zoom = s.zoom
    local scale = U * zoom -- screen px a metre
    local k = 1 / zoom -- local units a screen px
    local zf = math.min(1, scale / TRACER_TRUE_PPM)
    local tMin = math.max(6, 26 * zf)
    local tMax = math.max(tMin, 160 * zf)
    local add, earth = {}, {}
    local keep = {}
    for _, t in ipairs(flying) do
        if not t.t0 then t.t0 = now end
        local p = math.max(0, (now - t.t0) / t.T)
        if p >= 1 then
            if t.land == 1 or t.land == 2 then puffs[#puffs + 1] = {x = t.x1, z = t.z1, t0 = now, wall = t.land == 2, cannon = t.cannon} end
        else
            keep[#keep + 1] = t
            local ax, ay = t.x0 * U - 512, t.z0 * U - 512
            local cx, cy = t.x1 * U - 512, t.z1 * U - 512
            local f = t.u0 + (t.u1 - t.u0) * p
            local len = math.sqrt((cx - ax) ^ 2 + (cy - ay) ^ 2) * zoom
            if len < 1e-6 then len = 1 end
            local tail = math.min(f * len, math.max(tMin, math.min(tMax, len * .22)))
            local hx, hy = ax + (cx - ax) * f, ay + (cy - ay) * f
            local ux, uy = (cx - ax) * zoom / len, (cy - ay) * zoom / len
            local tx, ty = hx - ux * tail * k, hy - uy * tail * k
            local w = 1.4 * math.max(.6, zf)
            if t.arc then
                local q = f * 10
                local i = math.min(9, math.floor(q))
                w = w * (t.arc[i + 1] + (t.arc[i + 2] - t.arc[i + 1]) * (q - i))
            end
            if t.battery and t.u0 == 0 and now - t.t0 < .055 then
                circle(add, ax, ay, math.max(1.5, scale * (t.cannon and .34 or .19)) * k, 6, {1, .77, .38, .85})
            end
            if t.cannon then w = w * 1.75 end
            if tail >= 3 and not t.dim then
                local warm = t.side == 0 and {1, 214 / 255, 140 / 255} or {1, 180 / 255, 120 / 255}
                local glow = {warm[1], warm[2], warm[3], .13}
                stroke(add, tx, ty, hx, hy, w * 2.2 * k, glow, glow, true)
                stroke(add, tx, ty, hx, hy, w * k, {warm[1], warm[2], warm[3], 0}, {warm[1], warm[2], warm[3], .95}, true)
            end
        end
    end
    flying = keep
    -- (A tracer glows; a rifle grenade is a thing in the light of day.)
    for _, r in ipairs(rounds or {}) do shell(r.ammo == "heat" and earth or add, r, now, U, k, scale) end
    local keepP = {}
    for _, pf in ipairs(puffs) do
        local q = (now - pf.t0) / .4
        if q >= 0 and q < 1 then
            keepP[#keepP + 1] = pf
            local x, y = pf.x * U - 512, pf.z * U - 512
            local rr = math.max(2.5 * math.max(.4, zf), .35 * scale) * (.5 + q)
            local c = pf.wall and {170 / 255, 160 / 255, 145 / 255, .6 * (1 - q)} or {132 / 255, 110 / 255, 78 / 255, .6 * (1 - q)}
            if pf.cannon then
                rr = rr * 2
                if q < .2 then c = {1, .73, .3, .92} end
            end
            circle(earth, x, y, rr * k, segments(rr), c)
            local dc = {90 / 255, 72 / 255, 48 / 255, .5 * (1 - q)}
            for s2 = 0, 2 do
                local an = s2 * 2.1 + pf.x
                -- lab.js: screen y down; the map's local y is up.
                rect(earth, x + (math.cos(an) * rr * 1.3 - 1) * k, y - (math.sin(an) * rr * 1.3 + 1) * k, 2 * k, 2 * k, dc)
            end
        end
    end
    while #keepP > 120 do table.remove(keepP, 1) end
    puffs = keepP
    upload(meshes.t, add)
    upload(meshes.p, earth)
    -- lab.js drawManMarks, at his drawn place (its px offsets are the Lab's map screen: y down).
    local mm = {}
    local light, red = {241 / 255, 239 / 255, 230 / 255, 1}, {210 / 255, 58 / 255, 47 / 255, 1}
    for _, m in ipairs(marks) do
        local w = actors.where[m[1]]
        if w then
            local x, y = w.x * U - 512, w.z * U - 512
            if m[2] >= 0 or m[3] == 1 or m[4] == 1 then
                local mk = math.max(3, math.min(6, .9 * scale))
                local my = y + math.max(9, 1.6 * scale) * k
                if m[2] >= 0 then
                    -- the medic's progress: from the top, clockwise on the screen
                    annulus(mm, x, my, (mk + 2) * k, 2 * k, zoom, light[1], light[2], light[3], 1, math.pi / 2, -2 * math.pi * m[2])
                end
                if m[3] == 1 then
                    rect(mm, x - mk * k, my - mk / 3 * k, mk * 2 * k, mk * 2 / 3 * k, light)
                    rect(mm, x - mk / 3 * k, my - mk * k, mk * 2 / 3 * k, mk * 2 * k, light)
                elseif m[4] == 1 then
                    local xk, lw = mk * .8 * k, math.max(2, mk * 2 / 3) * k
                    stroke(mm, x - xk, my + xk, x + xk, my - xk, lw, red, red)
                    stroke(mm, x + xk, my + xk, x - xk, my - xk, lw, red, red)
                end
            end
            if m[5] >= 0 then
                rect(mm, x - 7 * k, y - 13 * k, 14 * k, 2 * k, {58 / 255, 32 / 255, 32 / 255, 1})
                rect(mm, x - 7 * k, y - 13 * k, 14 * m[5] * k, 2 * k, {230 / 255, 179 / 255, 106 / 255, 1})
            end
        end
    end
    upload(meshes.m, mm)
end

local function dashes(v, ax, ay, bx, by, w, c, on, off)
    local dx, dy = bx - ax, by - ay
    local L = math.sqrt(dx * dx + dy * dy)
    if L < 1e-6 then return end
    local ux, uy = dx / L, dy / L
    local at = 0
    while at < L do
        local to = math.min(L, at + on)
        stroke(v, ax + ux * at, ay + uy * at, ax + ux * to, ay + uy * to, w, c, c)
        at = to + off
    end
end

-- lab.js drawPlayer over his view: where his readied grenade would land and the way to it (?grenadeRing=0 off),
-- and with the aim guides on (default; T or ?guides=0 hides them) his gold ring, the line his rounds go down and a fainter one where
-- he is turning to. g: {x, z, bore: where his body faces, look: where he turns to, dist: metres of the throw or
-- nil, ring, guides, armed, long: steadying}; css: local units a css px.
local function rgb(r, g, b, a) return {r / 255, g / 255, b / 255, a} end
local GOLD = {ring = rgb(240, 200, 110, .9), bore = rgb(240, 200, 110, .5), steady = rgb(240, 200, 110, .8),
    turn = rgb(240, 200, 110, .35), way = rgb(255, 170, 90, .55), land = rgb(255, 170, 90, .9)}
local function player_guides(v, g, css)
    local U = s.ppm
    local function at(a, d) return (g.x + math.sin(a) * d) * U - 512, (g.z + math.cos(a) * d) * U - 512 end
    local px, py = at(0, 0)
    local mx, my = at(g.bore, 1.2)
    if g.guides then
        annulus(v, px, py, 2.2 * U, 1.5 * css, 1 / css, GOLD.ring[1], GOLD.ring[2], GOLD.ring[3], GOLD.ring[4])
        if g.armed then
            local bx, by = at(g.bore, g.long and 120 or 30)
            local c = g.long and GOLD.steady or GOLD.bore
            stroke(v, mx, my, bx, by, css, c, c)
        end
        local turn = g.look - g.bore
        if math.abs(math.atan2(math.sin(turn), math.cos(turn))) > .03 then
            local ax, ay = at(g.look, 1.2)
            local bx, by = at(g.look, 12)
            dashes(v, ax, ay, bx, by, css, GOLD.turn, 2 * css, 3 * css)
        end
    end
    if g.dist and g.ring then
        local lx, ly = at(g.look, g.dist)
        dashes(v, mx, my, lx, ly, css, GOLD.way, 2 * css, 4 * css)
        annulus(v, lx, ly, 2 * U, 1.5 * css, 1 / css, GOLD.land[1], GOLD.land[2], GOLD.land[3], GOLD.land[4])
    end
end

-- lab.js drawSquadIcons and spreadIcons (map view, zoomed out): each squad's symbol (fx.js squadSymbol) at its
-- men's centre, nudged clear of the others, fading in from 3 css px a metre to full at 2.
local ICON_PX, ICON_FADE, ICON_FULL = 30, 3, 2
local function spread(pts)
    local W, H = ICON_PX + 4, ICON_PX * 44 / 54 + 4
    for _ = 1, 12 do
        local moved = false
        for i = 1, #pts do
            for j = i + 1, #pts do
                local a, b = pts[i], pts[j]
                local dx, dy = b.x - a.x, b.y - a.y
                local ox, oy = W - math.abs(dx), H - math.abs(dy)
                if ox > 0 and oy > 0 then
                    moved = true
                    -- Keep confirmed sites at their reported map depth even in a crowd.
                    if ox < oy or (a.site and b.site) then
                        local p = (dx >= 0 and 1 or -1) * (ox * .5 + .25)
                        a.x, b.x = a.x - p, b.x + p
                    else
                        local p = (dy >= 0 and 1 or -1) * (oy * .5 + .25)
                        if a.site then b.y = b.y + 2 * p
                        elseif b.site then a.y = a.y - 2 * p
                        else a.y, b.y = a.y - p, b.y + p end
                    end
                end
            end
        end
        if not moved then return end
    end
end
M.spread = spread
local function squad_icons(v, squads, symbols, css)
    local U = s.ppm
    local a = math.max(0, math.min(1, (ICON_FADE - U / css) / (ICON_FADE - ICON_FULL)))
    if a <= 0 then return end
    local pts = {}
    -- In css px, y down as the Lab's screen (which way two level with each other part).
    for i, q in ipairs(squads) do
        pts[i] = {x = q.x * U / css, y = -q.z * U / css, key = q.key,
            site = q.key == "aa-site|0" or q.key == "aa-site|1"}
    end
    spread(pts)
    for _, p in ipairs(pts) do
        local ox, oy = p.x * css - 512, -p.y * css - 512
        for _, rec in ipairs(symbols[p.key] or {}) do
            if rec[1] == 0 then
                for i = 2, #rec, 8 do
                    push(v, ox + rec[i] * css, oy + rec[i + 1] * css, rec[i + 2], rec[i + 3], rec[i + 4], rec[i + 5], rec[i + 6], rec[i + 7] * a)
                end
            end
        end
    end
end

-- Each frame, over the sky: the player's guides or the squads' symbols, and the lighthouse's beam turned to
-- battle time `now` (climate.js harborLights). css: css px to the view's local units.
function M.over(now, guides, squads, symbols, css)
    if not meshes then return end
    local v = {}
    if guides then player_guides(v, guides, css)
    elseif squads then squad_icons(v, squads, symbols, css) end
    upload(meshes.q, v)
    local l = {}
    if beam and s.ppm * s.zoom >= 1 then
        -- climate.js turns it clockwise (its y down); here y is up.
        local U, t = s.ppm, -(beam[4] * now + beam[5])
        local co, si = math.cos(t), math.sin(t)
        local bx, bz = beam[2], beam[3]
        for _, rec in ipairs(beam[1]) do
            for i = 2, #rec, 8 do
                local x, z = rec[i] - bx, rec[i + 1] - bz
                push(l, (bx + x * co - z * si) * U - 512, (bz + x * si + z * co) * U - 512,
                    rec[i + 2], rec[i + 3], rec[i + 4], rec[i + 5], rec[i + 6], rec[i + 7])
            end
        end
    end
    upload(meshes.l, l)
end

-- climate.js random: its seeded scatter, the same numbers as the Lab's.
local function random(i)
    local n = math.sin(i * 78.233 + 4.35) * 43758.5453
    return n - math.floor(n)
end

local function css(c)
    local h = c:gsub("#", "")
    local function n(k) return tonumber(h:sub(k, k + 1), 16) / 255 end
    return {n(1), n(3), n(5), #h >= 8 and n(7) or 1}
end

-- A convex polygon cut by the line where f(p) = 0, keeping f >= 0.
local function clip(poly, f)
    local out = {}
    for i = 1, #poly do
        local a, b = poly[i], poly[i % #poly + 1]
        local fa, fb = f(a), f(b)
        if fa >= 0 then out[#out + 1] = a end
        if (fa >= 0) ~= (fb >= 0) then
            local k = fa / (fa - fb)
            out[#out + 1] = {a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k}
        end
    end
    return out
end

-- A rect (screen px) in a linear gradient from (x0, y0) to (x1, y1) (stops: {offset, colour}), exactly: cut into
-- bands at the stops, where the colour is linear in the plane as the triangles' own. r: window px a css px.
local function linear_rect(v, w, h, x0, y0, x1, y1, stops, alpha, r)
    local dx, dy = x1 - x0, y1 - y0
    local L = dx * dx + dy * dy
    local function t(p) return ((p[1] - x0) * dx + (p[2] - y0) * dy) / L end
    local function at(p)
        local q = t(p)
        if q <= stops[1][1] then return stops[1][2] end
        for i = 2, #stops do
            local a, b = stops[i - 1], stops[i]
            if q <= b[1] then
                local k = (q - a[1]) / math.max(1e-9, b[1] - a[1])
                local c = {}
                for j = 1, 4 do c[j] = a[2][j] + (b[2][j] - a[2][j]) * k end
                return c
            end
        end
        return stops[#stops][2]
    end
    local cuts = {-math.huge}
    for _, st in ipairs(stops) do cuts[#cuts + 1] = st[1] end
    cuts[#cuts + 1] = math.huge
    for i = 1, #cuts - 1 do
        local band = {{0, 0}, {w, 0}, {w, h}, {0, h}}
        if cuts[i] > -math.huge then band = clip(band, function(p) return t(p) - cuts[i] end) end
        if cuts[i + 1] < math.huge and #band > 0 then band = clip(band, function(p) return cuts[i + 1] - t(p) end) end
        for k = 2, #band - 1 do
            for _, p in ipairs({band[1], band[k], band[k + 1]}) do
                local c = at(p)
                push(v, p[1] * r, p[2] * r, WU, WV, c[1], c[2], c[3], c[4] * alpha)
            end
        end
    end
end

-- A quad (screen px, corners clockwise) in one colour, or with the atlas's picture (u0, v0 top left, u1, v1).
local function quad(v, x, y, w, h, c, uv)
    local u0, v0, u1, v1 = WU, WV, WU, WV
    if uv then u0, v0, u1, v1 = uv[1], uv[2], uv[3], uv[4] end
    push(v, x, y, u0, v0, c[1], c[2], c[3], c[4])
    push(v, x + w, y, u1, v0, c[1], c[2], c[3], c[4])
    push(v, x + w, y + h, u1, v1, c[1], c[2], c[3], c[4])
    push(v, x, y, u0, v0, c[1], c[2], c[3], c[4])
    push(v, x + w, y + h, u1, v1, c[1], c[2], c[3], c[4])
    push(v, x, y + h, u0, v1, c[1], c[2], c[3], c[4])
end

-- climate.js atmosphere's colours (its Canvas 2D path, the Lab's default).
local TINT = {rain = "#243d5452", storm = "#0d213888", overcast = "#58647844", mist = "#d6d8c720", snow = "#becbda40"}
local GRADES = {
    dawn = {"#ffd09569", "#db897428", "#35456d53"},
    sunset = {"#ffb54dae", "#d970403e", "#441e4b7d"},
    dusk = {"#e8978966", "#4f497f65", "#11284299"},
    night = {"#5178a685", "#132e54ae", "#05112ec4"}
}
-- fx.js FX_ATLAS.haze: climate.js's hazes, 320 x 160 at x 1024; the mist's at the top, the others' under it.
local function haze_uv(mist)
    -- Half a texel in from its edges, so the filter never reaches its neighbours (a seam where two meet).
    local y = mist and 0 or 160
    return {1024.5 / ATLAS_W, 1 - (y + .5) / ATLAS_H, 1343.5 / ATLAS_W, 1 - (y + 159.5) / ATLAS_H}
end

local function ratio()
    return window.get_display_scale and window.get_display_scale() or 1
end

-- Each frame, the sky's moving parts at battle time `now` (lab.js sceneryTime).
function M.sky(now)
    if not meshes then return end
    local c = s.climate
    local t = c and (c.still and 0 or now) or 0
    -- lab.js drawDaylight: its light map, 416 m a repeat, drifting 1.65 m/s east and 0.62 m/s north; under a
    -- clear sky by day only.
    local d = {}
    if c and c.light ~= "night" and c.weather == "clear" and s.size then
        local U, size = s.ppm, s.size
        local ou, ov = (now * 1.65) % 416 / 416, (now * .62) % 416 / 416
        local function corner(x, z)
            -- The map's top-left is the pattern's origin; the picture's rows run down the map (loaded bottom-up).
            return x * U - 512, z * U - 512, x / 416 - ou, 1 - ((size - z) / 416 + ov)
        end
        local ax, ay, au, av = corner(0, 0)
        local bx, by, bu, bv = corner(size, 0)
        local cx, cy, cu, cv = corner(size, size)
        local ex, ey, eu, ev = corner(0, size)
        push(d, ax, ay, au, av, 1, 1, 1, 1)
        push(d, bx, by, bu, bv, 1, 1, 1, 1)
        push(d, cx, cy, cu, cv, 1, 1, 1, 1)
        push(d, ax, ay, au, av, 1, 1, 1, 1)
        push(d, cx, cy, cu, cv, 1, 1, 1, 1)
        push(d, ex, ey, eu, ev, 1, 1, 1, 1)
    end
    upload(meshes.d, d)
    -- climate.js atmosphere, in css px (window px over the display's scale), y down.
    local k = {}
    if c and not (c.light == "noon" and c.weather == "clear") then
        local W, H = window.get_size()
        local r = ratio()
        local w, h = W / r, H / r
        local weather, light = c.weather, c.light
        local wet = weather == "rain" or weather == "storm"
        if weather ~= "clear" and TINT[weather] then quad(k, 0, 0, W, H, css(TINT[weather])) end
        -- One soft pulse, tied to scene time so a paused storm stays still.
        if weather == "storm" and not c.still then
            local phase = now % 17 - 3
            if phase >= 0 and phase < 1.1 then
                local a = .39 * math.min(1, phase / .09) * (1 - phase / 1.1) ^ 2
                local c0, c1 = css("#ebf5ff"), css("#779fec")
                local fx_, R, n = .27 * w, w + h, 16
                local function col(x, y)
                    local q = math.min(1, math.sqrt((x - fx_) ^ 2 + y * y) / R)
                    return {c0[1] + (c1[1] - c0[1]) * q, c0[2] + (c1[2] - c0[2]) * q, c0[3] + (c1[3] - c0[3]) * q, a}
                end
                for i = 0, n - 1 do
                    for j = 0, n - 1 do
                        local x0, y0, x1, y1 = w * i / n, h * j / n, w * (i + 1) / n, h * (j + 1) / n
                        for _, p in ipairs({{x0, y0}, {x1, y0}, {x1, y1}, {x0, y0}, {x1, y1}, {x0, y1}}) do
                            local cc = col(p[1], p[2])
                            push(k, p[1] * r, p[2] * r, WU, WV, cc[1], cc[2], cc[3], cc[4])
                        end
                    end
                end
            end
        end
        local grade = GRADES[light]
        if grade then
            linear_rect(k, w, h, 0, 0, w * .82, h, {{0, css(grade[1])}, {.5, css(grade[2])}, {1, css(grade[3])}}, 1, r)
        end
        if weather == "mist" or weather == "storm" or weather == "snow" or light == "dawn" then
            local offset = math.floor((t * .018) % 1 * w)
            local uv = haze_uv(weather == "mist")
            quad(k, (offset - w) * r, 0, W, H, {1, 1, 1, 1}, uv)
            quad(k, offset * r, 0, W, H, {1, 1, 1, 1}, uv)
        end
        if wet or weather == "snow" then
            local gust = weather == "storm"
            local count = math.min(c.detail == "mobile" and 245 or 950, math.floor(w * h / (gust and 950 or 1800)))
            local base = css(wet and "#dfedff50" or "#ffffffca")
            for p = 0, 2 do
                local drift = (gust and 390 or wet and 150 or 21) * (1 + p * .3)
                local lw = (wet and .7 + p * .21 or 1 + p * .75) * r
                -- Under a window px wide the canvas covers part of each px: a px wide, as faint.
                local col = {base[1], base[2], base[3], base[4] * math.min(1, lw)}
                lw = math.max(1, lw)
                local sx, sy = wet and (gust and 9 or 4) or 1, wet and 11 + p * 4 or 1.5
                for i = p, count - 1, 3 do
                    local x = (random(i) * w + t * drift + (wet and 0 or 14 * (1 + math.sin(t + i)))) % (w + 28) - 14
                    local y = (random(i + 1117) * h + t * (wet and 580 or 31) * (1 + p * .42)) % (h + 28) - 14
                    stroke(k, x * r, y * r, (x + sx) * r, (y + sy) * r, lw, col, col)
                end
            end
        end
    end
    upload(meshes.k, k)
end

-- climate.js finish's film for the render's last pass: its kind (0 off, 1 period, 2 grain), the grain's shift
-- (css px; a new one 16 times a second) and the window px a css px.
function M.film(now)
    local c = s.climate
    local kind = c and (c.film == "period" and 1 or c.film == "grain" and 2 or 0) or 0
    local phase = c and not c.still and math.floor(now * 16) or 0
    return vmath.vector4(kind, math.floor(random(phase) * 192), math.floor(random(phase + 61) * 192), ratio())
end

return M
