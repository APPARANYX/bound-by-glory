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
// Use the painter's actual shoreline, independently of the drawing grid.
function checkLandscape(m){
  const water=m.waterways.map(w=>P.channelShape(w,m.seed,0)).concat(m.ponds.map(p=>p.points));
  const wet=(x,y)=>water.some(poly=>H.inside(poly,x,y));
  const summary=m.seed+' / ';
  const near=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1])<.01;
  for(const b of m.bridges){
    const c=Math.cos(b.angle),s=Math.sin(b.angle);
    const ends=[-1,1].map(k=>[b.x+k*c*b.length/2,b.y+k*s*b.length/2]);
    for(const q of ends)for(const edge of [-.5,0,.5]){
      assert.ok(!wet(q[0]-s*edge*b.width,q[1]+c*edge*b.width),summary+b.id+' wet abutment');
    }
    assert.ok(wet(b.x,b.y),summary+b.id+' misses water');
    assert.ok(m.roads.some(r=>ends.every(q=>r.points.some(p=>near(p,q)))),summary+b.id+' detached span');
  }
  for(const marker of m.markers){
    assert.ok(!wet(marker.x,marker.y),summary+marker.name+' in water');
  }
  const named=name=>m.markers.find(p=>p.name===name);
  const mill=named('Mill Pond'), orchard=named('Old Orchard');
  assert.ok(mill&&m.ponds.some(p=>p.points.some(([x,y])=>Math.hypot(x-mill.x,y-mill.y)<18)),summary+'pond label');
  assert.ok(orchard&&[...m.settlements,...m.farms].some(s=>s.orchard.some(o=>o.x===orchard.x&&o.y===orchard.y)),summary+'orchard label');
  for(const [name,kind] of [['Birch Copse','wood'],['Willow Meadow','meadow']]){
    const t=named(name);
    assert.ok(t&&m.parcels.some(f=>f.kind===kind&&H.inside(f.points,t.x,t.y)),summary+name);
  }
  for(const r of m.roads)for(const [id,p] of [[r.from,r.points[0]],[r.to,r.points.at(-1)]]){
    const s=m.settlements.find(o=>o.id===id);
    if(s) assert.ok(near([s.x,s.y],p),summary+r.id+' street disconnect');
  }
}

const a = H.generate(107), b=H.generate(107);
assert.deepEqual(a,b,'same seed must reproduce identical geography');
assert.notDeepEqual(a.roads,H.generate(108).roads,'different seeds change geography');
for (const m of [a, H.generate(0), H.generate(1), H.generate(2026), H.generate(4294967295)]) {
  checkLandscape(m);
  assert.equal(m.size,5000);assert.equal(m.version,3);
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
  const initial=JSON.stringify(m), layout=P.scenery(m);
  const distance=(x,y,a,b)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));
    return Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy);
  };
  const byId=new Map(m.parcels.map(f=>[f.id,f]));
  assert.ok(layout.ditches.length>0);
  for(const ditch of layout.ditches){
    const [left,right]=ditch.fields.map(id=>byId.get(id));
    assert.ok(left.kind!=='wood'&&right.kind!=='wood'&&(left.kind!==right.kind||left.tone!==right.tone));
    assert.ok(ditch.points.every(([x,y])=>layout.openGround(x,y,2.8-1e-6)),'ditch clearance');
  }
  const kinds=new Set(layout.props.map(o=>o.kind));
  assert.deepEqual([...kinds].sort(),Object.keys(require('./scenery-library').props).sort());
  for(const [i,o] of layout.props.entries()){
    assert.ok(layout.openGround(o.x,o.y,o.radius),'decoration clear of roads, lots, water and drives');
    assert.ok(layout.props.slice(0,i).every(q=>Math.hypot(q.x-o.x,q.y-o.y)>q.radius+o.radius),'no overlapping props');
    if(o.kind==='bale')assert.ok(m.parcels.some(p=>p.kind==='wheat'&&H.inside(p.points,o.x,o.y)));
  }
  if(m.seed===107)assert.deepEqual(P.scenery(b).props,layout.props,'repeatable scenery');
  console.log('Decorations',Object.fromEntries([...kinds].map(k=>[k,layout.props.filter(o=>o.kind===k).length])));
  const totalLots=[...m.settlements,...m.farms].reduce((n,s)=>n+s.buildings.length,0);
  assert.equal(layout.placed.length+layout.omitted,totalLots);
  const orchard=m.markers.find(p=>p.name==='Old Orchard');
  assert.ok(layout.sites.some(s=>s.orchard.some(o=>o.x===orchard.x&&o.y===orchard.y)),'marked orchard visible');
  assert.ok(layout.placed.filter(b=>b.drive).length>totalLots*.75);
  assert.equal(layout.omitted,0,'all original homes fit nearby');
  for(const lot of layout.placed){
    // Independent exhaustive geometry oracle for the conservative yard disks.
    assert.ok(layout.roadSegments.every(r=>distance(lot.x,lot.y,r.a,r.b)>=lot.radius+r.radius+2-1e-7),'yard setback');
  }
  for(const h of layout.hedges.filter(h=>h.kind==='fence'||h.kind==='stone')){
    for(let i=1;i<h.points.length;i++){
      const a=h.points[i-1],b=h.points[i],pad=(h.kind==='stone'?2.1:1.4)+Math.hypot(a[0]-b[0],a[1]-b[1])/2+1;
      assert.ok(layout.roadClear((a[0]+b[0])/2,(a[1]+b[1])/2,pad),'decorative boundary setback');
    }
  }
  assert.equal(JSON.stringify(m),initial,'art layout must not mutate seeded geography');
  console.log('visual lots',totalLots,'relocated',layout.moved,'omitted',layout.omitted);
  console.log('seed',m.seed,'parcels',m.parcels.length,'hedges',m.hedges.length,'roads',m.roads.length,
    'settlement clusters',m.settlements.length+m.farms.length,'markers',m.markers.length);
}
for(const seed of [-1,NaN,1.5,4294967296])assert.throws(()=>H.generate(seed));
const v2=H.generate(107,2);
assert.equal(v2.version,2);
assert.deepEqual(H.restore(H.snapshot(v2)).roads,v2.roads);
assert.throws(()=>H.restore({...H.snapshot(a),seed:undefined}));
const v1=H.generate(107,1);assert.equal(v1.version,1);assert.equal(v1.waterways,undefined);
assert.deepEqual(H.restore(H.snapshot(v1)).parcels,v1.parcels);
assert.deepEqual(H.restore(H.snapshot(a)).waterways,a.waterways);
const snap=H.snapshot(a);snap.markers[0].name='My Orchard';snap.markers[0].x=500;
const saved=H.restore(JSON.parse(JSON.stringify(snap)));
assert.equal(saved.edited,true);assert.deepEqual(saved.parcels,a.parcels);
assert.deepEqual(H.snapshot(saved),snap);assert.throws(()=>H.restore({...snap,version:99}));
assert.throws(()=>H.restore({...snap,markers:snap.markers.slice(0,6)}));
const broken=structuredClone(snap);broken.markers[0].x=-1;assert.throws(()=>H.restore(broken));
// The original map remains a stable reference even as conditions change.
const {version:legacyVersion,...legacyGeometry}=a;
const {version:newVersion,options:defaultSettings,...currentGeometry}=H.create(107);
assert.equal(newVersion,4);
assert.deepEqual(currentGeometry,legacyGeometry,'v4 default preserves the v3 landscape');
for(const [i,size] of H.choices.size.entries()){
  const region=H.choices.region[i];
  const m=H.create(107,{size,region,weather:'mist',light:'dusk',season:'autumn'});
  assert.equal(m.markers.length,[3,5,7,9,12][i]);
  const valid=p=>p.every(x=>Number.isFinite(x)&&x>=0&&x<=size);
  for(const f of [...m.parcels,...m.hedges,...m.roads,...m.waterways,...m.ponds,...m.lanes])
    assert.ok(f.points.every(valid),size+' bounded '+f.id);
  const wet=m.waterways.map(w=>P.channelShape(w,m.seed,0)).concat(m.ponds.map(w=>w.points));
  for(const mark of m.markers){
    assert.ok(valid([mark.x,mark.y]));
    assert.ok(!wet.some(w=>H.inside(w,mark.x,mark.y)));
  }
  const connected=new Set([m.settlements[0].id]);
  for(let pass=0;pass<m.settlements.length;pass++)for(const r of m.roads){
    if(connected.has(r.from)||connected.has(r.to)){connected.add(r.from);connected.add(r.to);}
  }
  assert.ok(m.settlements.every(s=>connected.has(s.id)),size+' connected streets');
  const copy=H.snapshot(m);
  copy.markers[0].name='Meadow gate';
  const restored=H.restore(copy);
  assert.deepEqual(H.snapshot(restored),copy);
  assert.deepEqual(restored.roads,m.roads);
  assert.deepEqual(restored.parcels,m.parcels);
}
const small=H.create(0,{region:'desert',size:1000,settlement:'low',count:12,water:'low'});
assert.equal(small.markers.length,12);
assert.equal(small.waterways.length,1);
const savedSmall=H.snapshot(small);
for(const bad of [{size:2000},{size:1001},{count:13},{count:2},{weather:'foggy'},{season:null},{region:'moon'}])
  assert.throws(()=>H.restore({...savedSmall,options:{...small.options,...bad}}));
assert.throws(()=>H.restore({...savedSmall,markers:savedSmall.markers.map(m=>({...m,x:1001}))}));
console.log('Five sizes and regions, dry markers, connected towns, legacy geometry and v4 round trips passed.');
async function raster(){
  const art={},dir=path.resolve(__dirname,'../../../braid/sprites/terrain');
  const names=Object.keys(P.sheetFrames);
  // CI uses the exact repository campaign artwork. Local geometry-only checks
  // may supply an alternate directory containing those same sheets.
  const source=process.env.HINTERLAND_ART||dir;
  const extra={
    trucks:path.resolve(__dirname,'../../../braid/sprites/trucks/trucks.webp'),
    camp:path.resolve(__dirname,'../fieldworks/camp.webp')
  };
  for(const k of names){
    art[k]=await loadImage(extra[k]||path.join(source,k+'.webp'));
    assert.ok(P.validSheet(k,art[k]),k+' exact dimensions and source rectangles');
  }
  // Exercise actual draw calls, including which sheet and which faction.
  const truck=require('../../../braid/sprites/trucks/trucks.json');
  const {objects,game}=require('./scenery-library.js');
  const city=H.create(107,{size:1000,layout:'city',bases:'both',trenches:'allies'});
  for(const camp of city.camps){
    const g=createCanvas(360,360).getContext('2d'),draw=g.drawImage.bind(g);
    const cuts=[];
    g.drawImage=(image,...args)=>{
      if(image===art.trucks||image===art['terrain-normandy']||image===art['normandy-port'])
        cuts.push([image,...args.slice(0,4)]);
      return draw(image,...args);
    };
    P.draw(g,city,{width:360,height:360,x:camp.x,y:camp.y,scale:2.65/camp.size,terrainOnly:true},art,createCanvas,DOMMatrix);
    const used=(image,rect)=>cuts.filter(([sheet,...crop])=>sheet===image&&rect.every((n,i)=>crop[i]===n)).length;
    for(const name of ['front wheels','rear wheels','us body','ge body']){
      const side=name==='us body'?'allies':name==='ge body'?'axis':camp.side;
      assert.equal(used(art.trucks,truck.frames[name].rects[0]),side===camp.side?game.truck.poses[side].length:0,name);
    }
    assert.equal(used(art['normandy-port'],objects.truck.variants.civilian[1]),0);
    const strip=game.stamps.find(q=>q[2]!==q[3]).slice(5);
    assert.equal(used(art['terrain-normandy'],strip)>0,camp.trenches);
  }
  for(const block of city.blocks.filter(b=>b.kind==='housing')){
    const plan=P.urbanBlock(block);
    assert.deepEqual(plan,P.urbanBlock(JSON.parse(JSON.stringify(block))));
    assert.equal(plan.parcels.length,plan.streets.length+1);
    for(const {roofs} of plan.parcels)for(const [x,y,w,h,angle] of roofs){
      for(const u of [-w/2,w/2])for(const v of [-h/2,h/2]){
        assert.ok(H.inside(block.points,x+u*Math.cos(angle)-v*Math.sin(angle),y+u*Math.sin(angle)+v*Math.cos(angle)));
      }
    }
  }
  console.log('Game truck poses, faction crops, trench toggle and urban lot bounds passed.');
  console.log('Validated '+names.length+' campaign sheets and all source crop bounds');
  for(const view of [{width:700,height:700,x:2500,y:2500,scale:.13},{width:900,height:600,x:a.settlements[7].x,y:a.settlements[7].y,scale:1.1}]){
    const c=createCanvas(view.width,view.height),g=c.getContext('2d');
    P.draw(g,a,view,art,createCanvas,DOMMatrix);
    const bytes=g.getImageData(0,0,view.width,view.height).data;
    assert.equal(bytes.length,view.width*view.height*4);
    const samples=new Set();for(let i=0;i<bytes.length;i+=400)samples.add(bytes[i]+','+bytes[i+1]+','+bytes[i+2]);
    assert.ok(samples.size>100,'map raster has visible variation');
  }
  // Regression for the field-over-tree clipping bug: the field is drawn
  // second, but true atlas crowns must extend into it. Reversing parcel
  // order cannot remove those pixels at either overview or local zoom.
  const parcel=(id,kind,x0,x1)=>({id,kind,tone:0,angle:0,
    points:[[x0,1900],[x1,1900],[x1,3100],[x0,3100]],
    bounds:[x0,1900,x1,3100]});
  const woodland=parcel('p0','wood',1800,2500), field=parcel('p1','pasture',2500,3200);
  const fixture={version:1,seed:107,parcels:[woodland,field],roads:[],hedges:[],settlements:[],farms:[],markers:[]};
  // Flat test plots isolate the campaign grass from the field wash and
  // vegetation. Check actual light/dark detail rather than palette changes.
  // Decode the blank sheet once. Repeatedly sampling a full mutable canvas
  // copies the entire atlas for every canopy in the native renderer.
  const muted={...art,'terrain-normandy':await loadImage(createCanvas(1254,1254).toBuffer('image/png'))};
  for(const kind of ['meadow','pasture','wood']){
    const clean={...fixture,parcels:[parcel('p5',kind,1500,3500)]};
    for(const scale of [.288,2,7]){
      const grassSample=(shift)=>{
        const canvas=createCanvas(224,160),g=canvas.getContext('2d');
        P.draw(g,clean,{x:2500+shift/scale,y:2500,scale,width:224,height:160,terrainOnly:true},muted,createCanvas,DOMMatrix);
        return g.getImageData(0,0,224,160).data;
      };
      const still=grassSample(0),shifted=grassSample(13);
      let delta=0,sum=0,sq=0,count=0,drift=0;
      for(let y=12;y<148;y++)for(let x=24;x<200;x++){
        const i=4*(y*224+x)+1;
        sum+=still[i];sq+=still[i]**2;
        delta+=Math.abs(still[i]-still[i-4]);
        drift+=Math.abs(still[i]-shifted[i-4*13]);
        count++;
      }
      const sd=Math.sqrt(sq/count-(sum/count)**2);
      assert.ok(drift/count<.5,kind+' detail must stay in place when panning');
      if(scale>=2){
        assert.ok(sd>(kind==='wood'?3:5)&&sd<19,kind+' visible grass contrast without clipping');
        assert.ok(delta/count>2.4,kind+' short-range texture');
      }else assert.ok(sd<7,'grass must soften in the overview');
      console.log(kind,scale,'mean',(sum/count).toFixed(1),'contrast',sd.toFixed(2),'detail',(delta/count).toFixed(2),'pan drift',(drift/count).toFixed(2));
    }
  }

  // A uniform sheet isolates repeat boundaries from the source texture.
  // Exercise the rotated Oasis soil at 200 m and 50 m and a closer zoom.
  const flat=createCanvas(192,192),ink=flat.getContext('2d');
  ink.fillStyle='#422e23';
  ink.fillRect(0,0,192,192);
  const oasis={...fixture,options:{region:'desert'},parcels:[parcel('p6','soil',1800,3200)]};
  const flatArt={'normandy-earth':flat};
  for(const scale of [.58,2.32,4.5]){
    const width=314,height=256,g=createCanvas(width,height).getContext('2d');
    g.createPattern=()=>assert.fail('mobile repeats must work without CanvasPattern');
    P.draw(g,oasis,{x:2500,y:2500,scale,width,height,direct:true,terrainOnly:true},flatArt,createCanvas,DOMMatrix);
    const pixels=g.getImageData(2,2,width-4,height-4).data;
    let min=255,max=0;
    for(let i=0;i<pixels.length;i+=4){
      min=Math.min(min,pixels[i]);
      max=Math.max(max,pixels[i]);
    }
    console.log('Oasis repeat range',scale,min,max);
    assert.ok(min>130&&max<155&&max-min<=1,'each pixel must receive the soil tint exactly once');
  }
  // Both halves of a meadow must retain texture when painted together.
  const joinedGrass=createCanvas(320,160).getContext('2d');
  P.draw(joinedGrass,{...fixture,parcels:[parcel('p5','meadow',1800,2500),field]},
    {width:320,height:160,x:2500,y:2500,scale:5,terrainOnly:true},art,createCanvas,DOMMatrix);
  for (const x of [20,190]){
    const half=joinedGrass.getImageData(x,20,110,120).data;
    let delta=0;
    for(let i=5;i<half.length;i+=4)delta+=Math.abs(half[i]-half[i-4]);
    assert.ok(delta*4/half.length>3,'continuous texture across neighbouring plots');
  }
  const crop=parcel('p2','wheat',1800,2500);
  const edge={...fixture,version:3,parcels:[crop,field]};
  const drains=overrides=>P.scenery({...edge,...overrides}).ditches;
  assert.equal(drains({}).length,1,'one shared open edge, no perimeter ditches');
  assert.equal(drains({parcels:[woodland,field]}).length,0);
  assert.equal(drains({parcels:[{...crop,kind:field.kind},field]}).length,0);
  for(const kind of ['fence','hedge','stone']){
    const h={id:'h',kind,width:5,points:[[2500,1900],[2500,3100]]};
    assert.equal(drains({hedges:[h]}).length,0,kind+' replaces ditch');
  }
  const gap=drains({hedges:[{id:'h',kind:'hedge',width:6,points:[[2500,1900],[2500,3075]]}]});
  assert.equal(gap.length,0,'short isolated ditch stubs blend into the ground');
  const split=drains({roads:[{id:'r',width:8,points:[[2300,2500],[2700,2500]]}]});
  assert.equal(split.length,2);
  assert.ok(split.every(d=>d.bounds[3]<2492||d.bounds[1]>2508),'open road crossing');
  // Hide hedge art to expose the underlying field pixels at a boundary
  // with no ditch. Version 2 keeps the original unblended ground.
  const verge={...edge,parcels:[{...crop,kind:'soil',tone:-16},{...field,tone:7}],
    hedges:[{id:'h',kind:'hedge',width:6,points:[[2500,1900],[2500,3100]]}]};
  const hidden=muted;
  for(const scale of [.288,1,6]){
    const render=(version,shift=0)=>{
      const c=createCanvas(256,120),g=c.getContext('2d');
      P.draw(g,{...verge,version},{width:256,height:120,x:2500+shift/scale,y:2500,scale,terrainOnly:true},hidden,createCanvas,DOMMatrix);
      return g.getImageData(0,0,256,120).data;
    };
    const old=render(2),current=render(3),panned=render(3,19);
    let before=0,after=0,drift=0,interior=0;
    for(let y=12;y<108;y++)for(let x=68;x<188;x++){
      const k=4*(y*256+x);
      for(let c=k;c<k+3;c++){
        if(x===128){
          before+=Math.abs(old[c]-old[c-4]);
          after+=Math.abs(current[c]-current[c-4]);
        }
        if(Math.abs(x-128)>Math.max(3,6*scale))interior+=Math.abs(current[c]-old[c]);
        drift+=Math.abs(current[c]-panned[c-4*19]);
      }
    }
    console.log('Field seam',scale,'adjacent RGB jump',before,'to',after,'interior',interior,'pan drift',drift);
    assert.ok(before>3000&&after<before*.8,'soft transition through an unpainted gap');
    assert.equal(interior,0,'interior retains crop texture');
    assert.ok(drift/(96*120*3)<1,'dither stays anchored when panning');
  }
  for(const scale of [.25,2]){
    const view={width:240,height:180,x:2500,y:2500,scale,labels:false,terrainOnly:true};
    const render=parcels=>{
      const c=createCanvas(view.width,view.height),g=c.getContext('2d');
      P.draw(g,{...fixture,parcels},view,art,createCanvas,DOMMatrix);
      return g.getImageData(0,0,view.width,view.height).data;
    };
    const joined=render([woodland,field]), reverse=render([field,woodland]),
      plain=render([parcel('p0','pasture',1800,2500),field]);
    let overhang=0, orderDifference=0, farDifference=0;
    const cx=view.width/2;
    for(let y=5;y<view.height-5;y++)for(let x=cx+2;x<view.width-5;x++){
      const i=(y*view.width+x)*4;
      const diff=(a,b)=>Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);
      if(x<=cx+Math.ceil(19*scale)&&diff(joined,plain)>12)overhang++;
      if(diff(joined,reverse)>3)orderDifference++;
      if(x>cx+Math.ceil(30*scale)&&diff(joined,plain)>3)farDifference++;
    }
    assert.ok(overhang>5,'uncropped crowns extend across the field edge at scale '+scale+': '+overhang);
    assert.equal(orderDifference,0,'field order must not change canopy overhang');
    assert.equal(farDifference,0,'unrelated field surface remains unchanged');
    console.log('Canopy layer:',scale,'zoom,',overhang,'visible overhang pixels, no field-order difference');
  }
  // A transparent atlas must leave no shadow disks, hedge strokes or end caps.
  // The same placement with real art must still paint foliage at every zoom.
  const emptyArt=muted;
  const hedge={id:'h1',kind:'hedge',width:6,points:[[2470,2500],[2530,2500]],bounds:[2470,2500,2530,2500]};
  const clearing={...fixture,parcels:[parcel('p2','pasture',2000,3000)]};
  for(const scale of [.25,.8,5]){
    const sample=(art,hedges)=>{
      const c=createCanvas(360,150),g=c.getContext('2d');
      P.draw(g,{...clearing,hedges},{width:360,height:150,x:2500,y:2500,scale,terrainOnly:true},art,createCanvas,DOMMatrix);
      return c.toBuffer('image/png');
    };
    const ground=sample(emptyArt,[]);
    assert.ok(sample(emptyArt,[hedge]).equals(ground),'hidden foliage leaves only ground at '+scale);
    assert.ok(!sample(art,[hedge]).equals(ground),'visible hedge at '+scale);
  }
  console.log('No hedge guide strokes or shadow footprints at overview, mid and close zoom.');
  // Remove the deck only, then sample the shadow against the identical
  // ground. Check the long edge and both ends for an abrupt opacity step.
  // Measure both dithered margins beyond the old lane artwork. Far
  // pixels must stay clear and the track must remain in the middle.
  const laneSample=lanes=>{
    const c=createCanvas(320,200),g=c.getContext('2d');
    P.draw(g,{...fixture,waterways:[],ponds:[],lanes,parcels:[]},{width:320,height:200,x:2500,y:2500,scale:10,terrainOnly:true},art,createCanvas,DOMMatrix);
    return g.getImageData(0,0,320,200).data;
  };
  const withoutLane=laneSample([]),track=laneSample([{width:9,bounds:[2500,2400,2500,2600],points:[[2500,2400],[2500,2600]]}]);
  for(const sign of [-1,1]){
    const changes=(start,end)=>{
      let n=0;
      for(let y=0;y<200;y++)for(let x=start;x<end;x++){
        const i=(320*y+160+sign*x)*4;
        if(Math.abs(track[i+1]-withoutLane[i+1])>6)n++;
      }
      return n;
    };
    const shoulder=changes(97,120);
    assert.ok(shoulder>380&&shoulder<4450,'lane shoulder has a partial fade '+shoulder);
    assert.ok(changes(0,25)>3600,'centre texture retained');
    assert.equal(changes(145,156),0,'outside lane is clear');
    console.log('Lane shoulder',sign,shoulder,'of 4600 affected samples');
  }
  const noDeck={...art,'normandy-spans':createCanvas(1261,1247)};
  const groundMap={...clearing,waterways:[],lanes:[],ponds:[]};
  const spanPixels=bridges=>{
    const c=createCanvas(640,240),g=c.getContext('2d');
    P.draw(g,{...groundMap,bridges},{width:640,height:240,x:2500,y:2500,scale:8,terrainOnly:true},noDeck,createCanvas,DOMMatrix);
    return g.getImageData(0,0,640,240).data;
  };
  const bare=spanPixels([]);
  for(const kind of ['stone','timber']){
    const bridge={...a.bridges.find(b=>b.kind===kind),x:2500,y:2500,angle:0};
    const shaded=spanPixels([bridge]);
    for(const horizontal of [false,true]){
      const line=Array.from({length:horizontal?640:240},(_,i)=>{
        const k=4*(horizontal?138*640+i:i*640+333);
        return (bare[k+1]-shaded[k+1])/Math.max(1,bare[k+1]-30);
      });
      assert.ok(Math.max(...line)>.30&&line[0]===0&&line.at(-1)===0,kind+' shadow depth and clearance');
      const step=Math.max(...line.slice(1).map((v,i)=>Math.abs(v-line[i])));
      assert.ok(step<.09,kind+' shadow falloff, largest opacity step '+step);
    }
  }
  console.log('Soft stone and timber deck shadows passed along and across both spans.');
  // Tint the source sheets to distinguish rail pixels from leaves along
  // the exact back edge of a real rotated garden on seed 107.
  const lots=P.scenery(a).sites.find(s=>s.id==='s9').buildings;
  const plot=lots.find(b=>b.role==='garden');
  const roofFrames=Object.values(require('./scenery-library.js').objects.house.variants);
  const yardView={width:320,height:320,scale:9,x:plot.x,y:plot.y,terrainOnly:true};
  const solid=async color=>{
    const t=createCanvas(1254,1254),g=t.getContext('2d');
    g.fillStyle=color;g.fillRect(0,0,t.width,t.height);
    return loadImage(t.toBuffer('image/png'));
  };
  const gardenRaster=(assets,view=yardView)=>{
    const c=createCanvas(320,320),g=c.getContext('2d');
    const draw=g.drawImage.bind(g);
    let roofs=0;
    g.drawImage=(img,...args)=>{
      if(img===assets['normandy-village']&&args.length===8&&roofFrames.some(f=>f.every((n,i)=>n===args[i])))roofs++;
      return draw(img,...args);
    };
    P.draw(g,a,view,assets,createCanvas,DOMMatrix);
    assert.ok(roofs>0&&roofs<lots.length,'close-up should skip distant roofs, drew '+roofs+' of '+lots.length);
    return g.getImageData(0,0,320,320).data;
  };
  const fenceArt={...art,'normandy-village':await solid('#ff0000')};
  const rail=gardenRaster({...fenceArt,'terrain-normandy':await solid('transparent')});
  const leaves=gardenRaster({...fenceArt,'terrain-normandy':await solid('#00ff00')});
  const gardenPixel=(x,y)=>{
    const c=Math.cos(plot.angle),s=Math.sin(plot.angle);
    return 4*(320*Math.floor(160+9*(x*s+y*c))+Math.floor(160+9*(x*c-y*s)));
  };
  let fenceCount=0,overlap=0;
  for(let x=1-plot.yardW/2;x<plot.yardW/2-1;x+=.12){
    const i=gardenPixel(x,-plot.yardH/2);
    if(rail[i]>230&&rail[i+1]<20){
      fenceCount++;
      // Shadowed green still occludes the red rail.
      if(leaves[i+1]>leaves[i]+80&&leaves[i]<20)overlap++;
    }
  }
  assert.ok(fenceCount>80&&overlap>fenceCount*.65,'back fence must sit below crowns '+overlap+'/'+fenceCount);
  const plain=gardenRaster(art),missing=gardenRaster({...art,'normandy-tide':createCanvas(1254,1254)});
  // Put the centre of the same roof outside the left edge. The visible
  // part must match the central view; allow subpixel sampler rounding.
  const shifted=gardenRaster(art,{...yardView,x:plot.x+166/yardView.scale});
  let drift=0;
  for(let y=150;y<170;y++)for(let x=0;x<12;x++)for(let k=0;k<3;k++){
    const i=4*(320*y+x)+k;
    drift+=Math.abs(shifted[i]-plain[i+166*4]);
  }
  assert.ok(drift/(20*12*3)<2,'partially visible roof changed on pan');
  let paving=0;
  for(let y=plot.h/2+.2;y<plot.yardH/2;y+=.12){
    const i=gardenPixel(0,y);
    if(Math.abs(plain[i]-missing[i])>5)paving++;
  }
  assert.ok(paving>10,'campaign paving visible between roof and gate');
  console.log('Back fence under foliage',overlap,'of',fenceCount,'samples, paved landing',paving);
  for(const pond of a.ponds){
    const [x,y]=H.center(pond.points),pv={width:310,height:250,x,y,scale:2,terrainOnly:true};
    const pm=P.createMotion(),surface=createCanvas(pv.width,pv.height);
    const pondMap={...groundMap,ponds:[pond],parcels:[]};
    P.draw(surface.getContext('2d'),pondMap,{...pv,motion:pm},art,createCanvas,DOMMatrix);
    assert.ok(pm.water.length>0&&pm.ripples.length>0,'both wind glints and shoreline ripples');
    for(const m of pm.ripples){
      assert.ok(H.inside(pond.points,m.x-m.uy*m.depth,m.y+m.ux*m.depth),'pond crest faces inward');
    }
    const drawPond=t=>{
      const c=createCanvas(pv.width,pv.height);
      P.paintMotion(c.getContext('2d'),pondMap,pv,art,{...pm,trees:[],water:[]},t);
      return c.toBuffer('image/png');
    };
    assert.ok(!drawPond(0).equals(drawPond(2)),'pond edge moves without trees or wind glints');
  }
  console.log('Pond shoreline and motion passed on',a.ponds.length,'ponds');
  // Use the original harvest view and inspect actual pixels inside one bale.
  const bale=P.scenery(a).props.find(o=>o.kind==='bale'&&Math.hypot(o.x-2325,o.y-1199)<20);
  const detail=createCanvas(100,100),dg=detail.getContext('2d');
  P.draw(dg,a,{width:100,height:100,x:bale.x,y:bale.y,scale:16,terrainOnly:true},art,createCanvas,DOMMatrix);
  const fibre=dg.getImageData(36,36,28,28).data,tones=new Set();
  for(let i=0;i<fibre.length;i+=4)tones.add(fibre[i+1]);
  assert.ok(tones.size>36,'straw texture inside the bale');
  console.log('Bale interior tones',tones.size);
  const lane=a.lanes.find(l=>l.points.length>=5),[lx,ly]=lane.points[Math.floor(lane.points.length/2)];
  const lv={width:760,height:500,x:lx,y:ly,scale:3.4,terrainOnly:true};
  const lc=createCanvas(lv.width,lv.height), lm=P.createMotion();
  P.draw(lc.getContext('2d'),a,{...lv,motion:lm},art,createCanvas,DOMMatrix);
  const wind=t=>{
    const c=createCanvas(lv.width,lv.height),g=c.getContext('2d');
    P.paintMotion(g,a,lv,art,{...lm,water:[],ripples:[]},t);
    return c.toBuffer('image/png');
  };
  assert.notDeepEqual(wind(0),wind(1.4),'visible trees must sway in Lane view');
  const crossing=a.bridges.find(b=>b.kind==='stone'&&b.x>300&&b.y>300&&b.x<4700&&b.y<4700);
  const view={width:900,height:600,x:crossing.x,y:crossing.y,scale:2.3,labels:false,terrainOnly:true};
  const base=createCanvas(view.width,view.height),motion=P.createMotion();
  const geometry=JSON.stringify(H.snapshot(a));
  P.draw(base.getContext('2d'),a,{...view,motion},art,createCanvas,DOMMatrix);
  assert.ok(motion.trees.length>0&&motion.trees.length<=160);
  assert.ok(motion.water.length>0&&motion.water.length<=320);
  const c=createCanvas(view.width,view.height),g=c.getContext('2d');
  function phase(t,layer=motion){
    g.setTransform(1,0,0,1,0,0);g.drawImage(base,0,0);P.paintMotion(g,a,view,art,layer,t);
    return c.toBuffer('image/png');
  }
  assert.ok(motion.flow,'campaign current texture required');
  assert.ok(motion.foam&&motion.ripples.length>0&&motion.ripples.length<=192);
  const waves={...motion,trees:[],water:[]},current={...motion,trees:[],ripples:[]};
  assert.ok(!phase(0,waves).equals(phase(1.4,waves)),'shore ripples animate independently');
  assert.ok(!phase(0,current).equals(phase(1.4,current)),'river moves independently of trees and ripples');
  const channels=a.waterways.map(w=>P.channelShape(w,a.seed,0));
  for(const r of motion.ripples){
    const x=r.x-r.uy*r.depth,y=r.y+r.ux*r.depth;
    assert.ok(channels.some(poly=>H.inside(poly,x,y)),'crest lies on the water side');
    for(const b of a.bridges){
      const dx=x-b.x,dy=y-b.y,c=Math.cos(b.angle),s=Math.sin(b.angle);
      assert.ok(Math.abs(dx*c+dy*s)>b.length/2+3||Math.abs(dy*c-dx*s)>b.width/2+3,'clear deck');
    }
  }
  const f0=phase(0),f1=phase(1.4);
  assert.notDeepEqual(f0,f1,'animated river/tree artwork must change across timestamps');
  assert.deepEqual(f0,phase(0),'same time/view must reproduce identical artwork');
  assert.equal(JSON.stringify(H.snapshot(a)),geometry,'animation does not mutate save data');
  console.log('Motion raster passed: '+motion.trees.length+' tree crowns and '+motion.water.length+' bounded water glints');
  const sample=H.create(108,{size:1000});
  const sc=createCanvas(214,140),sg=sc.getContext('2d'),sv={width:214,height:140,x:500,y:500,scale:.14,terrainOnly:true};
  P.draw(sg,sample,sv,art,createCanvas,DOMMatrix);
  const original=sg.getImageData(0,0,214,140);
  function climate(key,value,time=0){
    sg.putImageData(original,0,0);
    const options=H.settings({size:1000,[key]:value});
    P.seasonSurface(sg,214,140,options.season,options.region);
    P.atmosphere(sg,{...sample,options},sv,time);
    return sc.toBuffer('image/png').toString('base64');
  }
  for(const key of ['light','weather','season']){
    const choices=H.choices[key];
    assert.equal(new Set(choices.map(v=>climate(key,v))).size,choices.length,key+' must change pixels');
  }
  for(const value of ['rain','storm','snow','mist']){
    assert.ok(climate('weather',value)!==climate('weather',value,1.2),'moving '+value);
  }
  // The mobile path must keep terrain visible without any CanvasPattern support.
  const mobileMap=H.create(107,{size:5000,season:'autumn'});
  for(const camera of [{width:512,height:512,x:2500,y:2500,scale:512/5000,overview:true},lv]){
    const {width,height}=camera,surface=createCanvas(width,height),ctx=surface.getContext('2d');
    ctx.createPattern=()=>assert.fail('unexpected pattern on mobile');
    P.draw(ctx,mobileMap,{...camera,direct:true,terrainOnly:true},art,createCanvas,DOMMatrix);
    P.seasonSurface(ctx,width,height,'autumn','normandy');
    const pixels=ctx.getImageData(0,0,width,height).data;
    // Deep tree shadows are legitimate. Check opacity separately from the
    // lane centre, which should have a lit earthen surface under the canopy.
    for(let i=3;i<pixels.length;i+=4)if(pixels[i]!==255)assert.fail('transparent terrain');
    if(camera===lv){
      const mid=4*(width*(height/2)+width/2);
      assert.ok(pixels[mid]+pixels[mid+1]+pixels[mid+2]>150,'lane centre rendered black');
    }else{
      const tones=new Set();
      for(let i=0;i<pixels.length;i+=256)tones.add(pixels[i]);
      assert.ok(tones.size>50,'overview needs varied terrain');
    }
  }
  console.log('Mobile autumn overview and lane passed without pattern fills.');
  // Campaign layouts are deterministic and restore without live simulation.
  for(const layout of H.choices.layout){
    const input={layout,size:1000,bases:'both',defenses:'axis',trenches:'allies',count:12};
    const battleMap=H.create(107,input);
    assert.equal(battleMap.version,5);
    assert.deepEqual(battleMap.spawns.map(s=>s.side),['allies','axis']);
    assert.deepEqual(battleMap.camps.map(c=>[c.trenches,c.defenses]),[[true,false],[false,true]]);
    const wet=battleMap.waterways.map(w=>P.channelShape(w,107,0)).concat(battleMap.ponds.map(p=>p.points));
    for(const {x,y} of [...battleMap.markers,...battleMap.spawns]){
      assert.ok(x>=0&&y>=0&&x<=1000&&y<=1000);
      assert.ok(!wet.some(p=>H.inside(p,x,y)));
      if(battleMap.coast)assert.ok(y>H.shorelineY(battleMap,x));
    }
    if(layout==='beach')for(const r of battleMap.roads)for(const [x,y] of r.points)assert.ok(y>H.shorelineY(battleMap,x));
    if(layout==='city')assert.ok(battleMap.blocks.length>20&&battleMap.bridges.length>0);
    if(layout==='port')assert.ok(battleMap.docks.length>2);
    if(layout==='wasteland')assert.ok(battleMap.scars.length>30);
    const snap=H.snapshot(battleMap);
    snap.markers[0].name='Edited';
    const restored=H.restore(snap);
    assert.deepEqual(H.snapshot(restored),snap);
    assert.deepEqual(restored.camps,battleMap.camps);
    assert.deepEqual(restored.blocks,battleMap.blocks);
    snap.spawns[0].x++;
    assert.throws(()=>H.restore(snap));
    const view={width:236,height:236,x:500,y:500,scale:.236,overview:true,direct:true,terrainOnly:true};
    const g=createCanvas(236,236).getContext('2d');
    P.draw(g,battleMap,view,art,createCanvas,DOMMatrix);
    const data=g.getImageData(0,0,236,236).data;
    const red=new Set();
    for(let i=0;i<data.length;i+=24)red.add(data[i]);
    assert.ok(red.size>50,layout+' visible terrain');
  }
  console.log('Five map types, dry sites, side controls, seed restores and overview rasters passed.');
  console.log('Climate pixels and motion passed.');
  console.log('Landscape geometry, persistence and all non-browser art rasters passed.');
}
raster().then(()=>require('./hinterland-preview-test.cjs')()).catch(e=>{console.error(e);process.exitCode=1;});
