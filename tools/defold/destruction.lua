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
    if anim=="cookoff" or anim=="he" then
        -- Brief flash, expansion, fire breaking through smoke, then a drifting tail.
        -- Blend neighbouring exposures instead of snapping between four stills.
        local u=t<.11 and t/.11 or t<.39 and 1+(t-.11)/.28 or math.min(3,2+(t-.39)/.34)
        local f=math.floor(u)
        local mix=u-f
        local width=size*(.59+.82*math.sqrt(t))
        local opacity=math.min(1,(1-t)*2.4)
        x,y=x+size*.10*t*t,y+size*.14*t*t
        put(out,key,anim,f,x,y,a,width,opacity*math.sqrt(1-mix),9.6)
        if mix>0 then put(out,key.."fade",anim,f+1,x,y,a,width,opacity*math.sqrt(mix),9.7) end
        return
    end
    local f=t<.075 and 0 or t<.24 and 1 or t<.52 and 2 or 3
    local width=size*(.68+.55*math.sqrt(t))
    if anim=="ap" then
        local offset=width*({.10,.225,.26,.29})[f+1]
        x,y=x+offset*math.cos(a),y+offset*math.sin(a)
    end
    put(out,key,anim,f,x,y,a,width,math.min(1,1.95*(1-t)),9.6)
end
-- The battle's shells (tank_battle.lua): where each went off, kept apart from who fired it, the newest ROUNDS of them.
-- pool: {hits = {}, slot}; e: {at, x, z, kind, a, on}. Smoke is the battle's own cloud (fx.js), not drawn here.
local ROUNDS = 16
function M.add(pool, e)
    pool.slot = (pool.slot or 0) % ROUNDS + 1
    pool.hits[pool.slot] = e
end
function M.rounds(out, pool, now)
    for i = 1, ROUNDS do
        local hit = pool.hits[i]
        if hit then
            local age, id = now - hit.at, "hit" .. i
            if age >= 12 or age < -1 then pool.hits[i] = nil
            elseif age < 0 then -- its shell is still on the way, this tick
            elseif hit.kind == "ap" then
                -- Sparks off steel, brick and stone; from the ground, earth.
                if hit.on == "ground" or hit.on == "man" then burst(out, id, "frag", age, hit.x, hit.z, hit.a, 1.6, .4)
                else burst(out, id, "ap", age, hit.x, hit.z, hit.a, 3.2, .36) end
            else
                -- Satchels keep their ground mark, with the moving burst in the shared blast mesh.
                if not hit.satchel then
                    burst(out, id, "he", age, hit.x, hit.z, hit.a, 7 * (hit.size or 1), .86)
                end
                if hit.on == "ground" or hit.on == "man" then
                    put(out, id .. "hole", "crater", 0, hit.x, hit.z, hit.a, 3 * (hit.size or 1), math.min(.96, 12 - age), .2)
                end
            end
        end
    end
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
            hull=-st.heading,gun=-st.turret,mode=st.loss or "burn",side=st.throwSide or 1,land=st.land}
    end
    e.alive=not st.wreck
end
-- The last six seconds of fire fade out in both the picture and the mix.
function M.burnFade(age)
    if age<0 then return 0 end
    return math.max(0,math.min(1,(25-age)/6))
end

-- Heat on the steel, a fast dust front and sparks, then a wind-driven plume. Each part
-- has a fixed key and a closed-form pose: jumping ahead never replays the explosion.
local function fire(out,age,x,y,hull,length,toss)
    local fade=M.burnFade(age)
    if fade<=0 then return end
    local flicker=math.sin(17*age)+.55*math.sin(31*age)
    local flash=math.exp(-age*6)*(toss and 1 or .65)
    put(out,"light","heat",0,x,y,0,length*(1.4+flash*1.9),fade*(.44+.06*flicker+.7*flash),6.9)
    if toss and age<.29 then
        put(out,"glare","heat",0,x,y,0,length*2.7,.48*(1-age/.29)^2,9.95)
    end
    if age<.72 then
        local u=math.sqrt(age/.72)
        put(out,"dust","pressure",0,x,y,hull,length*(.5+u*(toss and 3.2 or 2.1)),(1-u*u)*.86,1.5)
    end
    if toss and age<.51 then
        local u=age/.51
        put(out,"sparks","sparks",0,x,y,hull,length*(.58+2.85*u*(2-u)),1-u*u,9.9)
    end
    local ignite=fade*math.min(1,age*4)
    for i=1,2 do
        local r=length*(i==1 and -.32 or .05)
        local dx,dy=x-r*math.sin(hull),y+r*math.cos(hull)
        local t=age*(i==1 and 7.2 or 8.65)+i+math.sin(age*4+i)*.22
        local f=math.floor(t)
        local mix=t-f
        local size=length*(.61+.046*math.sin(13*age+i*2)+.024*flicker)
        local a=i*2.4+math.sin(2.3*age+i)*.23
        put(out,"fire"..i,"flame",f%4,dx,dy,a,size,ignite*math.sqrt(1-mix),7+i*.2)
        put(out,"lick"..i,"flame",(f+1)%4,dx,dy,a,size,ignite*math.sqrt(mix),7.1+i*.2)
        -- Stagger emissions from the two fires. Never start with a fully formed smoke cloud.
        local cycle=(age-.22)*.32-(i-1)*.5
        if cycle>0 then
            local n=math.floor(cycle)
            local p=cycle-n
            local opacity=math.min(1,p*5)*math.min(1,(1-p)*2.3)
            put(out,"oil"..i,"soot",(n+i)%4,dx+p*(3.8+.42*math.sin(5*p+i)),dy+p*4.8,
                i*1.9+p*.78,length*(.42+1.25*p),fade*opacity*.87,8+i*.1)
        end
    end
    local p=(age*.84)%1
    put(out,"cinders","embers",0,x+2.3*p,y+3*p,hull+p*.6,length*(.75+.8*p),
        ignite*math.sin(p*math.pi)*.92,8.5)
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
    local burn=d.mode~="cold" and d.mode~="smolder"
    put(out,"char","scorch",0,x,y,d.hull,length*1.55,.95,.3)
    steel(out,"body",m.body,x,y,d.hull,length*m.body.span,2,1)
    local u=toss and math.min(1,age/1.12) or 0
    local h=4*u*(1-u)
    local a=d.gun+d.side*u*5.3
    -- Where the battle put it down, if it says.
    local lx,ly=d.side*length*.93,length*.43
    if d.land then lx,ly=d.land.x-d.x,d.land.z-d.z end
    local tx=x+lx*u
    local ty=y+ly*u
    local span=length*m.turret.span*(t.turret.size[2]+t.barrel.size[2]-4)/t.hull.size[2]
    if toss then
        put(out,"shade","scorch",0,tx,ty,a,span*(.78+.25*h),.64-.32*h,2.5)
        burst(out,"landing","frag",age-1.12,tx,ty,a,4,.55)
        burst(out,"boom","cookoff",age,x,y,0,length*1.94,1.09)
        put(out,"bits","shards",0,x,y,a*.12,length*(.5+math.min(age*3,1)),.9,.65)
    elseif burn then burst(out,"boom","he",age,x,y,0,length*1.1,.65) end
    steel(out,"turret",m.turret,tx,ty+2.1*h,a,span*(1+.24*h),h>0 and 9.85 or 3,1)
    if d.mode=="smolder" then
        -- Already burnt out at deployment. Two overlapping wisps, no
        -- initial blast, new kill event or looping destruction sound.
        for i=1,2 do
            local t=age*.21+i*.5
            local p=t-math.floor(t)
            local drift=math.sin(age*.63+i)*.34*p
            put(out,"ash"..i,"soot",(math.floor(t)+i)%4,x+p*3.6+drift,y+p*4.4,
                d.hull+i+p*.7,length*(.32+1.18*p),.63*math.sin(p*math.pi),8+i*.1)
        end
        put(out,"ember","embers",0,x,y,d.hull,length*.56,.20+.07*math.sin(age*2),7)
    elseif burn then fire(out,age,x,y,d.hull,length,toss) end
end
return M
