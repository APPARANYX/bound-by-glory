// Exercise local plan geometry independently of the screenshot fixture.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const landscape = require('./landscapes.js');
const env = vm.createContext({URLSearchParams, location:{search:'?terrainArt=normandy'}});
vm.runInContext(fs.readFileSync(require.resolve('./climate.js'),'utf8'),env);
const painted = vm.createContext({
  URLSearchParams, location:{search:'?terrainArt=normandy'},
  Image: class {
    set src(path) {
      assert.match(path,/normandy-details/);
      this.naturalWidth=this.naturalHeight=1254;
      this.onload();
    }
  }
});
vm.runInContext(fs.readFileSync(require.resolve('./climate.js'),'utf8'),painted);
assert.equal(painted.BraidClimate.materialRevision(),1);
let stacks=0;
for (const kind of ['port','station','urban-village','urban-town','metropolitan']) {
  for (const seed of [1,7,17,42]) {
    const map=landscape(kind,seed);
    for (const b of map.features) {
      if (b.type!=='building' || !(b.blockRoof===3 || b.roofSkin===30)) continue;
      const scale=19, w=(b.hw+0.45)*scale, h=(b.hd+0.45)*scale;
      let centre, count=0;
      const g={
        save(){},restore(){},fillRect(){},beginPath(){},fill(){},rotate(){},
        drawImage(sheet,sx,sy,sw,sh,x,y,width,height){
          if (sx!==431) return; // Skip roof lights.
          assert.equal(width,height);
          this.translate(x+width/2,y+height/2);
          this.arc(0,0,width/2);
        },
        translate(x,y){ centre=[x,y]; count++; },
        arc(x,y,r){
          assert.equal(x,0);
          assert.equal(y,0);
          const [u,v]=centre;
          assert.ok(Math.abs(u)+r<=w && Math.abs(v)+r<=h);
          const a=b.a || 0, c=Math.cos(a), s=Math.sin(a);
          const X=b.x+(u*c+v*s)/scale, Z=b.z+(u*s-v*c)/scale;
          assert.ok(map.scenery.smoke.some(([x,z])=>Math.hypot(X-x,Z-z)<1e-6));
        }
      };
      env.BraidClimate.works(g,b,w,h);
      assert.equal(count,kind==='station' ? 2 : 1);
      const fallbackCount=count;
      count=0;
      painted.BraidClimate.works(g,b,w,h);
      assert.equal(count,fallbackCount);
      stacks+=count;
    }
  }
}
assert.ok(stacks>20);
console.log(stacks,'stack centres match smoke and stay inside the roof');
