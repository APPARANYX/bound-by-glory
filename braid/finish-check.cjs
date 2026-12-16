// Offline checks for optional film stock, coarse-pointer defaults and cross-tile sampling.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const src = name => fs.readFileSync(require.resolve('./' + name + '.js'), 'utf8');
async function check() {
  const images = {};
  for (const name of ['terrain-normandy', 'normandy-earth', 'normandy-grass', 'normandy-village', 'normandy-wheat'])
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
  const reduced = setup('full', 'grain', true).BraidClimate;
  assert.ok(frame(reduced, 1).equals(frame(reduced, 2)));
  vm.runInContext(src('terrain-art'), env);
  const art = env.BraidTerrainArt;
  for (const scale of [4, 12, 32]) {
    function region(x0, w) {
      const c = createCanvas(w, 192);
      const terrain = { x0, x1: x0 + w / scale, z1: 53, z0: 53 - 192 / scale };
      art.paintRegion(c.getContext('2d'), (x,z) => [(x - x0) * scale, (53 - z) * scale], scale, terrain,
        [], [{ pts: [[0, 42], [30, 50], [100, 45]], w: 4 }], w, 192, 'ground');
      return c.getContext('2d');
    }
    const full = region(32 - 192 / scale, 384).getImageData(192, 0, 32, 192).data;
    const half = region(32, 192).getImageData(0, 0, 32, 192).data;
    const error = full.reduce((sum, v, i) => sum + Math.abs(v - half[i]), 0) / full.length;
    console.log(scale, 'px/m, road and field join mean error', error);
    assert.ok(error < 1);
  }
  console.log('Detail, film, reduced motion and 3 zoom levels passed');
}
check().catch(e => { console.error(e); process.exitCode = 1; });
