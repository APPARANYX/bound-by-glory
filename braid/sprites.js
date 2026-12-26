/* Orthographic overhead figures. Cached 24-pose stride/crawl cycles are driven
 * by distance travelled, never by wall time; a blocked soldier cannot skate. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidSprites = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var G = typeof globalThis !== 'undefined' ? globalThis : {};
  var cache = Object.create(null);
  var palettes = [
    { cloth: '#777951', shade: '#424936', helmet: '#4c593a', web: '#b2a783', band: '#7fb6ff' },
    { cloth: '#727c70', shade: '#3b4742', helmet: '#505c52', web: '#8d927d', band: '#ff8a70' }
  ];
  // A band round the upper arm, from 20% to 55% of the way from the shoulder.
  function armBand(g, sx, sy, ex, ey, color) {
    var ax = sx + (ex - sx) * 0.2,
      ay = sy + (ey - sy) * 0.2,
      bx = sx + (ex - sx) * 0.55,
      by = sy + (ey - sy) * 0.55;
    limb(g, [ax, ay, bx, by], 'rgba(20,24,20,.55)', 3.9);
    limb(g, [ax, ay, bx, by], color, 3.3);
  }
  function ellipse(g, x, y, rx, ry, fill, stroke) {
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = 0.65;
      g.stroke();
    }
  }
  function limb(g, points, color, width) {
    g.beginPath();
    g.moveTo(points[0], points[1]);
    for (var i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.stroke();
  }
  /* The medic's marking, seen from above: a white cross on a green disc
     on the helmet. Never the red cross on white: that emblem is protected
     by the Geneva Conventions and national law, and may not be used in a
     game. */
  function medicMark(g, x, y) {
    ellipse(g, x, y, 2.1, 1.95, '#2f7a45', 'rgba(20,40,25,.6)');
    limb(g, [x - 1.25, y, x + 1.25, y], '#f1efe6', 0.75);
    limb(g, [x, y - 1.2, x, y + 1.2], '#f1efe6', 0.75);
  }
  function make(side, stance, role, frame) {
    var key = [side, stance, role, frame].join(':');
    if (cache[key]) return cache[key];
    var c = document.createElement('canvas');
    // 192 px source: sharp up to ~4x on-screen magnification (zoom x DPR).
    c.width = 192;
    c.height = 192;
    var g = c.getContext('2d');
    g.translate(96, 96);
    g.scale(5, 5);
    var p = palettes[side ? 1 : 0],
      prone = stance === 'prone',
      crouch = stance === 'crouch';
    var swing = frame < 0 ? 0 : Math.sin((frame / 24) * Math.PI * 2);
    // Vertical camera: helmet sits OVER the shoulders, feet underneath the body.
    // Only prone bodies project a long torso behind their head.
    if (prone) {
      limb(g, [-2, 3, -3.5, 8 + swing, -4, 13 + swing], p.shade, 3.4);
      limb(g, [2, 3, 3.5, 8 - swing, 4, 13 - swing], p.cloth, 3.4);
      ellipse(g, -4, 14 + swing, 1.6, 2, '#282d28');
      ellipse(g, 4, 14 - swing, 1.6, 2, '#282d28');
      ellipse(g, 0, 0, 4.3, 7.2, p.cloth, p.shade);
    } else {
      var stride = swing * (crouch ? 2 : 3.5);
      limb(g, [-2.3, 1, -3, 3 - stride], p.shade, 3.2);
      limb(g, [2.3, 1, 3, 3 + stride], p.shade, 3.2);
      ellipse(g, -3, 3 - stride, 1.7, 2.3, '#282d28');
      ellipse(g, 3, 3 + stride, 1.7, 2.3, '#282d28');
      ellipse(g, 0, 0, crouch ? 5.5 : 5.8, crouch ? 4 : 3.6, p.cloth, p.shade);
    }
    var headY = prone ? -6 : -1.5;
    // Pack, webbing and pouches are seen from above, no face or front-view chest.
    ellipse(g, 0, prone ? 2 : 3, 3.3, 2.4, p.shade, '#30392b');
    limb(g, [-3.3, -1, -2.8, 3], p.web, 0.8);
    limb(g, [3.3, -1, 2.8, 3], p.web, 0.8);
    var reach = prone ? -8 : -5;
    limb(g, [-4, -1, -5.2, reach + 2, 1.5, reach - 1], p.shade, 3.2);
    limb(g, [-4, -1, -5.2, reach + 2, 1.5, reach - 1], p.cloth, 2.3);
    limb(g, [4, 0, 6, -3, 4.2, reach - 3], p.cloth, 2.8);
    // Side arm bands on both upper arms: they turn with the man and replace
    // the old floor markers. Drawn a little wider than the sleeve to read small.
    armBand(g, -4, -1, -5.2, reach + 2, p.band);
    armBand(g, 4, 0, 6, -3, p.band);
    ellipse(g, 1.5, reach - 1, 1, 1.3, '#bc9c7c');
    ellipse(g, 4.2, reach - 3, 1, 1.2, '#bc9c7c');
    if (role === 4) {
      // No rifle: an aid bag on the hip instead.
      g.fillStyle = '#6b6a4c';
      g.fillRect(-5.8, 1, 2.6, 3);
    } else {
      limb(g, [3.2, -2, 3.2, -10], '#594432', 2);
      limb(g, [3.2, -8, 3.2, role === 1 ? -17 : -15], '#222a28', role === 1 ? 1.5 : 0.9);
    }
    ellipse(g, 0.5, headY + 0.7, 3.9, 3.5, 'rgba(0,0,0,.25)');
    ellipse(g, 0, headY, 3.7, 3.4, p.helmet, '#303a2e');
    if (role === 4) medicMark(g, 0, headY);
    else ellipse(g, -1, headY - 1, 2.3, 1.8, 'rgba(194,202,151,.16)');
    limb(g, [-2.8, headY + 1.6, 0, headY + 2.2, 2.8, headY + 1.6], p.shade, 0.7);
    if (role === 3) limb(g, [-1, 4, 0, 3.3, 1, 4], p.web, 0.8);
    if (role === 2) {
      g.fillStyle = '#242d28';
      g.fillRect(-3, 2, 2, 2);
    }
    cache[key] = c;
    return c;
  }

  /* The prone sprite's head is 6 sprite units (0.156 of its size) ahead of
     its centre; drawing it this far back puts the head on his position. */
  var PRONE_SHIFT = 6 / 38.4;
  /* On-screen figure box: a man is drawn at his true size, 2.6 m on the
     ground (the man, rifle and pack), in the canvas's CSS pixels. Only when
     that is smaller than 11 px (zoomed far out) is he held at 11 px, so
     squads stay readable on the whole map. The floor is fixed on screen, so
     zooming in never makes a man smaller and never inflates him past his
     true size against walls and buildings. */
  /* trueSize (Ivan 2026-12-19): no 11 px floor, a man is his true 2.6 m at every zoom (fully zoomed out is the
     general's view; the Lab draws no squad icons yet); 1 px only so nothing draws at zero size. ?trueSize=0: the 11 px floor. */
  var TRUE_SIZE = !/[?&]trueSize=(0|false|off)(&|$)/i.test(
    (typeof location !== 'undefined' && location.search) || ''
  );
  var TRENCH_SCALE = 0.9, // a man in a trench is drawn 10% smaller (25% read as too small)
    FLOOR_PX = TRUE_SIZE ? 1 : 11;
  function setZoom() {} // kept for callers of the old zoom-scaled floor
  function figureSize(scale) {
    return Math.max(FLOOR_PX, 2.6 * scale);
  }
  /* Seen from above, a man lower to the ground reads a little smaller:
     crouched 90%, prone 86% of a standing man. The prone footprint the world
     keeps clear of walls is sized for the full figure, so it stays clear. */
  var STANCE_SCALE = { stand: 1, crouch: 0.9, prone: 0.86 };
  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }
  function easeOut(t) {
    return 1 - (1 - t) * (1 - t);
  }
  function easeInOut(t) {
    return t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
  }

  /* ---- shadows ----
     Shadows follow height. The light is fixed (from the upper left), so the
     shadow falls down and to the right by an amount proportional to how high
     the body is: a standing man casts a blob well off his feet, a crouched
     one closer in, a man lying down a tight body-shaped shadow under him.
     The lab draws every shadow into one layer first and lays it down once,
     so shadows never stack darker or fall across a neighbour's body. */
  var SHADOW = {
    stand: { off: 0.13, rx: 0.24, ry: 0.17, a: 0.34 },
    crouch: { off: 0.08, rx: 0.25, ry: 0.19, a: 0.36 },
    prone: { off: 0.025, rx: 0.15, ry: 0.31, a: 0.42 }
  };
  var shadowSolid = false;
  function setShadowLayer(on) {
    shadowSolid = !!on;
  }
  // One shadow, blended between two postures (w: 0 = from, 1 = to).
  function shadowBlend(ctx, from, to, w, size, facing, lift, corpse) {
    var a = SHADOW[from] || SHADOW.stand,
      b = SHADOW[to] || SHADOW.stand,
      pa = from === 'prone' ? 1 : 0,
      pb = to === 'prone' ? 1 : 0,
      prone = pa + (pb - pa) * w,
      off = a.off + (b.off - a.off) * w + (lift || 0),
      rx = a.rx + (b.rx - a.rx) * w,
      ry = a.ry + (b.ry - a.ry) * w,
      al = a.a + (b.a - a.a) * w;
    ctx.save();
    ctx.translate(size * off * 0.8, size * off);
    // Lying down, the shadow is his outline along his body, behind his head.
    ctx.rotate(facing * prone);
    ellipse(
      ctx,
      0,
      size * prone * (corpse ? 0.08 : PRONE_SHIFT + 0.1),
      size * rx,
      size * ry,
      shadowSolid ? '#080d08' : 'rgba(8,13,8,' + al.toFixed(3) + ')'
    );
    ctx.restore();
  }
  function shadow(ctx, stance, size, facing, corpse) {
    shadowBlend(ctx, stance, stance, 1, size, facing, 0, corpse);
  }

  /* ---- the dead ----
     A dead man, sprawled: arms flung out, legs apart, rifle dropped beside
     him. Four variants per side so a line of dead does not look stamped out.
     Blast deaths are torn and blackened. Then the whole figure is drained:
     60% toward grey and a third darker, arm bands included, so the dead
     read as dead at a glance and never as a man lying prone. */
  function deaden(c) {
    try {
      var g = c.getContext('2d'),
        im = g.getImageData(0, 0, c.width, c.height),
        d = im.data;
      for (var i = 0; i < d.length; i += 4) {
        if (!d[i + 3]) continue;
        var r = d[i],
          gr = d[i + 1],
          bl = d[i + 2],
          l = r * 0.3 + gr * 0.59 + bl * 0.11,
          wet = r > gr * 1.8 && r > 70; // blood stays a little red
        var keep = wet ? 0.6 : 0.4,
          dark = wet ? 0.75 : 0.66;
        d[i] = (r * keep + l * (1 - keep)) * dark;
        d[i + 1] = (gr * keep + l * (1 - keep)) * dark;
        d[i + 2] = (bl * keep + l * (1 - keep)) * dark;
      }
      g.putImageData(im, 0, 0);
    } catch (e) {
      // No pixel access (very old browser): a dark wash instead.
      var g2 = c.getContext('2d');
      g2.save();
      g2.setTransform(1, 0, 0, 1, 0, 0);
      g2.globalCompositeOperation = 'source-atop';
      g2.fillStyle = 'rgba(25,24,20,.45)';
      g2.fillRect(0, 0, c.width, c.height);
      g2.restore();
    }
  }
  function makeCorpse(side, role, variant, blast) {
    var key = ['dead', side, role, variant, blast ? 1 : 0].join(':');
    if (cache[key]) return cache[key];
    var c = document.createElement('canvas');
    c.width = 192;
    c.height = 192;
    var g = c.getContext('2d');
    g.translate(96, 96);
    g.scale(5, 5);
    var p = palettes[side ? 1 : 0],
      flip = variant & 1 ? -1 : 1,
      cloth = blast ? '#4a4532' : p.cloth,
      shade = blast ? '#2b2a20' : p.shade;
    // Legs: one straight, one bent, splayed.
    limb(g, [-2 * flip, 4, -4.5 * flip, 9, -5.5 * flip, 14], shade, 3.3);
    limb(g, [2 * flip, 4, 5.5 * flip, 8, 4 * flip, 13 + (variant & 2 ? -2 : 0)], cloth, 3.3);
    ellipse(g, -5.5 * flip, 14.6, 1.6, 2, '#262a25');
    ellipse(g, 4 * flip, 13.6 + (variant & 2 ? -2 : 0), 1.6, 2, '#262a25');
    // Torso, slightly twisted.
    g.save();
    g.rotate(0.18 * flip);
    ellipse(g, 0, 0.5, 4.6, 7.4, cloth, shade);
    ellipse(g, 0, 2.5, 3.2, 2.3, shade, '#2a3026');
    g.restore();
    // Arms flung out: one up past the head, one out to the side.
    limb(g, [-4 * flip, -3, -8 * flip, -7, -9 * flip, -12], cloth, 2.6);
    limb(g, [4 * flip, -2, 8.5 * flip, 0.5, 11 * flip, variant & 2 ? 3 : -1], cloth, 2.6);
    armBand(g, -4 * flip, -3, -8 * flip, -7, p.band);
    armBand(g, 4 * flip, -2, 8.5 * flip, 0.5, p.band);
    ellipse(g, -9 * flip, -12.6, 1.1, 1.3, blast ? '#6d5040' : '#b89a7a');
    ellipse(g, 11 * flip, variant & 2 ? 3.5 : -1.4, 1.1, 1.2, blast ? '#6d5040' : '#b89a7a');
    // Head turned to one side; helmet on (variants 0 and 1) or bare head.
    if (variant < 2) {
      ellipse(g, 0.8 * flip, -8.4, 3.6, 3.3, p.helmet, '#303a2e');
      if (role === 4) medicMark(g, 0.8 * flip, -8.4);
      else ellipse(g, 0, -9.2, 2.1, 1.6, 'rgba(194,202,151,.12)');
    } else {
      ellipse(g, 0.8 * flip, -8.2, 2.7, 2.9, blast ? '#5d4436' : '#a88c6e', '#5d4a3a');
      ellipse(g, 0.5 * flip, -9.6, 2.4, 1.5, '#3b2c20');
    }
    if (blast) {
      // Torn, scorched cloth and wet wounds.
      ellipse(g, -1.5, -1, 2.4, 1.6, 'rgba(20,16,10,.75)');
      ellipse(g, 2, 4, 1.8, 1.4, 'rgba(120,14,14,.85)');
      ellipse(g, -3 * flip, 9, 1.5, 1.2, 'rgba(105,12,12,.85)');
      ellipse(g, 7 * flip, -0.5, 1.3, 1, 'rgba(110,12,12,.8)');
    } else {
      ellipse(g, (variant & 1 ? 1 : -1) * 1.4, -1.5 + variant, 1.3, 1.1, 'rgba(120,14,14,.9)');
    }
    // The rifle, dropped beside him at an angle (a medic had none).
    if (role !== 4) {
      g.save();
      g.translate(6.5 * flip, 6);
      g.rotate(flip * (0.6 + variant * 0.25));
      limb(g, [0, -6, 0, 3], '#594432', 1.9);
      limb(g, [0, -6, 0, role === 1 ? -14 : -12], '#222a28', role === 1 ? 1.4 : 0.9);
      g.restore();
    }
    deaden(c);
    cache[key] = c;
    return c;
  }

  // A live figure in one posture: rotated, prone ones drawn head-anchored.
  function figure(ctx, img, stance, size, facing, alpha) {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.rotate(facing);
    if (stance === 'prone') ctx.translate(0, size * PRONE_SHIFT);
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  /* A death takes 1.1 s. The hit jolts him back (0.12 s); his knees go and
     he sags into a crouch, twisting (to 0.45 s); then he goes over away from
     the shot, the sagging figure giving way to the sprawled body (0.35-0.95 s),
     and settles. A pool of blood spreads from under him over the next minute.
     A man killed lying down just goes slack where he lies. */
  var FALL = 1.1;
  function drawCorpse(ctx, body, x, y, scale, now, layer) {
    // His shadow from the baked death frame when the atlas draws him (atlas.js; ?atlasCorpseShadow=0 for this one).
    if (
      layer === 'shadow' &&
      G.BraidAtlas &&
      G.BraidAtlas.on &&
      G.BraidAtlas.drawCorpse(ctx, body, x, y, scale, now, 'shadow', shadowSolid)
    )
      return;
    if (
      layer !== 'shadow' &&
      G.BraidAtlas &&
      G.BraidAtlas.on &&
      G.BraidAtlas.drawCorpse(ctx, body, x, y, scale, now)
    ) {
      return; // the blood pool stays the shadow layer's (lab.js draws it first, layer 'shadow')
    }
    var base = figureSize(scale) * (body.build || 1) * (body.inTrench ? TRENCH_SCALE : 1),
      age = Math.max(0, now - (body.diedAt || 0)),
      was = body.deathStance || 'stand',
      lying = was === 'prone',
      buckle = lying ? 1 : clamp01(age / 0.45),
      over = clamp01((age - (lying ? 0 : 0.35)) / (lying ? 0.4 : 0.6)),
      e = easeInOut(over),
      fall = body.fallAng || 0,
      blast = body.downedBy === 'blast',
      look = body.look || 0,
      twist = (look < 0.5 ? -1 : 1) * 0.45,
      variant = Math.floor(look * 4) & 3,
      fx = Math.sin(fall),
      fy = -Math.cos(fall),
      jolt = Math.min(1, age / 0.12),
      // No room to fall (the world found walls all round): he drops in place.
      slide =
        body.fallRoom === 0 || lying ? 0 : (0.22 * jolt + 0.68 * easeOut(over)) * scale * (blast ? 1.8 : 1),
      cx = x + fx * slide,
      cy = y + fy * slide,
      heading = body.heading || 0,
      sagStance = lying ? 'prone' : buckle > 0.5 ? 'crouch' : was,
      sagSize =
        base *
        (STANCE_SCALE[was] + (STANCE_SCALE.crouch * 0.95 - STANCE_SCALE[was]) * buckle * (lying ? 0 : 1)),
      sagFacing = heading + twist * buckle;

    if (layer === 'shadow') {
      ctx.save();
      ctx.translate(cx, cy);
      // One shadow at a time in the solid layer: whichever body dominates.
      if (e < 0.5) shadowBlend(ctx, was, sagStance, buckle, sagSize, sagFacing, 0, false);
      else shadow(ctx, 'prone', base * STANCE_SCALE.prone, fall, true);
      ctx.restore();
      return;
    }

    // Blood pool: starts as he settles and spreads toward its full size.
    if (over >= 1 || age > FALL) {
      var full = { head: 0.5, torso: 0.62, blast: 0.85, arm: 0.4, leg: 0.45 }[body.downedBy] || 0.5,
        grow = 1 - Math.exp(-(age - FALL * 0.85) / 7),
        r = Math.max(2, Math.min(base * 0.34, full * Math.max(0, grow) * scale));
      var px = cx + fx * base * 0.06,
        py = cy + fy * base * 0.06;
      ctx.fillStyle = 'rgba(58,8,7,.72)';
      blob(ctx, px, py, r, look);
      ctx.fillStyle = 'rgba(88,12,10,.45)';
      blob(ctx, px - r * 0.12, py - r * 0.1, r * 0.55, look + 0.37);
    }

    ctx.save();
    ctx.translate(cx, cy);
    if (!layer && e < 0.5) shadowBlend(ctx, was, sagStance, buckle, sagSize, sagFacing, 0, false);
    else if (!layer) shadow(ctx, 'prone', base * STANCE_SCALE.prone, fall, true);
    // The sagging figure, fading as he goes over...
    if (e < 1) figure(ctx, make(body.side, sagStance, body.role, -1), sagStance, sagSize, sagFacing, 1 - e);
    // ...and the sprawled body taking its place, head toward the fall.
    if (e > 0) {
      ctx.save();
      ctx.globalAlpha = e;
      ctx.rotate(fall + (look - 0.5) * 0.6);
      var s = base * STANCE_SCALE.prone * (0.92 + 0.08 * e);
      ctx.drawImage(makeCorpse(body.side, body.role, variant, blast), -s / 2, -s / 2, s, s);
      ctx.restore();
    }
    ctx.restore();
  }
  // An irregular pool: a few overlapping ellipses fixed by the body's hash.
  function blob(ctx, x, y, r, seed) {
    for (var k = 0; k < 4; k++) {
      var h = (Math.sin((seed + k) * 91.7) * 43758.5) % 1,
        a = (h < 0 ? h + 1 : h) * Math.PI * 2,
        d = r * 0.35 * (k ? 1 : 0);
      ctx.beginPath();
      ctx.ellipse(
        x + Math.cos(a) * d,
        y + Math.sin(a) * d,
        r * (k ? 0.62 : 0.85),
        r * (k ? 0.5 : 0.7),
        a,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }

  /* ---- the living ----
     Posture changes take time: 0.3 s between standing and crouching, 0.65 s
     to get down or up from prone. The old posture gives way to the new one
     and the figure dips as he drops. Trench edges: dropping in (0.6 s), he
     sinks; hauling out (1.0 s), he comes up over the lip in a crouch and
     his shadow lengthens as he rises. */
  function transition(body, now) {
    if (now == null || body.stanceAt == null || !body.stanceFrom || body.stanceFrom === body.stance)
      return null;
    // The played man standing up to sprint (mobile.js riseAt / riseDur, as atlas.js): his rise's own time.
    var rise =
        body.riseDur > 0 &&
        body.riseAt != null &&
        body.stance === 'stand' &&
        body.stanceAt >= body.riseAt - 1e-9 &&
        body.stanceAt <= body.riseAt + 0.3,
      dur = rise ? body.riseDur : body.stance === 'prone' || body.stanceFrom === 'prone' ? 0.65 : 0.3,
      p = (now - body.stanceAt) / dur;
    return p >= 0 && p < 1 ? { from: body.stanceFrom, p: p } : null;
  }
  function climbing(body, now) {
    var c = body.climb;
    if (!c || now == null || now >= c.until || now < c.from) return null;
    return { dir: c.dir, p: (now - c.from) / (c.until - c.from) };
  }

  /* The chosen man's ring: as heavy as an objective ring (2) under FXAA (Ivan 2026-12-17), so the smoothing
     does not wash it out; 1 as before with MSAA or AA off. */
  function selectedWidth() {
    return typeof BraidGL !== 'undefined' && BraidGL.FINE > 1 ? 2 : 1;
  }
  function draw(ctx, body, x, y, scale, selected, now, layer) {
    var stance = body.stance || 'stand';
    var stride = stance === 'prone' ? 1.1 : stance === 'crouch' ? 1.6 : 2.4;
    var phase = body.moving ? Math.floor(((body.travel || 0) / stride) * 24) % 24 : -1;
    // About 2.6 m on the ground (a man, his rifle and pack), never smaller
    // than a readable icon. Whole-map view shows squads; zoom in to see men.
    // Each man his own size (body.build, about 0.91-1.09: variety).
    var base = figureSize(scale) * (body.build || 1),
      facing = !body.moving && body.aimHeading != null ? body.aimHeading : body.heading || 0,
      tr = transition(body, now),
      cl = climbing(body, now),
      w = tr ? easeInOut(tr.p) : 1,
      from = tr ? tr.from : stance,
      dip = tr ? 1 - 0.06 * Math.sin(Math.PI * tr.p) : 1,
      lift = 0,
      climbStance = stance,
      // In a trench he is 1.5 m below the ground around him: drawn 10%
      // smaller (TRENCH_SCALE). Climbing out he grows back to full size, dropping in he
      // shrinks to it, so the edge reads as a real step down.
      depth = body.inTrench ? TRENCH_SCALE : 1,
      climbMul = depth;
    if (cl) {
      var s = Math.sin(Math.PI * cl.p);
      if (cl.dir === 'out') {
        climbStance = stance === 'prone' ? 'prone' : 'crouch';
        climbMul = TRENCH_SCALE + (1 - TRENCH_SCALE) * cl.p + 0.05 * s;
        lift = 0.05 * s;
      } else {
        climbMul = 1 - (1 - TRENCH_SCALE) * cl.p;
        lift = -0.03 * s;
      }
    }
    var sizeFrom = base * (STANCE_SCALE[from] || 1) * dip * climbMul,
      sizeTo = base * (STANCE_SCALE[cl ? climbStance : stance] || 1) * dip * climbMul;

    /* spriteAtlas: when the baked figure has him, it draws his shadow and body, and none of the procedural
       figure (shadow, transition ghost or feet) is drawn under it. */
    if (
      G.BraidAtlas &&
      G.BraidAtlas.on &&
      G.BraidAtlas.figure(ctx, body, x, y, scale, now, layer, shadowSolid)
    ) {
      if (selected && layer !== 'shadow') {
        ctx.strokeStyle = '#f5e6ad';
        ctx.lineWidth = selectedWidth();
        ctx.beginPath();
        ctx.arc(x, y, sizeTo * 0.46, 0, Math.PI * 2);
        ctx.stroke();
      }
      return;
    }
    ctx.save();
    ctx.translate(x, y);
    if (layer !== 'body') shadowBlend(ctx, from, cl ? climbStance : stance, w, sizeTo, facing, lift, false);
    if (layer === 'shadow') {
      ctx.restore();
      return;
    }
    ctx.imageSmoothingEnabled = true;
    if (tr) figure(ctx, make(body.side, from, body.role, -1), from, sizeFrom, facing, 1 - w);
    var now0 = cl ? climbStance : stance;
    figure(ctx, make(body.side, now0, body.role, cl ? -1 : phase), now0, sizeTo, facing, w);
    if (body.flash > 0) {
      ctx.save();
      ctx.rotate(facing);
      if (stance === 'prone') ctx.translate(0, sizeTo * PRONE_SHIFT);
      ctx.fillStyle = '#ffe6a1';
      ctx.beginPath();
      ctx.moveTo(sizeTo * 0.08, -sizeTo * 0.38);
      ctx.lineTo(sizeTo * 0.15, -sizeTo * 0.57);
      ctx.lineTo(sizeTo * 0.03, -sizeTo * 0.47);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    if (selected) {
      ctx.strokeStyle = '#f5e6ad';
      ctx.lineWidth = selectedWidth();
      ctx.beginPath();
      ctx.arc(x, y, sizeTo * 0.46, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  return {
    draw: draw,
    drawCorpse: drawCorpse,
    make: make,
    makeCorpse: makeCorpse,
    setShadowLayer: setShadowLayer,
    setZoom: setZoom
  };
});
