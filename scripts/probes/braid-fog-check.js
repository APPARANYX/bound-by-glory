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
console.log(failed + ' fog geometry failures');
process.exit(failed ? 1 : 0);
