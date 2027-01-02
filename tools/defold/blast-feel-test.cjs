// Camera-only regression. The synthetic cues below exist only in this host.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8');
const make = vm.runInNewContext(read('battle.js') + '\ncreateBlastFeel');
const m = { x: 3, z: 7 };
function sample(tag, d) {
  const b = { sounds: [], armor: { events: [] } };
  const e = { x: m.x + 0.6 * d, z: m.z - 0.8 * d };
  if (tag.satchel) b.armor.events.push({ ...e, kind: 'shell', n: 1, ...tag });
  else b.sounds.push({ ...e, kind: 'explosion', seq: 1, ...tag });
  const scan = make();
  const v = scan(b, m);
  assert.equal(scan(b, m), 0);
  const observe = make();
  assert.equal(observe(b, null), 0);
  assert.equal(observe(b, m), 0);
  return v;
}
const types = [{ frag: true }, { satchel: true }, { mortar: true }, { air: 'bombExplosion' }];
assert.deepEqual(
  types.map(t => sample(t, 0)),
  [0.58, 0.82, 1.1, 1.5]
);
for (let d = 0; d < 100; d++) {
  const values = types.map(t => sample(t, d));
  for (const [i, v] of values.entries()) {
    if (i && values[i - 1] > 0) assert(v > values[i - 1]);
    if (v > 0) assert(v > sample(types[i], d + 1));
    if (d >= 76) assert.equal(v, 0);
  }
}
assert.equal(sample({ demolition: true }, 10), sample({ satchel: true }, 10));
for (const tag of [{}, { kind: 'shot' }, { air: 'pass' }, { kind: 'air', air: 'bombExplosion' }])
  assert.equal(sample(tag, 0), 0);
const scan = make(),
  ring = { sounds: [{ ...m, seq: 1, kind: 'explosion', frag: true }] };
assert.equal(scan(ring, m), 0.58);
ring.sounds.shift();
for (let seq = 2; seq <= 8; seq++) ring.sounds.push({ ...m, seq, kind: 'explosion', frag: true });
assert.equal(scan(ring, m), 1.5);
assert.equal(scan(ring, m), 0);

// Run the actual bundle twice without audio. Add one presentation cue after
// the step, remove it before creating the packet. No changes to world state.
const exported = require('./export.cjs');
const source = require('./live.cjs').bundle({
  ...exported.labOptions('?general=off'),
  ...exported.scenarios().get('open-cover'),
  scenario: 'open-cover',
  destruction: true,
  trueFlight: true,
  seed: 7
});
const anchor = 'feel.scan(b);';
assert(source.includes(anchor));
const factory = vm.runInNewContext(
  source.replace(
    anchor,
    `
 if (input.cue) {
   const old=b.sounds;
   b.sounds=[{kind:'explosion',frag:true,seq:1,x:viewer().x,z:viewer().z}];
   ${anchor}
   b.sounds=old;
 } else { ${anchor} }
`
  )
);
const on = factory('{}'),
  off = factory('{"blastFeel":false}');
for (let i = 0; i < 120; i++) {
  const pl = { now: i * 100, mz: 1 };
  if (!i) Object.assign(pl, { next: true, id: 'us-s0-m1' });
  const request = JSON.stringify({ pl, views: 2, fog: 95, cue: i === 2 });
  const a = JSON.parse(on(request)),
    c = JSON.parse(off(request));
  if (i === 2) assert.deepEqual(a.feel, { k: [], m: [], b: 0.58 });
  assert.equal(c.feel?.b, undefined);
  if (a.feel?.b) {
    delete a.feel.b;
    if (!a.feel.k.length && !a.feel.m.length) delete a.feel;
  }
  assert.deepEqual(a, c, 'unexpected packet difference ' + i);
}

// Exercise both input and display clocks, including crossing a second, frame
// rate independence, small-screen coverage, player change and recovery.
const src = read('live.script');
const L = lauxlib.luaL_newstate();
lualib.luaL_openlibs(L);
const program = `
local now=0
local socket={gettime=function()return now end}
local window={get_size=function()return 320,640 end}
local vmath={vector4=function(...)return {...}end}
local function css_px()return 1 end
local function clamp(x,a,b)return math.min(b,math.max(a,x))end
local HIT_FEEL=true
local s={fps=true,camrot=0,frame={player=1}}
local self={feel={at=0,marks={},shake=0,grey=0}}
${src.slice(src.indexOf('local function decay_feedback'), src.indexOf("-- The new battle's first look"))}
${src.slice(src.indexOf('local HITS = 8'), src.indexOf('local function medic_at'))}
local function burst(v)
 take_frame(self,{player=1,pv={},feel={k={},m={},b=v}})
end
local function neutral()
 local f,_,blue=feel_at(self)
 assert(f[1]==0 and f[2]==0 and f[3]==1 and f[4]==0 and blue==0)
end
neutral()
for _,rate in ipairs({30,60,120}) do
  local start=now
  burst(1.5)
  burst(1.5)
  assert(self.feel.kick==1.5 and self.feel.wash==1 and #self.feel.marks==0)
  for i=0,rate*2 do
    now=start+i/rate
    local f,_,blue=feel_at(self)
    assert(math.abs(f[1])<=11.521 and math.abs(f[2])<=11.521 and f[4]==blue)
    assert(2*math.abs(f[1])<=320*(f[3]-1)+.0001 and 2*math.abs(f[2])<=640*(f[3]-1)+.0001)
    if i==rate then assert(f[3]==1 and math.abs(blue-math.exp(-1/.43))<.0001)end
  end
  neutral()
end
burst(1)
take_frame(self,{player=2,pv={}})
neutral()
burst(1)
s.paused=true
neutral()
s.paused=false
burst(1)
s.fps=false
neutral()
s.fps=true
take_frame(self,{player=1,pv={},feel={k={{.4,.45}},m={}}})
local f,_,blue=feel_at(self)
assert(blue==0 and f[4]==.45 and f[3]==1.01)
`;
if (lauxlib.luaL_dostring(L, to_luastring(program)) !== lua.LUA_OK)
  throw Error(to_jsstring(lua.lua_tostring(L, -1)));
assert.match(src, /medic\.z = blue/);
assert.match(read('fx/composite.fp'), /vec3\(0\.76, 0\.91, 1\.06\), u_medic\.z/);
console.log(
  'Blast feedback: 4 profiles, 100 distances, muted packet parity over 120 ticks, 30/60/120 Hz recovery and controls passed'
);
