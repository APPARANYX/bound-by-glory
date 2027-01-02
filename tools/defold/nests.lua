-- The machine guns' nests of the battle (braid/nests.js; tank_battle.lua's list): the sandbags on the ground, the gun on
-- its tripod over them, and the men over both (actors.lua draws whoever is at it, as any man). Only drawing.
local s = require "state"
local tanks = require "tanks"
local M = {}

-- As big as the men in them (atlas.js GUN_SIZE, nests.js M): metres a px of the art.
local METRE = 1.14 / 80
-- Under the men's shadows (actors.lua .07) and the shell holes; the gun over the shadows, under the dead (.08).
local Z_BAGS, Z_SHADE, Z_GUN = .068, .0685, .075
local SIDES = {[0] = "us", "ge"}
local shown = {} -- id -> {bags, gun, shade}

local function rotate(x, y, a)
    local c, si = math.cos(a), math.sin(a)
    return x * c - y * si, x * si + y * c
end

function M.reset()
    for _, n in pairs(shown) do for _, a in pairs(n) do go.delete(a.id) end end
    shown = {}
end

-- list: {id, x, z, a, side, heading, wreck} each, headings as BRAID's; or nil.
function M.draw(list)
    if not list then
        if next(shown) then M.reset() end
        return
    end
    local kit = tanks.kit
    for _, n in ipairs(list) do
        local side = SIDES[n.side]
        local atlas, art = kit.atlas_of(side), kit.nests()[side]
        local e = shown[n.id]
        if not e then
            e = {bags = kit.sprite_go(tanks.factory()), shade = kit.sprite_go(tanks.factory()),
                gun = kit.sprite_go(tanks.factory())}
            go.set(e.shade.url, "tint", kit.INK)
            shown[n.id] = e
        end
        -- About the gun's pivot (n.x, n.z): `out` metres off toward the low sun, for its shadow.
        local function put(a, anim, part, angle, z, out)
            local x, y = rotate(part.centre[1] * METRE, part.centre[2] * METRE, angle)
            local sx, sy = rotate(.8 * out, -out, -s.camrot)
            kit.place(a, atlas, {anim = anim, frame = 0, angle = angle, w = part.size[1] * METRE, h = part.size[2] * METRE},
                (n.x + x + sx) * s.ppm - 512, (n.z + y + sy) * s.ppm - 512, z)
        end
        put(e.bags, "nest", art.nest, -n.a, Z_BAGS, 0)
        put(e.shade, "gun", art.gun, -n.heading, Z_SHADE, .12)
        put(e.gun, "gun", art.gun, -n.heading, Z_GUN, 0)
        if n.wreck and not e.gun.charred then
            e.gun.charred = true
            go.set(e.gun.url, "tint", kit.CHAR)
            go.set(e.bags.url, "tint", vmath.vector4(.62, .58, .55, 1))
        end
    end
end
return M
