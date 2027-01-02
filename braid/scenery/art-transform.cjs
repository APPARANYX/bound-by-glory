// Local +x right, +z forward. Angles in radians, positive from east toward north.
// Source pixels use top-left origin. Convert north-west placements once, before composition.
'use strict';
const assert = require('node:assert/strict');
function projectParts(m, d, p, label) {
  const { x, space = 'world', angle = 0, mirror = false, key } = p;
  assert(['world', 'northwest'].includes(space) && typeof mirror === 'boolean', label + ' convention');
  const nw = space === 'northwest';
  if (nw)
    assert(
      Number.isFinite(p.height) && p.height > 0 && Number.isFinite(p.y) && p.z === undefined,
      label + ' north-west height/y'
    );
  else assert(p.y === undefined, label + ' unexpected y');
  const z = nw ? p.height - p.y : p.z,
    // A north-west heading of zero would become -0, while a serialized
    // source binding reopens as +0. Keep physical identity stable across both.
    a = angle === 0 ? 0 : nw ? -angle : angle;
  assert([x, z, angle].every(Number.isFinite), label + ' transform');
  const variant = p.variant ?? d.variants[0],
    sign = mirror ? -1 : 1;
  const direct = key !== d.id && d.frames.includes(key) ? key : null;
  let frame = direct || d.primary;
  if (!direct)
    switch (d.recipe) {
      case 'variant':
        frame =
          d.id === 'car' ? 'car/' + variant : 'land/' + (d.id === 'base' ? variant : d.id + '/' + variant);
        break;
      case 'crown':
        frame = variant;
        break;
      case 'parked':
        frame = { allies: 'us body', axis: 'ge body', civilian: 'land/van' }[variant];
        break;
      case 'field':
        frame =
          'land/' +
          (variant === 'wheat' ? 'wheat' : ['plough', 'soil'].includes(variant) ? 'earth' : 'grass');
        break;
      case 'surface':
        frame = 'land/water';
        break;
      case 'roof':
        if (key === 'mill' || key === 'townhouse' || key === 'terrace') frame = 'land/' + key;
        else
          frame = variant.startsWith('block-')
            ? variant === 'block-0'
              ? 'land/townhouse'
              : 'land/terrace'
            : 'village/' + variant;
        break;
    }
  if (key === 'bay' || key === 'trench/bay') frame = 'land/bay';
  if (p.source === 'builder') {
    if (d.id === 'house' && ['clay', 'slate', 'tin'].includes(variant)) frame = 'builder/' + variant;
    if (d.id === 'ruin') frame = 'builder/broken';
    if (['wall', 'trench'].includes(d.id)) frame = 'builder/' + d.id;
  }
  if (p.source === 'landscape' && ['crater', 'rubble', 'ruin'].includes(d.id)) frame = 'land/' + d.id;
  const axle = key === 'truck/front wheels' || key === 'truck/rear wheels';
  if (axle) frame = key.slice('truck/'.length);
  const fleet = !axle && d.recipe === 'parked' && ['allies', 'axis'].includes(variant);
  const natural = m.frames[frame]?.size;
  const size = p.size === undefined ? natural : p.size;
  function dimensions(s) {
    assert(
      Array.isArray(s) && s.length === 2 && s.every(n => Number.isFinite(n) && n > 0),
      label + ' positive metre size'
    );
  }
  dimensions(size);
  const [w, h] = size;
  const parts = [];
  function rotate(dx, dz, theta) {
    return [dx * Math.cos(theta) - dz * Math.sin(theta), dx * Math.sin(theta) + dz * Math.cos(theta)];
  }
  function part(role, name, extent, offset = [0, 0], turn = 0, worldOffset = false, animation = 'static') {
    dimensions(extent);
    if (name !== null) assert(d.frames.includes(name) && m.frames[name], label + ' missing frame ' + name);
    const [u, v] = worldOffset ? offset : rotate(sign * offset[0], offset[1], a);
    const centre = [x + u, z + v],
      theta = a + sign * turn;
    const corners = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1]
    ].map(([s, t]) => {
      const [dx, dz] = rotate(sign * (s - d.pivot[0]) * extent[0], (d.pivot[1] - t) * extent[1], theta);
      const xy = [centre[0] + dx, centre[1] + dz];
      assert(xy.every(Number.isFinite), label + ' overflow');
      return xy;
    });
    parts.push({
      id: p.instance + '/' + role + '/' + parts.length,
      role,
      frame: name,
      pivot: d.pivot,
      centre,
      size: [...extent],
      angle: theta,
      mirror,
      corners,
      animation,
      shadow: d.shadow,
      season: p.season,
      region: p.region
    });
  }
  if (d.recipe === 'owner') {
    // Explicit external visual reference. Generated shapes must be expanded by the
    // existing producer with its original paths, state and seed, never by a substitute sprite.
    part('owner', null, size);
    parts[0].owner = d.owner;
  } else if (axle) {
    // A wheel lookup is a component reference. It cannot spawn a civilian body.
    const f = m.frames[frame];
    part('wheels', frame, size, [(f.centre[0] * w) / natural[0], (f.centre[1] * h) / natural[1]]);
  } else if (fleet) {
    const sx = w / natural[0],
      sz = h / natural[1];
    part('shadow', null, [5 * sx, 9 * sz], [0.6 * sx, -0.6 * sz]);
    for (const name of ['rear wheels', 'front wheels', frame]) {
      const f = m.frames[name];
      part(
        name === frame ? 'body' : 'wheels',
        name,
        [f.size[0] * sx, f.size[1] * sz],
        [f.centre[0] * sx, f.centre[1] * sz]
      );
    }
  } else if (d.recipe === 'span') {
    // #1418 draws a vertical road crop in three quarter-turned strips. The 1 cm overlap
    // extends only the trailing edge. Sun offset stays in map coordinates.
    part('shadow', null, [w, 1.62 * h], [1.65, -2.15], 0, true);
    for (let j = 0; j < 3; j++)
      part('deck', 'land/' + variant, [h, w / 3 + 0.01], [((1 - j) * w) / 3 - 0.005, 0], -Math.PI / 2);
    for (const side of [-1, 1]) {
      const material = variant === 'stone' ? 'land/setts' : 'land/earth';
      const facing = side < 0 ? Math.PI : 0;
      part('threshold', material, [1.33, h], [side * (w / 2 + 0.015), 0], facing);
      // The sill samples the left 21% of the tile. The capped returns use the whole tile.
      parts.at(-1).uv = [0, 0, 0.21, 1];
      for (const edge of [-1, 1]) {
        const turn = facing - edge * 0.17;
        const [dx, dz] = rotate(0.4, 0.125, turn);
        const pos = [(side * w) / 2, -side * edge * (h / 2 - 0.35)];
        if (variant === 'stone')
          part('return', 'village/limestone', [3.2, 0.99], [pos[0] + dx, pos[1] + dz], turn);
        const [cx, cz] = rotate(-0.05, 0.05, turn);
        part('cap', material, [1.38, 1.38], [pos[0] + cx, pos[1] + cz], turn);
      }
    }
  } else if (d.recipe === 'crown') {
    part('shadow', null, [w * 1.2, h * 1.2], [w * 0.145, -h * 0.205], 0, true);
    part('crown', frame, size, [0, 0], 0, false, d.animation);
  } else part(d.recipe, frame, size, [0, 0], 0, false, d.animation);
  // Authored size stays with the placement. Never infer terrain geometry from a visual crop.
  return {
    id: d.id,
    variant: axle ? undefined : variant,
    physical: {
      instance: p.instance,
      profile: d.profile,
      x,
      z,
      angle: a,
      mirror,
      ...(p.size === undefined ? {} : { size: [...p.size] })
    },
    parts
  };
}
module.exports = { projectParts };
