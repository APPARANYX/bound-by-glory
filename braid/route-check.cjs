// Offline plan and animation checks using the same assets as the Lab.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const {createCanvas, loadImage} = require('@napi-rs/canvas');
const make = require('./landscapes.js');

async function run() {
  const images = {};
  for (const name of ['details', 'crossings', 'tide', 'spans', 'seasons']) {
    images[name] = await loadImage(require.resolve('./sprites/terrain/normandy-' + name + '.webp'));
  }
  function setup(query, reduced) {
    const env = vm.createContext({
      location: {search:'?terrainArt=normandy&' + query}, URLSearchParams,
      matchMedia: q => ({matches: reduced && q.includes('reduced-motion')}),
      document: {createElement: () => createCanvas(1,1)},
      Image: function() {
        const c = createCanvas(1,1);
        Object.defineProperty(c, 'src', {set(path) {
          const src = images[path.match(/normandy-(\w+)\.webp/)[1]];
          c.width = c.naturalWidth = src.width;
          c.height = c.naturalHeight = src.height;
          c.getContext('2d').drawImage(src,0,0);
          c.onload();
        }});
        return c;
      }
    });
    vm.runInContext(fs.readFileSync(require.resolve('./climate.js'),'utf8'),env);
    return env.BraidClimate;
  }
  const canvas = createCanvas(500,100), g = canvas.getContext('2d');
  const spans = [], draw = g.drawImage.bind(g);
  g.drawImage = (image,...args) => {
    if (image.width === 1261) spans.push(args);
    return draw(image,...args);
  };
  const climate = setup('', false);
  for (const kind of ['crossing','polders']) for (const seed of [1,7,17,42]) {
    const map = make(kind,seed);
    spans.length = 0;
    climate.course(g,(x,z)=>[x,300-z],{x0:0,z1:300,w:500,h:100,ppm:1},map,2);
    assert.equal(spans.length,9);
    assert.equal(new Set(spans.map(a=>a[0]+','+a[1])).size,3);
    for (const [i,b] of map.watercourse.bridges.entries()) {
      const pieces = spans.slice(3*i,3*i+3);
      for (const [j,[,,,,x,y,w,h]] of pieces.entries()) {
        assert.equal(x,b.x-b.hw);
        assert.equal(w,2*b.hw);
        assert.ok(Math.abs(y+b.z+b.hd-j*2*b.hd/3)<0.001);
        assert.ok(Math.abs(h-2*b.hd/3)<0.02);
      }
    }
  }
  const still = setup('detail=mobile',true), disabled = setup('infrastructure=0',false);
  for (const kind of ['landing','crossing']) {
    const map = make(kind,7), north = kind==='landing' ? 51 : 254;
    const view = {x0:210,z1:north,w:500,h:100,ppm:14};
    function frame(layer,time) {
      g.clearRect(0,0,500,100);
      layer.course(g,(x,z)=>[(x-210)*14,(north-z)*14],view,map,time);
      return Buffer.from(canvas.data());
    }
    const fixed = frame(climate,1);
    assert.ok(fixed.equals(frame(climate,1)));
    assert.ok(!fixed.equals(frame(climate,3)));
    assert.ok(!fixed.equals(frame(disabled,1)));
    assert.ok(frame(still,1).equals(frame(still,3)));
  }
  console.log('24 bridge footprints, ocean and river motion, pause, opt-out and reduced motion passed');
}
run().catch(error=>{console.error(error);process.exitCode=1;});
