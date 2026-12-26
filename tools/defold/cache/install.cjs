// Install after KTX2 in the cache preview only. Fail the build if an export anchor moves.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const trim = require('./trim.cjs');
const root = process.argv[2];
function patch(name, changes) {
  const file = path.join(root, name);
  let src = fs.readFileSync(file, 'utf8');
  for (const [before, after] of changes) {
    assert.equal(src.split(before).length, 2, name + ': ' + before);
    src = src.replace(before, () => after);
  }
  fs.writeFileSync(file, src);
}
patch('data/battle.js', [
  ['function finish(c) {', trim.toString() + '\n  function finish(c, tileRequest) {'],
  ['tops(g, xy, L, region);\n      return finish(c);','tops(g, xy, L, region);\n      return finish(c, q);'],
  ['climate.district(g, xy, view, T, 0);\n    }\n    return finish(c);',
   'climate.district(g, xy, view, T, 0);\n    }\n    return finish(c, q);'],
  ["} else if (c.convertToBlob) {", "} else if (c.convertToBlob) {\n      c = trimOverlay(c, tileRequest, out);"]
]);
patch('data/page-paint.js', [
  ['out.rev || 0]);', 'out.rev || 0, false, out.trim || false]);']
]);
patch('ground.lua', [
  ['DIAG.keep = tonumber', 'DIAG.trim = st.option("trimTiles") ~= "0" and st.option("tileTint") ~= "1"\n    DIAG.keep = tonumber'],
  ['ask({layer = q.layer, L = L,', 'ask({layer = q.layer, trim = DIAG.trim, L = L,'],
  ['if w and m[3] then w.rev = m[3] end', 'if w and m[3] then w.rev, w.q.crop = m[3], m[5] end'],
  ['    local t = make_sprite(pixels, w, hh, q.tx * span, q.tz * span, span, span, Z[q.layer], TOP[q.layer])',
   `    local dx, dz, sx, sz = 0, 0, span, span
    if q.crop then
        dx, dz = q.crop[1] / q.L, q.crop[2] / q.L
        sx, sz = w / q.L, hh / q.L
    end
    local t = make_sprite(pixels, w, hh, q.tx * span + dx, q.tz * span + dz, sx, sz, Z[q.layer], TOP[q.layer])
    t.offsetX, t.offsetZ = dx + (sx - span) / 2, dz + (sz - span) / 2
    t.payload = w * hh * 4`],
  ['local off = math.abs(p.x - ex)', 'ex, ez = ex + t.offsetX * ppm, ez + t.offsetZ * ppm\n                    local off = math.abs(p.x - ex)'],
  ['local count = 0\n    if tiles then for _ in pairs(tiles) do count = count + 1 end end\n    return count, DIAG.keep or (mobile and 64 or 112)',
   `local count, payload = 0, 0
    if tiles then for _, t in pairs(tiles) do
        count, payload = count + 1, payload + t.payload
    end end
    return count, DIAG.keep or (mobile and 64 or 112), payload`]
]);
patch('ktx.lua', [
  ['{width=index[name][1], height=index[name][2]}', '{width=index[name][1], height=index[name][2], payload=index[name][3]}']
]);
patch('actors.lua', [
  ['budget = (mobile and 160', 'AHEAD_SHARE = mobile and s.option("leanActors") ~= "0" and .50 or .75\n    budget = (mobile and 160'],
  ['cache[id] = c', 'c.payload = img.payload or c.bytes\n    cache[id] = c'],
  ['function M.memory() return bytes, budget end',
   `function M.memory()
    local payload = 0
    for _, c in pairs(cache) do payload = payload + c.payload end
    return bytes, budget, payload
end`]
]);
patch('view.script', [
  ['local bytes, budget = actors.memory()', 'local bytes, budget, actorBytes = actors.memory()'],
  ['local count, limit = ground.memory()', 'local count, limit, tileBytes = ground.memory()'],
  ['braidMemory(%d,%d,%d,%d,%d)', 'braidMemory(%d,%d,%d,%d,%d,%d,%d)'],
  ['bytes,budget,count,limit,math.floor(collectgarbage("count"))', 'bytes,budget,count,limit,math.floor(collectgarbage("count")),actorBytes,tileBytes']
]);
patch('page.html', [
  ['(bytes, budget, tiles, limit, luaKB) =>', '(bytes, budget, tiles, limit, luaKB, actorBytes, tileBytes) =>'],
  ["'Actors ' +", "'Actor cache (RGBA) ' +"],
  ["'\\nLua ' +", "'\\nPayload: actors ' + mib(actorBytes) + '  tiles ' + mib(tileBytes) + '\\nLua ' +"]
]);
