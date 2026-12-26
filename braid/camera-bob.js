/* Body-camera bob and sway (Ivan 2026-12-16, follow-up to #1030): the player view's image moves as if the camera
   rode on his body. Presentation only: it returns a small screen offset in CSS px that lab.js adds to the player
   view's anchor while it draws the world, fog and lens, and takes off again before the HUD and before any input
   is read. Nothing here reads input, writes the body or the battle, or draws.

   Steps come from the distance he actually covered (the drawn body.travel, the same measure the sprites step
   by), so the image dips once a footfall and sways once a stride, and stops when he stops. Its strength follows
   his gait (body.gait for the played man, else his stance) and eases in and out, so a stop settles to neutral.
   Aiming (the long look) and reduced motion take it to nothing. */
(function (root) {
  'use strict';
  // Per gait: metres a step, and vertical bob / side sway as a fraction of the view's short side.
  var GAIT = {
    walk: { step: 0.72, v: 0.0032, s: 0.0042 },
    run: { step: 0.95, v: 0.0052, s: 0.0062 },
    sprint: { step: 1.2, v: 0.0085, s: 0.0095 },
    blown: { step: 1.05, v: 0.0078, s: 0.0105 },
    crouch: { step: 0.6, v: 0.0024, s: 0.0036 },
    crawl: { step: 0.5, v: 0.0012, s: 0.0034 }
  };
  var EASE_IN = 5, // 1/s: how fast the motion builds up as he sets off or changes gait
    EASE_OUT = 4, // 1/s: how fast it settles once he stops
    EASE_AIM = 22, // 1/s: how fast it goes when he raises his rifle (about 0.15 s to under 5%)
    FLOOR = 0.02; // px: below this the offset is exactly zero
  function gaitOf(m) {
    if (m.stance === 'prone') return 'crawl';
    if (m.gait && GAIT[m.gait] && m.gait !== 'crawl') return m.stance === 'crouch' ? 'crouch' : m.gait;
    return m.stance === 'crouch' ? 'crouch' : 'run';
  }
  root.BraidCameraBob = function (opts) {
    opts = opts || {};
    var still = !!opts.still;
    var st = null; // { b, who, time, travel, phase, w, v, s, step }
    function reset() {
      st = null;
    }
    /* view: lab.js playerCamera() (m, its drawn pose travel); pose: the drawn pose of view.m; short: the view's
       short side (CSS px); time: the drawn scene time; aim: the long look. Returns { x, y } in CSS px. */
    function offset(b, view, pose, short, time, aim) {
      var zero = { x: 0, y: 0 };
      if (still || !view || !pose) {
        st = null;
        return zero;
      }
      var who = view.m,
        travel = pose.travel || 0;
      if (!st || st.b !== b || st.who !== who || time < st.time || time - st.time > 1) {
        // New battle, another man, a reset or a jump back in time: start from neutral.
        st = { b: b, who: who, time: time, travel: travel, phase: 0, w: 0, v: 0, s: 0, step: 0.95 };
        return zero;
      }
      var dt = time - st.time,
        moved = Math.max(0, travel - st.travel);
      st.time = time;
      st.travel = travel;
      var g = GAIT[gaitOf(who)],
        going = who.moving && moved > 0;
      if (going) {
        // The step length eases with the gait, so a change of gait never jumps the phase.
        st.step += (g.step - st.step) * (1 - Math.exp(-dt * EASE_IN));
        st.phase = (st.phase + (moved / st.step) * Math.PI) % (Math.PI * 4);
      }
      var rate = aim ? EASE_AIM : going ? EASE_IN : EASE_OUT,
        want = aim || !going ? 0 : 1,
        k = 1 - Math.exp(-dt * rate);
      st.w += (want - st.w) * k;
      st.v += ((going ? g.v : st.v) - st.v) * k;
      st.s += ((going ? g.s : st.s) - st.s) * k;
      // One dip a footfall (twice a stride), one sway a stride; the dip is lowest as the foot lands.
      var x = st.w * st.s * short * Math.sin(st.phase),
        y = st.w * st.v * short * (0.5 - 0.5 * Math.cos(2 * st.phase));
      if (Math.abs(x) < FLOOR) x = 0;
      if (Math.abs(y) < FLOOR) y = 0;
      return { x: x, y: y };
    }
    return { offset: offset, reset: reset };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
