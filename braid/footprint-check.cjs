// Capture actual Canvas draw transforms, including rotations, independently of the collision API.
// Checks solid sprite footprints, not transparent pixels, shadows or cosmetic scatter.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { createCanvas } = require('@napi-rs/canvas');
const make = require('./landscapes.js');
const Terrain = require('./terrain.js');
const source = name => fs.readFileSync(require.resolve('./' + name + '.js'), 'utf8');
const lab = source('lab');
const scale = 2;
const xy = (x, z) => [x * scale, (500 - z) * scale];
function close(a, b) {
  assert.ok(Math.abs(a - b) < 0.0002, a + ' vs ' + b);
}
for (const kind of ['station', 'port', 'crossing', 'landing']) {
  const data = make(kind), terrain = Terrain.create(data);
  const ctx = createCanvas(1000, 1000).getContext('2d');
  const props = data.features.filter(f => f.skin != null);
  const buildings = data.features.filter(f => f.type === 'building');
  const seen = new Set();
  const env = vm.createContext({
    ctx, xy, scale,
    BraidClimate: {
      townReady: () => true, portReady: () => true,
      prop(g, skin, x, y, w, h) {
        const m = g.getTransform();
        const a = x + w / 2, b = y + h / 2;
        const cx = (m.a * a + m.c * b + m.e) / scale;
        const cz = 500 - (m.b * a + m.d * b + m.f) / scale;
        const f = props.find(o => o.skin === skin && Math.hypot(o.x - cx, o.z - cz) < 0.001);
        assert.ok(f, kind + ' missing collision for sprite ' + skin);
        assert.ok(!terrain.free(cx, cz, 0));
        close(w * Math.hypot(m.a, m.b) / scale, 2 * (f.r || f.hw));
        close(h * Math.hypot(m.c, m.d) / scale, 2 * (f.r || f.hd));
        close(Math.atan2(-m.b, m.a), f.a || 0);
        seen.add(f);
        return true;
      }
    }
  });
  vm.runInContext(source('terrain-art'), env);
  const art = env.BraidTerrainArt;
  art.paintRegion(ctx, xy, scale, { x0: 0, x1: 500, z0: 0, z1: 500 },
    data.features, data.roads, 1000, 1000, 'over');
  assert.equal(seen.size, props.length);
  let doors = 0;
  art.roof = (g, f, w, h) => {
    const m = g.getTransform();
    close(m.e, xy(f.x, f.z)[0]);
    close(m.f, xy(f.x, f.z)[1]);
    close(w / scale, f.hw + 0.45);
    close(h / scale, f.hd + 0.45);
    close(Math.atan2(-m.b, m.a), f.a);
    assert.equal(terrain.buildingAtPoint(f.x, f.z), f);
    assert.equal(f.doors.length, 2);
    for (const d of f.doors) {
      assert.ok(terrain.free(d.ox, d.oz, 0.65));
      assert.ok(!terrain.segmentBlocked(d.ox, d.oz, d.ix, d.iz, 0.65));
      doors++;
    }
    for (const o of buildings) {
      if (f !== o) assert.ok(Math.abs(f.x - o.x) >= f.hw + o.hw + 0.9 || Math.abs(f.z - o.z) >= f.hd + o.hd + 0.9);
    }
    seen.add(f);
    return true;
  };
  vm.runInContext(lab.slice(lab.indexOf('var roofAlpha ='), lab.indexOf('var shadowCanvas =')), env);
  env.drawBuildingTops({ terrain }, []);
  assert.equal(seen.size, buildings.length + props.length);
  console.log(kind, props.length, 'solid sprites,', buildings.length, 'roofs,', doors, 'doors');
}
