// Hand-thrown grenades in the Lab and the Defold mesh. world.js owns every clock and position.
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
  // Both views consume the same ordered display data. The model owns
  // position, height and time. No drawing host is needed to resolve a pose.
  function plan(textured, gr, x, y, scale) {
    const parts = [];
    function stamp(sx, sy, x, y, angle, pivot, length, alpha) {
      const s = length / 148,
        width = cell - 2 * gutter;
      parts.push({
        type: 'sprite',
        sx,
        sy,
        width,
        height: cell,
        x,
        y,
        angle,
        alpha,
        left: (-width * s) / 2,
        top: -pivot * s,
        w: width * s,
        h: cell * s
      });
    }
    const h = gr.h || 0,
      smoke = gr.kind === 'smoke';
    if (gr.landed && !smoke) {
      // The existing danger ring belongs to the ground, independent of the sprite.
      const left = Math.max(0, gr.fuse - gr.t),
        pulse = 0.5 + 0.5 * Math.sin(gr.t * (8 + (4.5 - left) * 4));
      parts.push({
        type: 'ring',
        x,
        y,
        radius: Math.max(5, (3 + left * 1.6) * scale * 0.5),
        width: 1.5,
        color: 'rgba(235,70,40,' + (0.35 + pulse * 0.5).toFixed(2) + ')'
      });
    }

    const lift = h * scale * 0.55;
    const near = 1 + h * 0.04;
    const r = Math.max(2.2, 0.35 * scale) * near;
    const shadow = Math.max(0.12, 0.38 - h * 0.03);
    if (textured && gr.kind !== 'satchel' && (gr.side === 0 || gr.side === 1)) {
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
      stamp(sx, cell, x + d + h * scale * 0.12, y + d, angle, pivot, length, shadow);
      stamp(sx, 0, x, y - lift, angle, pivot, length * near, 1);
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
          parts.push({
            type: 'sprite',
            sx: 140,
            sy: 60,
            width: 40,
            height: 40,
            x: x + Math.sin(angle) * origin + unit * (p * 0.34 + 0.05 * Math.sin(8 * p + i)),
            y: y - Math.cos(angle) * origin - unit * p * 0.68,
            angle: i * 2.3 + p * 0.83,
            alpha: 0.84 * Math.sin(Math.PI * Math.sqrt(p)),
            left: -size / 2,
            top: -size / 2,
            w: size,
            h: size
          });
        }
      }
      return parts;
    }
    // Original markers while the sheet loads or when ?grenadeArt=0.
    parts.push({
      type: 'oval',
      x: x + h * 0.4 * scale * 0.3,
      y,
      rx: r * 1.1,
      ry: r * 0.7,
      color: 'rgba(0,0,0,' + shadow.toFixed(2) + ')'
    });
    if (smoke) {
      parts.push({
        type: 'box',
        x: x - r * 0.7,
        y: y - lift - r,
        w: r * 1.4,
        h: r * 2,
        color: '#9aa096'
      });
      parts.push({
        type: 'box',
        x: x - r * 0.7,
        y: y - lift - r * 0.2,
        w: r * 1.4,
        h: r * 0.4,
        color: '#e4e6de'
      });
    } else parts.push({ type: 'disc', x, y: y - lift, radius: r, color: '#332f26' });
    if (smoke && gr.landed) {
      const hiss = (gr.t * 7) % 1;
      parts.push({
        type: 'disc',
        x: x + hiss * r * 3,
        y: y - hiss * r * 4,
        radius: r * (1 + hiss * 2),
        color: 'rgba(230,232,224,' + (0.5 * (1 - hiss)).toFixed(2) + ')'
      });
    }
    return parts;
  }

  function draw(ctx, sheet, gr, x, y, scale) {
    for (const p of plan(!!sheet, gr, x, y, scale)) {
      if (p.type === 'sprite') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.globalAlpha *= p.alpha;
        ctx.drawImage(sheet, p.sx, p.sy, p.width, p.height, p.left, p.top, p.w, p.h);
        ctx.restore();
      } else if (p.type === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.width;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        if (p.type === 'box') ctx.fillRect(p.x, p.y, p.w, p.h);
        else {
          ctx.beginPath();
          if (p.type === 'oval') ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
          else ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  return { draw, load, plan };
});
