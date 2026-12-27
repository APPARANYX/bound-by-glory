// Hand-thrown grenades in the Lab and the Defold FX recorder. world.js owns every clock and position.
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidGrenadeArt = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  // Mk II, M24, AN-M8 and NbHgr 39. Their silhouettes occupy the second row.
  // The 24 px gutters stay outside the quad so the game's white texel remains available.
  const cell = 160,
    gutter = 24;
  function load() {
    if (typeof Image === 'undefined') return null;
    const image = new Image();
    image.src = 'sprites/grenades/hand.webp?v=1';
    return image;
  }
  function stamp(ctx, sheet, sx, sy, x, y, angle, pivot, length, alpha) {
    const s = length / 148;
    const width = cell - 2 * gutter;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha *= alpha;
    ctx.drawImage(sheet, sx, sy, width, cell, (-width * s) / 2, -pivot * s, width * s, cell * s);
    ctx.restore();
  }

  function draw(ctx, sheet, gr, x, y, scale) {
    const h = gr.h || 0,
      smoke = gr.kind === 'smoke';
    if (gr.landed && !smoke) {
      // The existing danger ring belongs to the ground, independent of the sprite.
      const left = Math.max(0, gr.fuse - gr.t),
        pulse = 0.5 + 0.5 * Math.sin(gr.t * (8 + (4.5 - left) * 4));
      ctx.strokeStyle = 'rgba(235,70,40,' + (0.35 + pulse * 0.5).toFixed(2) + ')';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(5, (3 + left * 1.6) * scale * 0.5), 0, Math.PI * 2);
      ctx.stroke();
    }

    const lift = h * scale * 0.55;
    const near = 1 + h * 0.04;
    const r = Math.max(2.2, 0.35 * scale) * near;
    const shadow = Math.max(0.12, 0.38 - h * 0.03);
    if (sheet && gr.kind !== 'satchel' && (gr.side === 0 || gr.side === 1)) {
      // Minimum readable lengths in the map view. Spin the stick about its heavier head.
      // Freeze the pose exactly at contact, even if this frame missed the end of flight.
      const stick = gr.side === 1;
      const length = stick
        ? Math.hypot(13, 0.42 * scale)
        : smoke
          ? Math.hypot(9, 0.19 * scale)
          : Math.hypot(8, 0.15 * scale);
      const elapsed = Math.min(gr.t, gr.flight);
      const bearing = Math.atan2(gr.sz - gr.tz, gr.tx - gr.sx);
      const angle = bearing + 0.8 + elapsed * (stick ? 5.7 : 8.4);
      const sx = ((smoke ? 2 : 0) + gr.side) * cell + gutter;
      const pivot = stick ? 47 : 80;
      const d = length * 0.05;
      stamp(ctx, sheet, sx, cell, x + d + h * scale * 0.12, y + d, angle, pivot, length, shadow);
      stamp(ctx, sheet, sx, 0, x, y - lift, angle, pivot, length * near, 1);
      if (smoke && gr.landed) {
        // Local wisps only. The world owns the smoke screen and its visibility.
        // The puff occupies a 40 px gap between the two upper blast-grenade pictures.
        const age = gr.t - gr.flight;
        const origin = length * (stick ? 0.1 : 0.26);
        const unit = Math.max(12, scale);
        for (let i = 0; i < 2; i++) {
          const t = age * 1.48 - i * 0.5;
          if (t < 0) continue;
          const p = t % 1;
          const size = (0.16 + 0.9 * p) * unit;
          ctx.save();
          ctx.translate(
            x + Math.sin(angle) * origin + unit * (p * 0.34 + 0.05 * Math.sin(8 * p + i)),
            y - Math.cos(angle) * origin - unit * p * 0.68
          );
          ctx.rotate(i * 2.3 + p * 0.83);
          ctx.globalAlpha *= 0.84 * Math.sin(Math.PI * Math.sqrt(p));
          ctx.drawImage(sheet, 140, 60, 40, 40, -size / 2, -size / 2, size, size);
          ctx.restore();
        }
      }
      return;
    }
    // Original markers while the sheet loads or when ?grenadeArt=0.
    ctx.fillStyle = 'rgba(0,0,0,' + shadow.toFixed(2) + ')';
    ctx.beginPath();
    ctx.ellipse(x + h * 0.4 * scale * 0.3, y, r * 1.1, r * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    if (smoke) {
      ctx.fillStyle = '#9aa096';
      ctx.fillRect(x - r * 0.7, y - lift - r, r * 1.4, r * 2);
      ctx.fillStyle = '#e4e6de';
      ctx.fillRect(x - r * 0.7, y - lift - r * 0.2, r * 1.4, r * 0.4);
    } else {
      ctx.fillStyle = '#332f26';
      ctx.beginPath();
      ctx.arc(x, y - lift, r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (smoke && gr.landed) {
      const hiss = (gr.t * 7) % 1;
      ctx.fillStyle = 'rgba(230,232,224,' + (0.5 * (1 - hiss)).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(x + hiss * r * 3, y - hiss * r * 4, r * (1 + hiss * 2), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return { draw, load };
});
