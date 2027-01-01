-- Optional native air-art meshes. Draw only the shared JS packet; no combat.
local s = require "state"
local blast = require "air_blast"
local blast_rows, last_dt, demolition, mortars = {}, nil, nil, nil
local M = {}
local meshes, previous, pending = {}, nil, nil
local STREAMS = {
    {name = hash("position"), type = buffer.VALUE_TYPE_FLOAT32, count = 3},
    {name = hash("texcoord0"), type = buffer.VALUE_TYPE_FLOAT32, count = 2},
    {name = hash("rgba"), type = buffer.VALUE_TYPE_FLOAT32, count = 4}
}
local corners = {{-1,-1}, {1,-1}, {1,1}, {-1,-1}, {1,1}, {-1,1}}
-- At most one transport of 16 per side. Canopies and lines share their atlas.
local caps = {shadow=2, flight=8, blast=blast.capacity, chuteShadow=32, soldier=32, straps=32, canopy=32}
local atlases = {shadow="aircraft", flight="aircraft", blast="bomb", chuteShadow="parachutes",
    soldier="jumpers", straps="parachutes", canopy="parachutes"}
local function texture(name)
    local raw = assert(sys.load_resource("/data/air-" .. name .. ".png"))
    local art = image.load_buffer(raw, {premultiply_alpha=true, flip_vertically=true})
    return resource.create_texture("/braid/air-" .. name .. ".texturec", {
        type=graphics.TEXTURE_TYPE_2D, width=art.width, height=art.height,
        format=graphics.TEXTURE_FORMAT_RGBA}, art.buffer), art.width, art.height
end
function M.init(bombing, drops, strafing, points, sized)
    -- Three different aircraft per side, plus six falling sprites in the flight mesh.
    caps.shadow, caps.flight = points and 6 or 2, points and 12 or 8
    -- sizedDrop: a second transport per side, with 16 more men.
    local men = sized and 64 or 32
    if sized then caps.shadow, caps.flight = caps.shadow+2, caps.flight+2 end
    caps.chuteShadow, caps.soldier, caps.straps, caps.canopy = men, men, men, men
    pending = {}
    for layer, name in pairs(atlases) do
        local url = msg.url("fxair" .. layer .. "#mesh")
        msg.post(url, "disable")
        if (name == "aircraft" and (bombing or drops or strafing)) or name == "bomb"
            or (drops and (name == "jumpers" or name == "parachutes")) then
            pending[layer] = url
        end
    end
end
-- The first packet arrives before the aircraft enters the map. Keep the art across battle resets.
local function prepare(ground_only)
    local loaded = {}
    for layer, url in pairs(pending) do
        if not ground_only or layer == "blast" then
            local name = atlases[layer]
            if not loaded[name] then loaded[name] = {texture(name)} end
            local art = loaded[name]
            meshes[layer] = {url=url, buf=buffer.create(caps[layer]*6, STREAMS), active=false,
                w=art[2], h=art[3]}
            go.set(url, "texture0", art[1])
            go.set(url, "texture1", art[1])
            pending[layer] = nil
        end
    end
    if not next(pending) then pending = nil end
end
function M.reset()
    previous, last_dt, demolition, mortars = nil, nil, nil, nil
    for _, m in pairs(meshes) do msg.post(m.url, "disable"); m.active = false end
end
local function upload(layer, m, rows, n)
    if n == 0 then
        if m.active then msg.post(m.url, "disable"); m.active = false end
        return
    end
    local U = s.ppm
    local pos = buffer.get_stream(m.buf, "position")
    local uv = buffer.get_stream(m.buf, "texcoord0")
    local color = buffer.get_stream(m.buf, "rgba")
    local rgb = (layer == "shadow" or layer == "chuteShadow") and 0 or 1
    for j = 1, n do
        local row = rows[j]
        local co, si = math.cos(row[3]), math.sin(row[3])
        for k = 1, 6 do
            local i = (j-1)*6 + k-1
            local c = corners[k]
            local dx, dz = c[1]*row[4]/2, c[2]*row[5]/2
            pos[i*3+1] = (row[1]+dx*co+dz*si)*U-512
            pos[i*3+2] = (row[2]-dx*si+dz*co)*U-512
            pos[i*3+3] = 0
            uv[i*2+1] = (row[7]+(c[1]+1)*row[9]/2)/m.w
            uv[i*2+2] = 1-(row[8]+(1-c[2])*row[10]/2)/m.h
            color[i*4+1], color[i*4+2], color[i*4+3], color[i*4+4] = rgb,rgb,rgb,row[6]
        end
    end
    -- Clear the unused capacity once, then just collapse stale triangles.
    for i = n*6, (m.used or caps[layer])*6-1 do
        pos[i*3+1], pos[i*3+2], pos[i*3+3] = 0,0,0
        uv[i*2+1], uv[i*2+2] = 0,0
        color[i*4+1], color[i*4+2], color[i*4+3], color[i*4+4] = 0,0,0,0
    end
    m.used = n
    resource.set_buffer(go.get(m.url, "vertices"), m.buf)
    if not m.active then msg.post(m.url, "enable"); m.active = true end
end

function M.take(packet, charges, ground, shells)
    -- The Shingle has no air packet. Warm just the blast page for ground
    -- effects so the first breach cannot stall on aircraft or canopy art.
    if pending and (packet or ((ground or charges or shells) and pending.blast)) then prepare(not packet) end
    if packet == previous and charges == demolition and shells == mortars then return end
    if not next(meshes) then return end
    previous, last_dt, demolition, mortars = packet, nil, charges, shells
    for layer, m in pairs(meshes) do
        if layer ~= "blast" then
            local rows = packet and packet[layer]
            upload(layer, m, rows, rows and math.min(#rows, caps[layer]) or 0)
        end
    end
end

function M.frame(dt)
    local m = meshes.blast
    if not m or dt == last_dt then return end
    last_dt = dt
    local events = previous and previous.blast
    if mortars or demolition or (events and #events > 0) then
        upload("blast", m, blast_rows, blast.sample(blast_rows, events, dt, demolition, mortars))
    elseif m.active then
        upload("blast", m, blast_rows, 0)
    end
end
return M
