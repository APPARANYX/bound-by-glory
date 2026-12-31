// The browser's ground painter in its worker (page-paint.js, web-canvas.js workerCanvasHost) against the same on the
// page (?paintWorker=0): ground.lua itself, run in Fengari, asks a stand-in page for its tiles, overview, roofs,
// scenery sheets and water, and ends with the same pictures in the same places; so too when the ground is hit
// while tiles are on their way, and when the worker fails halfway.
// Usage: [SCENARIO=port] node paint-worker-test.cjs
require('./paint-handoff-test.cjs');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const { bundle } = require('./live.cjs');
const exported = require('./export.cjs');
const scenario = process.env.SCENARIO || 'port';
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const opts = {
  ...exported.labOptions(),
  ...exported.scenarios().get(scenario),
  scenario,
  seed: 7,
  destruction: true
};
const candidate = bundle(opts);
const SITE = 'https://game.example/defold/';
const turn = () => new Promise(r => setImmediate(r));
const sheetFile = url => {
  url = String(url);
  assert.ok(url.startsWith(SITE + 'sprites/terrain/'), 'a sheet beside the page: ' + url);
  return path.join(__dirname, '../../braid', url.slice(SITE.length).replace(/\?.*$/, ''));
};

// A page (and its workers) with what the painter uses of a browser. broken: the worker's nth paint throws; bare: no
// OffscreenCanvas. (calm, in play: nothing is being painted when the ground is hit.)
function browser({ broken = 0, bare = false, blocked = false } = {}) {
  const urls = new Map(),
    stats = { page: 0, worst: 0, workers: 0, live: 0, asked: 0, overviews: 0, warnings: [] };
  let made = 0;
  class FakeBlob {
    constructor(parts) {
      this.data = parts[0];
    }
  }
  class PageURL extends URL {
    static createObjectURL(b) {
      const url = 'blob:' + ++made;
      urls.set(url, b);
      return url;
    }
    static revokeObjectURL(url) {
      urls.delete(url);
    }
  }
  const picture = c => new FakeBlob([{ w: c.width, h: c.height, png: c.toBuffer('image/png') }]);
  // The page's <img>, as a canvas holding the sheet: Node's canvas shrinks an image and a canvas of the same
  // pixels differently, and the worker's sheets are canvases; the rest must match exactly.
  function PageImage() {
    const img = createCanvas(1, 1);
    img.after = [];
    img.addEventListener = (kind, f) => kind === 'load' && img.after.push(f);
    img.complete = true;
    return img;
  }
  PageImage.prototype = {
    get src() {
      return '';
    },
    set src(url) {
      this.complete = false;
      loadImage(fs.readFileSync(sheetFile(new URL(url, SITE)))).then(sheet => {
        this.width = this.naturalWidth = sheet.width;
        this.height = this.naturalHeight = sheet.height;
        this.getContext('2d').drawImage(sheet, 0, 0);
        this.complete = true;
        if (this.onload) this.onload();
        for (const f of this.after) f();
      });
    }
  };
  const element = () => {
    const c = createCanvas(300, 150);
    c.toBlob = done => {
      const b = picture(c);
      setImmediate(() => done(b));
    };
    return c;
  };
  function OffscreenCanvas(w, h) {
    const c = createCanvas(w, h);
    c.convertToBlob = async () => picture(c);
    c.toBlob = c.toDataURL = undefined; // an <canvas>'s only
    return c;
  }
  OffscreenCanvas.prototype.convertToBlob = () => {};
  const createImageBitmap = async b => Object.assign(await loadImage(b.data), { close() {} });
  class Worker {
    constructor(url) {
      if (blocked) throw Error('Worker startup blocked');
      stats.workers++;
      stats.live++;
      this.on = true;
      const overviews = new Set();
      const self = {
        OffscreenCanvas,
        createImageBitmap,
        fetch: async url => ({ ok: true, blob: async () => new FakeBlob([fs.readFileSync(sheetFile(url))]) }),
        postMessage: data => {
          if (overviews.delete(data.id) && data.png) stats.overviews++;
          if (data.out.trim) data.png.data.offset = data.out.trim;
          setImmediate(() => this.on && this.onmessage && this.onmessage({ data }));
        }
      };
      const context = vm.createContext({ self, OffscreenCanvas, URL, URLSearchParams, console });
      vm.runInContext(urls.get(url).data, context);
      let paints = 0;
      this.receive = data => {
        if (!this.on) return;
        try {
          if (data.q && JSON.parse(data.q).overview) overviews.add(data.id);
          if (data.q && ++paints === broken) throw new Error('the worker broke');
          self.onmessage({ data });
        } catch (e) {
          if (this.onerror) this.onerror({ message: e.message, lineno: 1 });
        }
      };
    }
    postMessage(data) {
      setImmediate(() => this.receive(data));
    }
    terminate() {
      if (this.on) stats.live--;
      this.on = false;
    }
  }
  const window = {},
    document = { createElement: element, baseURI: SITE };
  const page = vm.createContext({
    window,
    document,
    self: { document, Image: PageImage, HTMLImageElement: PageImage, URLSearchParams },
    Blob: FakeBlob,
    URL: PageURL,
    createImageBitmap,
    Worker,
    URLSearchParams,
    console: { ...console, warn: m => stats.warnings.push(m) },
    ...(bare ? {} : { OffscreenCanvas })
  });
  return {
    window,
    stats,
    urls,
    run(js) {
      if (js.includes('__paint.paint(')) stats.asked++;
      const t = performance.now(),
        out = vm.runInContext(js, page);
      const ms = performance.now() - t;
      stats.page += ms;
      stats.worst = Math.max(stats.worst, ms);
      return out === undefined ? '' : String(out);
    }
  };
}

const HOST = `
unpack = table.unpack
math.pow = function(a, b) return a ^ b end
local clock = 0
socket = {gettime = function() clock = clock + 1e-3 return clock end}
vmath = {vector3 = function(x, y, z) return {x = x, y = y, z = z} end, quat = function() return 0 end,
    quat_rotation_z = function(a) return a end, vector4 = function() return 0 end}
graphics = {}
SPRITES, TEXTURES = {}, {}
local ids = 0
resource = {create_texture = function(p, _, pixels) TEXTURES[p] = pixels return p end,
    set_texture = function(p, _, pixels) assert(TEXTURES[p]) TEXTURES[p] = pixels end,
    create_atlas = function(p, a) return {tex = a.texture} end, release = function() end}
factory = {create = function() ids = ids + 1 SPRITES[ids] = {} return ids end}
sprite = {play_flipbook = function() end}
msg = {url = function(_, id) return id end, post = function() end}
go = {PLAYBACK_NONE = 0, set_parent = function() end, delete = function(id) SPRITES[id] = nil end,
    set = function(id, k, v) if k == "image" then SPRITES[id].tex = v.tex end end,
    set_rotation = function(q, id) SPRITES[id].turn = q end,
    set_position = function(p, id) SPRITES[id].at = p end, set_scale = function(s, id) SPRITES[id].scale = s end}
image = {load_buffer = function(raw)
    local w, h = raw:match("^(%d+)x(%d+):")
    return {width = tonumber(w), height = tonumber(h), buffer = raw}
end}
html5 = {run = RUN}
CALLS = {}
http = {request = function(url, _, done) CALLS[#CALLS + 1] = {url, done} end}
json = {decode = DECODE, encode = ENCODE}
package.preload.state = function()
    return {flag = function(k, default) return (k=="trimTiles" and TRIM) or default end, option = function() return "" end}
end
package.preload.perf = function() return {now = function() return 0 end, add = function() end} end
print = function() end
`;
// JSON between Lua and JS, as Defold's json module.
function push(L, v) {
  if (v === null || v === undefined) lua.lua_pushnil(L);
  else if (typeof v === 'number') lua.lua_pushnumber(L, v);
  else if (typeof v === 'boolean') lua.lua_pushboolean(L, v);
  else if (typeof v === 'string') lua.lua_pushstring(L, to_luastring(v));
  else {
    lua.lua_newtable(L);
    for (const [k, x] of Array.isArray(v) ? v.map((x, i) => [i + 1, x]) : Object.entries(v)) {
      push(L, k);
      push(L, x);
      lua.lua_settable(L, -3);
    }
  }
}
function pull(L, i) {
  i = lua.lua_absindex(L, i);
  if (lua.lua_type(L, i) !== lua.LUA_TTABLE)
    return lua.lua_isboolean(L, i)
      ? lua.lua_toboolean(L, i)
      : lua.lua_type(L, i) === lua.LUA_TNUMBER
        ? lua.lua_tonumber(L, i)
        : to_jsstring(lua.lua_tostring(L, i));
  const out = [];
  lua.lua_pushnil(L);
  while (lua.lua_next(L, i)) {
    out.push([pull(L, -2), pull(L, -1)]);
    lua.lua_pop(L, 1);
  }
  return out.length && out.every(([k]) => typeof k === 'number')
    ? out.sort((a, b) => a[0] - b[0]).map(e => e[1])
    : Object.fromEntries(out);
}

async function play(mode, how = {}, factory = candidate) {
  const web = browser(how),
    L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const give = (name, f) => {
    lua.lua_pushcfunction(L, f);
    lua.lua_setglobal(L, to_luastring(name));
  };
  give('RUN', L => (push(L, web.run(to_jsstring(lua.lua_tostring(L, 1)))), 1));
  give('DECODE', L => (push(L, JSON.parse(to_jsstring(lua.lua_tostring(L, 1)))), 1));
  give('ENCODE', L => (push(L, JSON.stringify(pull(L, 1))), 1));
  const run = code => {
    if (lauxlib.luaL_dostring(L, to_luastring(code))) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
  };
  const get = name => {
    lua.lua_getglobal(L, to_luastring(name));
    const v = pull(L, -1);
    lua.lua_pop(L, 1);
    return v;
  };
  run(HOST);
  // Lua 5.1's numbers print alike whole or not; Fengari's 5.3 ones (3 and 3.0) do not, in the tiles' keys.
  const source = how.ground || read('ground.lua'),
    key = 'return layer .. ":" .. L .. ":" .. tx .. ":" .. tz end';
  assert.ok(source.includes(key));
  push(L, source.replace(key, 'return ("%s:%g:%d:%d"):format(layer, L, tx, tz) end'));
  lua.lua_setglobal(L, to_luastring('SOURCE'));
  // live.script reset's start of the painter.
  const paintOpts = JSON.stringify(JSON.stringify({ __paint: true, scenery: { detail: 'full' } }));
  const begin = () => {
    web.run('window.__braid_factory = ' + factory);
    const where =
      mode === 'worker'
        ? web.run('(' + read('page-paint.js').trim().replace(/;$/, '') + ')(' + paintOpts + ')')
        : 'page';
    if (where !== 'worker') web.run('window.__paint = window.__braid_factory(' + paintOpts + ');void 0');
    return where;
  };
  const where = begin();
  const battle = vm.runInNewContext(factory, { URLSearchParams })('{}'),
    setup = JSON.parse(battle(JSON.stringify({ peek: true }))).setup;
  push(L, setup.houses);
  lua.lua_setglobal(L, to_luastring('HOUSES'));
  run(`TRIM = ${!!how.trim}
    html5.run = RUN
    G = assert(load(SOURCE, "ground.lua"))()
    package.loaded.ground = G
    G.init(1, "tiles", "tops", false)
    G.reset(${setup.size}, 1)
    G.frame({setup = {houses = HOUSES}})
    GOT = {}
    G.art = function(a, pixels) if pixels then GOT[a.name] = pixels else AGAIN = true end end
    G.water = function(w, pixels) if pixels then GOT["water" .. w.k] = pixels else WET = true end end`);
  const asks = () =>
    run(`if ART == nil or AGAIN then ART, AGAIN = true, nil
        G.ask_art({name = "normandy-woodland", grade = "foliage", args = {3, .5}, size = 682}) end
      if WATER == nil or WET then WATER, WET = true, nil G.ask_water({k = 1}) end`);
  // The browser's fetches answered, each picture as its size and its bytes' hash.
  // Reconstruct the original tile at the receiver to compare pixels AND world position.
  const expanded = new Map();
  const digest = bytes => crypto.createHash('sha1').update(bytes).digest('hex');
  const fetches = () => {
    for (const [i, [url]] of Object.entries(get('CALLS_URLS'))) {
      const p = web.urls.get(url).data;
      let text = `${p.w}x${p.h}:` + digest(p.png);
      if (p.offset) {
        const [x, z] = p.offset;
        const full = createCanvas(512, 512);
        const pixels = require('./read-png.cjs')(p.png);
        const g = full.getContext('2d'),
          image = g.createImageData(p.w, p.h);
        image.data.set(pixels.rgba);
        g.putImageData(image, x, 512 - z - p.h);
        text += '-' + expanded.size;
        expanded.set(text, {
          x,
          z,
          w: p.w,
          h: p.h,
          original: '512x512:' + digest(full.toBuffer('image/png'))
        });
      }
      run(`PENDING[${+i + 1}][2](nil, nil, {status = 200, response = "${text}"})`);
    }
  };
  let quiet = 0,
    frames = 0;
  // Frames of the game over one view until nothing more comes.
  const view = async (x, z, half, dev, most = Infinity) => {
    quiet = 0;
    for (let n = 0; quiet < 30 && n < most; n++) {
      assert.ok(++frames < 20000, mode + ': the ground settles');
      asks();
      run(`local x, z, h = ${x}, ${z}, ${half}
        G.update({{x - h, z - h}, {x + h, z - h}, {x + h, z + h}, {x - h, z + h}}, ${dev})
        PENDING, CALLS, CALLS_URLS = CALLS, {}, {}
        for i, c in ipairs(PENDING) do CALLS_URLS[i] = {c[1]} end
        COUNT = 0 for _ in pairs(SPRITES) do COUNT = COUNT + 1 end`);
      const got = JSON.stringify([web.stats.asked, get('COUNT'), Object.keys(get('TEXTURES')).length]);
      fetches();
      quiet = got === view.last ? quiet + 1 : 0;
      view.last = got;
      await new Promise(r => setTimeout(r, 2));
      for (let k = 0; k < 4; k++) await turn();
    }
  };
  const shown = () => {
    const tex = get('TEXTURES');
    return Object.values(get('SPRITES'))
      .map(s => {
        const tile = expanded.get(tex[s.tex]);
        if (tile) {
          s.at.x += (256 - tile.x - tile.w / 2) * s.scale.x;
          s.at.y += (256 - tile.z - tile.h / 2) * s.scale.y;
        }
        return [s.at, s.scale, s.turn, tile ? tile.original : tex[s.tex]]
          .map(v => JSON.stringify(v))
          .join(' ');
      })
      .sort();
  };
  const house = setup.houses[0],
    at = [house[0], house[1]];
  await view(...at, 40, 16);
  const start = shown();
  // The opt-in crop path returns compact rows through the same request queue,
  // without any encoded PNG or blob URL. Test both loaded and empty masks.
  let cropRows;
  if (factory === candidate && !how.calm && !how.broken && !how.bare) {
    run(`G.crops=function(q,p,err,rows)
      assert(not p and not err and rows and q.gen==41)
      CROP_ROWS = rows
    end
    G.ask_crops({px=${Math.max(256, 2 ** Math.ceil(Math.log2(setup.size)))}, gen=41, runs=true})`);
    await view(...at, 40, 16);
    cropRows = get('CROP_ROWS');
    if (scenario === 'meeting') assert(cropRows.length > 0);
    else assert(cropRows);
  }
  // The house's walls hit until they break, just as closer tiles of it have been asked for.
  const hits = [];
  for (let n = 0; n < 4; n++)
    for (const [u, v] of [
      [house[3], 0],
      [-house[3], 0],
      [0, house[4]],
      [0, -house[4]]
    ])
      hits.push([
        house[0] + u * Math.cos(house[2]) - v * Math.sin(house[2]),
        house[1] + u * Math.sin(house[2]) + v * Math.cos(house[2]),
        3
      ]);
  push(L, hits);
  lua.lua_setglobal(L, to_luastring('HITS'));
  run(`local x, z = ${at[0]}, ${at[1]}
    if ${!how.calm} then G.update({{x - 15, z - 15}, {x + 15, z - 15}, {x + 15, z + 15}, {x - 15, z + 15}}, 32) end
    G.impacts(HITS)`);
  await view(...at, 15, 32);
  await view(...at, 40, 16);
  // The overview goes again at most every 4 s of the game's clock (1 ms a look here): wait it out.
  run('for _ = 1, 5000 do socket.gettime() end');
  await view(...at, 40, 16);
  const end = shown(),
    got = get('GOT');
  const leftovers = [...web.urls.keys()].length;
  // One ready picture and one whose encoding finishes after a reset.
  // Neither should leave a URL alive without a game to collect it.
  const unclaimed = factory === candidate && (mode === 'page' || how.broken || how.bare);
  if (unclaimed) {
    const request = () =>
      JSON.parse(web.window.__paint.paint(JSON.stringify({ crops: { px: 128 }, blob: true })));
    assert.ok(request().blob);
    await turn();
    assert.ok(request().blob);
  }
  begin(); // the next battle's painter: the last one's worker stops
  if (unclaimed) {
    await turn();
    assert.equal(web.urls.size, 0, 'unclaimed page pictures after reset');
  }
  return { trimmed: expanded.size, where, start, end, got, cropRows, stats: web.stats, leftovers };
}

(async () => {
  await require('./web-image-test.cjs')();
  const page = await play('page'),
    worker = await play('worker');
  if (scenario === 'port') {
    const lean = await play('worker', { trim: true });
    assert(lean.trimmed > 0);
    assert.deepEqual(lean.stats.warnings, []);
    for (const key of ['start', 'end', 'got', 'cropRows']) assert.deepEqual(lean[key], worker[key], key);
    console.log('Trimmed worker replies matched the untrimmed view before and after damage:', lean.trimmed);
  }
  if (process.env.GROUND_CONTROL) {
    const ground = fs.readFileSync(process.env.GROUND_CONTROL, 'utf8');
    const control = await play('worker', { ground });
    for (const key of ['start', 'end', 'got', 'cropRows']) assert.deepEqual(worker[key], control[key], key);
    // File loads resolve asynchronously, so the number of retries is
    // diagnostic. The staggered ground fixture checks exact request counts.
    console.log('Overview completions', control.stats.overviews, '->', worker.stats.overviews);
    console.log('Matched ground control, requests', control.stats.asked, '->', worker.stats.asked);
  }
  if (process.env.PAINT_CONTROL) {
    const control = await play('page', {}, fs.readFileSync(process.env.PAINT_CONTROL, 'utf8'));
    assert.deepEqual(page.start, control.start);
    assert.deepEqual(page.end, control.end);
    assert.deepEqual(page.got, control.got);
    console.log('Paired painter matched', page.start.length, 'before and', page.end.length, 'after damage');
  }
  assert.deepEqual(worker.cropRows, page.cropRows);
  assert.equal(page.where, 'page');
  assert.equal(worker.where, 'worker');
  assert.ok(page.start.length > 20, 'tiles, overview and roofs: ' + page.start.length);
  const at = s => s.replace(/"[^"]*"$/, ''),
    before = new Map(page.start.map(s => [at(s), s]));
  const changed = page.end.filter(s => before.has(at(s)) && before.get(at(s)) !== s).length;
  assert.ok(changed > 3, 'the hits change the ground: ' + changed);
  assert.deepEqual(worker.start, page.start);
  assert.deepEqual(worker.end, page.end);
  assert.equal(Object.keys(page.got).length, 2, 'the scenery sheet and the water: ' + Object.keys(page.got));
  assert.deepEqual(worker.got, page.got);
  assert.deepEqual(worker.stats.warnings, []);
  assert.equal(worker.leftovers, 0, 'every blob: URL is freed');
  assert.equal(worker.stats.workers, 2);
  assert.equal(worker.stats.live, 1, 'one painter at a time');
  // With nothing on its way when the hits come, the same: no older picture is left standing.
  assert.deepEqual((await play('page', { calm: true })).end, page.end);
  // The worker breaks in the middle: the page paints on, with the battle's hits.
  {
    const back = await play('worker', { broken: 60 });
    assert.equal(back.stats.warnings.length, 1);
    assert.deepEqual(back.end, page.end);
  }
  // A browser without OffscreenCanvas: the page's painter.
  const bare = await play('worker', { bare: true });
  assert.equal(bare.where, 'page');
  assert.deepEqual(bare.end, page.end);
  const blocked = browser({ blocked: true });
  blocked.window.__braid_factory = () => {};
  assert.equal(blocked.run('(' + read('page-paint.js').trim().replace(/;$/, '') + ')("{}")'), 'page');
  assert.equal(blocked.urls.size, 0, 'failed worker constructor releases its source URL');
  const ms = s => `${Math.round(s.page)} ms in all, ${s.worst.toFixed(1)} at worst`;
  console.log(
    `paint-worker-test: ${scenario}: ${page.end.length} pictures alike; the page's time (Node's canvas): ` +
      `${ms(page.stats)} on the page, ${ms(worker.stats)} with the worker`
  );
})().catch(e => {
  console.error(e);
  process.exit(1);
});
