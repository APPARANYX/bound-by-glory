/* Orthographic overhead figures. Cached 24-pose stride/crawl cycles are driven
 * by distance travelled, never by wall time; a blocked soldier cannot skate. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidSprites = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var cache = Object.create(null);
  var palettes = [
    { cloth: '#777951', shade: '#424936', helmet: '#4c593a', web: '#b2a783' },
    { cloth: '#727c70', shade: '#3b4742', helmet: '#505c52', web: '#8d927d' }
  ];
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
  function draw(ctx, body, x, y, scale, selected) {
    var stance = body.stance || 'stand';
    var stride = stance === 'prone' ? 1.1 : stance === 'crouch' ? 1.6 : 2.4;
    var phase = body.moving ? Math.floor(((body.travel || 0) / stride) * 24) % 24 : -1;
    var img = make(body.side, stance, body.role, phase);
    // About 2.6 m on the ground (a man, his rifle and pack), never smaller than
    // a readable icon. Whole-map view shows squads; zoom in to see men.
    var size = Math.max(16, Math.min(44, 2.6 * scale));
    ctx.save();
    ctx.translate(x, y);
    // Shadow has a fixed world light direction, independent of body heading.
    ellipse(ctx, 1.5, 2, size * 0.23, size * 0.16, 'rgba(8,13,8,.35)');
    ctx.rotate(!body.moving && body.aimHeading != null ? body.aimHeading : body.heading || 0);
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
    ctx.strokeStyle = body.side ? '#d5a18b' : '#9db7d0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, size * 0.32, Math.PI * 0.2, Math.PI * 0.8);
    ctx.stroke();
    if (selected) {
      ctx.strokeStyle = '#f5e6ad';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, size * 0.46, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  return { draw: draw, make: make };
});
