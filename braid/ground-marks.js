// The caller owns visibility, memory, layer, clock and tile-relative coordinates.
(function (root) {
  'use strict';
  function drawMark(ctx, combatArt, scale, p, m, age) {
    if (m.kind === 'scorch') {
      var r = Math.max(4, m.r * scale),
        g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r);
      g.addColorStop(0, 'rgba(18,16,12,.7)');
      g.addColorStop(0.6, 'rgba(30,26,18,.45)');
      g.addColorStop(1, 'rgba(40,34,22,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if (combatArt && combatArt.mark(ctx, m, p, scale, age)) return;
    var fresh = Math.max(0, 1 - age / 60),
      col = 'rgba(' + Math.round(70 + 50 * fresh) + ',' + Math.round(9 + 6 * fresh) + ',10,.8)';
    ctx.fillStyle = col;
    if (m.kind === 'drip') {
      // Drops soak in and are gone in about a minute and a half.
      var dripFade = 1 - age / 90;
      if (dripFade <= 0) return;
      ctx.fillStyle =
        'rgba(' +
        Math.round(70 + 50 * fresh) +
        ',' +
        Math.round(9 + 6 * fresh) +
        ',10,' +
        (0.8 * dripFade).toFixed(3) +
        ')';
      ctx.beginPath();
      ctx.arc(p[0], p[1], Math.max(0.8, (0.08 + 0.08 * m.s) * scale), 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    // Spatter: a streak along the shot, then droplets fanning out past it.
    var ang = m.ang || 0,
      sx = Math.sin(ang),
      sy = -Math.cos(ang),
      len = Math.max(2.5, 0.45 * m.s * scale);
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(Math.atan2(sy, sx));
    ctx.beginPath();
    ctx.ellipse(0, 0, len, len * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
    for (var d = 0; d < 5; d++) {
      var h = (m.h * (d + 3) * 7.13) % 1;
      ctx.beginPath();
      ctx.arc(
        len * (1 + h * 1.4),
        (h - 0.5) * len * 1.3,
        Math.max(0.7, len * (0.14 + 0.1 * ((h * 5) % 1))),
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPool(ctx, combatArt, scale, pp, dn2, now) {
    var poolAge = Math.min(1, ((dn2.stabilized ? dn2.downedAt + 20 : now) - dn2.downedAt) / 60),
      pr2 = Math.max(2.5, (0.4 + 0.8 * Math.max(0, poolAge)) * scale);
    if (combatArt && combatArt.pool(ctx, pp, pr2, dn2)) return;
    ctx.fillStyle = 'rgba(96,10,10,.72)';
    ctx.beginPath();
    ctx.ellipse(pp[0] + pr2 * 0.2, pp[1] + pr2 * 0.3, pr2, pr2 * 0.75, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  root.BraidGroundMarks = { drawMark, drawPool };
})(globalThis);
