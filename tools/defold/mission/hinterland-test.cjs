'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { createCanvas, loadImage, DOMMatrix } = require('@napi-rs/canvas');
const H = require('./hinterland.js'), P = require('./hinterland-paint.js');
const validPoint = p => p.length === 2 && p.every(n => Number.isFinite(n) && n >= 0 && n <= H.SIZE);
const area = pts => Math.abs(pts.reduce((v,p,i) => {
  const q=pts[(i+1)%pts.length];return v+p[0]*q[1]-p[1]*q[0];
},0))/2;
const unique = items => assert.equal(new Set(items.map(o=>o.id)).size,items.length);
const a = H.generate(107), b=H.generate(107);
assert.deepEqual(a,b,'same seed must reproduce identical geography');
assert.notDeepEqual(a.roads,H.generate(108).roads,'different seeds change geography');
for (const m of [a, H.generate(0), H.generate(1), H.generate(2026), H.generate(4294967295)]) {
  assert.equal(m.size,5000);assert.equal(m.version,2);
  assert.ok(m.parcels.length>600&&m.parcels.length<1800);
  assert.equal(m.settlements.length,25);assert.equal(m.markers.length,12);
  assert.deepEqual(m.markers.map(o=>o.id),[...'ABCDEFGHIJKL']);
  assert.ok(m.settlements.some(s=>!m.markers.some(p=>p.x===s.x&&p.y===s.y)));
  assert.ok(m.markers.some(p=>!m.settlements.some(s=>p.x===s.x&&p.y===s.y)));
  for(const list of [m.parcels,m.hedges,m.roads,m.settlements,m.farms,m.markers]) unique(list);
  for(const o of [...m.parcels,...m.hedges,...m.roads]){
    assert.ok(o.points.length>=2&&o.points.every(validPoint),o.id);
  }
  const total=m.parcels.reduce((n,p)=>n+area(p.points),0);
  assert.ok(Math.abs(total-25e6)<25000, 'field coverage '+total);
  for(const s of [...m.settlements,...m.farms]){
    assert.ok(validPoint([s.x,s.y])&&s.local.every(validPoint));
    assert.ok(s.buildings.every(b=>validPoint([b.x,b.y])&&b.w>0&&b.h>0));
    assert.ok(s.orchard.every(b=>validPoint([b.x,b.y])&&b.r>0));
  }
  assert.equal(m.waterways.length,6);
  assert.equal(m.waterways[0].kind,'river');
  assert.ok(m.waterways.slice(1).every(w=>w.kind==='stream'&&m.waterways[0].points.some(p=>JSON.stringify(p)===JSON.stringify(w.points.at(-1)))));
  for(const list of [m.waterways,m.ponds,m.bridges,m.lanes])unique(list);
  for(const o of [...m.waterways,...m.ponds,...m.lanes])assert.ok(o.points.every(validPoint));
  assert.ok(m.bridges.length>0&&m.bridges.every(b=>validPoint([b.x,b.y])&&b.width>0&&b.length>0&&Number.isFinite(b.angle)));
  assert.ok(m.lanes.length>0);
  for(const kind of ['hedge','stone','fence'])assert.ok(m.hedges.some(h=>h.kind===kind));
  assert.ok(m.markers.every(p=>validPoint([p.x,p.y])));
  // Visual road polylines use matching imaginary settlement endpoints.
  const seen=new Set([m.settlements[0].id]);
  for(let pass=0;pass<m.settlements.length;pass++) for(const r of m.roads){
    if(seen.has(r.from))seen.add(r.to);if(seen.has(r.to))seen.add(r.from);
  }
  assert.ok(m.settlements.every(s=>seen.has(s.id)));
  console.log('seed',m.seed,'parcels',m.parcels.length,'hedges',m.hedges.length,'roads',m.roads.length,
    'settlement clusters',m.settlements.length+m.farms.length,'markers',m.markers.length);
}
for(const seed of [-1,NaN,1.5,4294967296])assert.throws(()=>H.generate(seed));
const v1=H.generate(107,1);assert.equal(v1.version,1);assert.equal(v1.waterways,undefined);
assert.deepEqual(H.restore(H.snapshot(v1)).parcels,v1.parcels);
assert.deepEqual(H.restore(H.snapshot(a)).waterways,a.waterways);
const snap=H.snapshot(a);snap.markers[0].name='My Orchard';snap.markers[0].x=500;
const saved=H.restore(JSON.parse(JSON.stringify(snap)));
assert.equal(saved.edited,true);assert.deepEqual(saved.parcels,a.parcels);
assert.deepEqual(H.snapshot(saved),snap);assert.throws(()=>H.restore({...snap,version:99}));
assert.throws(()=>H.restore({...snap,markers:snap.markers.slice(0,6)}));
const broken=structuredClone(snap);broken.markers[0].x=-1;assert.throws(()=>H.restore(broken));
async function raster(){
  const art={},dir=path.resolve(__dirname,'../../../braid/sprites/terrain');
  const names=['terrain-normandy','normandy-village','normandy-grass','normandy-earth','normandy-wheat','normandy-woodland','normandy-crossings','normandy-spans','normandy-lanes'];
  // CI uses the exact repository campaign artwork. Local geometry-only checks
  // may supply an alternate directory containing those same sheets.
  const source=process.env.HINTERLAND_ART||dir;
  for(const k of names)art[k]=await loadImage(path.join(source,k+'.webp'));
  for(const view of [{width:700,height:700,x:2500,y:2500,scale:.13},{width:900,height:600,x:a.settlements[7].x,y:a.settlements[7].y,scale:1.1}]){
    const c=createCanvas(view.width,view.height),g=c.getContext('2d');
    P.draw(g,a,view,art,createCanvas,DOMMatrix);
    const bytes=g.getImageData(0,0,view.width,view.height).data;
    assert.equal(bytes.length,view.width*view.height*4);
    const samples=new Set();for(let i=0;i<bytes.length;i+=400)samples.add(bytes[i]+','+bytes[i+1]+','+bytes[i+2]);
    assert.ok(samples.size>100,'map raster has visible variation');
  }
  const crossing=a.bridges.find(b=>b.kind==='stone'&&b.x>300&&b.y>300&&b.x<4700&&b.y<4700);
  const view={width:900,height:600,x:crossing.x,y:crossing.y,scale:2.3,labels:false,terrainOnly:true};
  const base=createCanvas(view.width,view.height),motion=P.createMotion();
  const geometry=JSON.stringify(H.snapshot(a));
  P.draw(base.getContext('2d'),a,{...view,motion},art,createCanvas,DOMMatrix);
  assert.ok(motion.trees.length>0&&motion.trees.length<=160);
  assert.ok(motion.water.length>0&&motion.water.length<=320);
  const c=createCanvas(view.width,view.height),g=c.getContext('2d');
  function phase(t){
    g.setTransform(1,0,0,1,0,0);g.drawImage(base,0,0);P.paintMotion(g,a,view,art,motion,t);
    return c.toBuffer('image/png');
  }
  const f0=phase(0),f1=phase(1.4);
  assert.notDeepEqual(f0,f1,'animated river/tree artwork must change across timestamps');
  assert.deepEqual(f0,phase(0),'same time/view must reproduce identical artwork');
  assert.equal(JSON.stringify(H.snapshot(a)),geometry,'animation does not mutate save data');
  console.log('Motion raster passed: '+motion.trees.length+' tree crowns and '+motion.water.length+' bounded water glints');
  console.log('Landscape geometry, persistence and all non-browser art rasters passed.');
}
raster().catch(e=>{console.error(e);process.exitCode=1;});
