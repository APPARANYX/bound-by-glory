-- Allocate a stable slot per feature, including one shadow quad. Retire a
-- broken slot with degenerate triangles. Only changed layers are uploaded.
local M = {}
local body, top, scale, owner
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
        quad(t,i+t.capacity,t.rows[i],false)
    end
    t.dirty={}
    resource.set_buffer(t.target,t.buf)
    msg.post(t.url,"enable")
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
    for _,r in ipairs(delta) do
        local id=r[1]
        if not r[2] then
            local ref=owner[id]
            if ref then
                for i=ref.first,ref.last do
                    ref.layer.rows[i]=nil
                    ref.layer.dirty[i]=true
                end
                owner[id]=nil
            end
        else
            local t=r[2]>=5 and top or body
            -- Keep the texture density of long rows. All pieces retire together.
            local span = r[2]==3 and 4.2 or r[2]==4 and 14
            local count = span and math.max(1,math.floor(.5+r[5]/(span*r[6]))) or 1
            owner[id]={layer=t,first=t.count+1,last=t.count+count}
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
end
function M.reset(frame,ppm)
    scale,owner=ppm,{}
    body,top=layer("remnants"),layer("caps")
    msg.post(contact,"disable")
    M.apply(frame.breakables,frame.contact)
end
return M
