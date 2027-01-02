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
  const smooth = t => unit(t) ** 2 * (3 - 2 * unit(t));
  const wind = -Math.atan(0.35);
  function clothCell(manifest, i) {
    const { width, cell } = manifest.atlases.parachutes;
    const columns = width / cell;
    return [(i % columns) * cell, Math.floor(i / columns) * cell, cell, cell];
  }
  // The vent moves first. The baked mesh holds the skirt back while the
  // centre gores pull taut, gathers at the hem, then streams out in folds.
  function silk(manifest, out, j, attached, seesGround) {
    const t = attached ? (j.fold ?? 0.6 * unit(j.progress)) : 0.6 + 3.2 * unit(j.progress);
    if (t >= 3.8) return;
    const d = manifest.drop[j.side === 0 ? 'us' : 'ge'];
    const { first, frames, span } = d.folding;
    const frame = Math.min(frames - 1, Math.round((t * frames) / 3.8));
    const offset = -2.62 * smooth(((frame * 3.8) / frames - 0.23) / 1.1);
    const pull = 4.12 * smooth(t / 1.48) + 5.42 * (t / 3.8) ** 1.18;
    const x = j.x + (pull + offset) * Math.cos(wind);
    const z = j.z - (pull + offset) * Math.sin(wind);
    if (t && seesGround && !seesGround(x, z, 'stand')) return;
    const alpha = 1 - smooth((t - 2.52) / 1.28);
    const rect = clothCell(manifest, first + frame);
    // The same orientation and scale throughout. All motion within the
    // silhouette, including the loose shrouds, is in the cloth geometry.
    const pose = [+x.toFixed(5), +z.toFixed(5), +wind.toFixed(5), span, span];
    if (attached && t < 0.34) out.straps.push([j.x, j.z, wind, 7.24, 7.24, 1, ...d.strapRects[3]]);
    (out.canopy ||= []).push([...pose, +alpha.toFixed(5), ...rect]);
    (out.chuteShadow ||= []).push([...pose, +(0.24 * alpha).toFixed(5), ...rect]);
  }
  function deploy(manifest, out, j, f, z, visible) {
    const d = manifest.drop[j.side === 0 ? 'us' : 'ge'];
    const { first, frames, span } = d.opening;
    const index = d.soldierRects.indexOf(f.soldier.rect);
    const [px, py] = d.anchorsPx[index].pack;
    const scale = manifest.coordinateSystem.bodyModelSpan / f.soldier.rect[2];
    const dir = j.side === 0 ? 1 : -1;
    const t = j.phase === 'exit' ? 0 : unit(j.progress);
    const pack = 1 - smooth(t / 0.38);
    const x0 = j.x - dir * (py - 96) * scale * pack,
      z0 = z - dir * (px - 96) * scale * pack;
    const dx = Number.isFinite(j.doorX) ? j.doorX - x0 : dir * 5;
    const dz = Number.isFinite(j.doorZ) ? j.doorZ + 12 - z0 : 0;
    const distance = Math.hypot(dx, dz);
    const angle = Math.atan2(-dz, dx);
    const frame = Math.min(frames - 1, Math.floor(t * frames + 1e-8));
    const u = frame / frames;
    // Baked pack-to-vent separation. The inflation ends directly overhead.
    const reach =
      j.phase === 'exit'
        ? 0
        : (0.26 + 4.8 * (1 - (1 - unit(u / 0.365)) ** 2)) * (1 - smooth((u - 0.31) / 0.69));
    const co = Math.cos(angle),
      si = Math.sin(angle);
    if (j.phase === 'deploy') {
      const x = x0 + (reach * co) / 2,
        y = z0 - (reach * si) / 2,
        rect = clothCell(manifest, first + frame);
      const pose = [+x.toFixed(5), +y.toFixed(5), +angle.toFixed(6), span, span];
      out.canopy.push([...pose, f.canopy.alpha, ...rect]);
      if (visible)
        out.chuteShadow.push([pose[0], +(y - 12 * j.h).toFixed(5), ...pose.slice(2), 0.24, ...rect]);
      if (frame >= 4) out.straps.push([...pose, 1, ...clothCell(manifest, first + frames + frame)]);
    }
    // Tension runs from the moving aircraft door to the pack, then to the
    // extracted vent. Release before the shrouds take the jumper’s weight.
    if (frame < 4 && distance > reach + 0.025 && Number.isFinite(j.doorX)) {
      const carried = (distance + reach) / 2;
      out.straps.push([
        +(x0 + co * carried).toFixed(5),
        +(z0 - si * carried).toFixed(5),
        +angle.toFixed(6),
        +(distance - reach).toFixed(5),
        0.074,
        1,
        ...manifest.atlases.parachutes.tape
      ]);
    }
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
  function sampleBattle(manifest, state, seesGround, continuousBlasts = false) {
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
      const [width, length] = a.quad || [span, span];
      const x = kind === 'bomb' ? p.x - (p.heading > 0 ? 1 : -1) * bomb.lead : p.x;
      out.shadow.push([x, p.z, p.heading, width, length, p.alpha * 0.29, ...a.rect]);
      out.flight.push([x, p.z + 12 * p.altitude, p.heading, width, length, p.alpha, ...a.rect]);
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
        if (j.phase === 'exit' || j.phase === 'deploy') {
          deploy(manifest, out, j, f, z, visible);
          continue;
        }
        if (j.phase === 'touchdown') {
          silk(manifest, out, j, true, seesGround);
          continue;
        }
        if (f.straps) out.straps.push(row(f.straps, canopyModelSpan));
        if (f.canopy) {
          if (visible) out.chuteShadow.push(row(f.canopy, canopyModelSpan, j.z, 0.24));
          out.canopy.push(row(f.canopy, canopyModelSpan));
        }
      }
    }
    for (const j of state.silks || []) {
      if (!seesGround || seesGround(j.x, j.z, 'stand')) silk(manifest, out, j, false, seesGround);
    }
    // Defold interpolates each live impact between ticks in the air mesh.
    // Other consumers still receive the authored sheet rectangles.
    if (continuousBlasts) {
      out.blast = state.blasts;
      return out;
    }
    for (const b of state.blasts) {
      const f = sampleBomb(manifest, b.progress);
      if (f) out.blast.push([b.x, b.z, 0, 60, 60, f.alpha, ...f.rect]);
    }
    return out;
  }
  return { sampleDrop, sampleBomb, sampleBattle };
});
