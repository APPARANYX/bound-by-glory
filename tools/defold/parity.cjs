const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const w = require('../../braid/weapons.js');

// Use zero-based side/role arguments on both runtimes. Lua arrays in
// returned weapon records use native one-based indices.
function parity(luaModule) {
  const literal = (x) => (x == null ? 'nil' : JSON.stringify(x));
  const lines = [
    'local w = (function()\n' + luaModule + '\nend)()',
    'local function check(actual, expected, label)',
    '  if type(expected) == "number" then',
    '    assert(type(actual)=="number" and math.abs(actual-expected) <= 1e-7, label.." got "..tostring(actual).." expected "..expected)',
    '  else assert(actual == expected, label) end',
    'end'
  ];
  let count = 0;
  function match(expr, expected) {
    if (expected && typeof expected === 'object') {
      for (const [k, v] of Object.entries(expected))
        match(expr + '[' + literal(Array.isArray(expected) ? Number(k) + 1 : k) + ']', v);
    } else {
      assert.ok(typeof expected !== 'number' || Number.isFinite(expected));
      lines.push(`check(${expr},${literal(expected)},${literal(expr)})`);
      count++;
    }
  }
  for (const side of [0, 1]) {
    match(`w.issue(${side},4)`, null);
    for (let role = 0; role < 5; role++) {
      const issued = role === 4 ? w.sidearm(side) : w.issue(side, role);
      const obj = role === 4 ? `w.sidearm(${side})` : `w.issue(${side},${role})`;
      match(obj, issued);
      for (const d of [15, 120, 500])
        for (const braced of [false, true]) {
          for (const fn of ['sigmaAt', 'hitScale'])
            match(`w.${fn}(${obj},${d},2,${braced})`, w[fn](issued, d, 2, braced));
          match(`w.burstAt(${obj},${d})`, w.burstAt(issued, d));
        }
    }
  }
  for (const model of Object.keys(w.GROUND))
    for (const stance of Object.keys(w.GROUND_BORE)) {
      for (const [elev, bore] of [
        [0, null],
        [0.04, 1.1],
        [-0.01, null]
      ]) {
        const args = [model, stance, elev, bore];
        const params = args.map(literal).join(',');
        for (const fn of ['groundHit', 'reach']) match(`w.${fn}(${params})`, w[fn](...args));
        for (const t of [0, 23.5, 197, 1000])
          match(`w.roundHeight(${params},${t})`, w.roundHeight(...args, t));
      }
    }
  const script = lines.join('\n');
  if (process.env.LUA) {
    const r = spawnSync(process.env.LUA, ['-'], { input: script, encoding: 'utf8' });
    if (r.error) throw r.error;
    assert.equal(r.status, 0, r.stderr);
  } else {
    const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
    const L = lauxlib.luaL_newstate();
    lualib.luaL_openlibs(L);
    if (lauxlib.luaL_dostring(L, to_luastring(script)) !== lua.LUA_OK)
      throw Error(to_jsstring(lua.lua_tostring(L, -1)));
  }
  console.log(count, 'JS/Lua comparisons passed using', process.env.LUA || 'Fengari');
}
module.exports = parity;
