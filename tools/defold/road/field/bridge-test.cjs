// Run the shipped Lua menu, view and tile cache together. Stub only Defold's
// host APIs, unrelated renderers and the two JavaScript workers at their ports.
const fs = require('node:fs');
const path = require('node:path');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');

const source = name => fs.readFileSync(path.resolve(__dirname, '../..', name), 'utf8');
const host = `
local function noop() end
local function id(v) return v end
local function empty() return {} end
math.atan2 = math.atan
math.pow = function(a,b) return a ^ b end
unpack, hash = table.unpack, id
socket = {gettime=function() return 2 end}
window = {get_size=function() return 390,844 end}
msg = {url=id, post=noop}
go = {set=noop, set_position=noop, set_scale=noop, set_rotation=noop, set_parent=noop, delete=noop}
vmath = {vector4=function(...) return {...} end, vector3=function(x,y,z) return setmetatable({x=x,y=y,z=z},{__sub=id,__mul=id}) end,
    quat=empty, quat_rotation_z=id, rotate=function(_,v) return v end}
graphics, factory, sprite = {}, {create=empty}, {play_flipbook=noop}
resource = {create_texture=id, create_atlas=id, release=noop}
image = {load_buffer=function() return {width=512,height=512,buffer={}} end}

package.loaded.state = {
    scenarios={{id="meeting",force={squads=5}}}, exported={scenario="meeting",seed=7}, options={},
    fieldMode=true, paused=true, mobile=true, armor=2, trucks=3, touch={mx=0,mz=0},
    screen=function() return {w=1024,h=844*1024/390,full=true} end, css_px=function() return 1 end,
    flag=function(_,v) return v end, option=function() return "" end,
    switch_option=function() return "" end
}
for _, name in ipairs({"actors","tanks","tank_range","vehicle_sound","tank_battle","nests","trucks","fx",
    "water","crops","listen","perf","clock","fogmesh","fogpu"}) do
    package.loaded[name] = {KEYS={}, TICK=.1, reset=noop, prime=noop, now=noop, add=noop, stop=noop, take=noop,
        build=noop, tick=noop, frame=noop, output=noop, draw=noop, sky=noop, over=noop, shown_ids=empty, input=empty}
end
-- A pre-existing wreck smolders even after the old mission deadline.
do
    local smoke = (function()
${source('destruction.lua')}
    end)()
    local e, st = {}, {wreck=true, loss="smolder", destroyedAt=-16, x=0, z=0, heading=0, turret=0}
    local model = {metre=1, hull={size={0,6}}, turret={size={0,2}}, barrel={size={0,4}}}
    local piece = {key="steel", x=0, y=0, span=1}
    for _,now in ipairs({0,245}) do
        local out, seen = {}, {}
        smoke.step(e, st, now)
        smoke.draw(out, e, st, model, {body=piece,turret=piece}, now)
        for _,q in ipairs(out) do seen[q.anim]=true end
        assert(seen.steel and seen.soot and seen.embers and not seen.he and not seen.cookoff)
    end
end
package.loaded.field = (function()
${source('field.lua')}
end)()
package.loaded.ground = (function()
${source('ground.lua')}
end)()

-- Pass a token for each JSON payload. Decoding must give a separate table as
-- live.script derives its paint options from the worker options.
buffer={VALUE_TYPE_FLOAT32=1}
local art = (function()
${source('fx.lua').replace(/return M\s*$/, 'M.testLayer=layer; return M')}
end)()
package.loaded.fx.prepare_art = art.prepare_art
package.loaded.ground.art = art.art_arrived
local hullReady, hullRequests, uploads = false, 0, 0
resource.set_texture=function(_,size,pixels)
    assert(size.width==512 and pixels)
    uploads=uploads+1
end
local wire = {}
json = {encode=function(v) wire[#wire+1]=v return "t"..#wire end, decode=function(token)
    local val=assert(wire[tonumber(token:sub(2))])
    if type(val) ~= "table" then return val end
    local out={} for k,v in pairs(val) do out[k]=v end return out
end}
local script, command, request, opts, painter, report, hud, button, mark, levels, corners
sys = {load_resource=function(name)
    if name=="/data/page-paint.js" then return "paintWorker" end
    script=name
    return "battleFactory"
end}
html5 = {run=function(code)
    if code=="window.braidMenu.take()" then local q=command command=nil return q and json.encode(q) or "" end
    if code=="window.braidMenu.roadHeld() ? 1 : 0" then return button and "1" or "0" end
    local x,y,b = code:match("roadMark%(([^,]+),([^,]+),([^%)]+)%)")
    if x then mark={tonumber(x),tonumber(y),tonumber(b)} return end
    if code:find("roadFrame",1,true) then hud=json.decode(code:match("roadFrame%((t%d+)%)")) return end
    if code=="window.__braid_factory = battleFactory;void 0" then return end
    local battle = code:match("}%)%((t%d+)%)%s*;void 0$")
    if battle then opts=json.decode(json.decode(battle)) return end
    local packet = code:match("window.__braidW.postMessage%({r:(t%d+)}%)")
    if packet then request=json.decode(json.decode(packet)) return end
    local paint=code:match("^%(paintWorker%)%((t%d+)%)$")
    if paint then painter=json.decode(json.decode(paint)) return "worker" end
    local tile=code:match("window.__paint.paint%((t%d+)%)")
    if tile then
        local q=json.decode(json.decode(tile))
        if q.art then
            if q.art.name=="normandy-tide" then return json.encode({url="data:,AAAA",rev=0}) end
            assert(q.art.name=="higgins" and q.art.key=="higgins")
            hullRequests=hullRequests+1
            if not hullReady then return json.encode({need={}}) end
        end
        if q.L and q.layer=="ground" then levels[q.L]=true end
        return json.encode({url="data:,AAAA",rev=0})
    end
    if code:find("braidMenu.receive",1,true) then
        report=code:match("receive%((.*)%)")
        return report=="spawn" and "deploy" or "show"
    end
    if code:find("braidMenu.open",1,true) or code:find("braidMenu.hide",1,true) then return end
    error(code)
end}
`;

const checks = `
WEB_WORKER = true
send_fx = noop
local updateTiles = ground.update
ground.update = function(quad,dev) corners=quad updateTiles(quad,dev) end
ground.init("root","tile","top",true)
local g={field={phase="idle"},pad={},keys={},pointers={},fingers={},look={},steps=0}
local function menu(q)
    command=q
    field.update(g,submit,arrived,advance,reset,clear_input,mouse_lock,tick)
end
local boatY, wash = 0, nil
go.set=function(id,key,value)
    if key=="u_wake" then
        assert(id=="fxboat#mesh")
        wash=value
    end
end
go.get_position=function(id)
    assert(id=="/fxboat")
    return vmath.vector3(0,boatY,.043)
end
local place=go.set_position
go.set_position=function(p,id)
    if id=="/fxboat" then
        assert(p.x==0 and p.z==.043)
        boatY=p.y
    else place(p,id) end
end
local function frame(job)
    local cam={250,250,.7,.7}
    return {player=1,time=1,road=job,views={{c=cam},{c=cam}},pv={ahead=40}}
end
local function battle(job)
    g.ready=json.encode(frame(job))
    advance(g)
    assert(g.road==job and hud.label==job.label)
end
for _, n in ipairs({0,7,1.5,"1",false}) do
    menu({action="road",road=n})
    assert(not script and g.field.phase=="idle")
end
for n=1,6 do
    menu({action="road",road=n,side=1,armor=1})
    assert(script=="/data/road-battle.js" and opts.road==n and painter.road==n)
    assert((n==1) == (opts.beachArmor==true) and opts.beachArmor==painter.beachArmor)
    assert((n==1) == (opts.beachRange==true) and opts.beachRange==painter.beachRange)
    if n==1 then
        assert(opts.beachWaypoints==true and painter.beachWaypoints==true)
        assert(opts.beachRespawn==true and painter.beachRespawn==true)
    else
        assert(opts.beachWaypoints==nil and painter.beachWaypoints==nil)
        assert(opts.beachRespawn==nil and painter.beachRespawn==nil)
    end
    assert((n==1) == (opts.higgins==true) and opts.higgins==painter.higgins)
    assert(painter.__paint and not opts.__paint and not opts.armor and not opts.trucks)
    assert(s.paused and request.peek and not g.road)
    started(g,{setup={scenario="mission",seed=7,size=500,sides={0,1}},time=0,player=0,men={{250}}})
    menu()
    assert(request.field.side==0 and (n~=1 or hullRequests==1))
    g.ready="roster" menu()
    menu({action="field",side=1,id="us-s0-m1"})
    assert(request.field.side==0 and request.field.id=="us-s0-m1")
    g.ready="spawn" menu()
    if n==1 then
        for i=1,4 do
            assert(g.field.phase=="launch" and s.paused and request.field and s.frame.time==0)
            menu()
        end
        assert(uploads==1 and art.prepare_art("normandy-tide"))
        hullReady=true
        for i=1,8 do
            menu()
            if g.field.phase=="first" then break end
        end
        assert(uploads==2 and art.prepare_art("higgins",true))
        local verts,_,waiting=art.testLayer({{9,"normandy-tide",98,320,5}},2,2,1)
        assert(not waiting and #verts==48)
        for i=1,#verts,8 do
            local x,z=(verts[i]+512)/2-98,(verts[i+1]+512)/2-320
            assert(math.abs(x)==6.5 and (z==-6 or z==20))
            assert(verts[i+2]==92+x and verts[i+3]==z)
            assert(verts[i+4]>0 and verts[i+5]>0 and verts[i+6]==verts[i+7])
        end
    end
    assert(g.field.phase=="first" and not request.pl.engineer)
    local job={label="Clear wire",x=253,z=255}
    g.ready=json.encode(frame(job)) menu()
    assert(g.field.phase=="draw" and s.paused)
    levels, mark={}, nil
    draw(g,.5)
    assert(not mark)
    menu()
    assert(not g.field and not s.paused)

    -- Body and hull move the same distance on every presentation frame,
    -- including a late frame, camera turn and the last tick of the coast.
    if n==1 then
        for _,pair in ipairs({{60,59.55},{59.55,59.1},{.016,0},{0,0}}) do
            s.frame.fx={boatShift=pair,boatWash={14,1.4}}
            s.frame.views={{c={250,320+pair[1],.7,.7}},{c={250,320+pair[2],.7,.7}}}
            for _,alpha in ipairs({0,.125,.37,.5,.9,1,1}) do
                draw(g,alpha)
                assert(math.abs(wash[1]-(s.frame.time-(1-alpha)*.1))<.000001)
                assert(math.abs(wash[2]-boatY/s.ppm)<.000001 and wash[3]==wash[1]-14 and wash[4]==1.4)
                local _,z=camera(alpha)
                assert(math.abs(z-boatY/s.ppm-320)<.000001,"deck drift relative to camera")
            end
        end
        assert(boatY==0)
        s.frame=frame(job)
    end
    -- The camera rotates with the player. Invert the tile quad at the HUD's
    -- point to check that it still marks the worksite in world metres.
    for _,ahead in ipairs({40,20}) do
        s.frame.pv.ahead=ahead
        mark=nil
        local before=ground.painted
        for i=1,16 do draw(g,.5) end
        assert(ground.painted>before and levels[ahead==40 and 16 or 32])
        assert(mark and mark[3])
        for j,pos in ipairs({job.x,job.z}) do
            local bl,br,tl=corners[1][j],corners[2][j],corners[4][j]
            assert(math.abs(bl+mark[1]*(br-bl)+(1-mark[2])*(tl-bl)-pos)<.002)
        end
    end

    s.menu_shut=nil
    on_input(g,hash("E"),{pressed=true})
    assert(player_frame(g).rollRight and not player_frame(g).engineer)
    TICK_EARLY=true
    battle({label="Cut",ready=true})
    assert(request.pl.engineer and not request.pl.rollRight)
    on_input(g,hash("E"),{released=true})
    battle({label="Cut",working=true})
    assert(not request.pl.engineer)
    on_input(g,hash("pad_dright"),{pressed=true})
    battle({label="Cut",ready=true})
    assert(request.pl.engineer)
    on_input(g,hash("pad_dright"),{released=true})
    button=true
    battle({label="Cut",ready=true})
    assert(request.pl.engineer)
    battle({label="Clear",fuse=2})
    assert(not request.pl.engineer)
    button,TICK_EARLY=false,false
    battle({done=1,total=1})
    assert(not g.field)
    g.ready=json.encode({player=1,ended=true,time=12}) advance(g)
    assert(g.field and s.paused)
    menu()
    g.ready='{"ended":true,"winner":0,"time":12}'
    menu()
    assert(report=='{"ended":true,"winner":0,"time":12}')
end
assert(uploads==2)
menu({action="new",scenario="meeting",seed=7,side=1})
assert(script=="/data/battle.js" and not opts.road and not painter.road and not g.road)
assert(opts.armor==2 and opts.trucks==3 and opts.squads==5 and g.fieldSide==1)
g.keys.E,g.edges.rollRight=true,true
assert(player_frame(g).rollRight and not player_frame(g).engineer)
`;

const state = lauxlib.luaL_newstate();
lualib.luaL_openlibs(state);
if (lauxlib.luaL_dostring(state, to_luastring(host + source('live.script') + checks))) {
  throw new Error(to_jsstring(lua.lua_tostring(state, -1)));
}
console.log(
  'Six chapters, ground detail at two zooms, objective markers, controls, results and Quick Play passed.'
);
