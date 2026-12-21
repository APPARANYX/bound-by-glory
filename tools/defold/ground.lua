-- The ground, painted in the game by the Lab's own painter (terrain-art.js through battle.js paint), as
-- the Lab's terrain-art.js tiles() draws it: a whole-map overview (at most 2 px a metre, 2048 px), and
-- over it, when the view is sharper than that, 512 px tiles at the power of two px a metre nearest the
-- screen's, kept in an LRU cache (112 tiles, 64 on a phone; both layers count). Two layers each: 'ground'
-- then 'over' (walls, hedges, trees), both under the men, as the Lab draws them. Natively the painter is
-- braid_ext's second worker (tiles arrive while the battle runs); in the browser, its own canvas.
-- Impacts are passed on to the painter's copy of the battle, and the tiles round them painted again.
local M = {}

local TILE = 512
local INFLIGHT = 2 -- tiles asked for and not back yet
local BLEED = 48 -- m round an impact whose tiles go (lab.js DAMAGE_BLEED 18 m past the hit thing's own size)
local Z = {ground = 0.001, over = 0.003, oground = 0.0002, oover = 0.0004}

local root, factory_url, mobile
local size, ppm -- the map's metres and the view's units a metre (live.script s.ppm)
local tiles, order, asked, queue_n, stamp
local overview -- {scale, ground = tile, over = tile, dirty}
local pending_impacts, painted_frames
local counter = 0

local function px_per_metre_overview() return math.min(2, 2048 / size) end

local function drop(t)
    if t.id then go.delete(t.id) end
    if t.atlas then resource.release(t.atlas) end
    if t.tex then resource.release(t.tex) end
end

function M.init(view_root, tile_factory, is_mobile)
    root, factory_url, mobile = view_root, tile_factory, is_mobile
end

-- A new battle: the map's size (m), the view's units a metre; everything painted before goes.
function M.reset(map_size, units_per_metre)
    if tiles then for _, t in pairs(tiles) do drop(t) end end
    if overview then
        if overview.ground then drop(overview.ground) end
        if overview.over then drop(overview.over) end
    end
    size, ppm = map_size, units_per_metre
    tiles, order, asked, queue_n, stamp = {}, {}, {}, 0, 0
    pending_impacts, painted_frames = {}, 0
    overview = {scale = px_per_metre_overview(), dirty = true}
    M.ready = false
    M.painted = 0 -- tiles painted this battle (checks)
end

local function ask(q)
    local raw = json.encode(q)
    if braid_sim then braid_sim.paint(raw)
    else
        -- The browser paints at once and gives a PNG data URL (battle.js paint).
        local url = html5.run("window.__braid.paint(" .. json.encode(raw) .. ")")
        M.browser_done = M.browser_done or {}
        table.insert(M.browser_done, {q = q, url = url})
    end
end

-- One sprite with its own texture: pixels (a buffer, rows from the bottom, premultiplied) w x h, placed
-- over the square of the world from (x0, z0) span metres a side, at depth z.
local function make_sprite(pixels, w, h, x0, z0, span_x, span_z, z)
    counter = counter + 1
    local path = "/braid_ground/" .. counter
    local tex = resource.create_texture(path .. ".texturec", {
        type = graphics.TEXTURE_TYPE_2D, width = w, height = h, format = graphics.TEXTURE_FORMAT_RGBA
    }, pixels)
    -- As actors.lua's sheets (rows from the bottom): uvs counted from the top.
    local atlas = resource.create_atlas(path .. ".texturesetc", {
        texture = tex,
        geometries = {{vertices = {0, h, 0, 0, w, 0, w, h}, uvs = {0, 0, 0, h, w, h, w, 0},
            indices = {0, 1, 2, 0, 2, 3}, width = w, height = h, pivot_x = .5, pivot_y = .5}},
        animations = {{id = "f", width = w, height = h, frame_start = 1, frame_end = 2, fps = 0,
            playback = go.PLAYBACK_NONE}}
    })
    local id = factory.create(factory_url, vmath.vector3(0, 0, z))
    go.set_parent(id, root, false)
    local url = msg.url(nil, id, "sprite")
    go.set(url, "image", atlas)
    sprite.play_flipbook(url, "f")
    go.set_position(vmath.vector3((x0 + span_x / 2) * ppm - 512, (z0 + span_z / 2) * ppm - 512, z), id)
    go.set_scale(vmath.vector3(span_x * ppm / w, span_z * ppm / h, 1), id)
    return {id = id, tex = tex, atlas = atlas, shown = true}
end

local function key(layer, L, tx, tz) return layer .. ":" .. L .. ":" .. tx .. ":" .. tz end

-- A finished tile or overview from the painter (header: braid_ext's JSON; pixels: buffer or nil).
local function arrived(header, pixels)
    local h = json.decode(header)
    local q = h.q
    if h.error then
        print("BRAID paint failed: " .. tostring(h.error))
        if q and q.L then asked[key(q.layer, q.L, q.tx, q.tz)] = nil end
        return
    end
    if not q or not (q.L or q.overview) then return end -- impacts only
    if q.overview then overview.asked = false end
    if h.wait or not pixels then
        -- Its pictures were still loading: ask again on the next update.
        if q.L then asked[key(q.layer, q.L, q.tx, q.tz)] = nil else overview.dirty = true end
        return
    end
    local w, hh = h.size.w, h.size.h
    if q.overview then
        if q.gen ~= overview.gen then return end -- painted before a newer impact: another is on its way
        local old = overview[q.layer]
        overview[q.layer] = make_sprite(pixels, w, hh, 0, size - hh / q.overview, w / q.overview, hh / q.overview,
            Z["o" .. q.layer])
        if old then drop(old) end
        if overview.ground and overview.over and not M.ready then
            M.ready = true -- the export's baked map can go
        end
        return
    end
    local k = key(q.layer, q.L, q.tx, q.tz)
    if not asked[k] then return end -- dropped meanwhile (an impact, a new battle)
    asked[k] = nil
    local span = TILE / q.L
    local t = make_sprite(pixels, w, hh, q.tx * span, q.tz * span, span, span, Z[q.layer])
    t.layer, t.L, t.tx, t.tz, t.used = q.layer, q.L, q.tx, q.tz, stamp
    if tiles[k] then drop(tiles[k]) end
    tiles[k] = t
    M.painted = M.painted + 1
end

-- The battle's impacts (frame.impacts): to the painter, and the tiles round them painted again.
function M.impacts(list)
    if not list or #list == 0 then return end
    ask({impacts = list})
    for _, i in ipairs(list) do
        for k, t in pairs(tiles) do
            local span = TILE / t.L
            local cx, cz = (t.tx + .5) * span, (t.tz + .5) * span
            if math.abs(cx - i[1]) < span / 2 + BLEED and math.abs(cz - i[2]) < span / 2 + BLEED then
                drop(t)
                tiles[k] = nil
            end
        end
    end
    -- Asked-for tiles from before it would show the old ground: ask again.
    for k in pairs(asked) do asked[k] = nil end
    overview.dirty = true
    overview.gen = (overview.gen or 0) + 1
end

-- Does the tile square [x0, x0 + s] x [z0, z0 + s] meet the view's quad (four corners, metres)?
local function meets(quad, x0, z0, s)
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

-- Each frame: what the screen shows (quad: its four corners in world metres; dev: window px a metre).
function M.update(quad, dev)
    if not tiles then return end
    stamp = stamp + 1
    -- Finished work first.
    if braid_sim then
        for _ = 1, 4 do
            local header, pixels = braid_sim.painted()
            if not header then break end
            arrived(header, pixels)
        end
    elseif M.browser_done then
        local list = M.browser_done
        M.browser_done = nil
        for _, d in ipairs(list) do
            if d.url == "" then arrived(json.encode({wait = true, q = d.q}))
            elseif d.url:sub(1, 1) == "{" then arrived(json.encode({q = d.q}))
            else
                local raw = crypt.decode_base64(d.url:match(",(.*)$") or "")
                local img = image.load_buffer(raw, {premultiply_alpha = true, flip_vertically = true})
                if img then arrived(json.encode({q = d.q, size = {w = img.width, h = img.height}}), img.buffer) end
            end
        end
    end
    -- The overview: at the start, and again after impacts (at most every few seconds).
    local now = socket.gettime()
    if overview.dirty and not overview.asked and now >= (overview.next or 0) then
        overview.dirty, overview.asked, overview.next = false, true, now + 4
        overview.gen = overview.gen or 0
        ask({overview = overview.scale, layer = "ground", gen = overview.gen})
        ask({overview = overview.scale, layer = "over", gen = overview.gen})
    end
    -- lab.js tiles(): the level nearest the screen's px a metre; none while the overview is sharp enough.
    local L = 2 ^ math.floor(math.log(math.max(.25, math.min(64, dev))) / math.log(2) + .5)
    local wanted = {}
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
        local need = {}
        for tz = math.max(0, math.floor(minz / span)), math.min(n - 1, math.floor(maxz / span)) do
            for tx = math.max(0, math.floor(minx / span)), math.min(n - 1, math.floor(maxx / span)) do
                if meets(quad, tx * span, tz * span, span) then
                    for _, layer in ipairs({"ground", "over"}) do
                        local k = key(layer, L, tx, tz)
                        wanted[k] = true
                        local t = tiles[k]
                        if t then t.used = stamp
                        elseif not asked[k] then
                            local dx, dz = (tx + .5) * span - cx, (tz + .5) * span - cz
                            table.insert(need, {k = k, layer = layer, tx = tx, tz = tz, d = dx * dx + dz * dz})
                        end
                    end
                end
            end
        end
        -- The nearest first (the eye is near the middle of what he sees ahead).
        table.sort(need, function(a, b) return a.d < b.d end)
        local flying = 0
        for _ in pairs(asked) do flying = flying + 1 end
        for _, q in ipairs(need) do
            if flying >= INFLIGHT then break end
            asked[q.k] = true
            flying = flying + 1
            ask({layer = q.layer, L = L, tx = q.tx, tz = q.tz})
        end
    end
    -- Only this level's tiles in view show (the Lab draws those only); the rest wait in the cache.
    local count, list = 0, {}
    for k, t in pairs(tiles) do
        count = count + 1
        table.insert(list, t)
        local show = wanted[k] or false
        if t.shown ~= show then
            msg.post(msg.url(nil, t.id, "sprite"), show and "enable" or "disable")
            t.shown = show
        end
    end
    local max = mobile and 64 or 112
    if count > max then
        table.sort(list, function(a, b) return a.used < b.used end)
        for i = 1, count - max do
            local t = list[i]
            tiles[key(t.layer, t.L, t.tx, t.tz)] = nil
            drop(t)
        end
    end
end

return M
