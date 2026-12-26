-- ?fogGpu (live.script; ?fogGpu=0: battle.js fogShade's triangles every moment, as before): the fog shade worked
-- out on the GPU from his eye every frame (fx/fogshadow.vp, fx/fogshadow.fp), on meshes made here once a damage
-- revision from battle.js fogGeometry (houses: x, z, turn, half width, half depth, wall; casters: kind, x, z,
-- turn, half width or radius, half depth or -1, height or -1). Each vertex is one corner of one of fog.js's
-- shapes (fx/fogshadow.vp lists them): its streams say which. Three meshes, drawn by the render's own fog passes:
-- fogpg (counted by winding: the houses' shadows less what he sees into, the casters' shades), fogtg (the
-- shortened shades, faded) and fogvg (in a room: what he sees).
local M = {}

local STREAMS = {
    {name = hash("position"), type = buffer.VALUE_TYPE_FLOAT32, count = 3},
    {name = hash("geo"), type = buffer.VALUE_TYPE_FLOAT32, count = 4},
    {name = hash("geo2"), type = buffer.VALUE_TYPE_FLOAT32, count = 4}
}
local INSET = 0.6
local houses = {} -- {x, z, cos, sin, hw, hd}: for whether he is in a room (fog.js inRoom)
local urls -- {p = , t = , v = }: the three meshes

function M.init(mesh_urls) urls = mesh_urls end

-- A mesh of `n` corners, `each(put)` calling put(x, z, a, w, d, t, kind, slot) for each.
local function mesh(url, n, U, each)
    local buf = buffer.create(math.max(3, n), STREAMS)
    local pos, g1, g2 = buffer.get_stream(buf, "position"), buffer.get_stream(buf, "geo"), buffer.get_stream(buf, "geo2")
    for i = 1, 9 do pos[i] = 0 end -- none: one triangle of no shape, off the screen
    for i = 1, 12 do g1[i], g2[i] = 0, 0 end
    for i = 0, 2 do g2[i * 4 + 3] = 7 end -- (kind 7: no shape)
    local v = 0
    each(function(x, z, a, w, d, t, kind, slot)
        pos[v * 3 + 1], pos[v * 3 + 2], pos[v * 3 + 3] = x * U - 512, z * U - 512, 0
        g1[v * 4 + 1], g1[v * 4 + 2], g1[v * 4 + 3], g1[v * 4 + 4] = x, z, a, w
        g2[v * 4 + 1], g2[v * 4 + 2], g2[v * 4 + 3], g2[v * 4 + 4] = d, t, kind, slot
        v = v + 1
    end)
    assert(v == n, "fogpu: corners")
    resource.set_buffer(go.get(url, "vertices"), buf)
end

-- The geometry (battle.js fogGeometry) into the three meshes; nil: none (a new battle, or the shade off).
function M.build(geo, U)
    local H, C = geo and geo.h or {}, geo and geo.c or {}
    houses = {}
    for i, h in ipairs(H) do houses[i] = {h[1], h[2], math.cos(h[3]), math.sin(h[3]), h[4], h[5]} end
    -- fogp: a house's 4 edges (kind 0), its whole room (1) and each face's two spans (2), 6 corners each; a caster's shade (5).
    mesh(urls.p, #H * (4 + 1 + 8) * 6 + #C * 6, U, function(put)
        for _, h in ipairs(H) do
            for k = 0, 3 do for c = 0, 5 do put(h[1], h[2], h[3], h[4], h[5], h[6], 0, k * 8 + c) end end
            for c = 0, 5 do put(h[1], h[2], h[3], h[4], h[5], h[6], 1, c) end
            for f = 0, 3 do
                for sp = 0, 1 do for c = 0, 5 do put(h[1], h[2], h[3], h[4], h[5], h[6], 2, f * 16 + sp * 8 + c) end end
            end
        end
        for _, c in ipairs(C) do for k = 0, 5 do put(c[2], c[3], c[4], c[5], c[6], c[7], 5, k) end end
    end)
    -- fogt: a caster's shortened shade (6).
    mesh(urls.t, #C * 6, U, function(put)
        for _, c in ipairs(C) do for k = 0, 5 do put(c[2], c[3], c[4], c[5], c[6], c[7], 6, k) end end
    end)
    -- fogv: in a house's room, the house (3) and the wedges out through its 4 faces (4).
    mesh(urls.v, #H * 5 * 6, U, function(put)
        for _, h in ipairs(H) do
            for c = 0, 5 do put(h[1], h[2], h[3], h[4], h[5], h[6], 3, c) end
            for f = 0, 3 do for c = 0, 5 do put(h[1], h[2], h[3], h[4], h[5], h[6], 4, f * 8 + c) end end
        end
    end)
end

-- This frame: his eye (x, z, its height, metres), fog.js far (m), U, and whether to draw; returns whether his eye is
-- in a house's room (all is dark there but what he sees: the render's `inside`).
local EYE, FOG = vmath.vector4(), vmath.vector4()
function M.frame(ex, ez, eh, far, U, on)
    EYE.x, EYE.y, EYE.z, EYE.w = ex or 0, ez or 0, eh or 1.65, far or 0
    FOG.x, FOG.y = on and 1 or 0, U
    for _, url in pairs(urls) do
        go.set(url, "u_eye", EYE)
        go.set(url, "u_fog", FOG)
    end
    if not on then return false end
    for _, h in ipairs(houses) do
        local dx, dz = ex - h[1], ez - h[2]
        if math.abs(dx * h[3] + dz * h[4]) <= h[5] - INSET and math.abs(-dx * h[4] + dz * h[3]) <= h[6] - INSET then
            return true
        end
    end
    return false
end

return M
