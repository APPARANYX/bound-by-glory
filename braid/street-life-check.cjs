const assert = require('node:assert/strict');
const make = require('./landscapes.js');
const Terrain = require('./terrain.js');
const life = require('./street-life.js');
const {createCanvas,loadImage} = require('@napi-rs/canvas');
const clear = life({options:{}});
const winter = life({options:{season:'winter'}});
const rain = life({options:{weather:'rain'}});
for (const kind of ['urban-village','urban-town','metropolitan','station','port']) {
  const layouts = new Set();
  for (let seed=1;seed<=8;seed++) {
    const map = make(kind,seed), terrain = Terrain.create(map);
    terrain.free(250,250,1); // Initialize the lazy terrain index before comparing snapshots.
    const before = JSON.stringify(map);
    const props = clear.plan(terrain);
    assert.ok(props.length);
    assert.equal(clear.plan(terrain),props);
    assert.deepEqual(clear.plan(Terrain.create(make(kind,seed))),props);
    layouts.add(JSON.stringify(props));
    const doors = terrain.features.filter(b=>b.type==='building').flatMap(b=>b.doors);
    for (const {x,z,w} of props) {
      assert.ok(terrain.free(x,z,w/2+0.07));
      for (const d of doors) {
        assert.ok(Math.hypot(x-d.x,z-d.z)>=1.85+w/2);
        assert.ok(Math.hypot(x-d.ox,z-d.oz)>=1.35+w/2);
      }
      for (const b of terrain.scenery.blocks || []) for (const {from,to} of b.lanes) {
        const dx=to[0]-from[0], dz=to[1]-from[1];
        const u=Math.max(0,Math.min(1,((x-from[0])*dx+(z-from[1])*dz)/(dx*dx+dz*dz)));
        assert.ok(Math.hypot(x-from[0]-u*dx,z-from[1]-u*dz)>=1.5+w/2);
      }
    }
    assert.ok(!winter.plan(terrain).some(p=>['line',0,1,2,3,4,8,12,15].includes(p.id)));
    assert.ok(!rain.plan(terrain).some(p=>['line',1].includes(p.id)));
    assert.ok(JSON.stringify(map)===before);
  }
  assert.equal(layouts.size,8);
  console.log(kind,'8 layouts passed');
}

async function motion() {
  const map = Terrain.create(make('metropolitan',7));
  const {x,z} = clear.plan(map).find(p=>p.id==='line');
  const sheet = await loadImage(require.resolve('./sprites/terrain/normandy-life.webp'));
  global.Image = function () {
    const c = createCanvas(sheet.width,sheet.height);
    c.naturalWidth=c.width;
    c.naturalHeight=c.height;
    c.getContext('2d').drawImage(sheet,0,0);
    Object.defineProperty(c,'src',{set(){ c.onload(); }});
    return c;
  };
  function frame(layer,time,ppm=48) {
    const c=createCanvas(256,256);
    const view={ppm,w:256,h:256,x0:x-128/ppm,z1:z+128/ppm};
    layer.paint(c.getContext('2d'),(a,b)=>[128+(a-x)*ppm,128+(z-b)*ppm],view,map,time);
    return Buffer.from(c.data());
  }
  const still=life({options:{},still:true});
  assert.ok(frame(clear,0).some(Boolean));
  assert.deepEqual(frame(clear,1),frame(clear,1));
  assert.notDeepEqual(frame(clear,0),frame(clear,1));
  assert.deepEqual(frame(still,0),frame(still,1));
  assert.ok(!frame(life({options:{},mobile:true}),1,9).some(Boolean));
  console.log('motion, pause, reduced motion and mobile culling passed');
}
motion().catch(err=>{console.error(err);process.exitCode=1;});
