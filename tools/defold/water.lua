-- The moving water (climate.js course, drawn by the Lab every frame): the river, canal or sea in one shader
-- (fx/water.fp) under the ground's tiles, which are painted with a hole where it is; and over them the foam
-- that runs up the sand, the rain rings on roads and quays, and the mooring ropes. Its materials are the
-- painter's (battle.js q.water). ?waterMove=0: the ground as painted, its water still.
-- And the battle menu's river or sea north of a map without water (climate.js shore; fx/shore.fp;
-- ?shoreStrip=0: none).
local s = require "state"
local ground = require "ground"
local M = {}

local KINDS = {0, 9, 10, 11} -- climate.js's textures: water, waves, river bed, foam
local TOP = 512
local STREAMS = {
    {name = hash("position"), type = buffer.VALUE_TYPE_FLOAT32, count = 3},
    {name = hash("texcoord0"), type = buffer.VALUE_TYPE_FLOAT32, count = 2},
    {name = hash("rgba"), type = buffer.VALUE_TYPE_FLOAT32, count = 4},
    {name = hash("place"), type = buffer.VALUE_TYPE_FLOAT32, count = 4},
    {name = hash("part"), type = buffer.VALUE_TYPE_FLOAT32, count = 4}
}
local WATER, FOAM, RING, ROPE = 0, 1, 2, 3 -- part.x (fx/water.vp, fx/water.fp)
local SHORE = 160 -- metres of it past the map's edges: further than anyone sees
local under, over, north
local strips
local textures = {} -- a material's texture (painted into again for each battle)
local jobs -- the mips still to come: {k, size, level, asked}
local kinds -- this battle's materials, in its shader's order
local setup, on, still, shown, since
local PATIENCE = 30 -- seconds for the materials to come; then the painted water, still

local function upload(url, v)
    local n = #v / 11
    local buf = buffer.create(math.max(3, n), STREAMS)
    local pos, place, part = buffer.get_stream(buf, "position"), buffer.get_stream(buf, "place"), buffer.get_stream(buf, "part")
    for i = 1, 9 do pos[i] = 0 end -- one empty triangle when there is nothing
    for i = 0, n - 1 do
        local a = i * 11
        for k = 1, 3 do pos[i * 3 + k] = v[a + k] end
        for k = 1, 4 do
            place[i * 4 + k] = v[a + 3 + k]
            part[i * 4 + k] = v[a + 7 + k]
        end
    end
    resource.set_buffer(go.get(url, "vertices"), buf)
end

-- A vertex at (x, z) metres: place, then part.
local function vert(v, x, z, p1, p2, p3, p4, a, b, c, d)
    local n = #v
    v[n + 1], v[n + 2], v[n + 3] = x * s.ppm - 512, z * s.ppm - 512, 0
    v[n + 4], v[n + 5], v[n + 6], v[n + 7] = p1, p2, p3, p4
    v[n + 8], v[n + 9], v[n + 10], v[n + 11] = a, b, c, d
end

-- The strip between the lines from(i) and to(i) along the banks, a column a sample.
local function strip(v, kind, from, to)
    local hi, lo = setup.north, setup.south
    local function corner(i, z)
        local x = (i - 1) * .25
        vert(v, x, z, x, z, hi[i], lo[i], kind, 0, 0, 0)
    end
    for i = 1, #hi - 1 do
        local a, b, c, d = from(i), to(i), from(i + 1), to(i + 1)
        corner(i, a) corner(i + 1, c) corner(i + 1, d)
        corner(i, a) corner(i + 1, d) corner(i, b)
    end
end

local function build()
    local v = {}
    if setup.north then
        -- A little past the banks, under the ground's edge.
        strip(v, WATER, function(i) return math.max(0, setup.south[i] - 1.2) end, function(i) return setup.north[i] + 1.2 end)
    end
    upload(under, v)
    v = {}
    -- Only the painted beach uses this layer. Interpolate distance from
    -- the tide line per pixel, with room for the run-up over wet sand.
    if setup.surf then
        local function corner(x, bank, z) vert(v, x, z, x, z, bank, 0, -1, 0, 0, 0) end
        for _, edge in ipairs(setup.surf) do
            local a, b, c, d = edge[1], edge[2], edge[3], edge[4]
            corner(a, b, b-10) corner(c, d, d-10) corner(c, d, setup.size)
            corner(a, b, b-10) corner(c, d, setup.size) corner(a, b, setup.size)
        end
    end
    if setup.sea then
        strip(v, FOAM, function(i) return setup.north[i] end, function(i) return setup.north[i] + 1.6 end)
    end
    for _, r in ipairs(setup.rings) do
        local e = r[3] + .1
        local function corner(dx, dz) vert(v, r[1] + dx * e, r[2] + dz * e, dx * e, dz * e, r[3], r[4], RING, r[5], r[6], 0) end
        corner(-1, -1) corner(1, -1) corner(1, 1) corner(-1, -1) corner(1, 1) corner(-1, 1)
    end
    -- climate.js moorings: two ropes between neighbouring posts, sagging to sea and lifting with the swell.
    local posts, STEPS = setup.ropes or {}, 12
    for i = 2, #posts do
        for _, off in ipairs({-.3, .3}) do
            local x0, x1, xm = posts[i - 1], posts[i], posts[i - 1] + 9
            local function corner(k, side)
                local u = k / STEPS
                local w = 2 * u * (1 - u)
                local x = (1 - u) ^ 2 * x0 + w * xm + u * u * x1
                local y = -82 + off + w -- y down, as the canvas
                vert(v, x, -y, side, w, 0, 0, ROPE, 0, 0, 0)
            end
            for k = 0, STEPS - 1 do
                corner(k, -1) corner(k + 1, -1) corner(k + 1, 1)
                corner(k, -1) corner(k + 1, 1) corner(k, 1)
            end
        end
    end
    upload(over, v)
    v = {}
    local e = setup.shore
    if e then
        local function corner(x, z) vert(v, x, z, x, z, 0, 0, WATER, 0, 0, 0) end
        local x0, x1, z0, z1 = -SHORE, e.size + SHORE, e.size, e.size + SHORE
        corner(x0, z0) corner(x1, z0) corner(x1, z1) corner(x0, z0) corner(x1, z1) corner(x0, z1)
    end
    upload(north, v)
end

function M.init(under_url, over_url, north_url)
    under, over, north = under_url, over_url, north_url
    strips = s.flag("shoreStrip", true)
    on = s.flag("waterMove", true)
    ground.water = M.arrived
end

-- A new battle (battle.js movingWater, or nothing that moves).
function M.reset(water, climate)
    if shown then
        setup, shown = {rings = {}}, false
        build()
    end
    setup, jobs = nil, nil
    if not on or not water then return end
    if not strips then water.shore = nil end
    if not (water.surf or water.north or water.shore or #water.rings > 0 or #water.ropes > 0) then return end
    still = climate and climate.still
    setup, jobs, since = water, {}, socket.gettime()
    ground.cut = true
    local e = setup.shore
    kinds = (setup.north or setup.surf) and KINDS or e and {0, 9, e.river and 10 or 11, 1, e.winter and 2 or 4} or {}
    for i, k in ipairs(kinds) do jobs[i] = {k = k} end
end

function M.give_up()
    setup, jobs = nil, nil
    ground.keep_water()
end

-- A material and its mips from the painter (battle.js waterMaterial; rows from the bottom); none while its
-- sheet loads: asked again. An error: the painted water stays.
function M.arrived(a, pixels, failed)
    if not jobs then return end
    if failed then return M.give_up() end
    for i, j in ipairs(jobs) do
        if j.k == a.k then
            if not pixels then j.asked = false return end
            local info = {type = graphics.TEXTURE_TYPE_2D, width = TOP, height = TOP,
                format = graphics.TEXTURE_FORMAT_RGBA, num_mip_maps = 10}
            if not textures[j.k] then
                textures[j.k] = resource.create_texture("/braid/water" .. j.k .. ".texturec", info)
            end
            info.num_mip_maps = nil
            -- copy_buffer wants the streams named alike: image.load_buffer's (the browser's PNG) is "data",
            -- braid_ext's "rgba".
            local stream = pcall(buffer.get_stream, pixels, "data") and hash("data") or hash("rgba")
            local size, level = TOP, 0
            while size >= 1 do
                local mip = buffer.create(size * size, {{name = stream, type = buffer.VALUE_TYPE_UINT8, count = 4}})
                -- 512 at the left; a smaller one (size px) at 512 across and size up.
                local from = size == TOP and 0 or size * 2 * TOP + TOP
                for r = 0, size - 1 do buffer.copy_buffer(mip, r * size, pixels, from + r * 2 * TOP, size) end
                info.width, info.height, info.mipmap = size, size, level
                resource.set_texture(textures[j.k], info, mip)
                size, level = size / 2, level + 1
            end
            table.remove(jobs, i)
            return
        end
    end
end

-- Each frame: the battle time drawn and the screen's px a metre.
function M.frame(time, px)
    if not setup then return end
    if not shown then
        if socket.gettime() - since > PATIENCE and #jobs > 0 then return M.give_up() end
        for _, j in ipairs(jobs) do
            if not j.asked then
                j.asked = true
                ground.ask_water({k = j.k})
            end
        end
        if #jobs > 0 then return end
        for _, url in ipairs(setup.shore and {north} or {under, over}) do
            for i, k in ipairs(kinds) do
                if textures[k] then go.set(url, "texture" .. (i - 1), textures[k]) end
            end
        end
        build()
        shown = true
    end
    local p = setup.piers or {}
    local t = still and 0 or time
    local move = vmath.vector4(t, s.ppm, px, 0)
    local water = vmath.vector4(t, px, setup.rain and 1 or 0, s.mobile and 1 or 0)
    local sea = vmath.vector4(setup.sea and 1 or 0, setup.deep or 0, 0, 0)
    local piers = vmath.vector4(p[1] and p[1][1] or -99, p[2] and p[2][1] or -99, p[1] and p[1][2] or 0, 0)
    local e = setup.shore
    if e then
        go.set(north, "u_move", move)
        go.set(north, "u_water", water)
        go.set(north, "u_shore", vmath.vector4(e.river and 1 or 0, e.winter and 1 or 0, e.size, 0))
    end
    for _, url in ipairs({under, over}) do
        go.set(url, "u_move", move)
        go.set(url, "u_water", water)
        go.set(url, "u_sea", sea)
        go.set(url, "u_piers", piers)
    end
end

return M
