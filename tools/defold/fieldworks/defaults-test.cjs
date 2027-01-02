// Check the web export's actual option expressions against the actual battle factory.
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm'),
  assert = require('node:assert/strict');
const { lua, lauxlib, lualib, to_luastring: s, to_jsstring: t } = require('fengari');
const read = f => fs.readFileSync(path.join(process.argv[2], f), 'utf8');
require('./stamps-test.cjs');
const view = read('view.script'),
  keys = ['fieldworks', 'worldMesh', 'breakableMesh', 'contactShadows'];
const lines = view.split('\n').filter(line => keys.some(k => line.trim().startsWith('opts.' + k + ' =')));
assert.equal(lines.length, 4);
const flag = read('state.lua').match(/function M.flag\(name, default\)[\s\S]*?\nend/)[0];
const factory = vm.runInNewContext(read('data/battle.js'), { URLSearchParams });
function optionsFor(value, road) {
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const code = `M={option=function() return "${value}" end}
 ${flag}
 local s,opts=M,{road=${road || 'nil'}}
 ${lines.join('\n')}
 return ${keys.map(k => 'opts.' + k).join(',')}`;
  if (lauxlib.luaL_dostring(L, s(code))) throw Error(t(lua.lua_tostring(L, -1)));
  const options = Object.fromEntries(keys.map((key, i) => [key, !!lua.lua_toboolean(L, i + 1)]));
  return options;
}
for (const value of ['', '0', '1']) {
  const options = optionsFor(value);
  for (let chapter = 1; chapter <= 6; chapter++) assert.deepEqual(optionsFor(value, chapter), options);
  const active = value !== '0';
  for (const key of keys) assert.equal(options[key], active, key);
  const frame = JSON.parse(factory(JSON.stringify(options))('{"peek":true}'));
  assert.equal(frame.setup.fieldworksActive, active);
  assert.equal(!!frame.setup.worldStamps, active);
  if (value === '') require('./retained-test.cjs')(read, frame.setup);
  assert.equal(!!frame.breakables, active);
  assert.equal(!!frame.contact, active);
  assert.equal(frame.men.length, 80);
}
assert(view.includes('s.option("mem")=="1"'));
assert(view.includes('s.flag("perf", false)'));
console.log('Defold web defaults and explicit 0/1 rollback passed');
