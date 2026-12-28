-- Optional native air-art meshes. Draw only the shared JS packet; no combat.
local s = require "state"
local M = {}
local meshes, previous = {}, nil
local STREAMS = {
    {name = hash("position"), type = buffer.VALUE_TYPE_FLOAT32, count = 3},
    {name = hash("texcoord0"), type = buffer.VALUE_TYPE_FLOAT32, count = 2},
    {name = hash("rgba"), type = buffer.VALUE_TYPE_FLOAT32, count = 4}
}
local corners = {{-1,-1}, {1,-1}, {1,1}, {-1,-1}, {1,1}, {-1,1}}
local caps = {shadow=2, flight=8, blast=6}
local function texture(name)
    local raw = assert(sys.load_resource("/data/air-" .. name .. ".png"))
    local art = image.load_buffer(raw, {premultiply_alpha=true, flip_vertically=true})
    return resource.create_texture("/braid/air-" .. name .. ".texturec", {
        type=graphics.TEXTURE_TYPE_2D, width=art.width, height=art.height,
        format=graphics.TEXTURE_FORMAT_RGBA}, art.buffer), art.width, art.height
end
function M.init(enabled)
    for _, layer in ipairs({"shadow", "flight", "blast"}) do
        local url = msg.url("fxair" .. layer .. "#mesh")
        msg.post(url, "disable")
        if enabled then meshes[layer] = {url=url, buf=buffer.create(caps[layer]*6, STREAMS), active=false} end
    end
    if not enabled then return end
    local plane, pw, ph = texture("aircraft")
    local bomb, bw, bh = texture("bomb")
    for layer, m in pairs(meshes) do
        local is_blast = layer == "blast"
        local tex = is_blast and bomb or plane
        m.w, m.h = is_blast and bw or pw, is_blast and bh or ph
        go.set(m.url, "texture0", tex)
        go.set(m.url, "texture1", tex)
    end
end
function M.reset()
    previous = nil
    for _, m in pairs(meshes) do msg.post(m.url, "disable"); m.active = false end
end
function M.take(packet)
    if not next(meshes) then return end
    if packet == previous then return end
    previous = packet
    local U = s.ppm
    for layer, m in pairs(meshes) do
        local rows = packet and packet[layer] or {}
        local n = math.min(#rows, caps[layer])
        if n == 0 then
            if m.active then msg.post(m.url, "disable"); m.active = false end
        else
            local pos = buffer.get_stream(m.buf, "position")
            local uv = buffer.get_stream(m.buf, "texcoord0")
            local color = buffer.get_stream(m.buf, "rgba")
            local rgb = (layer == "shadow") and 0 or 1
            for i = 1, caps[layer]*6 do
                local row = rows[math.floor((i-1)/6)+1]
                if row and i <= n*6 then
                    local c = corners[(i-1)%6+1]
                    local dx, dz = c[1]*row[4]/2, c[2]*row[5]/2
                    local co, si = math.cos(row[3]), math.sin(row[3])
                    pos[(i-1)*3+1] = (row[1]+dx*co+dz*si)*U-512
                    pos[(i-1)*3+2] = (row[2]-dx*si+dz*co)*U-512
                    pos[(i-1)*3+3] = 0
                    uv[(i-1)*2+1] = (row[7]+(c[1]+1)*row[9]/2)/m.w
                    uv[(i-1)*2+2] = 1-(row[8]+(1-c[2])*row[10]/2)/m.h
                    color[(i-1)*4+1], color[(i-1)*4+2], color[(i-1)*4+3], color[(i-1)*4+4] = rgb,rgb,rgb,row[6]
                else
                    pos[(i-1)*3+1], pos[(i-1)*3+2], pos[(i-1)*3+3] = 0,0,0
                    uv[(i-1)*2+1], uv[(i-1)*2+2] = 0,0
                    color[(i-1)*4+1], color[(i-1)*4+2], color[(i-1)*4+3], color[(i-1)*4+4] = 0,0,0,0
                end
            end
            resource.set_buffer(go.get(m.url, "vertices"), m.buf)
            if not m.active then msg.post(m.url, "enable"); m.active = true end
        end
    end
end
return M
