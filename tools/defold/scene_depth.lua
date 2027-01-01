-- Spec 024 M3. Defold draws predicates in render-script order, then z within
-- each predicate. Never sort an overlay against a world z or a texture index.
local M = {}
local pass = {tile=1, fxadd=2, roof=3, fogt=4, sky=5, screen=6, sky2=7, gui=8, debug_text=9}
local layers = {
    water={"tile",.005}, oground={"tile",.01}, ground={"tile",.03},
    stamps={"tile",.032}, works={"tile",.035}, contact={"tile",.044},
    oover={"tile",.045}, remnants={"tile",.048}, over={"tile",.05},
    scenery={"tile",.052}, actorShadow={"tile",.07}, actor={"tile",.10},
    otops={"roof",.2}, tops={"roof",.25}, caps={"roof",.252},
    canopy={"roof",.26}, roof={"roof",.30}, above={"roof",.35},
    overlay={"gui",0}
}
M.tiles = {}
for _,name in ipairs({"oground","ground","oover","over","otops","tops"}) do
    M.tiles[name] = layers[name][2]
end

-- The simulation already provides map-local, positive house indices and
-- persistent page serials, assigned before packing. Leave gaps to the next
-- band. These increments survive conversion to float32 throughout each band.
-- Outside the supported range keep the original layer, never cross a pass.
local step = {roof=2^-21, scenery=2^-24}
function M.sprite_z(layer, id)
    local base = layers[layer][2]
    if id < 1 or id > 65536 or id % 1 ~= 0 then return base end
    return base + (id-1)*step[layer]
end

-- The input is the battle's existing visible-occupancy bit, never a second
-- search for occupants. Preserve the unfactored fade across damage changes.
function M.roof_alpha(state, inside, previous, keep)
    if state == 0 then return nil, 0 end
    assert(state==1 or state==2, "unknown roof state")
    local want = inside and .14 or 1
    local alpha = previous and want + (previous-want)*keep or want
    return alpha, alpha * (state == 2 and .52 or 1)
end

-- A structural update is already in feature order in the usual case.
-- If a producer visits cells in another order, leave its input untouched.
function M.features(delta)
    for i=2,#delta do
        if delta[i-1][1] > delta[i][1] then
            local sorted = {}
            for j,r in ipairs(delta) do sorted[j]=r end
            table.sort(sorted,function(a,b) return a[1]<b[1] end)
            return sorted
        end
    end
    return delta
end

-- The M2 projection is data, not a texture list. A seam can admit an
-- instance through several tiles. Draw it once, with all its original parts.
local surface = {coast=true,field=true,road=true,lane=true,ditch=true,garden=true,woodland=true}
local bridge = {deck=true,threshold=true,cap=true,["return"]=true}
local body = {single=true,variant=true,owner=true,parked=true,body=true,wheels=true}
local function band(family, role)
    if role=="shadow" then return family=="bridge" and "ground" or "contact" end
    if role=="surface" then return "water" end
    if family=="bridge" and bridge[role] then return "works" end
    if role=="crown" then return family=="tree" and "canopy" or "remnants" end
    if role=="roof" then return "roof" end
    if role=="field" or surface[family] then return "ground" end
    if family=="trench" or family=="crater" or family=="foxhole" then return "stamps" end
    if family=="truck" then return "scenery" end
    assert(body[role],"unknown scenery role "..tostring(role))
    return "over"
end
local function less(a,b)
    if a.pass~=b.pass then return pass[a.pass]<pass[b.pass] end
    if a.z~=b.z then return a.z<b.z end
    if a.instance~=b.instance then return a.instance<b.instance end
    return a.slot<b.slot
end

-- Compile on a scene or visibility revision, never per ground tile or frame.
-- The legacy consumers still own submission until U1-U3. The live adapters
-- below ground.lua use this same depth policy without serializing M2 at runtime.
function M.resolve(placements, tiles, view, overlays)
    local objects,visible,rows = {},{},{}
    for _,obj in ipairs(placements) do
        local id = obj.physical.instance
        assert(not objects[id],"duplicate instance "..id)
        objects[id]=obj
    end
    for _,tile in ipairs(tiles) do
        for _,id in ipairs(tile) do
            assert(objects[id],"unknown tile instance "..id)
            visible[id]=true
        end
    end
    local function emit(id,part,slot,layer,alpha)
        local spec = layers[layer]
        rows[#rows+1]={instance=id,role=part.role,slot=slot,part=part,layer=layer,
            pass=spec[1],z=spec[2],alpha=alpha}
    end
    for id in pairs(visible) do
        local obj, state = objects[id], view[id] or {}
        local slots,shadow = {},false
        for _,part in ipairs(obj.parts) do
            -- M2's stable part ID ends with a numeric slot. Lexical order
            -- alone would put bridge cap 10 ahead of deck 2.
            local slot=tonumber(part.id:match("/(%d+)$"))
            assert(slot and part.id==id.."/"..part.role.."/"..slot,"invalid part "..part.id)
            assert(not slots[slot],"duplicate part "..part.id)
            slots[slot]=true
            local layer=band(obj.id,part.role)
            local alpha=1
            if part.role=="shadow" then
                assert(not shadow,"duplicate shadow "..id)
                shadow=true
            elseif layer=="roof" then
                local _,tint=M.roof_alpha(state.state or 1,state.inside,state.fade,1)
                alpha=tint
            elseif layer=="canopy" then
                alpha=state.opacity or (state.inside and .14 or 1)
            end
            assert(alpha>=0 and alpha<=1,"invalid opacity "..id)
            if alpha>0 then emit(id,part,slot,layer,alpha) end
        end
    end
    for _,id in ipairs(overlays or {}) do
        assert(not objects[id],"duplicate overlay "..id)
        objects[id]=true
        emit(id,{role="overlay",id=id},0,"overlay",1)
    end
    table.sort(rows,less)
    return rows
end
return M
