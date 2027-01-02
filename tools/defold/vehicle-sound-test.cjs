// The same Lua mixer as the game, with a recording listener. Every submission replaces the entire loop set.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8');
const live = read('live.script');
assert.match(
  live,
  /vehicle_sound\.update\(heard, truck_states, now, ear, booms\)/,
  'truck mix missing from draw'
);
assert.doesNotMatch(live, /snd\.tanks\(/, 'a second submission would cancel the other vehicle loops');
assert.match(live, /local truck_states = trucks\.on and not range\.on and trucks\.states\(alpha\)/);
assert.match(live, /s\.sound_on and L and not \(s\.paused or s\.menu or s\.frame\.ended\)/);
assert.match(live, /local function set_tanks\(self, view\)\s+vehicle_sound\.reset\(\)/);
const modules = ['tank_sound', 'destruction', 'trucks', 'truck_sound', 'vehicle_sound'];
for (const name of modules)
  assert.ok(read('live.cjs').includes("'" + name + ".lua'"), 'missing export ' + name);

const L = lauxlib.luaL_newstate();
lualib.luaL_openlibs(L);
const run = code => {
  if (lauxlib.luaL_dostring(L, to_luastring(code))) throw Error(to_jsstring(lua.lua_tostring(L, -1)));
  return to_jsstring(lua.lua_tostring(L, -1));
};
const names = run(`
  ${modules.map(name => 'package.preload["' + name + '"] = function(...) ' + read(name + '.lua') + '\nend').join('\n')}
  local calls, requested, plays, loops = 0, {}, {}, {}
  package.preload.listen = function() return {
    want = function(names) for _,name in ipairs(names) do requested[name] = true end end,
    tanks = function(p,l)
      calls, plays, loops = calls+1, p, {}
      for _,v in ipairs(l) do
        assert(not loops[v[1]] and requested[v[2]], "duplicate key or unknown clip "..v[1])
        assert(v[3]>0 and v[3]<=1 and math.abs(v[4])<=.85 and v[5]>.45 and v[5]<1.6 and v[6]>=900)
        loops[v[1]]=v
      end
    end
  } end
  math.atan2 = math.atan2 or math.atan
  package.preload.state = function() return {} end
  package.preload.tanks = function() return {crew=function() return nil end,
    spec=function() return {side="us",class="medium"} end} end
  local sound=require "vehicle_sound"
  local ear={x=0,z=0,alt=6,rot=0}
  local t={id="unit",kind="Sherman",x=0,z=0,left=0,right=0,crew={shots=0}}
  local k={id="unit",side="ge",x=3,z=0,v=0,roll=0,wreck=false}
  local now=0
  local function tick(armor,trucks,mute)
    now=now+.125
    local before=calls
    local listener=ear
    if mute then listener=nil end
    sound.update(armor,trucks,now,listener)
    assert(calls<=before+1,"two loop submissions")
  end
  local function count(tab) local n=0; for _ in pairs(tab) do n=n+1 end; return n end
  local function clip(name)
    for _,v in pairs(loops) do if v[2]=="tank/truck-"..name.."-01.mp3" then return v end end
  end
  tick(nil,nil)
  tick(nil,{})
  tick(nil,{k},true)
  assert(calls==0 and not next(requested))
  tick(nil,{k})
  assert(count(requested)==7 and count(loops)==1 and clip("engine-idle-ge"))
  local idle=clip("engine-idle-ge")
  assert(idle[4]>0 and #plays==0)
  ear.rot=math.pi
  tick(nil,{k})
  assert(clip("engine-idle-ge")[4]<0)
  k.x=100
  tick(nil,{k})
  assert(clip("engine-idle-ge")[3]<idle[3] and clip("engine-idle-ge")[6]<idle[6])
  k.x=500
  tick(nil,{k})
  assert(not next(loops))
  k.x,ear.rot=0,0
  local function drive(v)
    for _=1,12 do k.roll=k.roll+v*.125;tick(nil,{k}) end
    assert(#plays==0)
    return clip("engine-move-ge"),clip("road")
  end
  -- The wheels can turn backwards while k.v still reports forward throttle.
  k.v=3
  local crawl,back=drive(-1.2)
  k.v=0
  local cross,road=drive(4.5)
  local cruise,fast=drive(12)
  assert(crawl[3]<cross[3] and cross[3]<cruise[3] and crawl[5]<cross[5] and cross[5]<cruise[5])
  assert(back[5]<road[5] and road[5]<fast[5] and back[3]<road[3] and road[3]<fast[3])
  tick(nil,{k})
  assert(not clip("road") and clip("engine-move-ge")[3]<cruise[3])
  drive(0)
  assert(clip("engine-idle-ge") and count(loops)==1)
  tick({t},{k})
  assert(clip("engine-idle-ge") and loops.unitidle and count(loops)==2)
  local before=calls
  sound.update({t},{k},now+.04,ear,{{x=0,z=0,kind="he",n=1}})
  assert(calls==before,"resubmitted between samples")
  tick({t},{})
  assert(#plays==1 and plays[1][1]:find("tank-shell-burst",1,true),"dropped a tank hit between samples")
  assert(count(loops)==1 and loops.unitidle,"invisible truck still audible")
  tick({t},nil)
  assert(count(loops)==1 and loops.unitidle,"range muted tank")
  tick(nil,{k})
  assert(count(loops)==1 and not loops.unitidle,"truck-only scene retained tank")
  k.wreck,k.destroyedAt=true,now
  tick(nil,{k})
  assert(#plays==1 and plays[1][1]=="tank/truck-destroyed-01.mp3" and plays[1][5]>0)
  assert(clip("wreck-fire") and count(loops)==1)
  tick(nil,{k})
  assert(#plays==0 and clip("wreck-fire"))
  tick(nil,{k},true)
  assert(not next(loops))
  tick(nil,{k})
  assert(#plays==0 and clip("wreck-fire"),"replayed death on resume")
  now=k.destroyedAt+25
  tick(nil,{k})
  assert(#plays==0 and not next(loops))
  k.wreck,k.roll,k.v,k.side=false,0,0,"us"
  tick(nil,{k})
  assert(clip("engine-idle-us") and count(loops)==1)
  tick(nil,nil)
  assert(not next(loops))
  -- Real trucksFrame records, including a death behind fog and a replacement with a new id.
  local view=require "trucks"
  local old={"ge-truck1",1,0,0,0,0,0,0,0,0,0,1,"--------"}
  local new={"ge-truck2",1,0,0,0,0,0,0,0,0,0,1,"--------"}
  local function frame(rows)
    view.take({t=rows})
    tick(nil,view.states(.5))
  end
  frame({old})
  assert(clip("engine-idle-ge"))
  old[12]=0
  frame({old})
  assert(not next(loops))
  old[9],old[10],old[12]=1,now,1
  frame({old})
  assert(#plays==0 and clip("wreck-fire"))
  now=now+60
  frame({old,new})
  assert(#plays==0 and count(loops)==1 and loops["truck/ge-truck2/idle"])
  sound.reset()
  local armor,trucks={},{}
  for i=1,6 do armor[i]={id=tostring(i),kind="Sherman",x=i,z=0,left=0,right=0,crew={shots=0}} end
  for i=1,8 do trucks[i]={id=tostring(i),side="us",x=i,z=0,v=0,roll=0} end
  tick(armor,trucks)
  assert(loops["truck/1/idle"][5]~=loops["truck/2/idle"][5],"engines in lockstep")
  for _,row in ipairs(armor) do row.left,row.right=.04,.04 end
  for _,row in ipairs(trucks) do row.roll=.55 end
  tick(armor,trucks)
  assert(count(loops)==42,"lost layers in mixed convoy")
  for _,row in ipairs(trucks) do row.wreck,row.destroyedAt=true,now end
  tick(armor,trucks)
  assert(#plays==8 and clip("wreck-fire") and loops["1idle"] and not clip("road"))
  sound.reset()
  assert(not next(loops))
  return table.concat(require("truck_sound").clips(),",")
`).split(',');
const catalog = JSON.parse(read('../../Assets/audio/combat-sfx-manifest.json')).groups.vehicles;
const declared = Object.values(catalog)
  .flatMap(c => c.files)
  .filter(f => f.startsWith('vehicles/truck-'));
assert.deepEqual(names.sort(), declared.map(f => f.replace('vehicles/', 'tank/')).sort());
// Fire starts before Defold deletes the old engine and road components.
const files = {};
require('./project.cjs')((name, data) => (files[name] = data), { pixels: 1024 }, [], true);
for (const key of ['max_component_count', 'max_sound_sources', 'max_sound_buffers']) {
  const limit = Number(files['game.project'].match(new RegExp(key + ' = (\\d+)'))[1]);
  assert.ok(limit >= 48 + 42 + 8, 'small native sound limit ' + key);
}
console.log(
  'Vehicle sound: trucks alone, armor, mixed convoy (42 loops), range, visibility, mute, reset and wreck passed'
);
