/* BRAID top-down sprites — generated locally, no assets or network.
 *
 * Each sprite is a tiny pre-rendered canvas: side, stance, role and walk
 * phase. The lab rotates it to the soldier's heading. No sprite sheet, no
 * asset pipeline, no dependency. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidSprites = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var cache = Object.create(null);
  var COLORS = {
    us: { cloth: '#6f8ea8', dark: '#344a5c', helmet: '#5c788d', skin: '#d8b393', rifle: '#2a2520' },
    ge: { cloth: '#857a64', dark: '#454033', helmet: '#666052', skin: '#d7b494', rifle: '#29251f' }
  };

  function make(side, stance, role, frame) {
    var key = side + ':' + stance + ':' + role + ':' + frame;
    if (cache[key]) return cache[key];
    var c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    var g = c.getContext('2d');
    var col = COLORS[side ? 'ge' : 'us'];
    g.translate(16, 16);
    g.imageSmoothingEnabled = false;

    /* Ground shadow, offset so the figure reads above the terrain. */
    g.fillStyle = 'rgba(0,0,0,.28)';
    g.beginPath();
    g.ellipse(1, 4, stance === 'prone' ? 9 : 7, stance === 'prone' ? 4 : 5, 0, 0, Math.PI * 2);
    g.fill();

    var legSwing = frame ? 2.2 : -2.2;
    if (stance === 'prone') {
      /* Prone: body along the aim axis, head at the front, rifle beside it. */
      g.strokeStyle = col.dark;
      g.lineWidth = 4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-2, 9);
      g.lineTo(-3, 13);
      g.moveTo(2, 9);
      g.lineTo(3, 13);
      g.stroke();
      g.fillStyle = col.cloth;
      g.strokeStyle = col.dark;
      g.lineWidth = 1.5;
      g.beginPath();
      g.ellipse(0, 1, 4.5, 9, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = col.helmet;
      g.beginPath();
      g.arc(0, -8, 3.6, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.strokeStyle = col.rifle;
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(3, -2);
      g.lineTo(3, -14);
      g.stroke();
      g.fillStyle = col.skin;
      g.fillRect(-1, -10, 2, 2);
    } else {
      var crouch = stance === 'crouch';
      var bodyY = crouch ? 2 : 0;
      /* Legs. */
      g.strokeStyle = col.dark;
      g.lineWidth = crouch ? 3.5 : 3;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-2, 5 + bodyY);
      g.lineTo(-2 + legSwing * 0.6, 12);
      g.moveTo(2, 5 + bodyY);
      g.lineTo(2 - legSwing * 0.6, 12);
      g.stroke();
      /* Torso and pack. */
      g.fillStyle = col.cloth;
      g.strokeStyle = col.dark;
      g.lineWidth = 1.4;
      g.beginPath();
      g.ellipse(0, bodyY, crouch ? 5.5 : 4.8, crouch ? 6 : 7, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = col.dark;
      g.fillRect(-3.5, bodyY + 1, 7, 3);
      /* Arms. */
      g.strokeStyle = col.cloth;
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(-4, bodyY - 2);
      g.lineTo(-6, bodyY + 2 + legSwing * 0.3);
      g.moveTo(4, bodyY - 2);
      g.lineTo(6, bodyY + 1 - legSwing * 0.3);
      g.stroke();
      /* Helmet and face. */
      g.fillStyle = col.helmet;
      g.strokeStyle = col.dark;
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(0, bodyY - 6, crouch ? 3.8 : 3.5, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = col.skin;
      g.fillRect(-1.3, bodyY - 5.3, 2.6, 2);
      /* Rifle held to the right, pointing along the facing direction. */
      g.strokeStyle = col.rifle;
      g.lineWidth = role === 1 ? 2.4 : 1.7;
      g.beginPath();
      g.moveTo(4, bodyY - 1);
      g.lineTo(4, bodyY - (role === 1 ? 14 : 12));
      g.stroke();
      if (role === 3) {
        /* Sergeant chevron. */
        g.strokeStyle = '#e8d39a';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(-3, bodyY + 4);
        g.lineTo(0, bodyY + 2);
        g.lineTo(3, bodyY + 4);
        g.stroke();
      }
      if (role === 2) {
        /* Scout's small binoculars. */
        g.fillStyle = '#202522';
        g.fillRect(-3, bodyY - 4, 2, 2);
        g.fillRect(1, bodyY - 4, 2, 2);
      }
    }
    cache[key] = c;
    return c;
  }

  function draw(ctx, body, x, y, scale, selected, time) {
    var stance = body.stance || 'stand';
    var frame = body.moving ? Math.floor((time || 0) * 8 + body.idx) & 1 : 0;
    var img = make(body.side, stance, body.role, frame);
    var size = stance === 'prone' ? 24 : 22;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(body.heading || 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
    ctx.restore();
    if (selected) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, 11, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  return { draw: draw, make: make };
});
