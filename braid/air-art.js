// Pure presentation sampling. No timers, RNG, world state, or gameplay effects.
// Manifest and world-supplied normalized phase/altitude are the only input.
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidAirArt = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const unit = n => Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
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
      canopy: f.canopy == null ? null : { atlas: 'parachutes', rect: d.canopyRects[f.canopy], alpha: canopyAlpha },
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
  return { sampleDrop, sampleBomb };
});
