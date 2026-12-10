/* Orthographic overhead figures. Cached 24-pose stride/crawl cycles are driven
 * by distance travelled, never by wall time; a blocked soldier cannot skate. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidSprites = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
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
    limb(g, [3.2, -2, 3.2, -10], '#594432', 2);
    limb(g, [3.2, -8, 3.2, role === 1 ? -17 : -15], '#222a28', role === 1 ? 1.5 : 0.9);
    ellipse(g, 0.5, headY + 0.7, 3.9, 3.5, 'rgba(0,0,0,.25)');
    ellipse(g, 0, headY, 3.7, 3.4, p.helmet, '#303a2e');
    ellipse(g, -1, headY - 1, 2.3, 1.8, 'rgba(194,202,151,.16)');
    limb(g, [-2.8, headY + 1.6, 0, headY + 2.2, 2.8, headY + 1.6], p.shade, 0.7);
    if (role === 3) limb(g, [-1, 4, 0, 3.3, 1, 4], p.web, 0.8);
    if (role === 2) {
      g.fillStyle = '#242d28';
      g.fillRect(-3, 2, 2, 2);
    }
    cache[key] = c;
    return c;
  }
  /* Shadows follow height. The light is fixed (from the upper left), so the
     shadow falls down and to the right by an amount proportional to how
     high the body is: a standing man casts a blob well off his feet, a
     crouched one closer in, and a man lying down a tight, body-shaped
     shadow almost under him. */
  /* The prone sprite's head is 6 sprite units (0.156 of its size) ahead of
     its centre; drawing it this far back puts the head on his position. */
  var PRONE_SHIFT = 6 / 38.4;
  var STANCE_SCALE = { stand: 1, crouch: 0.9, prone: 0.86 };
  var SHADOW = {
    stand: { off: 0.13, rx: 0.24, ry: 0.17, a: 0.34 },
    crouch: { off: 0.08, rx: 0.25, ry: 0.19, a: 0.36 },
    prone: { off: 0.025, rx: 0.15, ry: 0.31, a: 0.42 }
  };
  function shadow(ctx, stance, size, facing, corpse) {
    var s = SHADOW[stance] || SHADOW.stand;
    ctx.save();
    ctx.translate(size * s.off * 0.8, size * s.off);
    // Lying down, the shadow is his outline: long along his body, which lies
    // behind his head (see PRONE_SHIFT).
    if (stance === 'prone') ctx.rotate(facing);
    ellipse(
      ctx,
      0,
      stance === 'prone' ? size * (corpse ? 0.08 : PRONE_SHIFT + 0.1) : 0,
      size * s.rx,
      size * s.ry,
      'rgba(8,13,8,' + s.a + ')'
    );
    ctx.restore();
  }

  /* A dead man, sprawled: on his back or front, arms flung out, legs apart,
     rifle dropped beside him. Four variants per side so a line of dead does
     not look stamped out. Blast deaths are torn and blackened. */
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
      ellipse(g, 0, -9.2, 2.1, 1.6, 'rgba(194,202,151,.12)');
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
    // The rifle, dropped beside him at an angle.
    g.save();
    g.translate(6.5 * flip, 6);
    g.rotate(flip * (0.6 + variant * 0.25));
    limb(g, [0, -6, 0, 3], '#594432', 1.9);
    limb(g, [0, -6, 0, role === 1 ? -14 : -12], '#222a28', role === 1 ? 1.4 : 0.9);
    g.restore();
    cache[key] = c;
    return c;
  }

  function easeOut(t) {
    return 1 - (1 - t) * (1 - t);
  }
  /* The fall takes 0.7 s: a jolt with the hit, then he crumples and goes
     over away from it, the standing figure giving way to the sprawled one.
     A pool of blood spreads from under him over the following minute. */
  var FALL = 0.7;
  function drawCorpse(ctx, body, x, y, scale, now) {
    var size = Math.max(16, Math.min(44, 2.6 * scale)),
      age = Math.max(0, now - (body.diedAt || 0)),
      t = Math.min(1, age / FALL),
      e = easeOut(t),
      fall = body.fallAng || 0,
      blast = body.downedBy === 'blast',
      look = body.look || 0,
      variant = Math.floor(look * 4) & 3,
      // Screen direction of the fall (z is up the map).
      fx = Math.sin(fall),
      fy = -Math.cos(fall),
      jolt = Math.min(1, age / 0.12),
      // No room to fall (the world found walls all round): he drops in place.
      slide = body.fallRoom === 0 ? 0 : (0.25 * jolt + 0.65 * e) * scale * (blast ? 1.8 : 1),
      cx = x + fx * slide,
      cy = y + fy * slide;

    // Blood pool: starts as he settles and spreads toward its full size.
    if (age > FALL * 0.8) {
      // Full radius in metres; the pool stays smaller than the man lying in it.
      var full = { head: 0.5, torso: 0.62, blast: 0.85, arm: 0.4, leg: 0.45 }[body.downedBy] || 0.5,
        grow = 1 - Math.exp(-(age - FALL * 0.8) / 7),
        r = Math.max(2, Math.min(size * 0.34, full * grow * scale));
      var px = cx + fx * size * 0.06,
        py = cy + fy * size * 0.06;
      ctx.fillStyle = 'rgba(58,8,7,.72)';
      blob(ctx, px, py, r, look);
      ctx.fillStyle = 'rgba(88,12,10,.45)';
      blob(ctx, px - r * 0.12, py - r * 0.1, r * 0.55, look + 0.37);
    }

    ctx.save();
    ctx.translate(cx, cy);
    // A body on the ground casts only a tight shadow.
    if (t < 1) {
      ctx.globalAlpha = 1 - e;
      shadow(ctx, body.deathStance || 'stand', size, body.heading || 0);
    }
    ctx.globalAlpha = e;
    shadow(ctx, 'prone', size, fall, true);
    ctx.globalAlpha = 1;
    // Standing figure fading as he goes down...
    if (t < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - e;
      ctx.rotate((body.heading || 0) + (fall - (body.heading || 0)) * 0.25 * e);
      var live = make(body.side, body.deathStance || 'stand', body.role, -1);
      if (body.deathStance === 'prone') ctx.translate(0, size * PRONE_SHIFT);
      var ls = size * (STANCE_SCALE[body.deathStance] || 1);
      ctx.drawImage(live, -ls / 2, -ls / 2, ls, ls);
      ctx.restore();
    }
    // ...and the sprawled one taking its place, head toward the fall.
    ctx.save();
    ctx.globalAlpha = e;
    // Sprite "up" (the head) is the facing direction, as for the living.
    ctx.rotate(fall + (look - 0.5) * 0.6);
    var s = size * STANCE_SCALE.prone * (0.92 + 0.08 * e); // lying flat, like the prone
    ctx.drawImage(makeCorpse(body.side, body.role, variant, blast), -s / 2, -s / 2, s, s);
    ctx.restore();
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

  function draw(ctx, body, x, y, scale, selected) {
    var stance = body.stance || 'stand';
    var stride = stance === 'prone' ? 1.1 : stance === 'crouch' ? 1.6 : 2.4;
    var phase = body.moving ? Math.floor(((body.travel || 0) / stride) * 24) % 24 : -1;
    var img = make(body.side, stance, body.role, phase);
    // About 2.6 m on the ground (a man, his rifle and pack), never smaller than
    // a readable icon. Whole-map view shows squads; zoom in to see men.
    /* Seen from above, a man lower to the ground reads a little smaller:
       crouched 90%, prone 86% of a standing man. Enough to tell postures
       apart at a glance; the prone footprint the world keeps clear of walls
       is sized for the full figure, so it stays clear. */
    var size = Math.max(16, Math.min(44, 2.6 * scale)) * (STANCE_SCALE[stance] || 1);
    var facing = !body.moving && body.aimHeading != null ? body.aimHeading : body.heading || 0;
    ctx.save();
    ctx.translate(x, y);
    shadow(ctx, stance, size, facing);
    ctx.rotate(facing);
    // Lying down, his head stays where it was: the body and legs go out
    // behind him, not half in front (the world keeps that ground clear).
    if (stance === 'prone') ctx.translate(0, size * PRONE_SHIFT);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
    if (body.flash > 0) {
      ctx.fillStyle = '#ffe6a1';
      ctx.beginPath();
      ctx.moveTo(size * 0.08, -size * 0.38);
      ctx.lineTo(size * 0.15, -size * 0.57);
      ctx.lineTo(size * 0.03, -size * 0.47);
      ctx.fill();
    }
    ctx.restore();
    if (selected) {
      ctx.strokeStyle = '#f5e6ad';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, size * 0.46, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  return { draw: draw, drawCorpse: drawCorpse, make: make, makeCorpse: makeCorpse };
});
