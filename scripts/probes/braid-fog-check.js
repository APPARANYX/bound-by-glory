#!/usr/bin/env node
/* Fog-of-war geometry against the world's sight rule (#905 punch list 1):
 * for viewers outside and inside rooms and targets outside every room
 * within 112 m, a point is in braid/fog.js's house darkness exactly when
 * the world's line of sight is blocked by a house (terrain and smoke taken
 * out: terrain.los forced true, no smoke at the start). And the spotting
 * rule (how solid a sighting is, how long he takes to make a man out). Run:
 * node scripts/probes/braid-fog-check.js. No browser, CI or benchmark.
 */
'use strict';
var path = require('path'),
  assert = require('assert');
var root = path.resolve(__dirname, '..', '..'),
  W = require(path.join(root, 'braid', 'world.js')),
  Fog = require(path.join(root, 'braid', 'fog.js'));
var failed = 0;
function check(name, fn) {
  try {
    fn();
    console.log('PASS ' + name);
  } catch (e) {
    failed++;
    console.log('FAIL ' + name + ': ' + e.message);
  }
}
// A small seeded random, so a failure names a pair that reproduces.
function rng(seed) {
  var s = seed >>> 0 || 1;
  return function () {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}
var FAR = 400;
// Signed winding number of a polygon about (x, z).
function wind(poly, x, z) {
  var w = 0;
  for (var k = 0; k < poly.length; k++) {
    var a = poly[k],
      b = poly[(k + 1) % poly.length],
      c = (b[0] - a[0]) * (z - a[1]) - (x - a[0]) * (b[1] - a[1]);
    if (a[1] <= z) {
      if (b[1] > z && c > 0) w++;
    } else if (b[1] <= z && c < 0) w--;
  }
  return w;
}
/* Dark as lab.js draws it: in a room, all but roomView's polygons; and
 * one nonzero path of every other house's shadow quads with its seen part
 * of the room wound the other way. */
function drawnDark(list, ex, ez, x, z) {
  var dark = false,
    sum = 0;
  for (var k = 0; k < list.length; k++) {
    var B = list[k];
    if (Fog.inRoom(B, ex, ez)) {
      if (!Fog.inAny(Fog.roomView(B, ex, ez, FAR, true), x, z)) dark = true;
      continue;
    }
    Fog.shadow(B, ex, ez, FAR)
      .concat(Fog.roomSeen(B, ex, ez, true, 0.02))
      .forEach(function (poly) {
        sum += wind(poly, x, z);
      });
  }
  return dark || sum !== 0;
}
[
  { scenario: 'meeting', seed: 7 },
  { scenario: 'village', seed: 7, squads: 3, enemySquads: 3 },
  { scenario: 'defense', seed: 7, squads: 5, enemySquads: 5 },
  { scenario: 'strongpoint', seed: 7, squads: 3, enemySquads: 3 },
  { scenario: 'meeting', seed: 3 },
  { scenario: 'countryside', seed: 7, squads: 5, enemySquads: 5 }
].forEach(function (o) {
  check(o.scenario + ' ' + o.seed + ': house darkness matches the line of sight through houses', function () {
    var b = W.createBattle(Object.assign({ duration: 60, variety: false }, o));
    b.terrain.los = function () {
      return true;
    };
    var list = Fog.houses(b.terrain.features),
      rand = rng(o.seed * 7919 + o.scenario.length),
      pairs = 0,
      dark = 0,
      bad = [];
    assert.ok(list.length > 0, 'the map has houses');
    function inAnyRoom(x, z, grow) {
      for (var k = 0; k < list.length; k++) {
        var B = list[k],
          co = Math.cos(B.a || 0),
          si = Math.sin(B.a || 0),
          dx = x - B.x,
          dz = z - B.z,
          lx = dx * co + dz * si,
          lz = -dx * si + dz * co;
        if (Math.abs(lx) < B.hw + grow && Math.abs(lz) < B.hd + grow) return B;
      }
      return null;
    }
    for (var v = 0; v < 400; v++) {
      // Viewers near a house: a quarter of them inside its room.
      var H = list[Math.floor(rand() * list.length)],
        ex,
        ez;
      if (v % 4 === 0) {
        var lx = (rand() * 2 - 1) * (H.hw - 0.7),
          lz = (rand() * 2 - 1) * (H.hd - 0.7),
          co = Math.cos(H.a || 0),
          si = Math.sin(H.a || 0);
        ex = H.x + lx * co - lz * si;
        ez = H.z + lx * si + lz * co;
      } else {
        var ang = rand() * Math.PI * 2,
          r = Math.max(H.hw, H.hd) + 2 + rand() * 40;
        ex = H.x + Math.cos(ang) * r;
        ez = H.z + Math.sin(ang) * r;
        if (inAnyRoom(ex, ez, 1)) continue;
      }
      for (var t = 0; t < 40; t++) {
        var ta = rand() * Math.PI * 2,
          tr = 2 + rand() * 110,
          x = ex + Math.cos(ta) * tr,
          z = ez + Math.sin(ta) * tr;
        if (inAnyRoom(x, z, 1)) continue; // targets outside every house (a man posted at a window is perception's)
        var blocked = !b.los(ex, ez, x, z, 'stand', 'stand'),
          hid = Fog.hidden(list, ex, ez, x, z, FAR, true);
        pairs++;
        if (hid) dark++;
        if (blocked !== hid && bad.length < 5)
          bad.push(
            '(' +
              ex.toFixed(2) +
              ',' +
              ez.toFixed(2) +
              ')->(' +
              x.toFixed(2) +
              ',' +
              z.toFixed(2) +
              ') los ' +
              !blocked +
              ' dark ' +
              hid
          );
      }
    }
    console.log('  ' + o.scenario + ': ' + pairs + ' pairs, ' + dark + ' dark, ' + bad.length + ' disagree');
    assert.ok(dark > 0 && dark < pairs, 'both dark and lit pairs are tested');
    assert.equal(bad.length, 0, 'disagreements: ' + bad.join('; '));
  });
});
/* Into a room from outside (reviewer 7680171772): a man inside a room is
 * seen from outside only where he would be posted at the wall toward the
 * eye (world.js postedOut); fog.js roomSeen cuts that part of the room out
 * of the house's darkness. Viewers outside (some on the house's own
 * footprint, a doorway) and inside other rooms; targets anywhere in a
 * room. The edge where a line leaves 1.6 m off is curved and drawn in
 * 2 cm steps: a disagreement counts only if the world gives the same
 * answer everywhere within 5 cm of the target. */
[
  { scenario: 'meeting', seed: 7 },
  { scenario: 'meeting', seed: 3 },
  { scenario: 'countryside', seed: 7, squads: 5, enemySquads: 5 }
].forEach(function (o) {
  check(
    o.scenario + ' ' + o.seed + ': the part of a room seen from outside matches the window-post rule',
    function () {
      var b = W.createBattle(Object.assign({ duration: 60, variety: false }, o));
      b.terrain.los = function () {
        return true;
      };
      var list = Fog.houses(b.terrain.features),
        rand = rng(o.seed * 104729 + o.scenario.length),
        pairs = 0,
        lit = 0,
        edge = 0,
        wrong = 0,
        drawnOff = 0,
        bad = [];
      function at(H, lx, lz) {
        var co = Math.cos(H.a || 0),
          si = Math.sin(H.a || 0);
        return [H.x + lx * co - lz * si, H.z + lx * si + lz * co];
      }
      for (var v = 0; v < 600; v++) {
        var H = list[Math.floor(rand() * list.length)],
          T = H.t || 0.55,
          e;
        if (v % 6 === 0) {
          // On the house's footprint, outside its room: in the wall's line or a doorway.
          var side = Math.floor(rand() * 4),
            depth = H.hw - 0.6 + 0.01 + rand() * (T + 0.59 - 0.01);
          e =
            side < 2
              ? at(H, (side ? -1 : 1) * Math.min(depth, H.hw + T), (rand() * 2 - 1) * (H.hd + T))
              : at(
                  H,
                  (rand() * 2 - 1) * (H.hw + T),
                  (side === 2 ? -1 : 1) * Math.min(H.hd - 0.6 + 0.01 + rand() * (T + 0.58), H.hd + T)
                );
          if (Fog.inRoom(H, e[0], e[1])) continue;
        } else if (v % 6 === 1)
          e = at(H, (rand() * 2 - 1) * (H.hw - 0.7), (rand() * 2 - 1) * (H.hd - 0.7)); // in a room
        else {
          var ang = rand() * Math.PI * 2,
            r = Math.max(H.hw, H.hd) + 0.6 + rand() * 60;
          e = [H.x + Math.cos(ang) * r, H.z + Math.sin(ang) * r];
        }
        for (var t = 0; t < 40; t++) {
          var R = list[Math.floor(rand() * list.length)];
          if (Math.hypot(R.x - e[0], R.z - e[1]) > 110 && t % 2) R = H; // half of them in the eye's own house's neighbours
          var x = at(R, (rand() * 2 - 1) * (R.hw - 0.6), (rand() * 2 - 1) * (R.hd - 0.6));
          if (Math.hypot(x[0] - e[0], x[1] - e[1]) > 112) continue;
          var seen = b.los(e[0], e[1], x[0], x[1], 'stand', 'stand'),
            hid = Fog.hidden(list, e[0], e[1], x[0], x[1], FAR, true);
          pairs++;
          if (!hid) lit++;
          if (drawnDark(list, e[0], e[1], x[0], x[1]) !== hid) drawnOff++;
          if (seen === !hid) continue;
          var flips = false;
          for (var k = 0; k < 8 && !flips; k++) {
            var a = (k * Math.PI) / 4;
            if (
              b.los(e[0], e[1], x[0] + Math.cos(a) * 0.05, x[1] + Math.sin(a) * 0.05, 'stand', 'stand') !==
              seen
            )
              flips = true;
          }
          if (flips) edge++;
          else if (++wrong <= 5)
            bad.push(
              '(' +
                e[0].toFixed(2) +
                ',' +
                e[1].toFixed(2) +
                ')->(' +
                x[0].toFixed(2) +
                ',' +
                x[1].toFixed(2) +
                ') los ' +
                seen +
                ' dark ' +
                hid
            );
        }
      }
      console.log(
        '  ' +
          o.scenario +
          ': ' +
          pairs +
          ' pairs into rooms, ' +
          lit +
          ' seen, ' +
          edge +
          ' on the 5 cm edge, ' +
          wrong +
          ' disagree; the drawn path differs on ' +
          drawnOff
      );
      assert.ok(lit > 0 && lit < pairs, 'both seen and hidden room targets are tested');
      assert.equal(wrong, 0, wrong + ' disagreements, the first: ' + bad.join('; '));
      assert.equal(drawnOff, 0, 'the nonzero path lab.js draws differs from the check on ' + drawnOff);
    }
  );
});
/* Spotting by what he is doing (fog.js activity; Kit 7680245029): a
 * moving man at the full rate; a still one slower, and a still man lying
 * slowest (2.1 s close in, 21 s at the faintest), crouched between. */
check('spotting: a moving man is made out fastest, a still man lying slowest', function () {
  function secs(q, act) {
    var k = 0,
      t = 0;
    while (k < 1 && t < 100) {
      k = Fog.identify(k, 0.01, q, act);
      t += 0.01;
    }
    return t;
  }
  var mv = Fog.activity('prone', true),
    st = Fog.activity('stand', false),
    cr = Fog.activity('crouch', false),
    pr = Fog.activity('prone', false);
  assert.equal(mv, 1, 'moving, even crawling: the full rate');
  assert.ok(st < 1 && cr < st && pr < cr, 'still: standing ' + st + ' > crouched ' + cr + ' > lying ' + pr);
  [
    [1, mv, 0.3],
    [0, mv, 3],
    [1, st, 0.6],
    [0, st, 6],
    [1, pr, 2.1],
    [0, pr, 21]
  ].forEach(function (c) {
    var s = secs(c[0], c[1]);
    assert.ok(
      Math.abs(s - c[2]) < 0.03,
      'quality ' + c[0] + ', activity ' + c[1].toFixed(3) + ': ' + s.toFixed(2) + ' s, not ' + c[2]
    );
  });
});
/* Spotting (fog.js sightQuality, identify): a solid sighting is made out
 * in 0.3 s and the faintest in 3 s; within 12 m every sighting is solid;
 * none at or past the world's range for his stance (112 m standing, x0.75
 * crouched, x0.5 lying, x1.18 moving); deeper in range is never worse; a
 * man behind a wall shows less than the same man in the open. */
check('spotting: the solid and the faint sighting, range by stance, deeper is never worse', function () {
  var open = {
      eye: function () {},
      maskAt: function () {
        return 0;
      }
    },
    solid = 0,
    faint = 0;
  for (var t = 0; t < 1e-9 + 0.3; t += 0.1) solid = Fog.identify(solid, 0.1, 1);
  for (var u = 0; u < 3 - 1e-9; u += 0.1) faint = Fog.identify(faint, 0.1, 0);
  assert.equal(solid, 1, 'a solid sighting is made out in 0.3 s');
  assert.ok(faint < 1 && Fog.identify(faint, 0.1, 0) === 1, 'the faintest takes 3 s');
  assert.equal(Fog.sightQuality(open, 0, 0, 'stand', 0, 11.9, 'prone', false), 1, 'within 12 m');
  [
    ['stand', false, 112],
    ['crouch', false, 84],
    ['prone', false, 56],
    ['stand', true, 132.16]
  ].forEach(function (c) {
    assert.equal(Fog.sightQuality(open, 0, 0, 'stand', 0, c[2], c[0], c[1]), 0, c[0] + ' at ' + c[2] + ' m');
    var prev = 1;
    for (var d = 12; d < c[2]; d += 0.5) {
      var q = Fog.sightQuality(open, 0, 0, 'stand', 0, d, c[0], c[1]);
      assert.ok(q >= 0 && q <= prev + 1e-12, c[0] + ' at ' + d + ' m: ' + q + ' after ' + prev);
      prev = q;
    }
  });
});
check('spotting: a man behind a wall in a battle shows less than in the open', function () {
  var b = W.createBattle({
      scenario: 'village',
      seed: 7,
      squads: 3,
      enemySquads: 3,
      duration: 60,
      variety: false
    }),
    walls = b.terrain.features.filter(function (f) {
      return f.type === 'wall' && f.h > 0.6 && f.h < 1.6;
    });
  assert.ok(walls.length > 0, 'the map has low walls');
  var tried = 0,
    less = 0;
  walls.slice(0, 20).forEach(function (f) {
    // A man crouched 1 m behind the wall's middle, seen from 40 m in front of it.
    var co = Math.cos(f.a || 0),
      si = Math.sin(f.a || 0),
      nx = -si,
      nz = co,
      bx = f.x + nx * ((f.d || f.hd * 2 || 0.5) / 2 + 1),
      bz = f.z + nz * ((f.d || f.hd * 2 || 0.5) / 2 + 1),
      ax = f.x - nx * 40,
      az = f.z - nz * 40;
    var behind = Fog.sightQuality(b.terrain, ax, az, 'stand', bx, bz, 'crouch', false),
      inOpen = Fog.sightQuality(
        {
          eye: b.terrain.eye,
          maskAt: function () {
            return 0;
          }
        },
        ax,
        az,
        'stand',
        bx,
        bz,
        'crouch',
        false
      );
    if (
      b.terrain.maskAt(
        ax,
        az,
        bx,
        bz,
        b.terrain.eye(ax, az, 'stand'),
        b.terrain.eye(bx, bz, 'crouch'),
        2.5
      ) <= 0
    )
      return;
    tried++;
    if (behind < inOpen) less++;
  });
  console.log('  ' + tried + ' men behind low walls, ' + less + ' show less than in the open');
  assert.ok(tried > 0, 'some walls stand between');
  assert.equal(less, tried);
});
/* Fog shade (Ivan, 2026-12-14): for every kind of caster, a point is in
   its shade exactly when the line from the eye to it crosses the caster's
   midline: a wall's or hedgerow's centre line along its longer side, a
   round one's diameter across the line of sight (0.82 of a hedge's radius,
   0.9 of rubble's). An eye inside the caster (16-sided outline) casts none;
   holes, trenches and houses are not casters. */
function midOf(f, ex, ez) {
  if (f.hw != null) {
    var co = Math.cos(f.a || 0),
      si = Math.sin(f.a || 0),
      lx = f.hw >= f.hd ? f.hw : 0,
      lz = f.hw >= f.hd ? 0 : f.hd;
    return [
      [f.x - lx * co + lz * si, f.z - lx * si - lz * co],
      [f.x + lx * co - lz * si, f.z + lx * si + lz * co]
    ];
  }
  var r = f.r * (f.type === 'hedge' ? 0.82 : 0.9),
    a = Math.atan2(f.z - ez, f.x - ex) + Math.PI / 2;
  return [
    [f.x - Math.cos(a) * r, f.z - Math.sin(a) * r],
    [f.x + Math.cos(a) * r, f.z + Math.sin(a) * r]
  ];
}
function segCrossesPoly(ax, az, bx, bz, poly) {
  function cross(o, p, q) {
    return (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  }
  var A = [ax, az],
    B = [bx, bz];
  for (var k = 0; k < poly.length; k++) {
    var c = poly[k],
      d = poly[(k + 1) % poly.length];
    if (cross(A, B, c) * cross(A, B, d) < 0 && cross(c, d, A) * cross(c, d, B) < 0) return true;
  }
  return false;
}
function outlineOf(f) {
  var v = [];
  if (f.hw != null) {
    var co = Math.cos(f.a || 0),
      si = Math.sin(f.a || 0);
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1]
    ].forEach(function (s) {
      var lx = s[0] * f.hw,
        lz = s[1] * f.hd;
      v.push([f.x + lx * co - lz * si, f.z + lx * si + lz * co]);
    });
  } else {
    var r = f.r * (f.type === 'hedge' ? 0.82 : 0.9);
    for (var k = 0; k < 16; k++)
      v.push([f.x + Math.cos((k / 16) * Math.PI * 2) * r, f.z + Math.sin((k / 16) * Math.PI * 2) * r]);
  }
  return v;
}
check('fog shade: shaded exactly when the line crosses the midline', function () {
  var R = rng(905),
    casters = [
      { type: 'cwall', x: 0, z: 0, hw: 6, hd: 0.4, a: 0.3, h: 1.2 },
      { type: 'hedgerow', x: 0, z: 0, hw: 20, hd: 1.6, a: -1.1, h: 2 },
      { type: 'cwall', x: 0, z: 0, hw: 0.5, hd: 4, a: 0.9, h: 1.2 },
      { type: 'hedge', x: 0, z: 0, r: 3.5, h: 5 },
      { type: 'wall', x: 0, z: 0, r: 2, h: 0.9 }
    ],
    n = 0;
  casters.forEach(function (f) {
    var poly = outlineOf(f);
    for (var t = 0; t < 400; t++) {
      var ex = (R() - 0.5) * 120,
        ez = (R() - 0.5) * 120;
      if (Fog.inAny([poly], ex, ez)) {
        assert.equal(Fog.shade(f, ex, ez, FAR), null, f.type + ': an eye inside casts none');
        continue;
      }
      var m = midOf(f, ex, ez);
      for (var p = 0; p < 40; p++) {
        // Half the points near the caster (across its midline), half anywhere.
        var near = p % 2 === 0,
          x = near ? (R() - 0.5) * 2 * (f.hw || f.r) : (R() - 0.5) * 160,
          z = near ? (R() - 0.5) * 2 * (f.hw || f.r) : (R() - 0.5) * 160;
        if (Math.hypot(x - ex, z - ez) > FAR - 10) continue;
        // On the midline itself (within a millimetre) either answer is right.
        if (Math.abs((m[1][0] - m[0][0]) * (z - m[0][1]) - (m[1][1] - m[0][1]) * (x - m[0][0])) < 1e-3)
          continue;
        var want = segCrossesPoly(ex, ez, x, z, m),
          got = Fog.shaded([f], ex, ez, x, z, FAR);
        assert.equal(
          got,
          want,
          f.type +
            ' eye ' +
            ex.toFixed(2) +
            ',' +
            ez.toFixed(2) +
            ' point ' +
            x.toFixed(2) +
            ',' +
            z.toFixed(2)
        );
        n++;
      }
    }
  });
  console.log('  ' + n + ' points');
});
/* Over a caster lower than his eye, the shade ends where his line over
   its top comes down to a lying man's top (0.5 m): a point is shaded
   exactly when the line crosses the midline and the point is within k
   times the midline's distance along that line, k = (eye - 0.5) / (eye -
   h). At or below the caster's height it runs out to far, as before. */
check('fog shade: what he sees over shortens with his eye height', function () {
  var R = rng(945),
    casters = [
      { type: 'cwall', x: 0, z: 0, hw: 6, hd: 0.4, a: 0.3, h: 1.2 },
      { type: 'wall', x: 0, z: 0, r: 2, h: 0.9 },
      { type: 'hedgerow', x: 0, z: 0, hw: 20, hd: 1.6, a: -1.1, h: 2 }
    ],
    eyes = [1.65, 1.05, 0.45],
    n = 0,
    finite = 0;
  casters.forEach(function (f) {
    var poly = outlineOf(f);
    eyes.forEach(function (eye) {
      var k = eye > f.h ? Math.max(1, (eye - 0.5) / (eye - f.h)) : Infinity;
      if (k < Infinity) finite++;
      for (var t = 0; t < 200; t++) {
        var ex = (R() - 0.5) * 60,
          ez = (R() - 0.5) * 60;
        if (Fog.inAny([poly], ex, ez)) continue;
        var m = midOf(f, ex, ez);
        for (var p = 0; p < 30; p++) {
          var x = (R() - 0.5) * 120,
            z = (R() - 0.5) * 120;
          if (Math.abs((m[1][0] - m[0][0]) * (z - m[0][1]) - (m[1][1] - m[0][1]) * (x - m[0][0])) < 1e-3)
            continue;
          var want = segCrossesPoly(ex, ez, x, z, m);
          if (want && k < Infinity) {
            // Where the line meets the midline, as a fraction of the way to the point.
            var dx = x - ex,
              dz = z - ez,
              ux = m[1][0] - m[0][0],
              uz = m[1][1] - m[0][1],
              den = dx * uz - dz * ux,
              tt = ((m[0][0] - ex) * uz - (m[0][1] - ez) * ux) / den,
              lim = tt * k;
            if (Math.abs(lim - 1) < 1e-6) continue;
            want = lim > 1;
          }
          assert.equal(Fog.shaded([f], ex, ez, x, z, FAR, eye), want, f.type + ' eye height ' + eye);
          n++;
        }
      }
    });
  });
  assert.ok(finite >= 3, 'some casters lower than the eye');
  console.log('  ' + n + ' points');
});
check('fog shade: holes, trenches and houses cast none', function () {
  var list = Fog.shadeCasters([
    { type: 'foxhole', x: 0, z: 0, r: 1.8, depth: 1.4 },
    { type: 'crater', x: 0, z: 0, r: 3, depth: 0.7 },
    { type: 'trench', x: 0, z: 0, x2: 30, z2: 0, w: 2.4, depth: 1.5 },
    { type: 'building', x: 0, z: 0, hw: 5, hd: 4, a: 0, doors: [{}] },
    { type: 'floor', x: 0, z: 0, hw: 5, hd: 4, a: 0 },
    { type: 'bwall', x: 0, z: 0, hw: 5, hd: 0.3, a: 0 },
    { type: 'sill', x: 0, z: 0, hw: 1, hd: 0.3, a: 0 },
    { type: 'cwall', x: 0, z: 0, hw: 5, hd: 0.4, a: 0 },
    { type: 'hedge', x: 0, z: 0, r: 3 }
  ]);
  assert.deepEqual(
    list.map(function (f) {
      return f.type;
    }),
    ['cwall', 'hedge']
  );
});
console.log(failed + ' fog geometry failures');
process.exit(failed ? 1 : 0);
