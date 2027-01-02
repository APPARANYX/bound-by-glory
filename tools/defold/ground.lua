-- The ground, painted in the game by the Lab's own painter (terrain-art.js through battle.js paint), as
-- the Lab's terrain-art.js tiles() draws it: a whole-map overview (at most 2 px a metre, 2048 px), and
-- over it, when the view is sharper than that, 512 px tiles at the power of two px a metre nearest the
-- screen's, kept in an LRU cache (112 tiles, 64 on a phone; both layers count). Two layers each: 'ground'
-- then 'over' (walls, hedges, trees), both under the men, as the Lab draws them. Natively the painter is
-- braid_ext's second worker (tiles arrive while the battle runs); in the browser, a Web Worker's canvas
-- (page-paint.js), or the page's own (?paintWorker=0).
-- Impacts are passed on to the painter's copy of the battle, and the tiles round them painted again.
-- M.give(names): set by the game; gives the painter the Normandy sheets it asks for (natively).
local perf = require "perf"
local M = {rev = 0}

local TILE = 512
local INFLIGHT = 2 -- tiles asked for and not back yet
local BLEED = 48 -- m round an impact whose tiles go (lab.js DAMAGE_BLEED 18 m past the hit thing's own size)
-- Depths in the tile pass, bottom up: each layer's overview under its tiles, as lab.js tiles() draws them;
-- between them the effects (fx.lua, project.cjs FX_MESHES) and the men (actors.lua: shadows .07, the dead
-- .08, the living .1 to .13, flashes .15); then the tops, the roofs (ROOF_Z) and what flies over them.
local Z
local LEGACY_Z = {oground = 0.01, ground = 0.03, oover = 0.045, over = 0.05, otops = 0.2, tops = 0.25}
-- Drawn over the men and the fog shade (the render's "roof" pass, as lab.js drawBuildingTops comes after
-- both): the 'tops' layer and the roofs.
local TOP = {tops = true, otops = true}
local LAYERS = {"ground", "over", "tops"}
local detail_layers, surface, mesh_over
local ROOF_Z, ROOF_INFLIGHT, ROOF_PX = 0.3, 2, 1024

local root, factory_url, top_url, mobile
local houses, roofs, roof_state, inside, roof_asked -- the roofs (setup.houses; frame.roofs and .inside)
local last_time
local size, ppm -- the map's metres and the view's units a metre (live.script s.ppm)
local tiles, asked, stamp
local scenery
local patches = {} -- cropped images borrowing an overview or cached texture
local normal, edge_plan -- last unzoomed player view and its expanded perimeter
local overview -- {scale, ground = tile, over = tile, dirty}
-- The browser's PNGs on their way as blob: URLs (battle.js q.blob): id -> {q, rev, gen}; gen: the battle's.
local blob_wait, battle_gen, fetch_blobs = {}, 0
local counter = 0
local asks = 0 -- tiles asked for so far: each request's number (q.n), kept in asked
-- Textures and atlases of deleted sprites, released some frames later: released at once, while the
-- sprite's deletion still waits for the frame's end, its texture could go to the GPU's next new one.
local doomed = {}
local make_roof, roofs_update, meets

-- The overview's side in px: a power of two (?potTextures=0: the old size * 2 px, at most 2048), as a
-- WebGL texture of another size may not draw where the sprite says (the browser's ground came apart where
-- the overview showed under the tiles).
local POT = true
local function overview_px()
    if not POT then return nil end
    return math.min(2048, 2 ^ math.floor(math.log(math.min(2, 2048 / size) * size) / math.log(2) + .5))
end
local function px_per_metre_overview()
    local px = overview_px()
    return px and px / size or math.min(2, 2048 / size)
end

-- Diagnostics for the browser's broken ground (Ivan 2026-12-22), each off by default in effect:
-- ?tileRelease=0 never frees a dropped sprite's texture (a GPU texture reused too early would show as
-- another tile's picture); ?tileKeep=N keeps N tiles; ?overviewUnder=0 hides the overview while tiles
-- show; ?tileTint=1 tints each tile by its level (L 1 red .. 64 violet) and the overview grey; ?tileLog=1
-- logs each tile made and dropped (and why), and every 120 updates the level, view, wanted tiles still missing
-- and any wanted tile hidden or out of place (?tileLog=all: every wanted tile).
local DIAG = {}
local TINTS = {[1] = {1, .5, .5}, [2] = {1, .75, .4}, [4] = {1, 1, .4}, [8] = {.5, 1, .5}, [16] = {.5, 1, 1},
    [32] = {.55, .65, 1}, [64] = {.9, .5, 1}}

-- Tiles never blur (Ivan 2026-12-24, "tiles randomly blur"): a tile was dropped the moment an impact
-- near it (48 m round every hit), a sheet loading or a zoom step made it old, and the whole-map overview
-- (2 px a metre) showed in its place until the painter's new one came. Now (?tileStale=0: dropped as
-- before) an old tile stays up until its new picture replaces it, and (?tileFallback=0: none) while a
-- tile of the view's level is not there yet, the cached tiles of other levels over that ground show under
-- where it will be.
local STALE, FALLBACK = true, true

-- The map and the men froze (Ivan 2026-12-25, Bocage seed 7 at 2:47, an iPhone): each impact forgot the tiles
-- already asked for and asked for them again, so the painter, which paints every request in turn, fell
-- further behind with every hit while each of its old pictures still came back to be decoded and thrown
-- away; and every impact repainted the whole-map overview (three 2048 px layers, each a long PNG decode on
-- the page's thread) though tiles covered the screen. Now (?tileQueue=0: as before) at most INFLIGHT tiles
-- are with the painter, counted until each comes back; a tile asked for before an impact is shown when it
-- comes and asked for again then; a picture no longer wanted is not fetched or decoded. ?overviewLazy=0: the
-- overview is repainted after impacts only while it is what the screen shows (zoomed out to it).
-- ?tilePace=0: the browser's pictures are decoded as they come, not one an update.
local QUEUE, LAZY, PACE = true, true, true
local sent, redo, ready -- requests with the painter (n -> {k, at}); keys to ask again; browser pictures to decode
local SENT_S = 10 -- s after which a request never answered stops counting

local function drop(t, why)
    if DIAG.log and t.layer then print(("BRAID tile - %s:%s:%s:%s %s"):format(t.layer, t.L, t.tx, t.tz, why or "")) end
    if t.id then
        if t.shown then msg.post(msg.url(nil, t.id, "sprite"), "disable") end
        go.delete(t.id)
    end
    if DIAG.keep_textures then return end
    if t.atlas or t.tex then doomed[#doomed + 1] = {t.atlas, t.tex, 3} end
end

-- A rebound crop sampler can still be in use by a pending draw.
function M.retire_texture(texture)
    if texture then drop({tex = texture}) end
end

local function release_doomed()
    local i = 1
    while doomed[i] do
        local d = doomed[i]
        d[3] = d[3] - 1
        if d[3] > 0 then i = i + 1
        else
            if d[1] then resource.release(d[1]) end
            if d[2] then resource.release(d[2]) end
            table.remove(doomed, i)
        end
    end
end

function M.init(view_root, tile_factory, top_factory, is_mobile)
    root, factory_url, top_url, mobile = view_root, tile_factory, top_factory, is_mobile
    local st = require("state")
    mesh_over = st.option("worldMesh") ~= "0" and st.option("breakableMesh") ~= "0"
    -- Keep the accepted order unless explicitly comparing M3. Do not change
    -- the painter's inputs, texture allocation, battle options or saved data.
    M.depth = st.option("sceneDepth") == "1" and require("scene_depth") or nil
    Z = M.depth and M.depth.tiles or LEGACY_Z
    if st.option("sceneDepthLog") == "1" then
        print("BRAID sceneDepth=" .. (M.depth and "1" or "0"))
    end
    POT = st.flag("potTextures", true)
    M.blob = html5 ~= nil and st.flag("webBlob", true)
    DIAG.keep_textures = not st.flag("tileRelease", true)
    DIAG.keep = tonumber(st.option("tileKeep") or "")
    DIAG.hide_overview = not st.flag("overviewUnder", true)
    DIAG.tint = st.option("tileTint") == "1"
    -- ?trimTiles=1 stores sparse worker overlays at their painted bounds. Preserve full diagnostic tints.
    DIAG.trim = st.flag("trimTiles", false) and not DIAG.tint
    DIAG.log = (st.option("tileLog") == "1" and true) or (st.option("tileLog") == "all" and "all") or false
    STALE = st.flag("tileStale", true)
    FALLBACK = st.flag("tileFallback", true)
    QUEUE = st.flag("tileQueue", true)
    LAZY = st.flag("overviewLazy", true)
    PACE = st.flag("tilePace", true)
end


local function tint(t, rgb)
    if DIAG.tint and rgb then go.set(msg.url(nil, t.id, "sprite"), "tint", vmath.vector4(rgb[1], rgb[2], rgb[3], 1)) end
end

-- A new battle: the map's size (m), the view's units a metre; everything painted before goes.
function M.reset(map_size, units_per_metre, mesh)
    if scenery then scenery.reset(drop) end
    for _, p in pairs(patches) do drop(p) end
    patches = {}
    surface = mesh
    detail_layers = surface and {"over", "tops"} or LAYERS
    if tiles then for _, t in pairs(tiles) do drop(t) end end
    if overview then
        for _, layer in ipairs(LAYERS) do if overview[layer] and not overview[layer].mesh then drop(overview[layer]) end end
    end
    if roofs then for _, r in pairs(roofs) do drop(r) end end
    houses, roofs, roof_state, inside, roof_asked = {}, {}, {}, {}, {}
    size, ppm = map_size, units_per_metre
    tiles, asked, stamp = {}, {}, 0
    normal, edge_plan = nil, nil
    sent, redo, ready = {}, {}, {}
    M.browser_done, M.rev = nil, 0
    blob_wait, battle_gen = {}, battle_gen + 1
    overview = {scale = px_per_metre_overview(), px = overview_px(), dirty = true, pending = {}}
    M.ready = false
    M.cut = nil -- the ground painted with a hole for the moving water (water.lua reset, keep_water)
    M.painted = 0 -- tiles painted this battle (checks)
end

local function ask(q)
    -- Identical keys and material revisions can recur immediately after a map switch.
    q.battle = battle_gen
    local raw = json.encode(q)
    if braid_sim then braid_sim.paint(raw)
    else
        -- The browser's painter, on its own battle (live.script): in its worker, {blob = id} at once and the
        -- picture later (fetch_blobs); on the page it paints here and now (battle.js paint).
        -- The PNG as a blob: URL when it can (fetch_blobs below); ?webBlob=0 or a failed fetch: a data URL.
        if M.blob then q.blob = true; raw = json.encode(q) end
        local t0 = perf.now()
        local out = html5.run("window.__paint.paint(" .. json.encode(raw) .. ")")
        perf.add("paint", t0)
        M.browser_done = M.browser_done or {}
        table.insert(M.browser_done, {q = q, out = out})
    end
end

-- One sprite with its own texture: pixels (a buffer, rows from the bottom, premultiplied) w x h, placed
-- over the square of the world from (x0, z0) span metres a side, at depth z.
local function texture_info(w,h)
    return {type = graphics.TEXTURE_TYPE_2D, width = w, height = h, format = graphics.TEXTURE_FORMAT_RGBA}
end

local function make_sprite(pixels, w, h, x0, z0, span_x, span_z, z, top, source, editor)
    counter = counter + 1
    local path = "/braid_ground/" .. counter
    local tex, u, v, right, bottom
    if source then
        -- Atlas coordinates start at the top, world z starts at the bottom.
        -- Share pixels without transferring ownership of the source texture.
        u = (x0-source.x0)*source.w/source.sx
        v = (source.z0+source.sz-z0-span_z)*source.h/source.sz
        right, bottom = u+span_x*source.w/source.sx, v+span_z*source.h/source.sz
    else
        -- The editor's transparent PNG guard column is outside the atlas crop.
        local width = editor and w + 1 or w
        tex = resource.create_texture(path .. ".texturec", texture_info(width,h), pixels)
        u, v, right, bottom = 0, 0, w, h
    end
    local atlas = resource.create_atlas(path .. ".texturesetc", {
        texture = tex or source.tex,
        geometries = {{vertices = {0, h, 0, 0, w, 0, w, h}, uvs = {u, v, u, bottom, right, bottom, right, v},
            indices = {0, 1, 2, 0, 2, 3}, width = w, height = h, pivot_x = .5, pivot_y = .5}},
        animations = {{id = "f", width = w, height = h, frame_start = 1, frame_end = 2, fps = 0,
            playback = go.PLAYBACK_NONE}}
    })
    -- factory.create takes the factory's own object's world rotation (and scale) when none is given: that is
    -- the view's root, turned with his heading, so a tile made mid-turn kept that turn on top of the root's.
    -- Tiles made at different headings then sat at different angles (the browser's split roads and ground,
    -- seen as soon as new tiles came, as after a zoom change). Given and set unturned here.
    local id = factory.create(top and top_url or factory_url, vmath.vector3(0, 0, z), vmath.quat(), nil,
        vmath.vector3(1, 1, 1))
    if not editor then go.set_parent(id, root, false) end
    go.set_rotation(vmath.quat(), id)
    local url = msg.url(nil, id, "sprite")
    go.set(url, "image", atlas)
    sprite.play_flipbook(url, "f")
    local units, offset = editor and 1024 or ppm, editor and 0 or 512
    go.set_position(vmath.vector3((x0 + span_x / 2) * units - offset, (z0 + span_z / 2) * units - offset, z), id)
    go.set_scale(vmath.vector3(span_x * units / w, span_z * units / h, 1), id)
    return {id = id, tex = tex, atlas = atlas, shown = true, source = source,
        x0 = x0, z0 = z0, sx = span_x, sz = span_z, w = w, h = h}
end

-- The editor uses the live tile factory without changing the paused world's
-- camera, tile generation or LRU. A replaced iframe cannot publish a late reply.
local editor_tile, editor_job, retiring
function M.explorer(q, pumped)
    if q and q.action == "explorerClose" then
        editor_job = nil
        if editor_tile then
            drop(editor_tile)
            editor_tile, retiring = nil, 3
            msg.post("@render:", "braid_explorer", {active = false})
        end
    elseif q and q.action == "explorerTile" then
        editor_job = q
        http.request(q.url, "GET", function(_, _, res)
            html5.run("URL.revokeObjectURL(" .. json.encode(q.url) .. ")")
            if editor_job ~= q then return end
            if res.status == 200 or res.status == 0 then q.bytes = res.response end
            q.ready = true
        end, nil, nil, {timeout = 10})
    elseif editor_job and editor_job.ready then
        local job = editor_job
        editor_job = nil
        local ack = "window.braidMenu.explorerReady(" .. job.id .. ","
        local function upload()
            local img = job.bytes and image.load_buffer(job.bytes, {premultiply_alpha=true, flip_vertically=true})
            -- Never feed a three-channel decode to the RGBA tile factory.
            if not img or img.type ~= image.TYPE_RGBA or not img.buffer
                or img.width ~= job.width + 1 or img.height ~= job.height
                or img.width < 2 or img.width > 2048 or img.height < 1 or img.height > 2048 then return end
            return make_sprite(img.buffer, job.width, job.height, job.x, job.y, job.w, job.h, 10, false, nil, true)
        end
        local ok, tile = pcall(upload)
        if not ok or not tile then
            html5.run(ack .. "false)")
        elseif html5.run("window.braidMenu.explorerCurrent(" .. job.id .. ")") == "ok" then
            if editor_tile then drop(editor_tile) end
            editor_tile, retiring = tile, 3
            msg.post("@render:", "braid_explorer", {active = true, ticket = job.id})
        else
            drop(tile)
            retiring = 3
        end
    elseif retiring then
        -- Hull preparation can run M.update during this same menu frame.
        if not pumped then release_doomed() end
        retiring = retiring > 1 and retiring - 1 or nil
    end
end

-- A house's roof (setup.houses: x, z, turn, half sizes), turned and placed over it.
make_roof = function(pixels, w, h, hs, index)
    local z = M.depth and M.depth.sprite_z("roof", index) or ROOF_Z
    local r = make_sprite(pixels, w, h, 0, 0, 1, 1, z, true)
    go.set_position(vmath.vector3(hs[1] * ppm - 512, hs[2] * ppm - 512, z), r.id)
    go.set_rotation(vmath.quat_rotation_z(hs[3]), r.id)
    go.set_scale(vmath.vector3(2 * hs[4] * ppm / w, 2 * hs[5] * ppm / h, 1), r.id)
    return r
end

local function key(layer, L, tx, tz) return layer .. ":" .. L .. ":" .. tx .. ":" .. tz end

-- A finished tile or overview from the painter (header: braid_ext's JSON; pixels: buffer or nil).
local function arrived(header, pixels)
    local h = type(header) == "table" and header or json.decode(header)
    local q = h.q
    if not q or q.battle ~= battle_gen then return end
    if q.overview then overview.pending[q.layer] = nil end
    local roof = q.roof and q.roof + 1 -- a house's roof (1-based here)
    if q.n and sent then sent[q.n] = nil end -- back from the painter, whatever it holds
    -- Forget the request (asked again on a later update), if it is still the one wanted.
    local function forget()
        if roof then
            if roof_asked[roof] == q.L then roof_asked[roof] = nil end
        elseif q.L then
            local k = key(q.layer, q.L, q.tx, q.tz)
            if asked[k] == q.n then asked[k], redo[k] = nil, nil end
        elseif q.overview then overview.dirty = true end
    end
    if q.scenery then
        if type(h.wait) == "table" and h.wait.need and M.give then M.give(h.wait.need) end
        counter = counter + 1
        scenery.arrived(pixels, "/braid_ground/props" .. counter, texture_info, factory_url, root, ppm, M.depth)
        return
    end
    -- A sprite sheet for the effects' scenery (fx.lua): to its owner, or asked again later.
    if q.art then
        if h.error then print("BRAID art failed: " .. tostring(h.error)) end
        if type(h.wait) == "table" and h.wait.need and M.give then M.give(h.wait.need) end
        if M.art then M.art(q.art, not h.error and not h.wait and pixels or nil, h.size) end
        return
    end
    -- Where the wheat and tall grass grow (crops.lua): the same.
    if q.crops then
        if h.error then print("BRAID crops failed: " .. tostring(h.error)) end
        if type(h.wait) == "table" and h.wait.need and M.give then M.give(h.wait.need) end
        if M.crops then M.crops(q.crops, not h.error and not h.wait and pixels or nil, h.error, h.cropRuns) end
        return
    end
    -- A water material (water.lua): the same.
    if q.water then
        if h.error then print("BRAID water failed: " .. tostring(h.error)) end
        if type(h.wait) == "table" and h.wait.need and M.give then M.give(h.wait.need) end
        if M.water then M.water(q.water, not h.error and not h.wait and pixels or nil, h.error) end
        return
    end
    if h.error then
        print("BRAID paint failed: " .. tostring(h.error))
        forget()
        return
    end
    if not (q.L or q.overview) then return end -- impacts only
    if q.layer == "ground" and q.L and q.cut ~= M.cut then return forget() end -- asked before keep_water
    local rev = h.size and h.size.rev or 0
    if h.wait or not pixels or rev < M.rev then
        -- Its pictures were still loading (the game gives the painter those it asks for), or the art has
        -- moved on since: ask again on the next update.
        if type(h.wait) == "table" and h.wait.need and M.give then M.give(h.wait.need) end
        forget()
        return
    end
    if rev > M.rev then
        -- climate.js's materials moved on (a sheet loaded): as the Lab, everything painted before goes.
        M.rev = rev
        for k, t in pairs(tiles) do
            if t.rev < rev then
                if STALE then t.stale = true else drop(t, "rev"); tiles[k] = nil end
            end
        end
        for _, r in pairs(roofs) do r.ver = -1 end -- painted again as it shows
        overview.dirty, overview.after_impact = true, false -- new art: at once, covered or not (LAZY)
    end
    local w, hh = h.size.w, h.size.h
    if roof then
        if roof_asked[roof] ~= q.L then return end -- not wanted any more (a newer level, a new battle)
        roof_asked[roof] = nil
        local old, st = roofs[roof], roof_state[roof]
        if old then drop(old) end
        roofs[roof] = nil
        if st and st[1] == 0 then return end
        local r = make_roof(pixels, w, hh, houses[roof], roof)
        r.L, r.ver, r.alpha = q.L, q.ver, old and old.alpha
        roofs[roof] = r
        return
    end
    if q.overview then
        -- The mesh holds no breakable objects. Damage can advance while its texture is loading.
        if surface and q.layer == "ground" then
            if q.cut ~= M.cut then return forget() end
            surface.upload(pixels, w, hh)
            overview.ground = {mesh = true, rev = rev, cut = q.cut}
            M.ready = overview.over ~= nil
            return
        end
        if q.gen ~= overview.gen then return forget() end -- an impact overtook this layer
        if q.layer == "over" then overview.work_pending = false end
        local old = overview[q.layer]
        overview[q.layer] = make_sprite(pixels, w, hh, 0, size - hh / q.overview, w / q.overview, hh / q.overview,
            Z["o" .. q.layer], TOP["o" .. q.layer])
        overview[q.layer].rev, overview[q.layer].gen = rev, q.gen
        tint(overview[q.layer], {.6, .6, .6})
        print(("BRAID overview %s %dx%d at %s px/m, map %s m"):format(q.layer, w, hh, tostring(q.overview), tostring(size)))
        if old then drop(old) end
        if overview.ground and overview.over and not M.ready then
            M.ready = true -- the export's baked map can go
        end
        return
    end
    local k = key(q.layer, q.L, q.tx, q.tz)
    if asked[k] ~= q.n then return end -- dropped meanwhile (an impact, a new battle), or asked again since
    -- Never replace a visible tile with an already obsolete reply.
    if redo[k] == "discard" or (redo[k] and tiles[k]) then return forget() end
    asked[k] = nil
    local span = TILE / q.L
    -- Cache keys cover the full cell. Only its stored image is smaller.
    -- The worker gives a bottom-left pixel offset, also after a camera turn.
    local x, z, sx, sz = q.tx * span, q.tz * span, span, span
    if q.crop then
        x, z = x + q.crop[1] / q.L, z + q.crop[2] / q.L
        sx, sz = w / q.L, hh / q.L
    end
    -- Reuse a repaint only if its footprint stayed fixed. Equal-sized
    -- crops can move, invalidating any zoom patches borrowing their UVs.
    local t = tiles[k]
    if t and t.w == w and t.h == hh and t.x0 == x and t.z0 == z and t.sx == sx and t.sz == sz then
        resource.set_texture(t.tex, texture_info(w,hh), pixels)
        t.stale, t.old_work = nil, nil
    else
        if t then drop(t, "resized") end
        t = make_sprite(pixels, w, hh, x, z, sx, sz, Z[q.layer], TOP[q.layer])
    end
    t.layer, t.L, t.tx, t.tz, t.used, t.rev = q.layer, q.L, q.tx, q.tz, stamp, rev
    tint(t, TINTS[q.L])
    if DIAG.log then
        print(("BRAID tile + %s %dx%d rev %d at x %g..%g z %g..%g"):format(k, w, hh, rev, q.tx * span,
            (q.tx + 1) * span, q.tz * span, (q.tz + 1) * span))
    end
    tiles[k] = t
    -- Painted before an impact near it (QUEUE): shown, as it is newer than what was there, and asked for again.
    if redo[k] then t.stale, redo[k] = true, nil end
    M.painted = M.painted + 1
end

-- A sprite sheet (fx.lua's art: name, grade, args) from the painter; M.art(art, pixels, size) when done.
function M.ask_art(a) ask({art = a}) end
-- The map of the crops (crops.lua); M.crops(crops, pixels, error) when done.
function M.ask_crops(c) ask({crops = c}) end
-- A water material (water.lua); M.water(water, pixels, error) when done.
function M.ask_water(w) ask({water = w}) end

-- The moving water isn't coming after all (water.lua): the ground is painted again with its own.
function M.keep_water()
    M.cut = nil
    for k, t in pairs(tiles) do
        if t.layer == "ground" then drop(t, "water"); tiles[k] = nil end
    end
    for k in pairs(asked) do asked[k] = nil end
    if not surface and overview.ground and not overview.ground.shown then
        msg.post(msg.url(nil, overview.ground.id, "sprite"), "enable")
        overview.ground.shown = true
    end
    overview.dirty, overview.after_impact = true, false
    overview.gen = (overview.gen or 0) + 1
end

-- Work sites and their markers are painted exclusively on the transparent
-- obstacle layer. Ordinary damage still uses the full bleed on every layer.
local function work_tag(hit)
    local tag = hit[4]
    if type(tag) == "table" and (tag.road or tag.placed) then return tag end
end

local function affected(tile, hit)
    local tag = work_tag(hit)
    if tag and tile.layer ~= "over" then return false end
    local bleed = tag and tag.extent or BLEED
    local span = TILE / tile.L
    local cx, cz = (tile.tx + .5) * span, (tile.tz + .5) * span
    return math.abs(cx - hit[1]) < span / 2 + bleed and math.abs(cz - hit[2]) < span / 2 + bleed
end

-- The battle's impacts (frame.impacts): to the painter, and the tiles round them painted again.
function M.impacts(list)
    if not list or #list == 0 then return end
    ask({impacts = list})
    for _, i in ipairs(list) do
        local tag = work_tag(i)
        if tag then overview.work_pending, overview.has_work = true, true end
        for k, t in pairs(tiles) do
            if affected(t, i) then
                -- Keep current detail until its replacement arrives, but never
                -- resurrect a cleared obstacle from a different zoom level.
                if STALE and not (tag and not t.shown) then
                    t.stale = true
                    if tag then t.old_work = true end
                else
                    drop(t, "impact")
                    tiles[k] = nil
                end
            end
        end
    end
    -- Asked-for tiles from before it would show the old ground: ask again (QUEUE: once each has come back, so
    -- the painter never holds more than INFLIGHT of them).
    if QUEUE then
        for _, r in pairs(sent) do
            for _, i in ipairs(list) do
                if affected(r, i) then
                    if work_tag(i) then
                        -- The painter already has the new event. Let the old
                        -- request finish, but do not install its obsolete image.
                        redo[r.k] = "discard"
                    elseif not redo[r.k] then redo[r.k] = true end
                end
            end
        end
    else
        for k in pairs(asked) do asked[k] = nil end
    end
    overview.dirty, overview.after_impact = true, true
    overview.gen = (overview.gen or 0) + 1
end

-- Does the tile square [x0, x0 + s] x [z0, z0 + s] meet the view's quad (four corners, metres)?
meets = function(quad, x0, z0, s)
    local x1, z1 = x0 + s, z0 + s
    local minx, maxx, minz, maxz = math.huge, -math.huge, math.huge, -math.huge
    for _, p in ipairs(quad) do
        minx, maxx = math.min(minx, p[1]), math.max(maxx, p[1])
        minz, maxz = math.min(minz, p[2]), math.max(maxz, p[2])
    end
    if maxx < x0 or minx > x1 or maxz < z0 or minz > z1 then return false end
    -- The quad's own edges as separating axes.
    for i = 1, 4 do
        local a, b = quad[i], quad[i % 4 + 1]
        local nx, nz = b[2] - a[2], a[1] - b[1]
        local lo, hi = math.huge, -math.huge
        for _, p in ipairs(quad) do
            local d = p[1] * nx + p[2] * nz
            lo, hi = math.min(lo, d), math.max(hi, d)
        end
        local tlo, thi = math.huge, -math.huge
        for _, c in ipairs({{x0, z0}, {x1, z0}, {x1, z1}, {x0, z1}}) do
            local d = c[1] * nx + c[2] * nz
            tlo, thi = math.min(tlo, d), math.max(thi, d)
        end
        if thi < lo or tlo > hi then return false end
    end
    return true
end

-- The battle's word on its houses (frame.inside: the houses anyone drawn is in; frame.roofs: each roof's
-- state and damage), from the first frame on.
function M.frame(f)
    if not houses then return end
    if f.sceneryPages or f.sceneryGone then
        if not scenery then
            scenery = require("scenery")
            scenery.reset(drop)
        end
        scenery.frame(f, drop)
    end
    if f.setup then houses = f.setup.houses or {} end
    if f.inside then
        inside = {}
        for _, k in ipairs(f.inside) do inside[k + 1] = true end
    end
    if f.roofs then
        roof_state = f.roofs
        for k, st in ipairs(roof_state) do
            if st[1] == 0 and roofs[k] then drop(roofs[k]); roofs[k] = nil end
        end
    end
end

-- How much of a point (metres) the roofs over it hide, 0 to 1: the HUD's map labels (hud.gui_script) go
-- under the roofs, as in the Lab, which draws its roofs after them.
function M.roof_cover(x, z)
    local most = 0
    for k, r in pairs(roofs or {}) do
        local hs = houses[k]
        if hs and r.shown then
            local dx, dz = x - hs[1], z - hs[2]
            local c, n = math.cos(hs[3]), math.sin(hs[3])
            if math.abs(dx * c + dz * n) <= hs[4] and math.abs(dz * c - dx * n) <= hs[5] then
                most = math.max(most, r.tint or 1)
            end
        end
    end
    return most
end

-- lab.js drawBuildingTops' roofs: each house's in view, painted at the view's level (at most ROOF_PX
-- across), fading to 14% while anyone is inside (the Lab's 0.85 a 60th of a second), 52% if open.
roofs_update = function(quad, dev)
    local now = socket.gettime()
    local dt = last_time and math.min(.25, now - last_time) or 0
    last_time = now
    local minx, maxx, minz, maxz = math.huge, -math.huge, math.huge, -math.huge
    for _, p in ipairs(quad or {}) do
        minx, maxx = math.min(minx, p[1]), math.max(maxx, p[1])
        minz, maxz = math.min(minz, p[2]), math.max(maxz, p[2])
    end
    local L = 2 ^ math.floor(math.log(math.max(1, math.min(32, dev))) / math.log(2) + .5)
    local flying = 0
    for _ in pairs(roof_asked) do flying = flying + 1 end
    local keep = math.pow(.85, 60 * dt)
    for k, hs in ipairs(houses) do
        local st = roof_state[k] or {1, 0}
        local r = roofs[k]
        if st[1] ~= 0 then
            local reach = hs[4] + hs[5]
            local seen = quad and hs[1] + reach >= minx and hs[1] - reach <= maxx and hs[2] + reach >= minz
                and hs[2] - reach <= maxz and meets(quad, hs[1] - reach, hs[2] - reach, 2 * reach)
            if seen then
                local level = L
                while level > 1 and 2 * math.max(hs[4], hs[5]) * level > ROOF_PX do level = level / 2 end
                if (not r or r.L ~= level or r.ver ~= st[2]) and not roof_asked[k] and flying < ROOF_INFLIGHT then
                    roof_asked[k] = level
                    flying = flying + 1
                    ask({roof = k - 1, L = level, ver = st[2], pot = POT or nil})
                end
            end
            if r then
                local a
                if M.depth then
                    r.alpha, a = M.depth.roof_alpha(st[1], inside[k], r.alpha, keep)
                else
                    local want = inside[k] and .14 or 1
                    r.alpha = r.alpha and want + (r.alpha - want) * keep or want
                    a = r.alpha * (st[1] == 2 and .52 or 1)
                end
                if r.tint ~= a then
                    go.set(msg.url(nil, r.id, "sprite"), "tint.w", a)
                    r.tint = a
                end
                local show = seen or false
                if r.shown ~= show then
                    msg.post(msg.url(nil, r.id, "sprite"), show and "enable" or "disable")
                    r.shown = show
                end
            end
        end
    end
end

-- Each frame: what the screen shows (quad: its four corners in world metres; dev: window px a metre).
-- The painter's PNG data URL to bytes (the HTML5 build has no crypt module).
local B64 = {}
for i = 1, 64 do B64[("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"):byte(i)] = i - 1 end
local function base64(s)
    local out, chunk, n = {}, {}, 0
    local char = string.char
    local i, len = 1, #s
    while i + 3 <= len do
        local a, b, c, d = s:byte(i, i + 3)
        local v = B64[a] * 262144 + B64[b] * 4096 + (B64[c] or 0) * 64 + (B64[d] or 0)
        local x, y, z = math.floor(v / 65536), math.floor(v / 256) % 256, v % 256
        n = n + 1
        if d == 61 then -- '=' padding
            chunk[n] = c == 61 and char(x) or char(x, y)
        else
            chunk[n] = char(x, y, z)
        end
        if n == 4096 then
            out[#out + 1] = table.concat(chunk)
            chunk, n = {}, 0
        end
        i = i + 4
    end
    out[#out + 1] = table.concat(chunk, "", 1, n)
    return table.concat(out)
end

-- The browser's painted PNG (its bytes) into the tile, roof or sheet asked for.
local function decode_png(q, rev, raw)
    local t0 = perf.now()
    local img = raw and image.load_buffer(raw, {premultiply_alpha = true, flip_vertically = true})
    if img then arrived(json.encode({q = q, size = {w = img.width, h = img.height, rev = rev}}), img.buffer)
    else arrived(json.encode({q = q})) end -- asked again
    if raw then perf.add("picture", t0) end
end
-- PACE: decoded on a later update, one an update (decode_next); else now.
local function browser_png(q, rev, raw, url)
    if PACE and (raw or url) then ready[#ready + 1] = {q, rev, raw, url}
    else decode_png(q, rev, raw or (url and base64(url:match(",(.*)$") or ""))) end
end
local function decode_next()
    local r = table.remove(ready, 1)
    if r then decode_png(r[1], r[2], r[3] or (r[4] and base64(r[4]:match(",(.*)$") or ""))) end
end
-- A tile's picture still wanted? (QUEUE: one asked for again since, or dropped, is not fetched or decoded.)
local function wanted_still(q)
    if not QUEUE or q.roof or not (q.L and q.layer and q.n) then return true end
    return asked[key(q.layer, q.L, q.tx, q.tz)] == q.n
end
-- The blob: URLs made since (battle.js blobs), fetched as the page's own; each freed once fetched. From the
-- painter's worker (page-paint.js) also its art's revision, and why there is no picture yet (its sheets are
-- still loading).
fetch_blobs = function()
    local made = json.decode(html5.run("window.__paint.blobs()"))
    for _, m in ipairs(made) do
        local id, url = m[1], m[2]
        local w = blob_wait[id]
        blob_wait[id] = nil
        if w and m[3] then w.rev, w.q.crop = m[3], m[5] end
        if w and m[4] and m[4].cropRuns then arrived({cropRuns = m[4].cropRuns, q = w.q})
        elseif w and m[4] then arrived({wait = m[4], q = w.q})
        elseif w and url == "" then browser_png(w.q, w.rev, nil)
        elseif w and not wanted_still(w.q) then
            html5.run("URL.revokeObjectURL(" .. json.encode(url) .. ")")
            arrived(json.encode({q = w.q}))
        elseif w then
            w.gen = battle_gen
            http.request(url, "GET", function(_, _, res)
                html5.run("URL.revokeObjectURL(" .. json.encode(url) .. ")")
                if w.gen ~= battle_gen then return end -- a new battle since
                if (res.status == 200 or res.status == 0) and res.response and #res.response > 0 then
                    browser_png(w.q, w.rev, res.response)
                else
                    -- This browser does not fetch blob: URLs: data URLs from now on, and this one asked again.
                    print("BRAID blob fetch failed (" .. tostring(res.status) .. "): data URLs instead")
                    M.blob = false
                    html5.run("window.__paint.back && window.__paint.back('blob fetch');void 0")
                    browser_png(w.q, w.rev, nil)
                end
            end)
        end
    end
end

-- Transparent tiles must have a single owner even during a zoom. A full
-- overview under detailed artwork doubles every translucent cast shadow.
-- Fill each missing cell only, clipping the borrowed image at its edges.
local function cover_holes(holes, L, standins, full_over)
    for _, h in ipairs(holes) do
        local layer, x, z, span = h[1], h[2], h[3], h[4]
        if layer ~= "ground" and not (layer=="over" and full_over) then
            local source = h.edge and tiles[h.edge]
            if source and source.old_work then source = nil end
            if not source and FALLBACK then
                local level = L / 2
                while level >= .25 do
                    local t = tiles[key(layer,level,math.floor(x*level/TILE),math.floor(z*level/TILE))]
                    if t and not t.old_work and not t.stale then
                        source, t.used = t, stamp
                        break
                    end
                    level = level / 2
                end
            end
            if not source and not DIAG.hide_overview and not (layer=="over" and overview.work_pending) then
                source = overview[layer]
            end
            -- When zooming out, prefer the four detailed children. Do not
            -- show a parent behind them, even if one child was evicted.
            local function fill(xx, zz, side)
                if not source or xx >= size or zz >= size then return end
                local k = key(layer,TILE/side,xx/side,zz/side)
                local p = patches[k]
                if not p or p.source ~= source then
                    if p then drop(p) end
                    -- Outside a trimmed parent the missing area is transparent.
                    -- Clip all four sides so its edges never get stretched.
                    local left, bottom = math.max(xx, source.x0), math.max(zz, source.z0)
                    local w = math.min(xx+side, source.x0+source.sx) - left
                    local d = math.min(zz+side, source.z0+source.sz) - bottom
                    if w<=0 or d<=0 then patches[k]=nil return end
                    p = make_sprite(nil, TILE, TILE, left, bottom, w, d, Z[layer]-.001, TOP[layer], source)
                    patches[k] = p
                end
                p.used = stamp
            end
            local half, some = span/2, false
            if not h.edge and FALLBACK and L<64 then
                for i=0,1 do for j=0,1 do
                    local t = tiles[key(layer,L*2,math.floor(x/half)+i,math.floor(z/half)+j)]
                    if t and not t.old_work and not t.stale then
                        some, standins[t] = true, true
                    end
                end end
            end
            if some then
                for i=0,1 do for j=0,1 do
                    local t = tiles[key(layer,L*2,math.floor(x/half)+i,math.floor(z/half)+j)]
                    if not standins[t] then fill(x+i*half,z+j*half,half) end
                end end
            else fill(x,z,span) end
        end
    end
    for k,p in pairs(patches) do
        if p.used ~= stamp then drop(p) patches[k] = nil end
    end
end

local function ground_fallback(t,holes)
    if t.layer ~= "ground" then return false end
    local s = TILE / t.L
    local x0, z0 = t.tx*s, t.tz*s
    for _,h in ipairs(holes) do
        if h[1]=="ground" and x0<h[2]+h[4] and h[2]<x0+s and z0<h[3]+h[4] and h[3]<z0+s then return true end
    end
    return false
end

-- A wide right-click view can exceed the cache at the player's original
-- resolution. Budget the uncovered rim in groups of four half-resolution
-- tiles. Merge distant siblings first, leaving the original sprites intact.
-- These sources are only sampled through cover_holes, never shown whole.
local function edges(holes, L, spare, cx, cz)
    local plan = {holes=holes, spare=spare}
    if spare <= 0 or L / 2 <= overview.scale then return plan end
    local groups, list, count = {}, {}, 0
    local side = TILE * 2 / L
    for _, h in ipairs(holes) do
        local x, z = math.floor(h[2] / side), math.floor(h[3] / side)
        local gx, gz = math.floor(x / 2), math.floor(z / 2)
        local k = key(h[1], L / 4, gx, gz)
        local group = groups[k]
        if not group then
            local dx, dz = (2 * gx + 1) * side - cx, (2 * gz + 1) * side - cz
            group = {layer=h[1], x=gx, z=gz, d=dx*dx+dz*dz, children={}, n=0, k=k}
            groups[k], list[#list + 1] = group, group
        end
        local slot = x % 2 + 2 * (z % 2)
        if not group.children[slot] then
            group.children[slot] = {x=x, z=z}
            group.n, count = group.n + 1, count + 1
        end
        table.insert(group.children[slot], h)
    end
    if count > spare then
        table.sort(list, function(a,b)
            if a.d == b.d then return a.k < b.k end
            return a.d < b.d
        end)
    end
    for i, g in ipairs(list) do
        if spare <= 0 then break end -- the overview still fills the outer edge
        if g.n <= spare - (#list - i) or L / 4 <= overview.scale then
            for _, child in pairs(g.children) do
                if spare <= 0 then break end
                local k = key(g.layer, L / 2, child.x, child.z)
                plan[#plan+1] = {g.layer, L / 2, child.x, child.z, k}
                for _,h in ipairs(child) do h.edge = k end
                spare = spare - 1
            end
        else
            plan[#plan+1] = {g.layer, L / 4, g.x, g.z, g.k}
            for _,child in pairs(g.children) do
                for _,h in ipairs(child) do h.edge = g.k end
            end
            spare = spare - 1
        end
    end
    return plan
end

-- Keep edge choices stable during small camera movements. Reuse only
-- coordinates and keys, so new pixels, impact revisions and evictions
-- are always read from the live cache.
local function same_edges(holes, spare)
    if not edge_plan or edge_plan.spare ~= spare or #holes ~= #edge_plan.holes then return false end
    for i,h in ipairs(holes) do
        if h.k ~= edge_plan.holes[i].k then return false end
    end
    return true
end

function M.update(quad, dev, steady)
    release_doomed()
    if not tiles then return end
    stamp = stamp + 1
    -- Finished work first.
    if braid_sim then
        for _ = 1, 4 do
            local header, pixels = braid_sim.painted()
            if not header then break end
            arrived(header, pixels)
        end
    elseif html5 then
        local list = M.browser_done or {}
        M.browser_done = nil
        for _, d in ipairs(list) do
            local r = json.decode(d.out ~= "" and d.out or "{}")
            if r.cropRuns then arrived({cropRuns = r.cropRuns, q = d.q})
            elseif r.need then arrived({wait = r, q = d.q})
            elseif r.blob then blob_wait[r.blob] = {q = d.q, rev = r.rev}
            elseif not r.url then arrived(json.encode({q = d.q}))
            elseif not wanted_still(d.q) then arrived(json.encode({q = d.q}))
            else browser_png(d.q, r.rev, nil, r.url) end
        end
        if next(blob_wait) then fetch_blobs() end
        decode_next()
    end
    -- The overview: at the start (again while its art loads), and after impacts at most every few seconds.
    local now = socket.gettime()
    -- LAZY: after impacts, only while the overview is what shows (no tiles over it at this zoom).
    local covered = LAZY and overview.after_impact and quad and dev > overview.scale * 1.2
    if overview.dirty and not covered and not next(overview.pending)
        and (not overview.queue or #overview.queue == 0)
        and (not overview.after_impact or now >= (overview.last or 0) + 4) then
        overview.dirty, overview.after_impact = false, false
        overview.gen = overview.gen or 0
        overview.queue = {}
        -- A reply can advance the material revision while its siblings are
        -- still being painted. Retry only missing or outdated layers. The
        -- retained base depends on water and materials, never on damage.
        for _, layer in ipairs(LAYERS) do
            local previous = overview[layer]
            local current = previous and previous.rev == M.rev and
                ((previous.mesh and previous.cut == M.cut) or (not previous.mesh and previous.gen == overview.gen))
            if not current and not overview.pending[layer] then
                table.insert(overview.queue, layer)
            end
        end
        if #overview.queue > 0 then overview.last = now end
    end
    -- Its layers one an update in the browser (each may be painted on the page's thread), all at once natively.
    while overview.queue and #overview.queue > 0 do
        local layer = table.remove(overview.queue, 1)
        overview.pending[layer] = true
        if surface and layer == "ground" then
            ask({overview = 2048 / size, px = 2048, cut = M.cut, layer = layer})
        else
            ask({overview = overview.scale, px = overview.px, cut = M.cut, layer = layer, gen = overview.gen})
        end
        if html5 then break end
    end
    if scenery then scenery.request(ask) end
    -- lab.js tiles(): the level nearest the screen's px a metre; none while the overview is sharp enough.
    local L = 2 ^ math.floor(math.log(math.max(.25, math.min(64, dev))) / math.log(2) + .5)
    if steady == nil or not quad or dev <= overview.scale * 1.2 then normal, edge_plan = nil, nil end
    local hold = steady and normal and surface and mesh_over and FALLBACK
        and dev >= normal.dev * .5 and dev <= normal.dev * 2.25
    if hold then L = normal.level end
    local max = DIAG.keep or (mobile and 64 or 112)
    local wanted = {}
    local holes = {} -- wanted tiles not there yet: {layer, x0, z0, span}
    local tops_missing = not (dev > overview.scale * 1.2 and quad)
    local ground_missing = tops_missing
    if dev > overview.scale * 1.2 and quad then
        local span = TILE / L
        local n = math.ceil(size / span)
        local minx, maxx, minz, maxz = math.huge, -math.huge, math.huge, -math.huge
        local cx, cz = 0, 0
        for _, p in ipairs(quad) do
            minx, maxx = math.min(minx, p[1]), math.max(maxx, p[1])
            minz, maxz = math.min(minz, p[2]), math.max(maxz, p[2])
            cx, cz = cx + p[1] / 4, cz + p[2] / 4
        end
        -- A fixed view must fit. Count actual intersecting cells only when the
        -- bounding box could overflow, so a rotated view keeps its sharpest level.
        local x0, x1, z0, z1
        local function fits()
            x0, x1 = math.max(0, math.floor(minx / span)), math.min(n - 1, math.floor(maxx / span))
            z0, z1 = math.max(0, math.floor(minz / span)), math.min(n - 1, math.floor(maxz / span))
            if (x1 - x0 + 1) * (z1 - z0 + 1) * #detail_layers <= max then return true end
            local count = 0
            for tz = z0, z1 do
                for tx = x0, x1 do
                    if meets(quad, tx * span, tz * span, span) then
                        count = count + #detail_layers
                        if count > max then return false end
                    end
                end
            end
            return true
        end
        local rim = false
        while not fits() and L > .25 do
            if hold then rim = true break end
            L, span = L / 2, span * 2
            n = math.ceil(size / span)
        end
        if steady == false then normal = {level=L, dev=dev, wanted=wanted} end
        local need, used = {}, 0
        local function request(layer, level, tx, tz, edge, k)
            k = k or key(layer,level,tx,tz)
            local t = tiles[k]
            wanted[k], used = edge and "edge" or true, used + 1
            if t then t.used = stamp end
            if (not t or t.stale) and not asked[k] then
                local dx, dz = (tx + .5) * TILE / level - cx, (tz + .5) * TILE / level - cz
                need[#need+1] = {k=k, layer=layer, L=level, tx=tx, tz=tz, d=dx*dx+dz*dz,
                    old=t and not t.old_work or false}
            end
        end
        for tz = z0, z1 do
            for tx = x0, x1 do
                if meets(quad, tx * span, tz * span, span) then
                    for _, layer in ipairs(detail_layers) do
                        local k = key(layer, L, tx, tz)
                        local t = tiles[k]
                        -- A full cache can include offscreen tiles from old turns.
                        -- Reserve the original view, not all 112 cache slots.
                        if not rim or (t and normal.wanted[k]) then
                            request(layer, L, tx, tz, false, k)
                        else t = nil end
                        if not t then
                            if layer == "tops" then tops_missing = true
                            elseif layer == "ground" then ground_missing = true end
                            holes[#holes + 1] = {layer, tx * span, tz * span, span, k=k}
                        end
                    end
                end
            end
        end
        if rim then
            if not same_edges(holes, max - used) then edge_plan = edges(holes, L, max - used, cx, cz) end
            holes = edge_plan.holes
            for _,e in ipairs(edge_plan) do request(e[1],e[2],e[3],e[4],true,e[5]) end
        end
        if DIAG.log and stamp % 120 == 0 then
            local missing, stuck = {}, 0
            for k in pairs(wanted) do
                if not tiles[k] then
                    missing[#missing + 1] = k .. (asked[k] and "(asked)" or "")
                    if asked[k] then stuck = stuck + 1 end
                end
            end
            print(("BRAID tiles L %g dev %.2f view x %.0f..%.0f z %.0f..%.0f cached %d, missing %d (%d asked): %s"):format(
                L, dev, minx, maxx, minz, maxz, (function() local c = 0 for _ in pairs(tiles) do c = c + 1 end return c end)(),
                #missing, stuck, table.concat(missing, " ", 1, math.min(#missing, 12))))
            -- Each wanted tile there: shown?, where its game object is against where it should be.
            for k in pairs(wanted) do
                local t = tiles[k]
                if t and wanted[k] == true then
                    local p, sc = go.get_position(t.id), go.get_scale(t.id)
                    local ex, ez = (t.x0 + t.sx / 2) * ppm - 512, (t.z0 + t.sz / 2) * ppm - 512
                    local off = math.abs(p.x - ex) + math.abs(p.y - ez) > .5
                    if DIAG.log == "all" or off or not t.shown then
                        print(("BRAID tile ? %s shown %s at %.1f,%.1f (want %.1f,%.1f) scale %.3f"):format(k,
                            tostring(t.shown), p.x, p.y, ex, ez, sc.x))
                    end
                end
            end
        end
        -- The nearest first (the eye is near the middle of what he sees ahead).
        -- Missing tiles before old ones still showing.
        table.sort(need, function(a, b)
            if a.old ~= b.old then return not a.old end
            return a.d < b.d
        end)
        local flying = 0
        if QUEUE then
            for n, r in pairs(sent) do
                if now > r.at + SENT_S then -- lost (it never came back): no longer counted, asked for again
                    sent[n] = nil
                    if asked[r.k] == n then asked[r.k], redo[r.k] = nil, nil end
                else flying = flying + 1 end
            end
        else
            for _ in pairs(asked) do flying = flying + 1 end
        end
        for _, q in ipairs(need) do
            if flying >= INFLIGHT then break end
            asks = asks + 1
            asked[q.k] = asks
            if QUEUE then sent[asks] = {k = q.k, layer = q.layer, L = q.L, tx = q.tx, tz = q.tz, at = now} end
            flying = flying + 1
            ask({layer = q.layer, trim = DIAG.trim and q.layer ~= "ground" or nil, L = q.L, tx = q.tx, tz = q.tz, cut = M.cut, n = asks})
        end
    end
    local detail = quad and dev > overview.scale * 1.2
    local standins = {}
    -- Preserve the explicit non-mesh comparison path, which includes
    -- artwork in the base overlay until a work event invalidates it.
    local full_over = not (surface and mesh_over or overview.has_work) and not DIAG.hide_overview
    cover_holes(holes, L, standins, full_over)
    for _,layer in ipairs({"over","tops"}) do
        local o = overview[layer]
        local visible = not detail or (layer=="over" and full_over)
        if o and o.shown ~= visible then
            o.shown = visible
            msg.post(msg.url(nil,o.id,"sprite"),o.shown and "enable" or "disable")
        end
    end
    -- So the ground's over moving water: its coarse boats and piers would show round the tiles' own, through the
    -- hole left for the water.
    if not surface and M.cut and overview.ground and overview.ground.shown ~= ground_missing then
        msg.post(msg.url(nil, overview.ground.id, "sprite"), ground_missing and "enable" or "disable")
        overview.ground.shown = ground_missing
    end
    if DIAG.hide_overview then
        local show = tops_missing
        local o = overview.ground
        if o and not o.mesh and o.shown ~= show then
            msg.post(msg.url(nil, o.id, "sprite"), show and "enable" or "disable")
            o.shown = show
        end
    end
    roofs_update(quad, hold and normal.dev or dev)
    -- Only this level's tiles in view show (the Lab draws those only); the rest wait in the cache, except
    -- those standing in for one not there yet (FALLBACK).
    local count, list = 0, {}
    for k, t in pairs(tiles) do
        count = count + 1
        table.insert(list, t)
        t.wanted = wanted[k] ~= nil
        local show = wanted[k] == true
        local z = Z[t.layer]
        if not show and FALLBACK and #holes > 0 and (standins[t] or ground_fallback(t, holes)) then
            show = true
            t.used = stamp
            -- Under the view's own level, the finer of two stand-ins on top.
            z = Z[t.layer] - .0035 + .0005 * (math.log(t.L) / math.log(2))
        end
        if t.z ~= z then
            go.set(t.id, "position.z", z)
            t.z = z
        end
        if t.shown ~= show then
            msg.post(msg.url(nil, t.id, "sprite"), show and "enable" or "disable")
            t.shown = show
        end
    end
    if count > max then
        -- A late reply or a stand-in can have this frame's stamp too.
        table.sort(list, function(a, b)
            if a.wanted ~= b.wanted then return not a.wanted end
            return a.used < b.used
        end)
        for i = 1, count - max do
            local t = list[i]
            tiles[key(t.layer, t.L, t.tx, t.tz)] = nil
            drop(t, "lru")
        end
    end
end

return M
