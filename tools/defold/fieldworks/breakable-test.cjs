const assert = require('node:assert/strict'),
  vm = require('node:vm'),
  fs = require('node:fs');
const { lua, lauxlib, lualib, to_luastring: s, to_jsstring: t } = require('fengari');
module.exports = (original, js) => {
  // Drive the actual exported battle with controlled impacts. No test input ships.
  const build = source =>
    vm.runInNewContext(
      source.replace(
        'const data = frame(input);',
        'if(input.hit)b.terrain.impact(...input.hit);const data = frame(input);'
      ),
      { URLSearchParams }
    );
  const control = build(original),
    candidate = build(js);
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const run = code => {
    if (lauxlib.luaL_dostring(L, s(code))) throw Error(t(lua.lua_tostring(L, -1)));
  };
  run('M=(function() ' + fs.readFileSync(__dirname + '/breakables.lua', 'utf8') + '\nend)()');
  run(`shown={} uploads=0 meshes={} msg={post=function(id,m)shown[id]=m end}
 vmath={vector4=function(...)return {...}end}
 go={get=function(id)return id end,set=function() end} hash=function(k)return k end
 buffer={create=function(n)return {position={},texcoord0={},foliage={},n=n} end,get_stream=function(b,k)return b[k]end}
 resource={set_buffer=function(id,b)
    uploads=uploads+1 meshes[id]=b
    assert(#b.position==b.n*3 and #b.texcoord0==b.n*2)
    for _,v in ipairs(b.texcoord0) do assert(v>=0 and (v<=1 or (v>=2 and v<=3))) end
 end}
 function gone(slot)
    local b=meshes["remnants#mesh"]
    for _,offset in ipairs({0,b.n/2}) do
        for i=1,18 do assert(b.position[3*offset+(slot-1)*18+i]==0) end
    end
 end`);
  run(`
    M.reset({breakables={{1,2,15,15,11,11,0,802,1202,396,396,1,-1,5},
                         {2,2,20,15,11,11,0,1202,1202,396,396,1,-1,5}}},2.048)
    local b=meshes["canopies#mesh"]
    local body=meshes["remnants#mesh"]
    assert(#b.foliage==b.n*4 and b.foliage[3]==1 and b.foliage[27]==1)
    assert(body.position[1]~=0 and body.position[body.n*3/2+1]==0, "shadow only under soldiers")
    local initial=uploads
    M.update(1,{false,{15,15,0},{30,30,2}})
    assert(uploads==initial,"hidden, fallen or distant soldier faded a tree")
    M.update(2,{{18,15,2},{13,15,2}})
    assert(b.foliage[3]==-1 and b.foliage[27]==-1,"canopy radius across cell boundary")
    M.update(2.1,{{13,15,2}})
    assert(b.foliage[3]==-1 and math.abs(b.foliage[27]-(.14+.86*.85^6))<.0001)
    M.update(3,{{13,15,0}})
    assert(math.abs(b.foliage[3]-.14)<.001,"did not fade toward roof opacity")
    M.update(4,{{13,15,0,0,0,0,2}})
    assert(b.foliage[3]<-.999,"tree did not recover")
    M.apply({{1}})
    assert(b.position[1]==0 and b.position[19]~=0)
    M.reset({},2.048)
    assert(shown["canopies#mesh"]=="disable")
  `);
  console.log('Tree coverage, overlapping crowns, fade reversal, removal and reset passed');
  run('D=(function() ' + fs.readFileSync(__dirname + '/../scene_depth.lua', 'utf8') + '\nend)()');
  run(`
    local a={1,2,15,15,11,11,0,802,1202,396,396,1,-1,5}
    local b={2,2,20,15,11,11,0,1202,1202,396,396,1,-1,5}
    local function read(rows)
        M.reset({breakables=rows},2.048,D)
        local body=meshes["remnants#mesh"]
        local tops=meshes["canopies#mesh"]
        local before=table.concat(body.position,",")..":"..table.concat(tops.position,",")
        M.apply({{1}})
        gone(1)
        assert(tops.position[1]==0 and tops.position[19]~=0)
        return before
    end
    local rows={b,a}
    assert(read({a,b})==read(rows) and rows[1]==b,"unstable crown, body or shadow order")
    M.reset({},2.048)
  `);
  console.log('M3 reversed tree buffers, owner retirement and original input passed');
  const table = a => JSON.stringify(a).replaceAll('[', '{').replaceAll(']', '}');
  require('./contact-test.cjs')(js, run, table);
  for (const scenario of ['meeting', 'bocage']) {
    const opts = { scenario, seed: 7, fieldworks: true, worldMesh: true };
    const start = (fn, extra) => fn(JSON.stringify({ ...opts, ...extra }));
    const on = start(candidate, { breakableMesh: true }),
      off = start(candidate),
      baseline = start(control);
    function check(hit) {
      const input = JSON.stringify({ peek: true, hit });
      const frame = JSON.parse(on(input)),
        changes = frame.breakables;
      delete frame.breakables;
      const expected = JSON.parse(baseline(input));
      assert.deepEqual(frame, expected);
      assert.deepEqual(JSON.parse(off(input)), expected);
      return changes;
    }
    const initial = check();
    assert.equal(new Set(initial.map(r => r[0])).size, initial.length);
    assert(initial.every(r => r.every(Number.isFinite)));
    run(
      'M.reset({breakables=' + table(initial) + '},2.048);before=uploads;M.apply(nil);assert(before==uploads)'
    );
    assert.equal(check(), undefined);
    if (scenario === 'meeting') {
      assert.equal(initial.filter(r => r[1] === 1).length, 14);
      const pile = initial.find(r => r[2] === 120 && r[3] === 205);
      const hit = check([120, 205, 0, 'shell']);
      assert.deepEqual(hit, [[pile[0]]]);
      run('M.apply(' + table(hit) + ');gone(9);assert(uploads==before+1)');
      const breach = check([250, 234, 1, 'shell']);
      assert.equal(breach.length, 3);
      assert.equal(breach[0].length, 1);
      const [, left, right] = breach;
      assert.equal(left[2] - left[4] / 2, 238);
      assert.equal(right[2] + right[4] / 2, 262);
      assert(Math.abs(right[2] - right[4] / 2 - left[2] - left[4] / 2 - 4.2) < 1e-6);
      run('M.apply(' + table(breach) + ');gone(9);gone(23)');
    } else {
      const hedge = initial.find(r => r[1] === 3);
      const delta = check([hedge[2], hedge[3], 1, 'ram']);
      assert(delta.some(r => r[0] === hedge[0] && r.length === 1));
      run('M.apply(' + table(delta) + ');gone(1)');
    }
    run('M.reset({},2.048);assert(shown["caps#mesh"]=="disable" and shown["remnants#mesh"]=="disable")');
    console.log('Breakable mesh parity, damage and reset passed', scenario, initial.length);
  }
};
