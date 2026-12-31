/* The weapons BRAID's men carry: each side's issued arm for each squad role.
 *
 * The base profiles are the main game's: battle/weapons.js (STATS per
 * kind, PROFILES per side, sourced there from FM 23-5/23-45/23-55 and the
 * German manuals) with the practical ranges and combat groups that
 * battle/modules/10-effective-ranges.js sets on the kinds. They are copied
 * here because that file needs Babylon to load; the probe
 * scripts/probes/braid-weapons-check.js fails if the copies drift. BRAID's
 * issued rate overrides below are its own balance targets (issue #973).
 *
 * What BRAID reads from them:
 *   magazine, reloadTime  rounds before a reload, and its length (s)
 *   rof                   aimed trigger pulls a second (semi-automatic, bolt)
 *   cyclic, burst,        an automatic trigger pull is a burst of burst[0]..
 *   burstPause            burst[1] rounds at the cyclic rate (rounds a
 *                         second), then burstPause s to re-lay the gun
 *   autoWithin            (FG 42) bursts only inside this range, else aimed
 *                         single rounds at rof
 *   combatSigmaAt100,     the shooter-and-weapon combat group: one-axis
 *   rangeDispersion,      Gaussian sigma in m at 100 m, widening past
 *   falloffStart, range,  falloffStart by up to rangeDispersion at range;
 *   burstClimb            each later round of a burst lands wider
 *   damage                wound severity of a torso hit (the rifle's 55 is
 *                         BRAID's own wound table)
 *
 * hitScale() is how much a round from this weapon is worth against a man,
 * relative to an aimed rifle round at the same range: the chance its combat
 * group puts it on a standing man (0.5 m by 1.75 m, aimed at his middle)
 * over the rifle's chance. The rifle is 1 at every range, so BRAID's own hit
 * model (calibrated on the rifle) is unchanged for riflemen.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidWeapons = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // battle/weapons.js STATS (the kinds BRAID's roles carry).
  var STATS = {
    rifle: {
      label: 'M1-pattern rifle',
      damage: 55,
      power: 1,
      rof: 0.95,
      range: 140,
      falloffStart: 85,
      accuracy: 0.8,
      suppressive: false,
      magazine: 8,
      reloadTime: 2.6
    },
    carbine: {
      label: 'carbine',
      damage: 38,
      power: 0.62,
      rof: 1.35,
      range: 110,
      falloffStart: 65,
      accuracy: 0.76,
      suppressive: false,
      magazine: 15,
      reloadTime: 2.25
    },
    smg: {
      label: 'submachine gun',
      damage: 32,
      power: 0.55,
      rof: 2.4,
      cyclic: 10,
      burst: [3, 5],
      burstPause: 0.75,
      burstClimb: 0.12,
      range: 90,
      falloffStart: 45,
      accuracy: 0.62,
      suppressive: false,
      magazine: 30,
      reloadTime: 2.6
    },
    lmg: {
      label: 'light machine gun',
      damage: 55,
      power: 1,
      rof: 3.4,
      cyclic: 10,
      burst: [4, 7],
      burstPause: 0.95,
      burstClimb: 0.09,
      range: 165,
      falloffStart: 100,
      accuracy: 0.52,
      suppressive: true,
      magazine: 250,
      reloadTime: 6.5
    }
  };
  // battle/weapons.js STATS pistol: the sidearm (a medic's, the only one BRAID issues).
  STATS.pistol = {
    label: 'sidearm',
    damage: 28,
    power: 0.5,
    rof: 1.6,
    range: 55,
    falloffStart: 28,
    accuracy: 0.64,
    suppressive: false,
    magazine: 8,
    reloadTime: 2.0
  };
  // battle/modules/10-effective-ranges.js EFFECTIVE, set on the kinds above.
  var EFFECTIVE = {
    rifle: { range: 450, falloffStart: 300, combatSigmaAt100: 0.095, rangeDispersion: 0.45 },
    carbine: { range: 250, falloffStart: 160, combatSigmaAt100: 0.14, rangeDispersion: 0.5 },
    lmg: { range: 500, falloffStart: 300, combatSigmaAt100: 0.26, rangeDispersion: 0.5 },
    smg: { range: 150, falloffStart: 85, combatSigmaAt100: 0.3, rangeDispersion: 0.65 },
    pistol: { range: 25, falloffStart: 15, combatSigmaAt100: 0.2, rangeDispersion: 0.3 }
  };
  // battle/weapons.js PROFILES: what each side issued for a kind.
  var PROFILES = {
    us: {
      rifle: { model: 'm1-garand', label: 'M1 Garand', magazine: 8, rof: 0.95, reloadTime: 2.4 },
      smg: {
        model: 'thompson',
        label: 'Thompson M1A1',
        magazine: 30,
        cyclic: 11.7,
        burst: [3, 5],
        burstClimb: 0.14,
        selector: ['auto', 'semi'],
        damage: 34,
        power: 0.6
      },
      lmg: {
        model: 'm1919a6',
        label: 'Browning M1919A6',
        magazine: 250,
        cyclic: 8,
        burst: [4, 6],
        burstPause: 0.95,
        burstClimb: 0.07,
        reloadTime: 7.5
      },
      carbine: { model: 'm1-carbine', label: 'M1 Carbine', magazine: 15 }
    },
    ge: {
      rifle: { model: 'kar98k', label: 'Karabiner 98k', magazine: 5, rof: 0.5, reloadTime: 3.2 },
      smg: {
        model: 'mp40',
        label: 'MP 40',
        magazine: 32,
        cyclic: 9.2,
        burst: [3, 6],
        burstClimb: 0.08,
        damage: 30,
        power: 0.5
      },
      lmg: {
        model: 'mg42',
        label: 'MG 42',
        magazine: 250,
        cyclic: 20,
        burst: [5, 8],
        burstPause: 1.0,
        burstClimb: 0.12,
        reloadTime: 6.0
      },
      carbine: {
        model: 'fg42',
        label: 'FG 42',
        damage: 55,
        power: 1,
        magazine: 20,
        carried: 160,
        rof: 0.9,
        cyclic: 12.5,
        burst: [3, 5],
        burstPause: 0.9,
        burstClimb: 0.2,
        autoWithin: 50,
        selector: ['semi', 'auto'],
        range: 450,
        falloffStart: 300,
        accuracy: 0.78,
        combatSigmaAt100: 0.11,
        rangeDispersion: 0.45,
        reloadTime: 2.6
      }
    }
  };
  // BRAID cadence targets in rounds/minute (#973). Only the listed field is overridden;
  // the main profile, magazine, reload, burst length, and post-burst pause stay intact.
  var BRAID_CADENCE_RPM = {
    'm1-garand': { rof: 50 },
    'm1-carbine': { rof: 60 },
    kar98k: { rof: 15 },
    thompson: { cyclic: 700 },
    mp40: { cyclic: 550 }
  };
  /* BRAID's squad roles (tactics/core ROLE: rifleman 0, gunner 1, scout 2,
     sergeant 3, medic 4) to the main game's kinds; the medic is unarmed.
     The same map as braid/audio.js WEAPON. */
  var ROLE_KIND = { 0: 'rifle', 1: 'lmg', 2: 'carbine', 3: 'smg' };
  var SIDES = ['us', 'ge'];
  /* The main game's combat calibration (14-z-ballistic-raycast: x1.65 with
     projectile flight, its default), a gunner on his bipod (x0.72 when set
     up) and muzzle climb held to half by a bipod or lying flat. */
  var COMBAT = 1.65,
    BIPOD = 0.72,
    BRACED_CLIMB = 0.5;
  // A standing man, aimed at his middle: half his width and half his height (m).
  var HALF_W = 0.25,
    HALF_H = 0.875;

  function kindStats(kind) {
    var s = {},
      k;
    for (k in STATS[kind]) s[k] = STATS[kind][k];
    for (k in EFFECTIVE[kind]) s[k] = EFFECTIVE[kind][k];
    return s;
  }
  /* The weapon a man of this side (0 US, 1 GE) and role is issued, or null
     for the medic. A fresh object each time: the profile over its kind. */
  function issue(side, role) {
    var kind = ROLE_KIND[role];
    if (!kind) return null;
    var w = kindStats(kind),
      over = PROFILES[SIDES[side] || 'us'][kind] || {};
    for (var k in over) w[k] = over[k];
    var cadence = BRAID_CADENCE_RPM[w.model];
    if (cadence) for (var field in cadence) w[field] = cadence[field] / 60;
    w.kind = kind;
    w.auto = !!(w.cyclic > 0 && w.burst);
    return w;
  }
  /* The medic's sidearm (Ivan 2026-12-16, world medicProtect): the side's own pistol (battle/weapons.js PROFILES
     pistol), over the pistol kind. Only the player fires it; issue() and ROLE_KIND are unchanged, so no role's
     issued weapon, and no AI fire, depend on it. */
  var SIDEARM = {
    us: { model: 'm1911a1', label: 'M1911A1', magazine: 7, damage: 30, power: 0.55 },
    ge: { model: 'p38', label: 'Walther P38', magazine: 8, damage: 28, power: 0.5 }
  };
  function sidearm(side) {
    var w = kindStats('pistol'),
      over = SIDEARM[SIDES[side] || 'us'];
    for (var k in over) w[k] = over[k];
    w.kind = 'pistol';
    w.auto = false;
    return w;
  }
  // The model name only (sounds, stats), for a role.
  function model(side, role) {
    var w = issue(side, role);
    return w ? w.model : null;
  }

  function erf(x) {
    // Abramowitz and Stegun 7.1.26 (error under 1.5e-7).
    var s = x < 0 ? -1 : 1;
    x = Math.abs(x);
    var t = 1 / (1 + 0.3275911 * x),
      y =
        1 -
        ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
          t *
          Math.exp(-x * x);
    return s * y;
  }
  // The group's one-axis spread (m) at d m, for the round'th round of a burst.
  function sigmaAt(w, d, round, braced) {
    var s = (w.combatSigmaAt100 / 100) * d * COMBAT;
    if (braced && w.kind === 'lmg') s *= BIPOD;
    if (round > 0 && w.burstClimb > 0) s *= 1 + round * w.burstClimb * (braced ? BRACED_CLIMB : 1);
    if (d > w.falloffStart) {
      var f = (d - w.falloffStart) / Math.max(1, w.range - w.falloffStart);
      s *= 1 + Math.min(1, Math.max(0, f)) * (w.rangeDispersion || 0);
    }
    return s;
  }
  function onMan(sigma) {
    if (sigma <= 1e-9) return 1;
    var k = Math.SQRT2 * sigma;
    return erf(HALF_W / k) * erf(HALF_H / k);
  }
  var RIFLE = kindStats('rifle');
  RIFLE.kind = 'rifle';
  /* A round from w at d m (the round'th of its burst, braced: prone and
     still), against an aimed rifle round at the same range. */
  function hitScale(w, d, round, braced) {
    var mine = onMan(sigmaAt(w, d, round || 0, !!braced)),
      rifle = onMan(sigmaAt(RIFLE, d, 0, false));
    return rifle > 0 ? mine / rifle : 1;
  }
  // Does a trigger pull at d m fire a burst?
  function burstAt(w, d) {
    return !!(w && w.auto && (w.autoWithin == null || d <= w.autoWithin));
  }

  /* Ballistics (Ivan 2026-12-18, #905 7850593428): where a level-bore round meets flat ground, metres, by
     weapon model and stance. Ivan's table: G1 drag, WWII ball, bore 1.52 m standing, 0.91 crouched, 0.30
     prone. BRAID's eye heights (terrain.eye) are 1.65 / 1.05 / 0.45: the bore sits 0.13-0.15 m under the
     eye, so the table's bores are used for the round and the eye stays the sight line's. */
  var GROUND_BORE = { stand: 1.52, crouch: 0.91, prone: 0.3 },
    GROUND = {
      'm1-garand': [397, 320, 196],
      m1919a6: [397, 320, 196],
      kar98k: [375, 298, 179],
      mg42: [366, 291, 175],
      fg42: [366, 291, 175],
      'm1-carbine': [252, 206, 130],
      mp40: [186, 148, 90],
      p38: [177, 140, 84],
      thompson: [150, 118, 69],
      m1911a1: [135, 106, 62]
    },
    STANCE_I = { stand: 0, crouch: 1, prone: 2 };
  /* Flight (Ivan 2026-12-18, #1062 follow-up): the round is a point mass under gravity and quadratic drag,
     a = -k |v| v (k in 1/m). Drag is calibrated from the straight 0 deg shot to max distance: per weapon
     and stance, k is solved (bisection) so a level round from the table's bore lands at the table's
     distance; that same k then flies every other elevation and bore (a trench, a raised angle). So the
     level table values are exact and a raised round loses range to drag instead of carrying on a drop
     parabola. One k per weapon (Ivan 2026-12-21, Kit #905 7899587201): solved from the standing row only,
     so a bullet's drag doesn't change with stance; crouched and prone differ by bore height alone, and the
     table's crouch and prone cells still come back within a few metres. MUZZLE is the muzzle speed (m/s), the one input the table doesn't hold: typical figures for
     each arm, not from Ivan. Unknown model: the Garand's. */
  var MUZZLE = {
      'm1-garand': 853,
      m1919a6: 853,
      kar98k: 760,
      mg42: 755,
      fg42: 740,
      'm1-carbine': 600,
      mp40: 400,
      p38: 350,
      thompson: 290,
      m1911a1: 253
    },
    GRAV = 9.81,
    FLY_DT = 0.002,
    FLY_STRIDE = 2,
    dragK = {},
    flights = {},
    flightN = 0;
  /* The G1 drag shape (Cd by Mach; McCoy's published G1 table, Kit-checked on #905 7899587201, clamped past
     Mach 2.5, which covers the fastest muzzle here, the Garand's ~2.5): drag climbs
     through the sound barrier, so a fast round sheds speed quickly early and a slow one keeps what it has.
     Only the shape is fixed; k scales it per weapon. A constant k (no Mach shape) was tried first:
     it leaves a raised Garand carrying past 1,000 m at 1 deg. */
  var SOUND = 340,
    G1 = [
      [0, 0.2629],
      [0.5, 0.2032],
      [0.6, 0.2034],
      [0.7, 0.2165],
      [0.8, 0.2546],
      [0.9, 0.3415],
      [1.0, 0.4805],
      [1.1, 0.5883],
      [1.2, 0.6393],
      [1.3, 0.6589],
      [1.4, 0.6625],
      [1.6, 0.6474],
      [1.8, 0.621],
      [2.0, 0.5934],
      [2.2, 0.569],
      [2.5, 0.54]
    ];
  function cdAt(m) {
    if (m >= G1[G1.length - 1][0]) return G1[G1.length - 1][1];
    for (var i = 1; i < G1.length; i++)
      if (m <= G1[i][0]) {
        var a = G1[i - 1],
          b = G1[i];
        return a[1] + ((b[1] - a[1]) * (m - a[0])) / (b[0] - a[0]);
      }
    return G1[G1.length - 1][1];
  }
  function rowOf(model) {
    return GROUND[model] ? model : 'm1-garand';
  }
  // One flight from bore height B, elevation elev (rad), drag k: landing x, plus the (x, y) samples if asked.
  function fly(v0, k, elev, B, keep) {
    var x = 0,
      y = B,
      vx = v0 * Math.cos(elev),
      vy = v0 * Math.sin(elev),
      xs = keep ? [0] : null,
      ys = keep ? [B] : null;
    for (var i = 1; i < 60000; i++) {
      var sp = Math.sqrt(vx * vx + vy * vy),
        s = k * cdAt(sp / SOUND) * sp,
        px = x,
        py = y;
      vx -= s * vx * FLY_DT;
      vy -= (GRAV + s * vy) * FLY_DT;
      x += vx * FLY_DT;
      y += vy * FLY_DT;
      if (y <= 0) {
        var f = py / (py - y || 1),
          lx = px + (x - px) * f;
        if (keep) {
          xs.push(lx);
          ys.push(0);
        }
        return { range: lx, xs: xs, ys: ys };
      }
      if (keep && i % FLY_STRIDE === 0) {
        xs.push(x);
        ys.push(y);
      }
    }
    return { range: x, xs: xs, ys: ys };
  }
  /* The weapon's drag k: the one that lands a level round from the standing bore at the table's standing
     distance. stance is ignored (kept for callers): one bullet, one drag. */
  function dragFor(model) {
    var m = rowOf(model),
      key = m;
    if (dragK[key] != null) return dragK[key];
    var D0 = GROUND[m][0],
      B0 = GROUND_BORE.stand,
      v0 = MUZZLE[m],
      lo = 0,
      hi = 0.5;
    for (var i = 0; i < 48; i++) {
      var mid = (lo + hi) / 2;
      if (fly(v0, mid, 0, B0, false).range > D0) lo = mid;
      else hi = mid;
    }
    return (dragK[key] = (lo + hi) / 2);
  }
  function flightOf(model, stance, elev, bore) {
    var m = rowOf(model),
      st = STANCE_I[stance] == null ? 'stand' : stance,
      B = bore == null ? GROUND_BORE[st] : Math.max(0.02, bore),
      e = Math.max(-Math.PI / 4, Math.min(Math.PI / 4, elev || 0)),
      key = m + '|' + st + '|' + Math.round(e * 1e4) + '|' + Math.round(B * 1e3),
      f = flights[key];
    if (f) return f;
    if (flightN > 300) {
      flights = {};
      flightN = 0;
    }
    flightN++;
    return (flights[key] = fly(MUZZLE[m], dragFor(m, st), e, B, true));
  }
  /* Where the round meets the ground (m along the ground), fired at elevation elev (rad, + up) from a bore
     height bore (default the table's for the stance). Capped at 2.5x the standing level-bore distance, as
     a safety against a map-crossing lob. */
  function groundHit(model, stance, elev, bore) {
    return Math.min(flightOf(model, stance, elev, bore).range, 2.5 * GROUND[rowOf(model)][0]);
  }
  /* trueFlight (Ivan 2026-12-21): where the round really meets the ground, no cap. The world ends it at the
     map edge instead (world.js trueFlight). */
  function reach(model, stance, elev, bore) {
    return flightOf(model, stance, elev, bore).range;
  }
  // The round's height above the ground t m out (same flight).
  function roundHeight(model, stance, elev, bore, t) {
    var f = flightOf(model, stance, elev, bore),
      xs = f.xs,
      ys = f.ys,
      lo = 0,
      hi = xs.length - 1;
    if (t <= 0) return ys[0];
    if (t >= xs[hi]) return 0;
    while (hi - lo > 1) {
      var mid = (lo + hi) >> 1;
      if (xs[mid] <= t) lo = mid;
      else hi = mid;
    }
    return ys[lo] + ((ys[hi] - ys[lo]) * (t - xs[lo])) / (xs[hi] - xs[lo] || 1);
  }

  return {
    GROUND: GROUND,
    GROUND_BORE: GROUND_BORE,
    MUZZLE: MUZZLE,
    dragFor: dragFor,
    groundHit: groundHit,
    reach: reach,
    roundHeight: roundHeight,
    STATS: STATS,
    EFFECTIVE: EFFECTIVE,
    PROFILES: PROFILES,
    ROLE_KIND: ROLE_KIND,
    sidearm: sidearm,
    RIFLE_DAMAGE: STATS.rifle.damage,
    issue: issue,
    model: model,
    hitScale: hitScale,
    burstAt: burstAt,
    sigmaAt: sigmaAt,
    erf: erf
  };
});
