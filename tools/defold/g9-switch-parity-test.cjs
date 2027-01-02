// G9 cumulative launcher rollback preflight; no engine or battle run.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const { battleOptions } = require('../../braid/battle-setup.js');
const { createBattle } = require('../../braid/world.js');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const airOptions = read('live.script').match(/local function air_options\(opts\)[\s\S]*?\nend/)[0];
const state = read('state.lua');
const keys = [
  'logisticsFlow',
  'logisticsTiming',
  'logisticsMobility',
  'logisticsEstimates',
  'logisticsRelief'
];
const keyList = keys.map(k => JSON.stringify(k)).join(',');
const options = search => battleOptions({ scenario: 'meeting', seed: 3, search });
const vector = opts => keys.map(k => Number(opts[k] === true)).join('');
function defold(search, native = {}, web = true) {
  const table = Object.entries(native)
    .map(([k, v]) => '[' + JSON.stringify('braid.' + k) + ']=' + JSON.stringify(v))
    .join(',');
  const L = lauxlib.luaL_newstate();
  try {
    lualib.luaL_openlibs(L);
    const program = `
local config = {${table}}
sys = {get_config_string=function(key, default) return config[key] or default end}
html5 = ${web ? '{run=function() return ' + JSON.stringify(search) + ' end}' : 'nil'}
local s = (function() ${state} end)()
${airOptions}
local opts = air_options({
    logisticsFlow=true, logisticsTiming=true, logisticsMobility=true,
    logisticsEstimates=true, logisticsRelief=true, g8Visibility=true
})
local result = {}
for _, key in ipairs({${keyList},"g8Visibility"}) do
    result[#result+1] = '"' .. key .. '":' .. tostring(not not opts[key])
end
return "{" .. table.concat(result,",") .. "}"`;
    if (lauxlib.luaL_dostring(L, to_luastring(program)))
      throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
    return JSON.parse(to_jsstring(lua.lua_tostring(L, -1)));
  } finally {
    lua.lua_close(L);
  }
}
const enabled = '&logisticsMobility=1&logisticsEstimates=1&logisticsRelief=1';
const cases = [
  ['', '11000'],
  ['?x=0' + enabled, '11111'],
  ['?logisticsFlow=1' + enabled, '10000'],
  ['?logisticsFlow=1&logisticsTiming=1' + enabled, '11111'],
  ['?logisticsFlow=0' + enabled, '00000'],
  ['?logisticsFlow=1&logisticsFlow=0' + enabled, '00000'],
  ['?logisticsFlow=0&logisticsFlow=1' + enabled, '00000'],
  ['?logisticsFlow=%30' + enabled, '11111'],
  ['?logisticsTiming=1&logisticsTiming=OFF' + enabled, '10000'],
  ['?logisticsTiming=FALSE&logisticsTiming=1' + enabled, '10000'],
  ['?logisticsTiming=%30' + enabled, '11111'],
  ['?logisticsMobility=%31&logisticsEstimates=1&logisticsRelief=1', '11000'],
  ['?logisticsMobility=true&logisticsEstimates=1&logisticsRelief=1', '11000'],
  ['?logisticsMobility=1junk&logisticsEstimates=1&logisticsRelief=1', '11000'],
  ['?LOGISTICSMOBILITY=1&logisticsEstimates=1&logisticsRelief=1', '11000'],
  ['?LOGISTICSMOBILITY=OFF' + enabled, '11000'],
  ['?logisticsMobility=%30' + enabled, '11111'],
  ['?logisticsFlow=bogus' + enabled, '11111']
];
for (const [index, key] of keys.entries()) {
  if (index < 2) continue;
  for (const off of ['0', 'false', 'OFF']) {
    cases.push(['?x=0' + enabled + '&' + key + '=' + off, '1'.repeat(index) + '0'.repeat(5 - index)]);
    cases.push(['?' + key + '=' + off + enabled, '1'.repeat(index) + '0'.repeat(5 - index)]);
  }
}
for (const [search, expected] of cases) {
  const lab = options(search);
  const overlay = defold(search);
  assert.equal(vector(lab), expected, 'Lab ' + search);
  assert.equal(vector(overlay), expected, 'Defold ' + search);
  // Test the actual normalized World flags, not just the raw option overlay.
  const labWorld = createBattle(lab).rt.flags;
  const defoldWorld = createBattle({ ...options(''), ...overlay }).rt.flags;
  assert.equal(vector(labWorld), expected, 'Lab World ' + search);
  assert.equal(vector(defoldWorld), expected, 'Defold World ' + search);
}
// Native configuration takes precedence over the browser, and ordinary
// G8a's first decoded value remains independent of G7 rollback parsing.
const allOn = Object.fromEntries(keys.map(key => [key, '1']));
assert.equal(vector(defold('?logisticsFlow=0&logisticsTiming=0&logisticsMobility=0', allOn)), '11111');
assert.equal(vector(defold('', allOn, false)), '11111');
assert.equal(vector(defold('', { ...allOn, logisticsEstimates: '0' }, false)), '11100');
assert.equal(defold('?g8Visibility=0&g8Visibility=1' + enabled).g8Visibility, false);
assert.equal(defold('?g8Visibility=1&g8Visibility=0' + enabled).g8Visibility, true);
assert.equal(defold('?g8Visibility=%31' + enabled).g8Visibility, true);
console.log(
  'G9 switch parity: ' +
    cases.length +
    ' browser query fixtures, native config and independent G8a parsing passed; readiness HOLD.'
);
