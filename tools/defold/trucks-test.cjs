// The battle's troop trucks on their way to the game (opts.trucks, braid/trucks.js; its rules are trucks-check.cjs's):
// nothing sent without them; battle.js's records read back by trucks.lua (run in Fengari); every picture it asks for
// is in truck-pack.cjs's pack; the riders it draws are the men on the benches; wrecks and wheels as they should be.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const { bundle } = require('./live.cjs');
const exported = require('./export.cjs');
const { pack } = require('./truck-pack.cjs');
const tankPack = require('./tank-pack.cjs');

const options = more => ({
  ...exported.labOptions(),
  ...exported.scenarios().get('meeting'),
  scenario: 'meeting',
  seed: 3,
  destruction: true,
  trueFlight: true,
  ...more
});
const start = more => {
  const tick = vm.runInNewContext(bundle(options(more)))('{}');
  return input => JSON.parse(tick(JSON.stringify(input || {})));
};
const literal = v =>
  Array.isArray(v)
    ? '{' + v.map(literal).join(',') + '}'
    : v === null || v === undefined
      ? 'nil'
      : typeof v === 'object'
        ? '{' +
          Object.entries(v)
            .map(([k, x]) => `[${JSON.stringify(k)}]=${literal(x)}`)
            .join(',') +
          '}'
        : JSON.stringify(v);

(async () => {
  const files = {};
  const data = await pack((f, d) => (files[f] = d));
  const tanks = await tankPack.pack(() => {});
  assert.ok(files['data/trucks.png'] && files['data/trucks.json'], 'the pack is written');
  assert.equal(data.seats.length, 8);

  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const run = text => {
    if (lauxlib.luaL_dostring(L, to_luastring(text))) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
    const out = lua.lua_tostring(L, -1);
    return out ? to_jsstring(out) : '';
  };
  run(`math.atan2 = math.atan2 or math.atan
    local DATA = ${literal(data)}
    DESTRUCTION = ${literal(tanks.destruction.frames)}
    json = {decode = function() return DATA end}
    sys = {load_resource = function() return "" end}
    package.preload["state"] = function() return {ppm = 2, camrot = 0} end
    package.preload["tanks"] = function() return {} end
    T = (function() ${fs.readFileSync(path.join(__dirname, 'trucks.lua'), 'utf8')} end)()
    T.init()
    FRAMES = DATA.frames
    CLASSES = {}
    -- Every picture of a layout: in its pack, its frame there; the riders' count.
    function check(st, now)
      local riders = 0
      for _, q in ipairs(T.layout(st, now)) do
        local frames = q.destruction and DESTRUCTION[q.anim] or FRAMES[q.anim] and FRAMES[q.anim].rects
        assert(frames, "no pictures " .. tostring(q.anim))
        assert(frames[q.frame + 1], q.anim .. " has no frame " .. q.frame)
        assert(q.w > 0 and q.h > 0 and q.x == q.x and q.y == q.y and q.angle == q.angle, q.part)
        if q.part:match("^rider") then riders = riders + 1 end
      end
      return riders
    end`);

  // 1. Without trucks there is nothing of them in a frame.
  {
    const tick = start({ trucks: 0 });
    for (let i = 0; i < 5; i++) assert.equal(tick().trucks, undefined);
  }

  // 2. With them: two a side, the records read back as they stood, the men aboard drawn only as riders.
  const tick = start({ trucks: 2 });
  let rows = 0,
    riders = 0,
    moved = 0;
  const first = {};
  for (let i = 0; i < 1200; i++) {
    const f = tick();
    assert.ok(f.trucks && Array.isArray(f.trucks.t), 'trucks in every frame');
    if (i === 0) assert.equal(f.trucks.t.length, 4);
    for (const r of f.trucks.t) {
      assert.equal(r.length, 13);
      assert.equal(r[12].length, 8);
      for (const [i, c] of [...r[12]].entries())
        assert.equal(c !== '-', !!(r[10] & (1 << i)), 'a role a man seated');
      if (!(r[0] in first)) first[r[0]] = [r[2], r[3]];
      else if (Math.hypot(r[2] - first[r[0]][0], r[3] - first[r[0]][1]) > 20) moved++;
    }
    if (i % 20) continue;
    rows += f.trucks.t.length;
    const lines = run(`T.take(${literal(f.trucks)})
      local n, out = 0, {}
      for _, st in ipairs(T.states(.5)) do
        n = n + check(st, ${i / 10})
        -- each rider as his own class
        for _, q in ipairs(T.layout(st, ${i / 10})) do
          local seat = tonumber(q.part:match("^rider(%d)$") or "")
          if seat then
            local want = ({["0"] = "rifleman", ["1"] = "gunner", ["2"] = "scout", ["3"] = "sergeant", ["4"] = "medic"})[st.roles:sub(seat, seat)]
            assert(q.anim:find(" " .. want .. " ", 1, true), q.anim .. " for " .. st.roles)
            CLASSES[want] = true
          end
        end
      end
      for _, st in ipairs(T.states(0)) do check(st, ${i / 10}) end
      return n`);
    const seated = f.trucks.t
      .filter(r => r[11] && !r[8])
      .reduce((n, r) => n + r[10].toString(2).replace(/0/g, '').length, 0);
    assert.equal(+lines, seated, 'one rider drawn a man on a bench');
    riders += seated;
  }
  assert.ok(rows > 0 && moved > 0, 'they drive');
  assert.ok(riders > 0, 'men rode them');
  const classes = run(
    `local t = {} for k in pairs(CLASSES) do t[#t + 1] = k end table.sort(t) return table.concat(t, " ")`
  );
  assert.ok(classes.split(' ').length >= 2, 'more than one class rode: ' + classes);

  // 3. A wreck: scorch, the blast, its fire, then only the burnt body; no wheels, nobody on it.
  const wreck = t =>
    run(`local list = T.layout({id = "x", side = "ge", x = 0, z = 0, heading = 1, steer = 0, roll = 0, v = 0,
      wreck = true, destroyedAt = 10, seats = 255}, ${t})
      check({id = "x", side = "ge", x = 0, z = 0, heading = 1, wreck = true, destroyedAt = 10, seats = 255}, ${t})
      local parts = {}
      for _, q in ipairs(list) do parts[#parts + 1] = q.part end
      table.sort(parts)
      return table.concat(parts, " ")`);
  assert.equal(wreck(10.1), 'body boom fire1 fire2 scorch soot1 soot2');
  assert.equal(wreck(60), 'body scorch');
  // A moving truck: both axles, the front one turned by the lock, its wheels rolling.
  const moving = run(`local a, b = {}, {}
    for _, q in ipairs(T.layout({side = "us", heading = 0, steer = .4, roll = 0, seats = 0}, 0)) do a[q.part] = q end
    for _, q in ipairs(T.layout({side = "us", heading = 0, steer = .4, roll = .3, seats = 0}, 0)) do b[q.part] = q end
    return string.format("%.3f %.3f %d %d", a.front.angle, a.rear.angle, a.rear.frame, b.rear.frame)`).split(
    ' '
  );
  assert.equal(+moving[0], -0.4);
  assert.equal(+moving[1], 0);
  assert.notEqual(moving[2], moving[3], 'the wheels roll');
  console.log(
    `trucks-test: ok (${rows} records read back, ${riders} riders drawn as ${classes}, ${moved} moves)`
  );
})().catch(e => {
  console.error(e);
  process.exit(1);
});
