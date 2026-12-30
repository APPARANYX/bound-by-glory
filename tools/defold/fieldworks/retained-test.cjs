// Exercise the installed terrain module with the real stamp layout. The host
// records buffers and texture lifetimes, never rasterizes a replacement image.
const assert = require('node:assert/strict');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');

module.exports = function retained(read, setup) {
  const collection = read('main.collection');
  const depth = id => {
    const prefix = 'id: "' + id + '" prototype:';
    assert.equal(collection.split(prefix).length, 2, id);
    return Number(collection.split(prefix)[1].match(/position\s*\{[^}]*?z:\s*([\d.]+)/)[1]);
  };
  const order = ['soil', 'pits', 'fieldworks', 'contact', 'remnants', 'caps', 'canopies'].map(depth);
  assert.deepEqual(order, [0.03, 0.032, 0.035, 0.044, 0.048, 0.252, 0.26]);
  assert.match(read('canopies.material'), /tags: "roof"/);
  assert.match(read('canopies.mesh'), /textures: "\/breakables.png"/);
  assert.match(read('view.script'), /require\("breakables"\).update\(now, s.frame.men\)/);
  assert(setup.worldStamps.length > 0);
  const stamps = setup.worldStamps.map(row => {
    assert.equal(row.length, 9);
    assert(row.every(Number.isFinite));
    return '{' + row.join(',') + '}';
  });
  const source = `
local enabled, creates, updates = {}, 0, 0
local mesh
hash=function(name) return name end
graphics={TEXTURE_TYPE_2D=1,TEXTURE_FORMAT_RGBA=2}
vmath={vector4=function(...)return {...} end}
msg={post=function(id,action) enabled[id]=action=="enable" end}
go={set=function()end, get=function(id,key) assert(key=="vertices") return id end}
buffer={
  VALUE_TYPE_FLOAT32=3,
  create=function(n) return {n=n,position={},texcoord0={}} end,
  get_stream=function(b,k) return b[k] end
}
resource={
  create_texture=function(name,info,pixels)
    assert(info.width==2048 and info.height==2048 and pixels==1)
    creates=creates+1
    return name
  end,
  set_texture=function(name,info,pixels)
    assert(name=="/braid/world_base.texturec" and pixels==2)
    updates=updates+1
  end,
  set_buffer=function(name,b) assert(name=="pits#mesh") mesh=b end
}
local world=(function()
${read('world.lua')}
end)()
local base,pits="soil#mesh","pits#mesh"
local list={${stamps.join(',')}}
assert(world.reset({size=${setup.size},worldStamps=list})==world)
assert(enabled[pits] and not enabled[base])
assert(mesh.n==6*#list and #mesh.position==3*mesh.n and #mesh.texcoord0==2*mesh.n)
for _,v in ipairs(mesh.texcoord0) do assert(v>0 and v<1) end
for i,s in ipairs(list) do
    local n=(i-1)*18
    for _,zoom in ipairs({1,8,16,32}) do
        local x=(mesh.position[n+1]+mesh.position[n+7])/2+512
        local z=(mesh.position[n+2]+mesh.position[n+8])/2+512
        assert(math.abs(x*${setup.size}/1024-s[1])*zoom<.001)
        assert(math.abs(z*${setup.size}/1024-s[2])*zoom<.001)
    end
end
assert(not pcall(world.upload,1,512,512))
world.upload(1,2048,2048)
assert(enabled[base])
assert(world.reset({size=500})==nil and not enabled[base] and not enabled[pits])
assert(world.reset({size=1000,worldStamps={}})==world and not enabled[pits])
world.upload(2,2048,2048)
assert(creates==1 and updates==1 and enabled[base])
-- Two adjacent strips alternate their horizontal UVs but never mirror their geometry.
world.reset({size=1024,worldStamps={{512,512,10,4,0,848,940,382,224},{512,512,-10,4,0,848,940,382,224}}})
for i=1,18 do assert(mesh.position[i]==mesh.position[i+18]) end
local uv=mesh.texcoord0
assert(uv[1]<uv[3] and uv[13]==uv[3] and uv[15]==uv[1] and uv[2]==uv[14])
`;
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  if (lauxlib.luaL_dostring(L, to_luastring(source))) throw Error(to_jsstring(lua.lua_tostring(L, -1)));
  console.log('Retained layers, stamp positions, strip orientation, texture reuse and reset passed');
};
