// Pure presentation sampling. No timers, RNG, world state, or gameplay effects.
// Manifest and world-supplied normalized phase/altitude are the only input.
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidAirArt = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const unit = n => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0);
  function sampleDrop(manifest, side, phase, progress, altitudeFraction) {
    const d = manifest.drop[side];
    const clip = d && d.clips[phase];
    if (!clip || !clip.length) return null;
    const t = unit(progress);
    const i = Math.min(clip.length - 1, Math.floor(t * clip.length));
    const f = clip[i];
    // Only canopy alpha varies with altitude. Fully transparent pixels remain transparent.
    // Altitude is a presentation fraction from the world; no simulation threshold lives here.
    const canopyAlpha = 1 - 0.5 * unit(altitudeFraction * 2);
    return {
      soldier: { atlas: 'jumpers', rect: d.soldierRects[f.soldier], alpha: 1 },
      straps: f.straps == null ? null : { atlas: 'parachutes', rect: d.strapRects[f.straps], alpha: 1 },
      canopy:
        f.canopy == null ? null : { atlas: 'parachutes', rect: d.canopyRects[f.canopy], alpha: canopyAlpha },
      soldierRelativeSpan: manifest.coordinateSystem.bodyScaleRelativeToCanopy
    };
  }
  function sampleBomb(manifest, progress) {
    if (!Number.isFinite(progress) || progress < 0 || progress >= 1) return null;
    let i = 0;
    const b = manifest.bomb;
    while (i + 1 < b.normalizedStarts.length && progress >= b.normalizedStarts[i + 1]) i++;
    // Hold each approved authored frame; let world effect time choose progression.
    return { atlas: b.atlas, rect: b.frameRects[i], phase: b.phaseNames[i], frame: i, alpha: 1 };
  }
  const aircraftKeys = {
    bomb: ['us-b26', 'ge-ju88'],
    drop: ['us-c47', 'ge-ju52'],
    strafe: ['us-p47', 'ge-fw190']
  };
  // Shared Lab/Defold draw packets: x, z, heading, width, height, alpha,
  // source rectangle. All spatial sizes are game art spans, not collision sizes.
  function sampleBattle(manifest, state, seesGround) {
    const out = { shadow: [], flight: [], blast: [] };
    if (!state) return out;
    // The simulation supplies a fixed impact point and a normalized time left.
    // The carrier releases upstream. Both renderers use one visual arc, with
    // the same endpoint and timing. Draw the payload below its carrier.
    const bomb = manifest.fallingBomb;
    for (const b of state.falling) {
      const u = unit(1 - b.h);
      const direction = b.heading > 0 ? 1 : -1;
      const frames = bomb.rects[direction > 0 ? 0 : 1];
      const rect = frames[Math.round(u * (frames.length - 1))];
      const x = b.x - direction * bomb.lead * (1 - u) * (1 - 0.68 * u);
      const z = b.z + 12 * (1 - u * u);
      out.flight.push([x, z, 0, bomb.span, bomb.span, 1, ...rect]);
    }
    for (const p of state.planes) {
      const kind = p.kind || 'bomb';
      const a = manifest.aircraft[aircraftKeys[kind][p.side]];
      const span = kind === 'strafe' ? 18 : 34;
      const x = kind === 'bomb' ? p.x - (p.heading > 0 ? 1 : -1) * bomb.lead : p.x;
      out.shadow.push([x, p.z, p.heading, span, span, p.alpha * 0.29, ...a.rect]);
      out.flight.push([x, p.z + 12 * p.altitude, p.heading, span, span, p.alpha, ...a.rect]);
    }
    if (state.jumpers && state.jumpers.length) {
      const { bodyModelSpan, canopyModelSpan } = manifest.coordinateSystem;
      out.chuteShadow = [];
      out.soldier = [];
      out.straps = [];
      out.canopy = [];
      for (const j of state.jumpers) {
        // Overhead aircraft remain visible. At low altitude a passenger follows
        // the viewer's sight, and a ground shadow never reveals an occluded landing.
        const visible = !seesGround || seesGround(j.x, j.z, 'stand');
        if (!visible && j.h <= 0.25) continue;
        const f = sampleDrop(manifest, j.side === 0 ? 'us' : 'ge', j.phase, j.progress, j.h);
        if (!f) continue;
        const z = j.z + 12 * j.h;
        const row = (layer, span, height = z, alpha = layer.alpha) => [
          j.x,
          height,
          j.heading,
          span,
          span,
          alpha,
          ...layer.rect
        ];
        out.soldier.push(row(f.soldier, bodyModelSpan));
        if (f.straps) out.straps.push(row(f.straps, canopyModelSpan));
        if (f.canopy) {
          if (visible) out.chuteShadow.push(row(f.canopy, canopyModelSpan, j.z, 0.24));
          out.canopy.push(row(f.canopy, canopyModelSpan));
        }
      }
    }
    for (const b of state.blasts) {
      const f = sampleBomb(manifest, b.progress);
      if (f) out.blast.push([b.x, b.z, 0, 60, 60, f.alpha, ...f.rect]);
    }
    return out;
  }
  return { sampleDrop, sampleBomb, sampleBattle };
});
