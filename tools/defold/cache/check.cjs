const assert = require('node:assert/strict');
const trim = require('./trim.cjs');
global.OffscreenCanvas = class {
  constructor(width, height) { this.width = width; this.height = height; }
  getContext() { return {drawImage: (...p) => { this.draw = p; }}; }
};
const q = {layer:'tops', L:8, trim:true};
function check(points, expected) {
  const data = new Uint8Array(512*512*4);
  for (const [x,y] of points) data[(y*512+x)*4+3] = 1;
  const src = {width:512, height:512, convertToBlob(){}, getContext:()=>({getImageData:()=>({data})})};
  for (const bypass of [{trim:false}, {L:null}, {layer:'ground'}])
    assert.equal(trim(src, {...q, ...bypass}, {}), src);
  for (const layer of ['over','tops']) {
    const out = {}, tile = trim(src, {...q,layer}, out);
    if (!expected) { assert.equal(tile,src); continue; }
    const [left,bottom] = out.trim;
    const w = tile.width, h = tile.height;
    assert.deepEqual([left,bottom,w,h],expected);
    assert.deepEqual(tile.draw,[src,left,512-bottom-h,w,h,0,0,w,h]);
    for (const [x,y] of points)
      assert(x>=left && x<left+w && 511-y>=bottom && 511-y<bottom+h);
  }
}
check([], [0,508,4,4]);
check([[3,5],[200,90]], [0,418,204,92]);
check([[511,511]], [508,0,4,4]);
check([[0,0]], [0,508,4,4]);
check([[0,0],[511,511]], null);
const denied = {width:512,height:512,convertToBlob(){},getContext(){throw Error('blocked');}};
assert.equal(trim(denied,q,{}),denied);
console.log('Tile apron, faint alpha, corners, blank, dense, full-size fallback and rollback passed');
