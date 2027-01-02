-- Allocate a stable slot per feature, including one shadow quad. Retire a
-- broken slot with degenerate triangles. Only changed layers are uploaded.
local M = {}
local body, top, scale, owner, depth
local crowns, cells, under, last_men, wind
local CELL = 16
local corners = {{0,0},{1,0},{1,1},{0,0},{1,1},{0,1}}
local function layer(name)
    local url = name.."#mesh"
    msg.post(url, "disable")
    return {url=url, target=go.get(url,"vertices"), count=0, capacity=0, rows={}, dirty={}}
end
local function quad(t, slot, row, shadow)
    local n = (slot-1)*6
    if not row or (shadow and row[12]==0 and row[13]==0) then
        for i=1,18 do t.p[n*3+i]=0 end
        for i=1,12 do t.uv[n*2+i]=0 end
        return
    end
    local x,z,w,h,a = row[3],row[4],row[5],row[6],row[7]
    local c,s = math.cos(a),math.sin(a)
    if shadow then x,z = x+row[12],z+row[13] end
    for _,corner in ipairs(corners) do
        local u,v = corner[1],corner[2]
        local dx,dz = (u-.5)*w,(v-.5)*h
        t.p[n*3+1],t.p[n*3+2],t.p[n*3+3] = (x+dx*c-dz*s)*scale-512,(z+dx*s+dz*c)*scale-512,0
        t.uv[n*2+1] = (row[8]+.5+u*(row[10]-1))/2048+(shadow and 2 or 0)
        t.uv[n*2+2] = 1-(row[9]+.5+(1-v)*(row[11]-1))/2048
        n=n+1
    end
end
local function upload(t)
    if not next(t.dirty) then return end
    if t.count>t.capacity then
        t.capacity = t.count + 16
        t.buf=buffer.create(t.capacity*12,{
            {name=hash("position"),type=buffer.VALUE_TYPE_FLOAT32,count=3},
            {name=hash("texcoord0"),type=buffer.VALUE_TYPE_FLOAT32,count=2}
        })
        t.p,t.uv=buffer.get_stream(t.buf,"position"),buffer.get_stream(t.buf,"texcoord0")
        for i=1,t.capacity do t.dirty[i]=true end
    end
    for i in pairs(t.dirty) do
        quad(t,i,t.rows[i],true)
        local r = t.rows[i]
        -- A tree's stationary ground shadow stays here. Its only visible
        -- crown is in the roof pass, above the actors.
        quad(t,i+t.capacity,r and not r[14] and r or nil,false)
    end
    t.dirty={}
    resource.set_buffer(t.target,t.buf)
    msg.post(t.url,"enable")
end
-- Only structural changes rebuild this spatial index. Lookup uses the same
-- visible, living roster as house roofs. Never consult hidden positions.
local function cell(x,z) return x + z*65536 end
local function index_trees()
    cells, last_men = {}, nil
    for i,r in pairs(crowns.rows) do
        local x,z,radius = r[3],r[4],r[14]
        for a=math.floor((x-radius)/CELL),math.floor((x+radius)/CELL) do
            for b=math.floor((z-radius)/CELL),math.floor((z+radius)/CELL) do
                local k=cell(a,b)
                cells[k]=cells[k] or {}
                table.insert(cells[k],i)
            end
        end
    end
end

local function foliage(i)
    local r = crowns.rows[i]
    local phase, amplitude, start, at = 0,0,1,0
    if r then
        phase = r[3]*.41 + r[4]*.17
        amplitude = math.min(.18,r[14]*.05)*wind
        start, at = r.from or 1, r.at or 0
        if r.occupied then start = -start end
    end
    local stream = crowns.foliage
    for j=(i-1)*24+1,i*24,4 do
        stream[j],stream[j+1],stream[j+2],stream[j+3] = phase,amplitude,start,at
    end
end

local function upload_trees()
    if not next(crowns.dirty) then return end
    index_trees()
    if crowns.count > crowns.capacity then
        crowns.capacity = crowns.count + 8
        crowns.buf=buffer.create(crowns.capacity*6,{
            {name=hash("position"),type=buffer.VALUE_TYPE_FLOAT32,count=3},
            {name=hash("texcoord0"),type=buffer.VALUE_TYPE_FLOAT32,count=2},
            {name=hash("foliage"),type=buffer.VALUE_TYPE_FLOAT32,count=4}
        })
        crowns.p=buffer.get_stream(crowns.buf,"position")
        crowns.uv=buffer.get_stream(crowns.buf,"texcoord0")
        crowns.foliage=buffer.get_stream(crowns.buf,"foliage")
        for i=1,crowns.capacity do crowns.dirty[i]=true end
    end
    for i in pairs(crowns.dirty) do
        quad(crowns,i,crowns.rows[i],false)
        foliage(i)
    end
    crowns.dirty={}
    resource.set_buffer(crowns.target,crowns.buf)
    msg.post(crowns.url,"enable")
end

-- When a man enters or leaves, start from the current opacity (including
-- a reversal in mid-fade). The GPU continues the roof curve between ticks.
function M.update(now,men)
    if not crowns or crowns.count==0 then return end
    go.set(crowns.url,"u_motion",vmath.vector4(now,scale,0,0))
    if men==last_men then return end
    last_men=men
    local seen,changed={},false
    for _,man in ipairs(men or {}) do
        if man and (man[7] or man[3])>0 then
            local x,z=man[1],man[2]
            local list=cells[cell(math.floor(x/CELL),math.floor(z/CELL))]
            if list then
                for _,i in ipairs(list) do
                    local r=crowns.rows[i]
                    local dx,dz=x-r[3],z-r[4]
                    if dx*dx+dz*dz <= r[14]*r[14] then seen[i]=true end
                end
            end
        end
    end
    local function fade(i,occupied)
        local r=crowns.rows[i]
        if not r then return end
        local target=r.occupied and .14 or 1
        local keep=.85 ^ (60*math.max(0,now-(r.at or 0)))
        r.from=target+((r.from or 1)-target)*keep
        r.occupied,r.at=occupied,now
        foliage(i)
        changed=true
    end
    for i in pairs(seen) do if not under[i] then fade(i,true) end end
    for i in pairs(under) do if not seen[i] then fade(i,false) end end
    under=seen
    if changed then resource.set_buffer(crowns.target,crowns.buf) end
end

local contact = "contact#mesh"
function M.apply(delta, triangles)
    if triangles then
        if #triangles == 0 then msg.post(contact, "disable")
        else
            require("fogmesh").fill("contact", go.get(contact,"vertices"), triangles, 2, scale, false)
            msg.post(contact, "enable")
        end
    end
    if not delta then return end
    for _,r in ipairs(depth and depth.features(delta) or delta) do
        local id=r[1]
        if not r[2] then
            local ref=owner[id]
            if ref then
                for i=ref.first,ref.last do
                    ref.layer.rows[i]=nil
                    ref.layer.dirty[i]=true
                end
                if ref.tree then
                    crowns.rows[ref.tree]=nil
                    crowns.dirty[ref.tree]=true
                    under[ref.tree]=nil
                end
                owner[id]=nil
            end
        else
            local t=r[2]>=5 and top or body
            -- Keep the texture density of long rows. All pieces retire together.
            local span = r[2]==3 and 4.2 or r[2]==4 and 14
            local count = span and math.max(1,math.floor(.5+r[5]/(span*r[6]))) or 1
            owner[id]={layer=t,first=t.count+1,last=t.count+count}
            if r[14] then
                crowns.count=crowns.count+1
                owner[id].tree=crowns.count
                crowns.rows[crowns.count]=r
                crowns.dirty[crowns.count]=true
            end
            for j=1,count do
                local piece=r
                if count>1 then
                    local w=r[5]/count
                    local u=(j-.5)*w-r[5]/2
                    piece={r[1],r[2],r[3]+u*math.cos(r[7]),r[4]+u*math.sin(r[7]),
                        w,r[6],r[7],r[8],r[9],r[10],r[11],r[12],r[13]}
                end
                t.count=t.count+1
                t.rows[t.count]=piece
                t.dirty[t.count]=true
            end
        end
    end
    upload(body)
    upload(top)
    upload_trees()
end
function M.reset(frame,ppm,policy)
    depth=policy
    scale,owner=ppm,{}
    local climate=frame.setup and frame.setup.climate or {}
    wind=climate.still and 0 or climate.weather=="storm" and 1.8 or 1
    crowns,cells,under,last_men=layer("canopies"),{},{},nil
    body,top=layer("remnants"),layer("caps")
    msg.post(contact,"disable")
    M.apply(frame.breakables,frame.contact)
end
return M
