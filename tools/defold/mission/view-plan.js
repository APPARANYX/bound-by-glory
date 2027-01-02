// Editor positions are in logical pixels. The backing texture and pointer
// coordinates share the same map extent, irrespective of device density.
function missionViewPlan(width, height, size, camera, showGrid) {
  if (!width || !height) return null;
  const s = (Math.min(width, height) / size) * camera.zoom,
    n = size * s,
    left = width / 2 - camera.x * s,
    top = height / 2 + (camera.z - size) * s;
  const mirrors = [];
  if (n < width - 1 || n < height - 1) {
    for (const a of [-1, 0, 1])
      for (const b of [-1, 0, 1]) {
        if (!a && !b) continue;
        mirrors.push([left + (a > 0 ? n * 2 : 0), top + (b > 0 ? n * 2 : 0), a ? -1 : 1, b ? -1 : 1]);
      }
  }
  const gridOffsets = [];
  if (showGrid) {
    const step = (s > 9 ? 10 : 50) * s;
    for (let i = step; i < n - 0.1; i += step) gridOffsets.push(i);
  }
  const metres = [100, 50, 25, 10, 5, 2, 1].find(m => m * s < Math.min(120, width * 0.28)) || 1;
  return { s, n, left, top, mirrors, gridOffsets, metres };
}
