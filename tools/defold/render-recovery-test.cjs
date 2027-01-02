// A missing region sheet must resolve to usable artwork or procedural terrain.
// Run the generated worker painter and the game's Lua restart path offline.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { createCanvas } = require('@napi-rs/canvas');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const { bundle } = require('./live.cjs');
const { HOST } = require('./fx-host.cjs');
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8');

function waterMips() {
  const pack = vm.runInNewContext(read('web-canvas.js') + '\nwebWaterMips');
  for (const side of [256, 512]) {
    const tile = createCanvas(side, side);
    const g = tile.getContext('2d');
    const input = g.createImageData(side, side);
    for (let i = 0; i < input.data.length; i++) input.data[i] = (481 * i + (i >> 7)) & 255;
    g.putImageData(input, 0, 0);
    const atlas = createCanvas(1024, 512);
    pack(atlas, tile);
    const pixels = atlas.getContext('2d');
    let from = tile;
    // Compare even the last 1x1 mip with a chain of isolated surfaces.
    for (let n = 512; n; n >>= 1) {
      const mip = createCanvas(n, n);
      const layer = mip.getContext('2d');
      layer.drawImage(from, 0, 0, n, n);
      const x = n === 512 ? 0 : 512;
      const y = n === 512 ? 0 : 512 - n * 2;
      assert.deepEqual(pixels.getImageData(x, y, n, n).data, layer.getImageData(0, 0, n, n).data);
      from = mip;
    }
  }
}

async function terrain() {
  let artLoads = 0,
    attempts = 0,
    failures = 0;
  let transfer;
  class PageURL extends URL {
    static createObjectURL(blob) {
      if (blob.id === 2) throw Error('URL unavailable');
      return 'blob:' + blob.id;
    }
  }
  function OffscreenCanvas(w, h) {
    const c = createCanvas(w, h);
    c.convertToBlob = undefined; // synchronous PNG output in this host
    // Use the page transfer API on this test surface.
    c.toBlob = done => transfer(done);
    return c;
  }
  const self = {
    async fetch(url) {
      // Other sheets also use their fallback, leaving only the region sheet to retry.
      if (url.pathname.endsWith('/scenery-test.webp'))
        return { ok: ++artLoads > failures, status: 503, blob: () => ({}) };
      const region = url.pathname.endsWith('/normandy-regions.webp');
      return { ok: region && ++attempts > failures, status: 503, blob: () => ({}) };
    },
    async createImageBitmap() {
      return Object.assign(createCanvas(1254, 1254), { close() {} });
    }
  };
  const make = vm.runInNewContext(bundle({ scenario: 'duel', seed: 7, squads: 1, enemySquads: 1 }), {
    URL: PageURL,
    URLSearchParams,
    OffscreenCanvas,
    self,
    console: { warn() {} }
  });
  for (failures of [2, 1, 0]) {
    attempts = artLoads = 0;
    const tick = make(JSON.stringify({ __paint: true, __base: 'https://example.invalid/' }));
    const paint = () => JSON.parse(tick.paint(JSON.stringify({ layer: 'over', tx: 2, tz: 3, L: 8 })));
    assert.ok(paint().need, 'wait for pending artwork');
    let tile;
    for (let i = 0; i < 10; i++) {
      await new Promise(resolve => setImmediate(resolve));
      tile = paint();
      if (!tile.need) break;
    }
    assert.equal(attempts, failures ? 2 : 1, 'bounded retries');
    assert.equal(tile.w, 512, 'settle the tile after ' + failures + ' failures');
    assert.match(tile.url, /^data:image\/png/);
    // A failed decode marks an image complete with zero natural size.
    // It must never occupy a permanent atlas slot as a blank 1x1 image.
    const art = () => JSON.parse(tick.paint(JSON.stringify({ art: { name: 'scenery-test', size: 64 } })));
    assert.ok(art().need);
    let sheet;
    for (let i = 0; i < 5; i++) {
      await new Promise(resolve => setImmediate(resolve));
      sheet = art();
      if (!sheet.need) break;
    }
    if (failures === 2) assert.ok(sheet.need, 'no blank atlas slot after permanent failure');
    else {
      assert.deepEqual([sheet.w, sheet.h], [64, 64]);
      assert.match(sheet.url, /^data:image\/png/);
    }
    assert.equal(artLoads, failures ? 2 : 1, 'bounded scenery requests');
    const request = () =>
      JSON.parse(tick.paint(JSON.stringify({ layer: 'over', tx: 2, tz: 3, L: 8, blob: true })));
    if (failures === 2) {
      let id = 0;
      transfer = done => done({ id: ++id });
      const ids = [request().blob, request().blob, request().blob];
      assert.deepEqual(JSON.parse(tick.blobs()), [
        [ids[0], 'blob:1'],
        [ids[1], ''],
        [ids[2], 'blob:3']
      ]);
    } else if (failures === 1) {
      transfer = done => done(null);
      const id = request().blob;
      assert.deepEqual(JSON.parse(tick.blobs()), [[id, '']]);
    } else {
      transfer = () => {
        throw Error('encoding unavailable');
      };
      assert.equal(request().url, tile.url);
    }
    assert.deepEqual(JSON.parse(tick.blobs()), []);
    assert.equal(request().url, tile.url, 'failed blob path must recover with the same PNG');
  }
}

function preferences() {
  for (const art of [false, true]) {
    const context = { URLSearchParams };
    const decals =
      '(function(Image){' + read('../../braid/combat-art.js') + '})(fxImage(FX_ATLAS.decals,1024));';
    vm.runInNewContext(read('../../braid/ground-marks.js'), context);
    vm.runInNewContext(read('fx.js') + (art ? '\n;' + decals : ''), context);
    const look = { viewer: () => null, memory: {} };
    const spot = { x: 10, z: 10, t: 1, h: 0.25, s: 1, ang: 0 };
    function record(gore, blood, scorch) {
      const marks = blood
        ? [
            { ...spot, kind: 'drip' },
            { ...spot, kind: 'spatter' }
          ]
        : [];
      if (scorch) marks.push({ ...spot, kind: 'scorch', r: 2 });
      const battle = {
        rt: {},
        time: 2,
        terrain: {},
        order: [],
        objectives: [],
        grenades: [],
        smokes: [],
        marks,
        bodyList: () => (blood ? [{ ...spot, downed: true, downedAt: 1 }] : []),
        effects: blood ? [{ ...spot, kind: 'hit', life: 0.2, max: 0.3 }] : []
      };
      const frame = context
        .createFx(battle, look)
        .frame({ s: 30, pack: true, cx: 10, cz: 10, reach: 80, gore });
      return [JSON.stringify(frame.u), JSON.stringify(frame.e)];
    }
    const clean = record(undefined, false, true);
    assert.notEqual(clean[0], record(undefined, false, false)[0], 'scorch stays visible');
    assert.deepEqual(record(undefined, true, true), clean, 'absent gore flag suppresses blood');
    assert.deepEqual(record(false, true, true), clean, 'false gore flag suppresses blood');
    const on = record(true, true, true);
    assert.notEqual(on[0], clean[0], 'blood marks and pools');
    assert.notEqual(on[1], clean[1], 'hit effect');
  }
}

function restart() {
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const run = code => {
    if (lauxlib.luaL_dostring(L, to_luastring(code))) throw Error(to_jsstring(lua.lua_tostring(L, -1)));
  };
  run('FLAGS={}\n' + HOST);
  // Nine identical slots at a smaller resolution avoid zeroing a full 16 MiB
  // texture through the interpreter for a reset test with no texture sampling.
  run(read('fx.lua').replace('ART, ART_SLOTS = 2048, 3', 'ART, ART_SLOTS = 30, 3'));
  lua.lua_setglobal(L, to_luastring('FX'));
  run(`
    local urls = {}
    for _, k in ipairs({"v","u","n","g","e","b","f","p","s","m","w","a","t","d","x","j","k","y","l","q","boat"}) do
        urls[k] = k
    end
    FX.init(urls, "atlas", "sun")
    FX.reset()
    FX.tick({boat={{0,100,200,0,0,1,1,1,1,101,200,0,0,1,1,1,1,100,202,0,0,1,1,1,1}}})
    assert(SHOWN.boat.streams.position[1] ~= 0)
    FX.prepare_art("ready")
    FX.art_arrived(ARRIVE[1], {}, {w=10, h=10})
    FX.prepare_art("pending")
    assert(#ARRIVE == 2)
    ARRIVE = {}
    FX.reset()
    FX.tick(nil)
    FX.tick({})
    for _, v in ipairs(SHOWN.boat.streams.position) do assert(v == 0, "stale boat mesh") end
    assert(FX.prepare_art("ready"), "lost loaded sheet")
    for i = 1, 20 do FX.prepare_art("pending") end
    assert(#ARRIVE == 1 and ARRIVE[1].key == "pending", "retry unfinished sheet once")
  `);
}
(async () => {
  preferences();
  waterMips();
  await terrain();
  restart();
  console.log('Render recovery passed for gore preference, region failures, boat reset and pending sheets');
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
