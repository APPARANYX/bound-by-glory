-- World-space base material and static terrain stamps. The view is their parent.
-- Reuse one texture for the lifetime of the preview, including battle restarts.
local M = {}
local texture
local base, stamps = "soil#mesh", "pits#mesh"
function M.upload(pixels, w, h)
    assert(w == 2048 and h == w)
    local info = {type = graphics.TEXTURE_TYPE_2D, width = w, height = h, format = graphics.TEXTURE_FORMAT_RGBA}
    if texture then resource.set_texture(texture, info, pixels)
    else
        texture = resource.create_texture("/braid/world_base.texturec", info, pixels)
        go.set(base, "texture0", texture)
    end
    msg.post(base, "enable")
end

local corners = {{0,0},{1,0},{1,1},{0,0},{1,1},{0,1}}
function M.reset(setup)
    msg.post(base, "disable")
    msg.post(stamps, "disable")
    local list = setup.worldStamps
    if not list then return nil end
    go.set(base, "u_world", vmath.vector4(setup.size, 0, 0, 0))
    if #list == 0 then return M end
    local buf = buffer.create(#list * 6, {
        {name = hash("position"), type = buffer.VALUE_TYPE_FLOAT32, count = 3},
        {name = hash("texcoord0"), type = buffer.VALUE_TYPE_FLOAT32, count = 2}
    })
    local p, uv = buffer.get_stream(buf, "position"), buffer.get_stream(buf, "texcoord0")
    local n, scale = 0, 1024 / setup.size
    for _, a in ipairs(list) do
        local c, s = math.cos(a[5]), math.sin(a[5])
        for _, corner in ipairs(corners) do
            local u, v = corner[1], corner[2]
            local x, z = (u - .5) * math.abs(a[3]), (v - .5) * a[4]
            p[n*3+1], p[n*3+2], p[n*3+3] = (a[1]+x*c-z*s)*scale-512, (a[2]+x*s+z*c)*scale-512, 0
            if a[3] < 0 then u = 1-u end
            uv[n*2+1] = (a[6]+.5+u*(a[8]-1))/1254
            uv[n*2+2] = 1-(a[7]+.5+(1-v)*(a[9]-1))/1254
            n = n+1
        end
    end
    resource.set_buffer(go.get(stamps, "vertices"), buf)
    msg.post(stamps, "enable")
    return M
end
return M
