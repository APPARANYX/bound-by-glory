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
  const data = make(kind),
    terrain = Terrain.create(data);
  const ctx = createCanvas(1000, 1000).getContext('2d');
  const props = data.features.filter(f => f.skin != null);
  const buildings = data.features.filter(f => f.type === 'building');
  const seen = new Set();
  const env = vm.createContext({
    ctx,
    xy,
    scale,
    BraidClimate: {
      townReady: () => true,
      portReady: () => true,
      prop(g, skin, x, y, w, h) {
        const m = g.getTransform();
        const a = x + w / 2,
          b = y + h / 2;
        const cx = (m.a * a + m.c * b + m.e) / scale;
        const cz = 500 - (m.b * a + m.d * b + m.f) / scale;
        const f = props.find(o => o.skin === skin && Math.hypot(o.x - cx, o.z - cz) < 0.001);
        assert.ok(f, kind + ' missing collision for sprite ' + skin);
        assert.ok(!terrain.free(cx, cz, 0));
        close((w * Math.hypot(m.a, m.b)) / scale, 2 * (f.r || f.hw));
        close((h * Math.hypot(m.c, m.d)) / scale, 2 * (f.r || f.hd));
        close(Math.atan2(-m.b, m.a), f.a || 0);
        seen.add(f);
        return true;
      }
    }
  });
  vm.runInContext(source('terrain-art'), env);
  const art = env.BraidTerrainArt;
  art.paintRegion(
    ctx,
    xy,
    scale,
    { x0: 0, x1: 500, z0: 0, z1: 500 },
    data.features,
    data.roads,
    1000,
    1000,
    'over'
  );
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
      if (f !== o)
        assert.ok(Math.abs(f.x - o.x) >= f.hw + o.hw + 0.9 || Math.abs(f.z - o.z) >= f.hd + o.hd + 0.9);
    }
    seen.add(f);
    return true;
  };
  vm.runInContext(lab.slice(lab.indexOf('var roofAlpha ='), lab.indexOf('var shadowCanvas =')), env);
  env.drawBuildingTops({ terrain }, []);
  assert.equal(seen.size, buildings.length + props.length);
  console.log(kind, props.length, 'solid sprites,', buildings.length, 'roofs,', doors, 'doors');
}

// Render just the shadow, leaving the opaque sprite out of the pixel checks.
const bale = make('port', 7).features.find(f => f.skin === 24);
for (const [light, dx, dy] of [
  ['dawn', -3.1, 1.1],
  ['noon', 1, 1],
  ['sunset', 3.4, 1.25],
  ['dusk', 3.9, 1.4],
  ['night', 0.32, 0.38]
]) {
  const env = vm.createContext({
    BraidClimate: {
      enabled: true,
      cast: [dx, dy],
      options: { light },
      portReady: () => true,
      prop: () => true
    }
  });
  vm.runInContext(source('terrain-art'), env);
  function shadow(skin) {
    const feature = skin === 24 ? bale : { type: 'cwall', x: bale.x, z: bale.z, hw: 2, hd: 2, h: 2, skin };
    const g = createCanvas(400, 400).getContext('2d');
    env.BraidTerrainArt.paintRegion(
      g,
      () => [200, 200],
      20,
      { x0: 0, x1: 500, z0: 0, z1: 500 },
      [feature],
      [],
      400,
      400,
      'over'
    );
    return (x, y) => g.getImageData(Math.round(x), Math.round(y), 1, 1).data[3];
  }
  const alpha = shadow(24),
    box = shadow(25);
  const x = 200 + 32 * dx,
    y = 200 + 32 * dy,
    side = Math.sign(dx);
  assert.equal(alpha(x + side * 34, y + 34), 0, light + ' clear corner');
  assert.ok(box(x + side * 34, y + 34) > 0, light + ' rectangular control');
  assert.ok(alpha(x + side * 36, y) > 0, light + ' rounded tip');
  assert.equal(alpha((x + 200) / 2, (y + 200) / 2), alpha(x, y), light + ' continuous shade');
}
console.log('Round hay shadows and rectangular controls passed at five light settings');

for (const seed of [1, 7, 17, 42]) {
  const map = make('port', seed),
    terrain = Terrain.create(map);
  const bales = map.features.filter(f => f.skin === 24);
  assert.equal(bales.length, 3);
  for (const { x, z, r } of bales) {
    assert.equal(r, 2);
    assert.ok(!terrain.free(x, z, 0));
    assert.ok(!terrain.free(x + 1.99, z, 0));
    assert.ok(terrain.free(x + 1.95, z + 1.95, 0.65));
    assert.ok(!terrain.segmentBlocked(x + 1.83, z + 1.98, x + 1.98, z + 1.83, 0.65));
    assert.ok(terrain.segmentBlocked(x - 3, z, x + 3, z, 0.65));
  }
}
console.log('12 hay bales passed centre, rim and padded corner movement checks');
