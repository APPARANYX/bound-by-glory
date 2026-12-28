'use strict';
const { readFileSync, statSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const { sampleDrop, sampleBomb } = require('./air-art.js');
const dir = join(__dirname, 'sprites', 'air');
const m = JSON.parse(readFileSync(join(dir, 'air.json')));
let bytes = 0, frames = 0;
for (const [name, atlas] of Object.entries(m.atlases)) {
  const p = join(dir, atlas.file), b = readFileSync(p);
  assert.equal(b.toString('ascii',0,4),'RIFF', name);
  assert.equal(b.toString('ascii',8,12),'WEBP', name);
  assert.equal(b.toString('ascii',12,16),'VP8X', name);
  assert.ok(b[20] & 0x10, name + ' lacks alpha');
  assert.equal(b.readUIntLE(24,3)+1, atlas.width, name);
  assert.equal(b.readUIntLE(27,3)+1, atlas.height, name);
  bytes += statSync(p).size;
}
function rect(id, r) {
  const a=m.atlases[id];assert.ok(a && r.length===4);
  assert.ok(r.every(Number.isInteger));assert.ok(r[0]>=0&&r[1]>=0);
  assert.equal(r[2],a.cell);assert.equal(r[3],a.cell);
  assert.ok(r[0]+r[2]<=a.width&&r[1]+r[3]<=a.height);frames++;
}
assert.equal(Object.keys(m.aircraft).length,6);
for (const side of ['us','ge']) {
  for (const mission of ['drop','bomb','strafe']) {
    const a=Object.values(m.aircraft).filter(a=>a.side===side&&a.mission===mission);
    assert.equal(a.length,1);rect('aircraft',a[0].rect);
  }
  const d=m.drop[side];
  assert.equal(d.soldierRects.length,12);
  assert.equal(d.canopyRects.length,8);
  assert.equal(d.strapRects.length,8);
  for (const r of d.soldierRects) rect('jumpers',r);
  for (const r of [...d.canopyRects,...d.strapRects]) rect('parachutes',r);
  for (const phase of ['exit','deploy','descent','touchdown']) {
    for (let n=0;n<=100;n++) {
      const high=sampleDrop(m,side,phase,n/100,1);
      const low=sampleDrop(m,side,phase,n/100,0);
      assert.equal(high.soldier.alpha,1);
      if (high.straps) assert.equal(high.straps.alpha,1);
      if (high.canopy) {assert.equal(high.canopy.alpha,.5);assert.equal(low.canopy.alpha,1);assert.equal(sampleDrop(m,side,phase,n/100,.75).canopy.alpha,.5);}
      if (phase==='exit'||phase==='touchdown'&&n===100) {assert.equal(high.canopy,null);assert.equal(high.straps,null);}
    }
  }
}
assert.equal(m.bomb.frameRects.length,12);
for (const r of m.bomb.frameRects) rect('bomb',r);
for (let i=0;i<12;i++) assert.equal(sampleBomb(m,m.bomb.normalizedStarts[i]).frame,i);
assert.equal(sampleBomb(m,1),null);assert.equal(sampleBomb(m,-1),null);
assert.equal(sampleDrop(m,'bogus','exit',0,1),null);
assert.equal(sampleDrop(m,'us','bogus',0,1),null);
assert.ok(bytes < 1700000,'art download budget');
console.log('Air art: '+frames+' frames, 4 RGBA WebP atlases, '+bytes+' bytes; both factions, phases, canopy-only alpha, and finite blast sampling verified.');
