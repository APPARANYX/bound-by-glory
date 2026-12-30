/* BRAID squad symbols: the main game's tactical symbol catalog (battle/modules/40-tactical-symbol-catalog.js,
   drawn there as SVG by 41-squad-status-overlay.js), ported as data and painted on the canvas, for the
   zoomed-out general's view (Ivan 2026-12-19). Same geometry (a 54 x 32 unit frame, mark inside, echelon
   dots above), same side colours, scaled to the size asked for. Only marks flagged verifiedHistorical in the
   catalog are period-authentic; the rest are its readable starter marks. Presentation only. */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidSquadSymbols = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var X = 'M-24 -13 L24 13 M24 -13 L-24 13';
  function p(d, fill) {
    return { k: 'path', d: d, fill: !!fill };
  }
  function c(x, y, r, fill) {
    return { k: 'circle', x: x, y: y, r: r, fill: !!fill };
  }
  // id: [frame?, marks, echelon y]; all squad echelon (one dot), as in the catalog.
  var SYMBOLS = {
    infantry: { frame: true, marks: [p(X)], dotY: -22 }, // FM 21-30 (1941), verified in the catalog
    'airborne-infantry': { frame: true, marks: [p(X), p('M-9 12 Q0 2 9 12 M-5 12 Q0 7 5 12')], dotY: -22 },
    'machine-gun': { frame: true, marks: [{ k: 'text', t: 'MG', size: 13 }], dotY: -22 },
    mortar: { frame: true, marks: [p('M0 10 L0 -10 M-6 -4 L0 -10 L6 -4'), c(0, 9, 3, true)], dotY: -22 },
    engineer: { frame: true, marks: [p('M-11 8 L-11 -3 L11 -3 L11 8 M-7 -3 L-7 3 M7 -3 L7 3')], dotY: -22 },
    sniper: { frame: true, marks: [c(0, 0, 8), p('M-13 0 L13 0 M0 -13 L0 13')], dotY: -22 },
    armor: { frame: true, marks: [{ k: 'ellipse', rx: 17, ry: 9 }], dotY: -22 },
    'aa-site': {
      frame: true,
      marks: [p('M-19 9 L-11 -9 L-3 9 M-16 3 L-6 3 M3 9 L11 -9 L19 9 M6 3 L16 3')]
    },
    artillery: { frame: true, marks: [c(0, 6, 4, true), p('M0 2 L0 -11 M-7 -5 L0 -11 L7 -5')], dotY: -22 },
    aircraft: {
      frame: false,
      marks: [
        p(
          'M0 -15 L4 -3 L20 2 L20 6 L4 4 L3 14 L9 18 L9 21 L0 18 L-9 21 L-9 18 L-3 14 L-4 4 L-20 6 L-20 2 L-4 -3 Z',
          true
        )
      ],
      dotY: -25
    }
  };
  var COLOR = ['#91b9e8', '#e77868']; // main's .sso-us / .sso-ge
  // The catalog's paths use only M, L, Q and Z.
  function trace(ctx, d) {
    var t = d.match(/[MLQZ]|-?\d*\.?\d+/g),
      i = 0;
    ctx.beginPath();
    while (i < t.length) {
      var op = t[i++];
      if (op === 'M') ctx.moveTo(+t[i++], +t[i++]);
      else if (op === 'L') ctx.lineTo(+t[i++], +t[i++]);
      else if (op === 'Q') ctx.quadraticCurveTo(+t[i++], +t[i++], +t[i++], +t[i++]);
      else if (op === 'Z') ctx.closePath();
    }
  }
  /* Paint symbol id at screen (x, y), frame w px wide, for side (0 US, 1 GE), at alpha a. */
  function draw(ctx, id, x, y, w, side, a) {
    var s = SYMBOLS[id] || SYMBOLS.infantry,
      k = w / 54,
      col = COLOR[side] || COLOR[0];
    ctx.save();
    ctx.globalAlpha = a == null ? 1 : a;
    ctx.translate(x, y);
    ctx.scale(k, k);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    var lw = function (px) {
      return Math.max(px, 1 / k); // never under a screen pixel
    };
    if (s.frame) {
      ctx.fillStyle = 'rgba(20,24,20,.72)';
      ctx.fillRect(-27, -16, 54, 32);
      ctx.strokeStyle = col;
      ctx.lineWidth = lw(2.4);
      ctx.strokeRect(-27, -16, 54, 32);
    }
    for (var i = 0; i < s.marks.length; i++) {
      var m = s.marks[i];
      if (m.k === 'text') {
        ctx.font = '700 ' + m.size + 'px Arial Narrow, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.lineWidth = lw(2);
        ctx.strokeStyle = '#0b0e0b';
        ctx.strokeText(m.t, 0, 5);
        ctx.fillStyle = col;
        ctx.fillText(m.t, 0, 5);
        continue;
      }
      if (m.k === 'path') trace(ctx, m.d);
      else {
        ctx.beginPath();
        if (m.k === 'circle') ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        else ctx.ellipse(0, 0, m.rx, m.ry, 0, 0, Math.PI * 2);
      }
      if (m.fill) {
        ctx.fillStyle = col;
        ctx.fill();
        ctx.strokeStyle = '#0b0e0b';
        ctx.lineWidth = lw(1.2);
        ctx.stroke();
      } else {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw(2.1);
        ctx.stroke();
      }
    }
    if (s.dotY != null) {
      ctx.fillStyle = col; // one echelon dot: squad
      ctx.beginPath();
      ctx.arc(0, s.dotY, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  /* iconSpread: push overlapping icon boxes apart, half each, along the axis that frees them soonest.
     Box: the 54 x 32 frame plus its dot above (about 44 units tall), scaled to SQUAD_ICON_PX, 4 px apart. */
  function spreadIcons(pts, SQUAD_ICON_PX) {
    var W = SQUAD_ICON_PX + 4,
      H = (SQUAD_ICON_PX * 44) / 54 + 4;
    for (var pass = 0; pass < 12; pass++) {
      var moved = false;
      for (var i = 0; i < pts.length; i++)
        for (var j = i + 1; j < pts.length; j++) {
          var A = pts[i].p,
            B = pts[j].p,
            dx = B[0] - A[0],
            dy = B[1] - A[1],
            ox = W - Math.abs(dx),
            oy = H - Math.abs(dy);
          if (ox <= 0 || oy <= 0) continue;
          moved = true;
          if (ox < oy) {
            var sx = (dx > 0 || (dx === 0 && j > i) ? 1 : -1) * (ox * 0.5 + 0.25);
            A[0] -= sx;
            B[0] += sx;
          } else {
            var sy = (dy > 0 || (dy === 0 && j > i) ? 1 : -1) * (oy * 0.5 + 0.25);
            A[1] -= sy;
            B[1] += sy;
          }
        }
      if (!moved) break;
    }
  }
  return { spreadIcons, draw: draw, ids: Object.keys(SYMBOLS), color: COLOR };
});
