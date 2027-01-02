-- Objects which outlive the streaming tile cache. Each immutable page
-- shares one texture and atlas. Retiring a row only removes its own sprite.
local M = {}
local queue, pages, sprites, retired, pending
local function remove(id, drop)
    local sprite = sprites[id]
    if not sprite then return end
    drop(sprite)
    sprites[id] = nil
    local page = sprite.page
    page.live = page.live - 1
    if page.live == 0 then
        drop(page)
        pages[page] = nil
    end
end

function M.reset(drop)
    for id in pairs(sprites or {}) do remove(id, drop) end
    queue, pages, sprites, retired, pending = {}, {}, {}, {}, nil
end

function M.frame(frame, drop)
    for _, id in ipairs(frame.sceneryGone or {}) do
        retired[id] = true
        remove(id, drop)
    end
    for _, page in ipairs(frame.sceneryPages or {}) do queue[#queue + 1] = page end
end

function M.request(ask)
    if pending or #queue == 0 then return end
    pending = table.remove(queue, 1)
    ask({scenery=pending})
end

function M.arrived(pixels, path, info, factory_url, root, ppm, depth)
    local sheet = pending
    pending = nil
    if not sheet then return end
    if not pixels then queue[#queue + 1] = sheet return end
    local geo, animations, rows = {}, {}, {}
    for _,r in ipairs(sheet.items) do
        if not retired[r[1]] then
            local w,h,x,y = r[9],r[10],r[11],r[12]
            local i = #rows + 1
            rows[i] = r
            geo[i] = {width=w,height=h,pivot_x=.5,pivot_y=.5,
                vertices={0,h,0,0,w,0,w,h}, uvs={x,y,x,y+h,x+w,y+h,x+w,y}, indices={0,1,2,0,2,3}}
            animations[i] = {id="prop"..i,width=w,height=h,frame_start=i,frame_end=i+1,
                fps=0,playback=go.PLAYBACK_NONE}
        end
    end
    if #rows == 0 then return end
    local tex = resource.create_texture(path..".texturec",info(sheet.side,sheet.side),pixels)
    local atlas = resource.create_atlas(path..".texturesetc",{texture=tex,geometries=geo,animations=animations})
    local page = {atlas=atlas,tex=tex,live=#rows}
    pages[page] = true
    for i,r in ipairs(rows) do
        local z = depth and depth.sprite_z("scenery", r[1]) or .052 -- above the obstacle tiles, below actors
        local id = factory.create(factory_url,vmath.vector3(0,0,z),vmath.quat(),nil,vmath.vector3(1,1,1))
        go.set_parent(id,root,false)
        go.set_rotation(vmath.quat(),id)
        local url = msg.url(nil,id,"sprite")
        go.set(url,"image",atlas)
        sprite.play_flipbook(url,"prop"..i)
        go.set_position(vmath.vector3(r[2]*ppm-512,r[3]*ppm-512,z),id)
        go.set_scale(vmath.vector3(ppm/r[8],ppm/r[8],1),id)
        sprites[r[1]] = {id=id,shown=true,page=page}
    end
end
return M
