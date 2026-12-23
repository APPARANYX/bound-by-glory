-- The fog shade's three meshes (live.script send_fx: fogv, fogp, fogt): battle.js fogShade's triangles in metres,
-- x, z a corner (stride 2) or x, z, along (stride 3), into the view's units (U a metre, centred on 512).
-- Each mesh keeps its buffer, grown by half again when a shade outgrows it; what the last shade wrote past this
-- one becomes triangles with no area. Only x, y (and along) are written for a shade: z and the rest of texcoord0
-- stay 0 as the buffer was made. An empty shade after an empty one is not sent again. A new battle starts them again
-- (M.reset).
-- ?fogBuffers=0 (braid.fogBuffers=0): a new buffer for every shade, every value written, as before.
local M = {}

local STREAMS = {
    {name = hash("position"), type = buffer.VALUE_TYPE_FLOAT32, count = 3},
    {name = hash("texcoord0"), type = buffer.VALUE_TYPE_FLOAT32, count = 2}
}
local kept = {} -- mesh id -> {buf, pos, tc, cap: corners, n: corners last written}

-- As before: a buffer of its own for this shade.
local function fresh(target, list, n, stride, U)
    local buf = buffer.create(math.max(3, n), STREAMS)
    local pos, tc = buffer.get_stream(buf, "position"), buffer.get_stream(buf, "texcoord0")
    for i = 1, 9 do pos[i] = 0 end -- an empty list: one triangle with no area
    for i = 0, n - 1 do
        local o = i * stride
        pos[i * 3 + 1] = list[o + 1] * U - 512
        pos[i * 3 + 2] = list[o + 2] * U - 512
        pos[i * 3 + 3] = 0 -- a new buffer's memory is not cleared: z outside -1..1 clips the triangle
        tc[i * 2 + 1] = stride == 3 and list[o + 3] or 0
        tc[i * 2 + 2] = 0
    end
    resource.set_buffer(target, buf)
end

-- A buffer of cap corners, every value 0.
local function made(cap)
    local buf = buffer.create(cap, STREAMS)
    local pos, tc = buffer.get_stream(buf, "position"), buffer.get_stream(buf, "texcoord0")
    for i = 1, cap * 3 do pos[i] = 0 end
    for i = 1, cap * 2 do tc[i] = 0 end
    return {buf = buf, pos = pos, tc = tc, cap = cap, n = 0}
end

-- A new battle: each mesh's buffer starts again at that battle's own shades' size (a metropolitan's grown buffers
-- were otherwise kept, and copied into the meshes, for every later battle: Sol's review of #1103).
function M.reset() kept = {} end

-- The shade `list` into mesh `id`, whose vertices are the resource `target`.
function M.fill(id, target, list, stride, U, reuse)
    list = list or {}
    local n = math.floor(#list / stride)
    if not reuse then return fresh(target, list, n, stride, U) end
    local k = kept[id]
    if k and n == 0 and k.n == 0 then return end
    if not k or n > k.cap then
        k = made(math.max(3, n, k and math.floor(k.cap * 1.5) or 0))
        kept[id] = k
    end
    local pos, tc = k.pos, k.tc
    for i = 0, n - 1 do
        local o = i * stride
        pos[i * 3 + 1] = list[o + 1] * U - 512
        pos[i * 3 + 2] = list[o + 2] * U - 512
    end
    if stride == 3 then
        for i = 0, n - 1 do tc[i * 2 + 1] = list[i * 3 + 3] or 0 end
    end
    for i = n, k.n - 1 do pos[i * 3 + 1], pos[i * 3 + 2] = 0, 0 end
    k.n = n
    resource.set_buffer(target, k.buf)
end

return M
