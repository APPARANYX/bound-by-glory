// The tanks and their commanders (tank-pack.cjs, tank_crew.lua, tanks.lua, tank_range.lua; the Lua run in Fengari):
// every picture's place against the packs' own numbers, turned by a second route; the commander's whole run, and
// broken off at every moment, at frame rates from 4 to 240 a second; and that none of it reaches the battle.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = require('fengari');
const readPng = require('./read-png.cjs');
const readback = require('./pixel-readback.cjs');

function cell(image, [x, y, w, h]) {
  assert([x, y, w, h].every(Number.isInteger));
  assert(x >= 0 && y >= 0 && x + w <= image.width && y + h <= image.height && w > 0 && h > 0);
  const bytes = Buffer.alloc(w * h * 4);
  for (let row = 0; row < h; row++) {
    const offset = ((y + row) * image.width + x) * 4;
    image.rgba.copy(bytes, row * w * 4, offset, offset + w * 4);
  }
  return bytes;
}

const { pack } = require('./tank-pack.cjs');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const art = path.join(__dirname, '../../braid/sprites/tanks');
const armor = JSON.parse(fs.readFileSync(path.join(art, 'armor.json'), 'utf8'));
const bocage = JSON.parse(fs.readFileSync(path.join(art, 'bocage.json'), 'utf8'));
const commander = JSON.parse(fs.readFileSync(path.join(art, 'commander.json'), 'utf8'));

const literal = v =>
  Array.isArray(v)
    ? '{' + v.map(literal).join(',') + '}'
    : v && typeof v === 'object'
      ? '{' +
        Object.entries(v)
          .map(([k, x]) => `[${JSON.stringify(k)}]=${literal(x)}`)
          .join(',') +
        '}'
      : JSON.stringify(v);
function run(text) {
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  if (lauxlib.luaL_dostring(L, to_luastring(text))) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
  const out = lua.lua_tostring(L, -1);
  return out ? to_jsstring(out) : '';
}
const near = (a, b, what, by = 1e-6) => assert.ok(Math.abs(a - b) < by, `${what}: ${a}, not ${b}`);

(async () => {
  const files = {};
  const data = await pack((f, d) => (files[f] = d));
  // The Lua, with the data (its size and sheets left out of what the crew needs) and the modules by name.
  const env =
    `math.atan2 = math.atan2 or math.atan
     local DATA = ${literal({ ...data, sheets: {} })}
     package.preload["state"] = function() return {ppm = 2, camrot = 0} end
     package.preload["tank_crew"] = function(...) ${read('tank_crew.lua')} end
     package.preload["tank_range"] = function(...) ${read('tank_range.lua')} end
     package.preload["tank_sound"] = function(...) ${read('tank_sound.lua')} end
     package.preload["destruction"] = function(...) ${read('destruction.lua')} end
     package.preload["tanks"] = function(...) ${read('tanks.lua')} end
     local crew, range, tanks = require "tank_crew", require "tank_range", require "tanks"
     tanks.load(DATA)
     local function want(t)
       local w = {crew = 1, exposed = true, role = "scan", look = 0, aim = 0, turret = 0, roof = true, shots = 0}
       for k, v in pairs(t or {}) do w[k] = v end
       return w
     end
     local function run(c, seconds, w, fps)
       local n = math.max(1, math.floor(seconds * (fps or 60) + .5))
       for _ = 1, n do crew.step(c, seconds / n, w) end
       return crew.pose(c)
     end
  ` + '\n';

  // The battle menu has a name and a value node for each of its choices, however many (a browser has one more).
  const hud = read('hud.gui_script');
  assert.ok(hud.includes('for i=1,2*#PICKS do self.scn_text[i]'), 'the menu makes a node pair a choice');
  assert.ok(
    hud.lastIndexOf('PICKS[#PICKS+1]=') < hud.indexOf('function init(self)'),
    'all known before init'
  );

  // Destruction sprites use one separate sheet. Their transforms must outlive the shooter pose.
  const sheet = data.destruction;
  const pixels = readPng(files['data/destruction.png']);
  assert.equal(pixels.width, 1024);
  assert.equal(pixels.height, 1024);
  // Color thresholds were calibrated on premultiplied readback.
  pixels.rgba = readback(pixels);
  for (const name of ['flame', 'soot', 'cookoff', 'he', 'frag', 'ap']) {
    let pale = 0,
      hot = 0,
      solid = 0;
    for (const rect of sheet.frames[name]) {
      const a = cell(pixels, rect);
      for (let i = 0; i < a.length; i += 4) {
        const r = a[i],
          b = a[i + 2],
          alpha = a[i + 3];
        if (alpha > 18 && alpha < 243 && b > 130 && r - b < 48) pale++;
        if (alpha > 96 && r - b > 86) hot++;
        if (alpha > 72) solid++;
      }
    }
    assert.ok(pale < 64, name + ': ' + pale + ' pale translucent pixels');
    assert.ok(solid > 4000, name + ': lost body');
    if (name === 'flame' || name === 'cookoff') assert.ok(hot > 5000, name + ': lost core');
  }
  const rects = Object.values(sheet.frames).flat();
  assert.equal(rects.length, 64);
  assert.equal(new Set(rects.map(r => r.join(','))).size, 64);
  for (const [x, y, w, h] of rects)
    assert(w === 128 && h === 128 && x % w === 0 && y % h === 0 && x >= 0 && x < 1024 && y >= 0 && y < 1024);
  run(
    env +
      `
    local fx = require "destruction"
    for _,t in ipairs(DATA.tanks) do
      for _,mode in ipairs({"cold","burn","cookoff"}) do
        local e,st={}, {x=0,z=0,heading=.2,turret=.4,loss=mode,burst={n=0}}
        fx.step(e,st,0)
        st.wreck=true
        fx.step(e,st,1)
        local function view(now)
          local list,parts={},{}
          fx.draw(list,e,st,t,DATA.destruction.mounts[t.name],now)
          for _,v in ipairs(list) do
            assert(DATA.destruction.frames[v.anim][v.frame+1] and not parts[v.part])
            assert(v.alpha>0 and v.alpha<=1 and v.w>0)
            parts[v.part]=v
          end
          return parts
        end
        local middle,last=view(1.5),view(31)
        assert(middle.d_body and middle.d_turret and last.d_body and not last.d_fire1)
        assert((middle.d_fire1~=nil)==(mode~="cold"))
        assert((math.abs(last.d_turret.x)>2)==(mode=="cookoff"))
        local early, burning, late = view(1.08), view(3), view(26)
        assert((early.d_light ~= nil) == (mode ~= "cold"))
        assert((early.d_sparks ~= nil) == (mode == "cookoff"))
        assert(not burning.d_sparks and not burning.d_boom and not late.d_light and not late.d_oil1)
        if mode ~= "cold" then
          assert(burning.d_fire1 and burning.d_fire1.w ~= view(3.05).d_fire1.w)
          assert(burning.d_oil1 or burning.d_oil2)
        end
        for j=0,90 do
          local parts = view(1+j/60)
          if mode=="cold" then assert(not parts.d_fire1 and not parts.d_boom) end
        end
        st.wreck=false
        fx.step(e,st,32)
        assert(not next(view(32)))
        for i,kind in ipairs({"he","ap","smoke"}) do
          st.burst={n=i,x=10,z=2,ammo=kind,heading=.2}
          fx.step(e,st,33+i)
          assert(next(view(33+i+.1)))
        end
        assert(view(37).d_hit31 and not next(view(50)))
      end
    end
  `
  );
  console.log(
    'Destruction: 64 cells without pale rims, six vehicles, three loss states, three impact types and cleanup'
  );

  // 1. The pictures: every frame of both packs is there once, whole, in a cell no other touches.
  for (const [side, sheet] of Object.entries(data.sheets)) {
    const cells = Object.values(sheet.frames).flat();
    const tanks = data.tanks.filter(t => t.side === side);
    const roofs = tanks.filter(t => t.roof).length;
    assert.equal(
      cells.length,
      tanks.length * (16 + 3 + 6) +
        roofs +
        8 +
        8 +
        6 +
        8 +
        4 +
        6 +
        8 +
        16 +
        3 +
        2 +
        tanks.filter(t => t.prongs).length
    );
    for (const [i, [x, y, w, h]] of cells.entries()) {
      assert.ok(x >= 2 && y >= 2 && x + w + 2 <= sheet.width && y + h + 2 <= sheet.height, 'in the picture');
      for (const [a, b, c, d] of cells.slice(i + 1))
        assert.ok(x + w < a || a + c < x || y + h < b || b + d < y, 'cells apart');
    }
    const image = readPng(files[`data/tanks-${side}.png`]);
    assert.deepEqual([image.width, image.height], [sheet.width, sheet.height]);
    const solid = rect => cell(image, rect).some((v, i) => i % 4 === 3 && v > 8);
    for (const t of tanks) {
      const lids = sheet.frames[t.name + ' hatch'].map(solid);
      assert.deepEqual(
        lids,
        [false, true, true, true, true, true],
        t.name + ': the shut hatch draws nothing'
      );
    }
    assert.ok(!solid(sheet.frames.emerge[0]) && !solid(sheet.frames.duck[5]), 'he is gone at both ends');
  }

  run(
    env +
      `
    local e, st = {}, {x=2, z=3, heading=0, turret=0, cannon=9}
    assert(not tanks.shot(e, st, 0))
    st.cannon = 10
    local shot = tanks.shot(e, st, .05)
    assert(shot.age == 0)
    local function fx()
      local effects = {}
      for _, q in ipairs(tanks.layout(DATA.tanks[1], st, 0, -st.turret, {hatch=0, yaw=0}, false, shot)) do
        if q.alpha then
          assert(q.alpha > 0 and q.alpha <= 1)
          effects[q.part] = q
        end
      end
      return effects
    end
    assert(fx().blast and not fx().smoke)
    tanks.shot(e, st, .07)
    local a = fx()
    assert(a.left_dust.x < 0 and a.right_dust.x > 0)
    assert(a.blast and a.smoke and a.port.x < a.starboard.x)
    st.x, st.z, st.turret = 7, 10, 2
    local b = fx()
    assert(math.abs(a.smoke.x - b.smoke.x - 5) < .0001 and math.abs(a.port.y - b.port.y - 7) < .0001)
    tanks.shot(e, st, .2)
    assert(not fx().blast and fx().smoke)
    assert(not tanks.shot(e, st, 1))
    st.cannon = 11
    assert(tanks.shot(e, st, .1))
    st.wreck = true
    assert(not tanks.shot(e, st, .01))
  `
  );

  // 2. The places: Lua's layout against the packs' pixels put through 2D canvas transforms (y down, clockwise).
  const mat = {
    turn: (m, a) => {
      const [c, s] = [Math.cos(a), Math.sin(a)];
      return [m[0] * c + m[2] * s, m[1] * c + m[3] * s, m[2] * c - m[0] * s, m[3] * c - m[1] * s, m[4], m[5]];
    },
    move: (m, x, y) => [m[0], m[1], m[2], m[3], m[4] + m[0] * x + m[2] * y, m[5] + m[1] * x + m[3] * y]
  };
  let places = 0;
  for (const t of data.tanks) {
    const q = armor[t.name].parts,
      m = commander.mounts[t.name];
    for (const [hull, turret, yaw, roof] of [
      [0, 0, 0, 0],
      [Math.PI / 2, 0, 1, 0.5],
      [Math.PI, -Math.PI / 2, -2, 3],
      [-Math.PI / 2, 0.7, 0.3, -1],
      [0.8, -0.8, 2.5, 2.5]
    ]) {
      // Headings here clockwise, as BRAID's and the canvas's; Lua's are the other way.
      const got = JSON.parse(
        run(
          env +
            `local out = {}
          for _, p in ipairs(tanks.layout(tanks.spec("${t.name}"), {left = 0, right = 0, x = 0, z = 0}, ${-hull}, ${-turret},
            {hatch = 5, clip = "recoil", frame = 1, yaw = ${-yaw}, roof = ${-roof}, hold = 1, recoil = 5 / 160, flash = true, pool = 15},
            ${!!t.roof}, {age=0, x=0, z=0, hull=0, turret=${-turret}})) do
            out[#out + 1] = string.format('"%s":[%.9f,%.9f,%.9f,%.9f]', p.part, p.x, p.y, p.w, p.h)
          end
          return "{" .. table.concat(out, ",") .. "}"`
        )
      );
      const base = [1, 0, 0, 1, 0, 0],
        H = mat.turn(base, hull),
        T = mat.turn(base, turret);
      const at = (part, M, pivot, w, h, k = 1) => {
        const C = mat.move(M, (w / 2 - pivot[0]) * k, (h / 2 - pivot[1]) * k);
        near(got[part][0] * t.metre, C[4], `${t.name} ${part} x`, 1e-5);
        near(-got[part][1] * t.metre, C[5], `${t.name} ${part} y`, 1e-5);
        near(got[part][2] * t.metre, w * k, `${t.name} ${part} width`, 1e-5);
        places++;
      };
      for (const p of ['left', 'right'])
        at(p, mat.move(H, ...q[p].offset), q[p].pivot, ...q[p].frames[0].slice(2));
      at('hull', H, q.hull.pivot, ...q.hull.rect.slice(2));
      assert.equal('prongs' in got, t.side === 'us', 'prongs on the American tanks');
      if (t.prongs) {
        const p = bocage.prongs[t.name];
        at('prongs', mat.move(H, ...p.offset), p.pivot, ...p.rect.slice(2));
      }
      // Parted at the mantlet: the turret from the row where the barrel ends, less what lies under it.
      const [w, h] = q.turret.rect.slice(2),
        cut = h - t.turret.size[1];
      at('barrel', T, q.turret.pivot, w, t.barrel.size[1]);
      at('turret', mat.move(T, 0, cut), q.turret.pivot, w, h - cut);
      assert.ok(cut % 2 === 0 && t.barrel.size[1] === cut + 4 && cut < q.turret.pivot[1], t.name + ' parted');
      const hatch = mat.move(T, m.center[0] - q.turret.pivot[0], m.center[1] - q.turret.pivot[1]);
      at('hatch', hatch, [96, 96], 192, 192, m.hatchWidth / 192);
      at('crew', mat.turn(hatch, yaw), [80, 80], 160, 160, m.crewWidth / 160);
      at('pool', mat.turn(hatch, yaw), [96, 96], 192, 192, (m.crewWidth * 1.65) / 192);
      // The main gun's flash at the end of the barrel, which every turret's picture has at its top.
      const mainTip = mat.move(T, t.muzzle[0], -t.muzzle[1] - (got.blast[3] * t.metre) / 2);
      near(got.blast[0] * t.metre, mainTip[4], t.name + ' barrel x', 1e-5);
      near(-got.blast[1] * t.metre, mainTip[5], t.name + ' barrel y', 1e-5);
      assert.ok(Math.abs(t.muzzle[0]) < 12 && t.muzzle[1] === q.turret.pivot[1], t.name + ' barrel is ahead');
      assert.equal('roof' in got, !!m.roof);
      if (!m.roof) continue;
      const r = m.roof,
        grip = mat.move(mat.turn(hatch, roof), r.hand[0], r.hand[1] + (5 * m.crewWidth) / 160);
      at('roof', grip, r.grip, ...q.roof.rect.slice(2), r.scale);
      const muzzle = mat.move(grip, (r.muzzle[0] - r.grip[0]) * r.scale, (r.muzzle[1] - r.grip[1]) * r.scale);
      near(got.flash[0] * t.metre, muzzle[4], t.name + ' muzzle x', 1e-5);
      near(-got.flash[1] * t.metre, muzzle[5], t.name + ' muzzle y', 1e-5);
    }
  }
  assert.ok(!data.tanks.find(t => t.name === 'Panzer II Luchs').roof, 'no roof gun on the Luchs');
  assert.deepEqual(
    data.tanks.filter(t => t.roof && t.roof.on).map(t => t.side),
    ['us', 'us', 'us'],
    'German roof guns only where asked for'
  );
  console.log(`Tanks: ${places} pictures where the packs put them, six mounts at five headings`);

  // 3. The commander's run, the same at any frame rate.
  const walk = fps =>
    run(
      env +
        `local c, log = crew.new(DATA), {}
      local function at(name, seconds, w)
        local p = run(c, seconds, w, ${fps})
        log[#log + 1] = name .. ":" .. c.phase .. "," .. p.hatch .. "," .. tostring(p.clip)
      end
      at("shut", 1, want({exposed = false}))
      at("scan", 3, want())
      at("binoculars", 2, want({role = "observe"}))
      at("lowered", 1.5, want())
      at("gun", 3, want({role = "gun"}))
      at("cover", 2, want({exposed = false, role = "gun"}))
      at("again", 3, want())
      at("hit", 3, want({down = true, bleeding = true}))
      at("replaced", 2, want({crew = 2, exposed = false}))
      at("up", 3, want({crew = 2}))
      return table.concat(log, " ")`
    );
  const expected =
    'shut:closed,0,nil scan:scan,5,scan binoculars:raise,5,binoculars lowered:scan,5,scan gun:gun,5,operate ' +
    'cover:closed,0,nil again:scan,5,scan hit:slump,5,slump replaced:closed,0,nil up:scan,5,scan';
  for (const fps of [4, 10, 30, 60, 240]) assert.equal(walk(fps), expected, fps + ' frames a second');

  // 4. Broken off at every moment: the lid never moves over a man who shows, he never jumps from hidden to whole
  // or back (but the slump, from a whole man), and he always ends where his orders say.
  run(
    env +
      `local HIDDEN = {emerge = {[0] = true}, duck = {[4] = true, [5] = true}}
    local function whole(p) return p.clip and not (p.clip == "emerge" and p.frame < 4) and not (p.clip == "duck" and p.frame > 1) end
    local function shows(p) return p.clip and not (HIDDEN[p.clip] and HIDDEN[p.clip][p.frame]) end
    local first = {want(), want({role = "observe"}), want({role = "gun"})}
    local then_ = {want({exposed = false}), want({role = "observe"}), want({role = "gun"}), want({down = true, bleeding = true}), want({role = "gun", roof = false})}
    local ends = {"closed", "raise", "gun", nil, "scan"}
    for a, w1 in ipairs(first) do for b, w2 in ipairs(then_) do for k = 0, 200, 1 do
      local c = crew.new(DATA)
      run(c, k * .02, w1)
      local before = crew.pose(c)
      for i = 1, 300 do
        crew.step(c, 1 / 60, w2)
        local p = crew.pose(c)
        local name = a .. "/" .. b .. " cut at " .. k * .02 .. " s, frame " .. i .. ", " .. c.phase
        if shows(p) then assert(p.hatch == 5, name .. ": the lid moves over him") end
        assert(not (whole(p) and not shows(before)) and not (whole(before) and not shows(p)), name .. ": he jumps")
        assert(math.abs(p.hatch - before.hatch) <= 1, name .. ": the lid jumps")
        before = p
      end
      if ends[b] then assert(c.phase == ends[b], a .. "/" .. b .. " ends " .. c.phase)
      else
        assert(c.lost and (c.phase == "slump" or c.phase == "closed"), "a casualty ends " .. c.phase)
        assert((before.pool == 15) == (c.phase == "slump"), "only a man hit in the open bleeds on the turret")
        -- Nothing but another man brings one up again.
        run(c, 5, want({role = "gun", shots = 50}))
        assert(c.phase == "slump" or c.phase == "closed", "he is back up: " .. c.phase)
      end
    end end end`
  );

  // 5. The gun: rounds kick and flash only while he has it, once each; slumped he keeps his heading on the turret,
  // and the pool starts .32 s into the fall, once, and stays.
  run(
    env +
      `local c = crew.new(DATA)
    run(c, 4, want({role = "observe", shots = 7}))
    assert(not run(c, .02, want({role = "observe", shots = 9})).flash, "a round that is not his")
    run(c, 4, want({role = "gun", shots = 12}))
    assert(c.phase == "gun" and not crew.pose(c).flash, "rounds from before he had it")
    crew.step(c, .016, want({role = "gun", shots = 13}))
    local p = crew.pose(c)
    assert(p.flash and p.clip == "recoil" and p.frame == 0)
    local frames = {}
    for _ = 1, 16 do crew.step(c, 1 / 96, want({role = "gun", shots = 13})); p = crew.pose(c); frames[#frames + 1] = p.clip == "recoil" and p.frame or "-" end
    assert(table.concat(frames) == "0001111222233333" or table.concat(frames):match("^0+1+2+3+%-*$"), table.concat(frames))
    assert(run(c, 1, want({role = "gun", shots = 13})).clip == "operate" and not crew.pose(c).flash)
    -- At four frames a second a round still shows, once.
    crew.step(c, .25, want({role = "gun", shots = 15})); assert(crew.pose(c).flash)
    crew.step(c, .25, want({role = "gun", shots = 15})); assert(not crew.pose(c).flash)
    -- He and the gun turn as one, on the turret, to a target in the world.
    run(c, 3, want({role = "gun", shots = 15, aim = 1, turret = -.5}))
    p = crew.pose(c)
    assert(math.abs(p.roof - 1.5) < 1e-9 and p.yaw == p.roof)
    -- Hit there: no more rounds, his heading kept while the turret turns.
    crew.step(c, .01, want({role = "gun", shots = 16, aim = 1, turret = -.5, down = true, bleeding = true}))
    assert(c.phase == "slump" and not crew.pose(c).flash)
    local began
    for i = 2, 400 do
      crew.step(c, .01, want({role = "gun", shots = 16 + i, aim = 3, look = 2, turret = i / 100, down = true, bleeding = true}))
      p = crew.pose(c)
      assert(p.yaw == 1.5 and not p.flash and p.clip == "slump" and p.hatch == 5)
      if p.pool and not began then began = i / 100; assert(p.pool == 0) end
    end
    assert(math.abs(began - .32) < .011, "the pool began at " .. began)
    assert(p.pool == 15 and p.frame == 7)
    -- Looking about: he holds a bearing in the world while the turret swings under him.
    c = crew.new(DATA)
    run(c, 3, want({look = .4}))
    for i = 1, 100 do
      crew.step(c, .02, want({look = .4, turret = i * .01}))
      assert(math.abs(crew.pose(c).yaw + i * .01 - .4) < 1e-9, "his look drags with the turret")
    end`
  );
  console.log('Tanks: the commander the same at 4 to 240 frames a second, broken off at 3,015 moments');

  // 6. The range: everything in its automatic run comes up for every tank; the drive comes back where it began; the
  // tracks run opposite ways in a turn and back in reverse.
  const range = JSON.parse(
    run(
      env +
        `range.start(tanks.names(), {100, 100}, 0)
      local seen, reverse, against = {}, 0, 0
      local crews = {}
      local before
      for i = 1, 3 * 48 * 20 do
        local list = range.states(i / 20, tanks.spec)
        for k, st in ipairs(list) do
          local c = crews[k] or crew.new(DATA)
          crews[k] = c
          local w = want(st.crew)
          w.look, w.aim, w.turret, w.roof = -st.crew.look, -st.crew.aim, -st.turret, tanks.has_roof(tanks.spec(st.kind), st)
          crew.step(c, .05, w)
          seen[st.kind .. "/" .. c.phase] = true
          if before then
            local l, r = st.left - before[k].left, st.right - before[k].right
            if l < -1e-6 and r < -1e-6 then reverse = reverse + 1 end
            if l * r < -1e-9 then against = against + 1 end
          end
        end
        before = list
      end
      local out = {}
      for k in pairs(seen) do out[#out + 1] = '"' .. k .. '"' end
      local x, z, h, l, r = range.path(14 - 1e-9, 1)
      assert(math.abs(x) + math.abs(z) + math.abs(h) + math.abs(l) + math.abs(r) < 1e-6, "it drifts")
      assert(reverse > 100 and against > 100)
      return "[" .. table.concat(out, ",") .. "]"`
    )
  );
  const phases = ['closed', 'opening', 'closing', 'rise', 'scan', 'raise', 'duck', 'slump'];
  for (const t of data.tanks)
    for (const p of [...phases, ...(t.roof ? ['operate', 'gun'] : [])])
      assert.ok(range.includes(t.name + '/' + p), `${t.name} never comes to ${p}`);
  assert.ok(!range.includes('Panzer II Luchs/gun'));

  // The main gun's recoil: the barrel straight back into the turret and home, the tank rocked back with it, its
  // tracks where they were; most at .05 s, all home by .7 s, whatever way the turret points.
  for (const t of data.tanks) {
    const at = JSON.parse(
      run(
        env +
          `local all = {}
        for _, fired in ipairs({-1, 0, .05, .3, .7}) do
          local out = {}
          for _, p in ipairs(tanks.layout(tanks.spec("${t.name}"), {left = 0, right = 0, x=0, z=0}, .4, 1.1,
            {hatch = 5, clip = "scan", frame = 0, yaw = 0, roof = 0, hold = 0, recoil = 0}, false,
            fired >= 0 and {age=fired, x=0, z=0, hull=0, turret=1.1} or nil)) do
            out[#out + 1] = string.format('"%s":[%.9f,%.9f]', p.part, p.x, p.y)
          end
          all[#all + 1] = "{" .. table.concat(out, ",") .. "}"
        end
        return "[" .. table.concat(all, ",") .. "]"`
      )
    );
    const [rest, shot, most, later, home] = at;
    // How far a part has gone back along the gun's line, and aside from it.
    const gone = (f, p) => {
      const [x, y] = [f[p][0] - rest[p][0], f[p][1] - rest[p][1]];
      near(x * Math.cos(1.1) + y * Math.sin(1.1), 0, `${t.name} ${p} aside`);
      return x * Math.sin(1.1) - y * Math.cos(1.1);
    };
    const size = { light: [0.2, 0.02], medium: [0.35, 0.05], heavy: [0.5, 0.08] }[t.class];
    for (const p of ['hull', 'turret', 'hatch', 'crew']) near(gone(most, p), size[1], `${t.name} ${p} rocks`);
    near(gone(most, 'barrel'), size[0] + size[1], t.name + ' barrel recoils');
    const mid = gone(later, 'barrel');
    assert.ok(mid > 0 && mid < size[0] + size[1], t.name + ' barrel on its way home');
    for (const p of ['left', 'right']) near(gone(most, p), 0, t.name + ' tracks stay');
    for (const p of Object.keys(rest)) {
      near(gone(shot, p), 0, `${t.name} ${p} at the shot`);
      near(gone(home, p), 0, `${t.name} ${p} home`);
    }
    assert.ok('blast' in shot && 'blast' in most && !('blast' in rest) && !('blast' in later), 'the flash');
    // The barrel's end never leaves the turret's cover, nor its muzzle.
    assert.ok(size[0] * t.metre < t.barrel.size[1] - 40, t.name + ' muzzle stays out');
  }
  console.log('Tanks: the main gun recoils and comes home on all six');

  // 7. Sound follows the tracks through a crawl, cruise, reverse and a pivot. At rest the tracks stop and
  // the engine settles. A turret turning on its own should never bring in the track loop.
  run(
    env +
      `local sound = require "tank_sound"
       for _, t in ipairs(DATA.tanks) do
         sound.reset()
         local now = 0
         local st = {id = "A", kind = t.name, x = 0, z = 0, left = 0, right = 0, turret = 0, crew = {shots = 0}}
         local function step(left, right)
           now = now + .125
           st.left, st.right, st.turret = st.left + left * .125, st.right + right * .125, st.turret + .02
           local plays, loops = sound.step({st}, now, function() return "closed" end, tanks.spec, {x = 0, z = 0, alt = 8})
           if st.wreck then
             assert(#plays == 1 and plays[1][1]:find("destroyed") and #loops == 0, "wreck kept running")
           else assert(#plays == 0, "a turn fired a one-shot") end
           local mix = {}
           for _, l in ipairs(loops) do mix[l[1]:sub(2)] = {gain = l[3], rate = l[5]} end
           return mix
         end
         local function steady(left, right)
           for _ = 1, 16 do step(left, right) end
           return step(left, right)
         end
         local idle = step(0, 0)
         assert(idle.idle and not idle.move and not idle.roll)
         local crawl, march, full = steady(.7, .7), steady(2, 2), steady(4, 4)
         assert(crawl.roll.rate < march.roll.rate and march.roll.rate < full.roll.rate, "track speed saturates at a crawl")
         assert(crawl.move.rate < march.move.rate and march.move.rate < full.move.rate, "fixed revs")
         assert(crawl.move.gain < march.move.gain and march.move.gain < full.move.gain and full.idle, "engine load")
         assert(crawl.roll.gain < full.roll.gain and full.roll.gain < full.move.gain * .6, "tracks drown engine")
         local reverse = steady(-.7, -.7)
         assert(math.abs(reverse.roll.rate - crawl.roll.rate) < .001, "forward and reverse")
         local pivot = steady(.7, -.7)
         assert(pivot.roll.gain > crawl.roll.gain and pivot.move.gain > crawl.move.gain, "pivot under load")
         local coast = step(0, 0)
         assert(not coast.roll and coast.move and coast.move.gain < pivot.move.gain, "lift off")
         local rest = steady(0, 0)
         assert(rest.idle and not rest.move and not rest.roll, "settled")
         step(4, 4)
         st.wreck = true
         step(0, 0)
         st.wreck, st.left, st.right = false, 0, 0
         local fresh = step(0, 0)
         assert(fresh.idle and not fresh.move and not fresh.roll, "replacement inherited revs")
         step(4, 4)
         sound.reset()
         assert(not step(0, 0).move, "drive state survived reset")
       end`
  );
  console.log('Tanks: all six vary with speed and load, no turn one-shot, tracks stop, engine settles');

  // A burning wreck stays audible only while it burns, including when first seen late.
  run(
    env +
      `
    local sound = require "tank_sound"
    local st = {id="wreck",kind=DATA.tanks[1].name,x=0,z=0,left=0,right=0,crew={},wreck=true,destroyedAt=10}
    local function gain(loss,now,alt)
      st.loss=loss
      local _,loops=sound.step({st},now,function() return "closed" end,tanks.spec,{x=0,z=0,alt=alt or 5})
      if #loops==0 then return 0 end
      assert(#loops==1 and loops[1][1]=="wreckfire" and loops[1][2]=="tank/tank-wreck-fire-01.mp3")
      return loops[1][3]
    end
    assert(gain("cold",11)==0)
    local full=gain("burn",12)
    assert(full>0 and gain("cookoff",13)==full and gain("burn",14,100)==0)
    assert(math.abs(gain("burn",32)-full*.5)<.001 and gain("burn",35)==0)
    sound.reset()
    assert(gain("cookoff",45)==0)
  `
  );
  // Over two of the range's runs each tank's hatch, guns, shells and end are heard once each time,
  // engines and tracks run on while it stands and stop when it is destroyed, and every clip has been declared.
  const heard = JSON.parse(
    run(
      env +
        `local sound = require "tank_sound"
      range.start(tanks.names(), {100, 100}, 0)
      local crews, count, on = {}, {}, {}
      local quiet, stood = 0, {}
      for i = 1, 2 * 48 * 30 do
        local now = i / 30
        local list = range.states(now, tanks.spec)
        for _, st in ipairs(list) do
          local c = crews[st.id]
          if not c or st.wreck then c = crew.new(DATA); crews[st.id] = c end
          local w = want(st.crew)
          w.look, w.aim, w.turret, w.roof = -st.crew.look, -st.crew.aim, -st.turret, tanks.has_roof(tanks.spec(st.kind), st)
          if not st.wreck then crew.step(c, 1 / 30, w) end
        end
        local plays, loops = sound.step(list, now, function(id) return crews[id].phase end, tanks.spec,
          {x = 100, z = 100, alt = 5, rot = 0})
        for _, p in ipairs(plays or {}) do
          assert(p[2] > 0 and p[2] < 4 and math.abs(p[3]) <= .85 and p[4] > .5 and p[4] < 2 and p[5] >= 0 and p[6] >= 900)
          assert(not p[1]:find("tread"), "track sound should only come from loop")
          count[p[1]] = (count[p[1]] or 0) + 1
        end
        if loops then
          local keys = {}
          for _, l in ipairs(loops) do assert(not keys[l[1]], "a loop twice"); keys[l[1]] = true; on[l[2]] = true end
          for _, st in ipairs(list) do
            if st.wreck then
              quiet = quiet + 1
              local w = stood[st.id] or st
              assert(w.x == st.x and w.z == st.z and w.heading == st.heading and w.turret == st.turret, "a wreck moves")
              stood[st.id] = st
              if st.loss == "cold" then assert(not keys[st.id .. "fire"])
              elseif now - st.destroyedAt > .1 then assert(keys[st.id .. "fire"], "wreck fire") end
              assert(not (keys[st.id .. "idle"] or keys[st.id .. "move"] or keys[st.id .. "roll"]), "a wreck runs")
            else stood[st.id] = nil; assert(keys[st.id .. "idle"] or keys[st.id .. "move"], "no engine") end
          end
        end
      end
      assert(quiet > 0)
      local out = {}
      for k, n in pairs(count) do out[#out + 1] = '"' .. k .. '":' .. n end
      for k in pairs(on) do out[#out + 1] = '"' .. k .. '":-1' end
      local all = {}
      for _, k in ipairs(sound.clips()) do all[#all + 1] = '"' .. k .. '"' end
      return '{"all":[' .. table.concat(all, ",") .. '],"heard":{' .. table.concat(out, ",") .. "}}"`
    )
  );
  const total = name =>
    Object.entries(heard.heard).reduce((n, [k, v]) => n + (k.startsWith('tank/' + name) ? v : 0), 0);
  // Tanks i = 1 to 6 are 1.3 s apart, so of two runs' events the last tanks' last ones may fall past the end.
  const about = (name, n) =>
    assert.ok(total(name) <= n && total(name) >= n - 6, `${name} heard ${total(name)} times, not ${n}`);
  about('tank-cannon', 6 * 2 * 3);
  about('tank-hit', 6 * 2 * 3); // two strikes, and its own solid shot
  about('tank-shell-burst', 6 * 2); // of its three rounds the high explosive
  about('tank-destroyed', 6 * 2);
  about('tank-hatch-open', 6 * 2 * 3);
  assert.equal(total('tank-tread-squeal'), 0);
  assert.ok(
    Object.values(heard.heard).filter(v => v === -1).length === 6,
    'both engines, idle and moving, tracks and fire'
  );
  const manifest = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../../Assets/audio/combat-sfx-manifest.json'), 'utf8')
  );
  const declared = Object.entries(manifest.groups.vehicles)
    .filter(([name]) => name !== 'tankTreadSqueal' && !name.startsWith('truck'))
    .flatMap(([, c]) => c.files);
  assert.deepEqual(
    heard.all.filter(k => k.startsWith('tank/')).sort(),
    declared.map(f => f.replace('vehicles/', 'tank/')).sort(),
    'only active clips are preloaded'
  );
  console.log(`Tanks: ${declared.length} clips, each event heard once, engines stop with the tank`);

  // 8. Only pictures and sounds: no tank module can reach the battle (what the client sends it is made in live.script's tick,
  // which knows nothing of them), and BRAID's modules know nothing of tanks.
  for (const f of ['tanks.lua', 'tank_crew.lua', 'tank_range.lua', 'tank_sound.lua'])
    assert.doesNotMatch(read(f), /braid_sim|html5|submit|math\.random/, f);
  const live = read('live.script'),
    tick = live.slice(
      live.indexOf('local function tick(self)'),
      live.indexOf('local function advance(self)')
    );
  assert.ok(tick.length > 500);
  assert.doesNotMatch(tick, /tank|range\.on/i);
  console.log('Tanks: the range shows every phase on all six, and nothing of them reaches the battle');
})().catch(e => {
  console.error(e);
  process.exit(1);
});
