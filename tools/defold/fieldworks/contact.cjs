// Compile the painter's actual swept footprint (including the light direction,
// wall thickness and breach rules) with a path collector instead of Canvas.
module.exports = function contactSource(src) {
  function part(start, end) {
    const a = src.indexOf(start),
      b = src.indexOf(end, a);
    if (a < 0 || b < a) throw Error('Missing shadow geometry: ' + start);
    return src.slice(a, b);
  }
  return `
  const useContact = useBreakables && options.contactShadows===true;
  function footprint(f,cast) {
    const scale=1, xy=(x,z)=>[x,-z], points=[];
    const g={moveTo:(x,y)=>points.push([x,y]),lineTo:(x,y)=>points.push([x,y]),closePath(){}};
    ${part('var SHADOW_LEN =', 'function roundShadow(f)')}
    ${part('function rectShadow(f) {', 'function rectPath(f, along, across)')}
    rectShadow(f);
    return points;
  }
  ${subtract}
  ${makeContact}`;
};

// Subtract a convex footprint before triangulating so overlapping shadows
// darken the ground once, as in the painter's shared nonzero fill.
function subtract(poly, clip) {
  const outside = [];
  for (let i = 0; i < clip.length && poly.length >= 3; i++) {
    const [x, y] = clip[i],
      [u, v] = clip[(i + 1) % clip.length];
    const side = p => (u - x) * (p[1] - y) - (v - y) * (p[0] - x);
    const keep = [],
      cut = [];
    let p = poly[poly.length - 1],
      a = side(p);
    for (const q of poly) {
      const b = side(q);
      if (a < 0 !== b < 0) {
        const t = a / (a - b),
          hit = [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])];
        keep.push(hit);
        cut.push(hit);
      }
      (b < 0 ? cut : keep).push(q);
      p = q;
      a = b;
    }
    if (cut.length >= 3) outside.push(cut);
    poly = keep;
  }
  return outside;
}
function makeContact(b) {
  let last = -1,
    previous = '';
  return function (data) {
    if (!useContact || last === data.revision) return;
    last = data.revision;
    const features = b.terrain.features,
      ids = [];
    features.forEach((f, i) => {
      // Intact houses cast as a unit. Once opened, only surviving sections
      // cast. No buildingAt() queries or writes to the simulation.
      if (
        (f.type === 'building' && !f.collapsed && !f.breached) ||
        breakableKind(f) === 4 ||
        ((f.type === 'bwall' || f.type === 'sill') && f.openRoom && breakableKind(f))
      )
        ids.push(i);
    });
    const key = ids.join(',');
    if (previous === key) return;
    previous = key;
    const triangles = [],
      grid = new Map();
    for (const id of ids) {
      const pts = footprint(features[id], BraidClimate.cast);
      if (pts.length < 3) continue;
      const xs = pts.map(p => p[0]),
        ys = pts.map(p => p[1]);
      const box = { pts, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
      const neighbours = new Set();
      for (let i = Math.floor(box.x0 / 32); i <= Math.floor(box.x1 / 32); i++)
        for (let j = Math.floor(box.y0 / 32); j <= Math.floor(box.y1 / 32); j++) {
          const k = i + ',' + j;
          if (!grid.has(k)) grid.set(k, []);
          const cell = grid.get(k);
          for (const other of cell)
            if (other.x1 > box.x0 && other.x0 < box.x1 && other.y1 > box.y0 && other.y0 < box.y1)
              neighbours.add(other);
          cell.push(box);
        }
      let pieces = [pts];
      for (const other of neighbours) pieces = pieces.flatMap(p => subtract(p, other.pts));
      for (const poly of pieces)
        for (let i = 2; i < poly.length; i++)
          for (const [x, y] of [poly[0], poly[i - 1], poly[i]]) triangles.push(x, -y);
    }
    data.contact = triangles;
  };
}
