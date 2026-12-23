-- Presentation only. Clock, headings and metres follow tanks.lua.
local M = {}
local function put(out, key, anim, f, x, y, a, size, alpha, layer)
    if alpha <= 0 then return end
    out[#out+1] = {part="d_"..key, anim=anim, frame=f, x=x, y=y, angle=a, w=size, h=size,
        alpha=math.min(1,alpha), layer=layer, destruction=true}
end
local function steel(out, part, m, x, y, a, size, layer, alpha)
    local c, s = math.cos(a), math.sin(a)
    put(out,part,m.key,0,x-size*(m.x*c+m.y*s),y-size*(m.x*s-m.y*c),a,size,alpha,layer)
end
local function burst(out, key, anim, age, x, y, a, size, life)
    if age < 0 or age >= life then return end
    local t=age/life
    local f=t<.075 and 0 or t<.24 and 1 or t<.52 and 2 or 3
    local width=size*(.68+.55*math.sqrt(t))
    if anim=="ap" then
        local offset=width*({.10,.225,.26,.29})[f+1]
        x,y=x+offset*math.cos(a),y+offset*math.sin(a)
    end
    put(out,key,anim,f,x,y,a,width,math.min(1,1.95*(1-t)),9.6)
end
-- Keep several slow smoke rounds per shooter. Never replay old counts on initial observation.
function M.step(e, st, now)
    local b=st.burst
    local n=b and b.n or 0
    if e.round and n<e.round then e.hits=nil end
    if e.round and n>e.round and b.x and b.z then
        e.hits=e.hits or {}
        e.slot=(e.slot or 0)%4+1
        e.hits[e.slot]={at=now,x=b.x,z=b.z,kind=b.ammo or "he",a=math.pi/2-(b.heading or st.turret)}
    end
    e.round=n
    if not st.wreck then e.dead=nil
    elseif not e.dead then
        e.dead={at=st.destroyedAt or (e.alive and now or now-60),x=st.x,z=st.z,
            hull=-st.heading,gun=-st.turret,mode=st.loss or "burn",side=st.throwSide or 1}
    end
    e.alive=not st.wreck
end
function M.draw(out,e,st,t,m,now)
    if e.hits then
        for i=1,4 do
            local hit=e.hits[i]
            if hit then
                local age,x,y=now-hit.at,hit.x-st.x,hit.z-st.z
                local id="hit"..i
                if age>=12 then e.hits[i]=nil
                elseif hit.kind=="smoke" then
                    for j=1,3 do
                        local a=2.094*j
                        local r=math.min(1,age*.6)
                        put(out,id..j,"screen",j-1,x+math.cos(a)*r*2+.32*age,y+math.sin(a)*r*2,
                            a+.06*age,1.6+7*r,math.min(.86,(12-age)*.45),9.2)
                    end
                elseif hit.kind=="ap" then
                    burst(out,id,"ap",age,x,y,hit.a,3.2,.36)
                    put(out,id.."chips","shards",0,x,y,hit.a,1.4,.78,.2)
                else
                    burst(out,id,"he",age,x,y,hit.a,7,.86)
                    put(out,id.."hole","crater",0,x,y,hit.a,3,.96,.2)
                end
            end
        end
    end
    local d=e.dead
    if not d then return end
    local age=math.max(0,now-d.at)
    local x,y=d.x-st.x,d.z-st.z
    local length=t.hull.size[2]/t.metre
    local toss=d.mode=="cookoff"
    local burn=d.mode~="cold"
    put(out,"char","scorch",0,x,y,d.hull,length*1.55,.95,.3)
    steel(out,"body",m.body,x,y,d.hull,length*m.body.span,2,1)
    local u=toss and math.min(1,age/1.12) or 0
    local h=4*u*(1-u)
    local a=d.gun+d.side*u*5.3
    local tx=x+d.side*length*.93*u
    local ty=y+length*.43*u
    local span=length*m.turret.span*(t.turret.size[2]+t.barrel.size[2]-4)/t.hull.size[2]
    if toss then
        put(out,"shade","scorch",0,tx,ty,a,span*(.78+.25*h),.64-.32*h,2.5)
        burst(out,"landing","frag",age-1.12,tx,ty,a,4,.55)
        burst(out,"boom","cookoff",age,x,y,0,length*1.94,1.09)
        put(out,"bits","shards",0,x,y,a*.12,length*(.5+math.min(age*3,1)),.9,.65)
    elseif burn then burst(out,"boom","he",age,x,y,0,length*1.1,.65) end
    steel(out,"turret",m.turret,tx,ty+2.1*h,a,span*(1+.24*h),h>0 and 9.85 or 3,1)
    if burn and age<25 then
        local fade=math.min(1,(25-age)/6)
        for i=1,2 do
            local r=length*(i==1 and -.32 or .05)
            local dx,dy=x-r*math.sin(d.hull),y+r*math.cos(d.hull)
            put(out,"fire"..i,"flame",(math.floor(age*11)+i)%4,dx,dy,i*2.4,length*.59,fade,7.1+i*.1)
            local p=(age*.29+i*.5)%1
            put(out,"oil"..i,"soot",(math.floor(age*.29+i*.5)+i)%4,dx+p*3,dy+p*3.7,
                i*1.9+p*.5,length*(.43+p),fade*math.sin(p*math.pi)*.83,8+i*.1)
        end
    end
end
return M
