// Local reference view and offline fixtures. Defold owns its own roof fades.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.BraidRoofView = factory;
})(
  typeof globalThis !== 'undefined' ? globalThis : this,
  function (ctx, xy, scale, art, roofAlpha, b, liveList, time, view) {
    'use strict';
    const occupied = new Set();
    for (const { body } of liveList) occupied.add(b.terrain.buildingAt(body.x, body.z));
    const region = view && {
      ppm: view.ppm,
      x0: view.x0,
      x1: view.x0 + view.w / view.ppm,
      z0: view.z1 - view.h / view.ppm,
      z1: view.z1
    };
    art.buildingTops(ctx, xy, scale, region, b, (B, hw, hd) => {
      var inside = occupied.has(B);
      var want = inside ? (art.furnished ? 0.14 : 0.5) : 1,
        prev = roofAlpha.get(B),
        dt = prev && time != null ? time - prev.time : 1 / 60,
        cur =
          !prev || dt < 0 || (want !== prev.want && dt === 0)
            ? want
            : want + (prev.value - want) * Math.pow(0.85, 60 * dt);
      roofAlpha.set(B, { value: cur, time: time, want: want });

      ctx.globalAlpha = B.exposed ? cur * 0.52 : cur;
      if (!art.roof(ctx, B, hw, hd)) art.plainRoof(ctx, B, hw, hd, scale);
    });
  }
);
