-- The Lab's battle effects (battle.js data.fx, drawn by fx.js with lab.js's own code) in the game's meshes.
-- Each tick: the layers fx.js recorded (triangles, discs and rings, metres) into their meshes, each at its
-- place among the tiles and the men (project.cjs: fxu under the 'over' tiles, fxe over them, fxs over the
-- men, fxw over the tops, fxa added light). Each frame: the tracers in flight and the earth they throw up
-- (lab.js drawTracers, from fx.js launchTracer's flights) and the marks over the men (drawManMarks), at the
-- men's places as they are drawn.
local s = require "state"
local actors = require "actors"

local M = {}

local STREAMS = {
    {name = hash("position"), type = buffer.VALUE_TYPE_FLOAT32, count = 3},
    {name = hash("texcoord0"), type = buffer.VALUE_TYPE_FLOAT32, count = 2},
    {name = hash("rgba"), type = buffer.VALUE_TYPE_FLOAT32, count = 4}
}
-- fx.js FX_ATLAS: 1744 square; its white block's middle (x 1384, y 512 from the top; loaded bottom-up).
local ATLAS = 1744
local WU, WV = 1384 / ATLAS, 1 - 512 / ATLAS

local meshes, texture = {}, nil
local flying, puffs = {}, {}
local marks, labels = {}, {}

function M.init(urls, atlas_texture)
    meshes = urls
    texture = atlas_texture
    for _, url in pairs(meshes) do go.set(url, "texture0", texture) end
end

function M.reset()
    flying, puffs, marks, labels = {}, {}, {}, {}
end

-- A mesh's vertices from a flat list (x, y local px; u, v; r, g, b, a), at least one empty triangle.
local function upload(url, v)
    local n = math.floor(#v / 8)
    local buf = buffer.create(math.max(3, n), STREAMS)
    local pos = buffer.get_stream(buf, "position")
    local tc = buffer.get_stream(buf, "texcoord0")
    local col = buffer.get_stream(buf, "rgba")
    if n == 0 then
        for i = 1, 9 do pos[i] = 0 end
        for i = 1, 6 do tc[i] = 0 end
        for i = 1, 12 do col[i] = 0 end
    end
    for i = 0, n - 1 do
        local o = i * 8
        pos[i * 3 + 1], pos[i * 3 + 2], pos[i * 3 + 3] = v[o + 1], v[o + 2], 0
        tc[i * 2 + 1], tc[i * 2 + 2] = v[o + 3], v[o + 4]
        col[i * 4 + 1], col[i * 4 + 2], col[i * 4 + 3], col[i * 4 + 4] = v[o + 5], v[o + 6], v[o + 7], v[o + 8]
    end
    resource.set_buffer(go.get(url, "vertices"), buf)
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
local function disc(v, rec, U, px)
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
    local n = segments(R * px)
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
local function annulus(v, cx, cy, r, w, px_per_unit, r_, g, b, a, a0, sweep)
    a0, sweep = a0 or 0, sweep or 2 * math.pi
    local n = math.max(4, math.ceil(segments(r * px_per_unit) * math.abs(sweep) / (2 * math.pi)))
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

local function layer(list, U, px)
    local v = {}
    for _, rec in ipairs(list or {}) do
        local kind = rec[1]
        if kind == 0 then
            for i = 2, #rec, 8 do
                push(v, rec[i] * U - 512, rec[i + 1] * U - 512, rec[i + 2], rec[i + 3], rec[i + 4], rec[i + 5], rec[i + 6], rec[i + 7])
            end
        elseif kind == 1 then
            disc(v, rec, U, px)
        elseif kind == 2 then
            annulus(v, rec[2] * U - 512, rec[3] * U - 512, rec[4] * U, rec[5] * U, px / U, rec[6], rec[7], rec[8], rec[9])
        end
    end
    return v
end

-- A new tick's effects (f.fx): the layers into their meshes; new flights join those in the air.
function M.tick(fx)
    if not meshes then return end
    if not fx then
        for _, k in ipairs({"u", "e", "s", "w", "a"}) do upload(meshes[k], {}) end
        marks, labels = {}, {}
        return
    end
    local U = s.ppm
    local px = U * s.zoom -- screen px a metre
    for _, k in ipairs({"u", "e", "s", "w", "a"}) do upload(meshes[k], layer(fx[k], U, px)) end
    for _, t in ipairs(fx.tr or {}) do
        flying[#flying + 1] = {x0 = t[1], z0 = t[2], x1 = t[3], z1 = t[4], u0 = t[5], u1 = t[6], T = t[7],
            side = t[8], land = t[9], arc = type(t[10]) == "table" and t[10] or nil}
        if #flying > 240 then table.remove(flying, 1) end
    end
    marks = fx.mm or {}
    labels = fx.ob or {}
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

-- lab.js drawTracers (tracerFine, tracerZoom, trueFlight) at battle time now, and the puffs where they land.
local TRACER_TRUE_PPM = 11 / 2.6
function M.frame(now)
    if not meshes then return end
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
            if t.land == 1 or t.land == 2 then puffs[#puffs + 1] = {x = t.x1, z = t.z1, t0 = now, wall = t.land == 2} end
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
            if tail >= 3 then
                local warm = t.side == 0 and {1, 214 / 255, 140 / 255} or {1, 180 / 255, 120 / 255}
                local glow = {warm[1], warm[2], warm[3], .13}
                stroke(add, tx, ty, hx, hy, w * 2.2 * k, glow, glow, true)
                stroke(add, tx, ty, hx, hy, w * k, {warm[1], warm[2], warm[3], 0}, {warm[1], warm[2], warm[3], .95}, true)
            end
        end
    end
    flying = keep
    local keepP = {}
    for _, pf in ipairs(puffs) do
        local q = (now - pf.t0) / .4
        if q >= 0 and q < 1 then
            keepP[#keepP + 1] = pf
            local x, y = pf.x * U - 512, pf.z * U - 512
            local rr = math.max(2.5 * math.max(.4, zf), .35 * scale) * (.5 + q)
            local c = pf.wall and {170 / 255, 160 / 255, 145 / 255, .6 * (1 - q)} or {132 / 255, 110 / 255, 78 / 255, .6 * (1 - q)}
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

return M
