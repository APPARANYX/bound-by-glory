// Local reference view. The caller owns the viewport, player state and frame order.
(function (root) {
  'use strict';
  root.BraidCameraView = function (search, BraidPresentation) {
    const FPS_ANCHOR = 0.8,
      /* view75 (Ivan 2026-12-19, #905): the view looks 75 m ahead unzoomed (state.ahead 2), 90 m one step out.
       ?view75=0: 90 m by default, as before. */
      VIEW75 = !/[?&]view75=(0|false|off)(&|$)/i.test(search),
      FPS_AHEAD = VIEW75 ? [40, 60, 75, 90, 130, 180] : [40, 60, 90, 130, 180], // metres of view ahead of him
      FPS_ADS = 1.6,
      /* adsOut (Ivan 2026-12-18, #905 7850796628): steadying (the long look) draws the view OUT by his weapon's
       reach, so he sees a little further, instead of closing in 1.6x; the turn stays slowed (mobile.js).
       ?adsOut=0: as before. */
      ADS_OUT = !/[?&]adsOut=(0|false|off)(&|$)/i.test(search),
      ADS_SCALE = { rifle: 0.72, lmg: 0.74, carbine: 0.8, smg: 0.88, pistol: 0.94 },
      /* lbAhead (Ivan 2026-12-19, #905): LB's steady (steadySwap, view.close) shows LB_AHEAD m ahead of him,
       whatever the view's reach (from the 90 m default that is about 2.57x). ?lbAhead=0: LB closes in
       FPS_ADS (1.6x), as #1067. */
      LB_AHEAD = /[?&]lbAhead=(0|false|off)(&|$)/i.test(search) ? 0 : 35,
      /* LT's steady (adsOut) keeps the same absolute reach per weapon whatever the unzoomed view (Ivan
       2026-12-19): LT_BASE_M / ADS_SCALE, what it drew out to from the old 90 m default (rifle 125 m,
       LMG 122, carbine 113, SMG 102, pistol 96). */
      LT_BASE_M = 90;
    function project(b, state, VW, VH, MAX_PPM) {
      if (!b || b !== state.a || b.rt.player < 0 || state.view !== 'A') return null;
      var m = b.bodies[b.rt.ext[b.rt.player]];
      if (!m || !m.alive || m.downed) return null;
      var alpha = state.running && !b.ended ? state.accumulator / b.dt : 1,
        ps = BraidPresentation.pose(m, alpha),
        // His drawn facing (the sprite's rule): that is what points up the screen.
        face = !m.moving && ps.aimHeading != null ? ps.aimHeading : ps.heading || 0,
        pv = state.playerView,
        long = !!(pv && pv.long),
        close = long && !!pv.close, // steadySwap (mobile.js): LB's steady; LT's is long without close
        /* A steady view in metres ahead, whatever the view's reach: LB LB_AHEAD (lbAhead), LT his weapon's
         fixed reach (adsOut). Either flag off: that button closes in FPS_ADS (1.6x) from the reach. */
        steadyAhead = close
          ? LB_AHEAD
          : long && ADS_OUT
            ? Math.round(
                LT_BASE_M /
                  (ADS_SCALE[(m.sidearm && 'pistol') || (m.weapon && m.weapon.kind) || 'rifle'] || 0.8)
              )
            : 0,
        ahead = steadyAhead || FPS_AHEAD[Math.max(0, Math.min(FPS_AHEAD.length - 1, state.ahead))],
        ppm = ((VH * FPS_ANCHOR) / ahead) * (!steadyAhead && long ? FPS_ADS : 1);
      return {
        b: b,
        m: m,
        x: ps.x,
        z: ps.z,
        face: face,
        rot: -face,
        travel: ps.travel || 0, // the drawn distance he has walked (camera-bob.js steps by it)
        ax: VW / 2,
        ay: VH * FPS_ANCHOR,
        ahead: ahead,
        ppm: Math.max(0.3, Math.min(MAX_PPM * FPS_ADS, ppm)),
        drawn: []
      };
    }

    function bind(lensMode, lens, resetBob) {
      if (lensMode) {
        var requestedLens = new URLSearchParams(search).get('bodycam');
        // Off unless asked for (Ivan 2026-12-18): ?bodycam=player (or 1) or ?bodycam=all, or the Metrics select.
        lensMode.value =
          requestedLens === 'all'
            ? 'all'
            : requestedLens === 'player' || requestedLens === '1'
              ? 'player'
              : 'off';
        lensMode.onchange = function () {
          if (lens) lens.reset();
          resetBob();
        };
      }
    }
    function paint(lensMode, lens, ctx, b, fps, sceneryTime, playerView) {
      if (lens && lensMode && (lensMode.value === 'all' || (fps && lensMode.value === 'player')))
        lens.paint(ctx, b, fps, sceneryTime, !!(fps && playerView && playerView.long));
    }
    return { ahead: FPS_AHEAD, project, bind, paint };
  };
})(globalThis);
