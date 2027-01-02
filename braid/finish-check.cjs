// Offline checks for optional film stock, coarse-pointer defaults and cross-tile sampling.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const src = name => fs.readFileSync(require.resolve('./' + name + '.js'), 'utf8');
async function check() {
  const images = {};
  for (const name of ['normandy-details', 'normandy-setts', 'terrain-normandy', 'normandy-regions', 'normandy-earth', 'normandy-grass', 'normandy-village', 'normandy-wheat'])
    images[name] = await loadImage(require.resolve('./sprites/terrain/' + name + '.webp'));
  function setup(detail, film, reduced = false) {
    const env = vm.createContext({
      URLSearchParams, location: { search: '?terrainArt=normandy&detail=' + detail + '&film=' + film },
      matchMedia: q => ({ matches: q.includes('coarse') || reduced }),
      document: { createElement: () => createCanvas(1, 1) },
      Image: function () {
        const c = createCanvas(1, 1);
        Object.defineProperty(c, 'src', { set(url) {
          const img = images[url.split('/').pop().split('.')[0]];
          c.width = c.naturalWidth = img.width;
          c.height = c.naturalHeight = img.height;
          c.getContext('2d').drawImage(img, 0, 0);
          c.onload();
        } });
        return c;
      }
    });
    vm.runInContext(src('climate'), env);
    return env;
  }
  const env = setup('full', 'grain');
  assert.equal(env.BraidClimate.mobile, false);
  assert.equal(setup('auto', 'off').BraidClimate.mobile, true);
  assert.equal(setup('mobile', 'period').BraidClimate.mobile, true);
  function frame(c, t) {
    const buffer = createCanvas(200, 128), g = buffer.getContext('2d');
    g.fillStyle = '#758751';
    g.fillRect(0, 0, 200, 128);
    c.finish(g, 200, 128, t, 1);
    assert.equal(g.globalAlpha, 1);
    return Buffer.from(buffer.data());
  }
  for (const film of ['off', 'period', 'grain']) {
    const c = setup('full', film).BraidClimate;
    assert.ok(frame(c, 1).equals(frame(c, 1)));
    assert.equal(frame(c, 1).equals(frame(c, 2)), film !== 'grain');
  }
  function brightness(still, t) {
    const sky = setup('full','off&weather=storm',still).BraidClimate;
    const c = createCanvas(240,160), g = c.getContext('2d');
    g.fillStyle = '#343434';
    g.fillRect(0,0,240,160);
    sky.atmosphere(g,240,160,t,1);
    return c.data().reduce((a,v)=>a+v,0)/(240*160*4);
  }
  assert.ok(brightness(false,3.1) > brightness(false,3)+15);
  assert.equal(brightness(true,3.1),brightness(true,3));
  function shadow(light) {
    const scene = setup('full','off&light='+light);
    vm.runInContext(src('terrain-art'),scene);
    const c = createCanvas(400,300), g = c.getContext('2d');
    scene.BraidTerrainArt.paintRegion(g,(x,z)=>[x*10,300-z*10],10,
      {x0:0,x1:40,z0:0,z1:30},[{type:'building', x:20,z:15,hw:4,hd:3,a:0}],[],400,300,'over');
    let min=400,max=0;
    const pixels=c.data();
    for(let i=3;i<pixels.length;i+=4) if(pixels[i]) {
      const x=(i>>2)%400;
      min=Math.min(x,min);
      max=Math.max(x,max);
    }
    return [min,max];
  }
  const dawn = shadow('dawn'), noon = shadow('noon'), evening = shadow('sunset');
  assert.ok(dawn[0]<noon[0]-50 && evening[1]>noon[1]+50);
  console.log('Lightning, reduced motion and directional shadows passed');
  const reduced = setup('full', 'grain', true).BraidClimate;
  assert.ok(frame(reduced, 1).equals(frame(reduced, 2)));
  vm.runInContext(src('terrain-art'), env);
  const art = env.BraidTerrainArt;
  for (const scale of [4, 12, 32]) {
    function region(x0, w, scenery) {
      const c = createCanvas(w, 192);
      const terrain = { x0, x1: x0 + w / scale, z1: 53, z0: 53 - 192 / scale };
      art.paintRegion(c.getContext('2d'), (x,z) => [(x - x0) * scale, (53 - z) * scale], scale, terrain,
        [], [{ pts: [[0, 42], [30, 50], [100, 45]], w: 4 }], w, 192, 'ground', scenery);
      return c.getContext('2d');
    }
    const full = region(32 - 192 / scale, 384).getImageData(192, 0, 32, 192).data;
    const half = region(32, 192).getImageData(0, 0, 32, 192).data;
    const error = full.reduce((sum, v, i) => sum + Math.abs(v - half[i]), 0) / full.length;
    console.log(scale, 'px/m, road and field join mean error', error);
    assert.ok(error < 1);
    const town = {urban:true,kind:'metropolitan',blocks:[
      {poly:[[2,1],[90,1],[90,70],[2,70]],district:'commercial'}
    ]};
    const paved = region(32 - 192/scale,384,town).getImageData(192,0,32,192).data;
    const seam = region(32,192,town).getImageData(0,0,32,192).data;
    assert.ok(paved.some((v,i)=>v!==full[i]),'cobblestone ground was not painted');
    const diff = paved.reduce((sum,v,i)=>sum+Math.abs(v-seam[i]),0)/paved.length;
    console.log(scale,'px/m, paving join mean error',diff);
    assert.ok(diff<1);
  }
  console.log('Detail, film, reduced motion and 3 zoom levels passed');
}
check().catch(e => { console.error(e); process.exitCode = 1; });
