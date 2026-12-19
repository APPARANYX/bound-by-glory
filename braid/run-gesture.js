/* The played man's Run control (playerGait): hold Run to run; tap Run, then press and hold it again within
 * WINDOW ms, to sprint. Fed real press edges only (no key repeat), from the keyboard's Shift, the controller's
 * L3, or any touch Run control; cleared on release, cancel, focus loss or a change of soldier.
 * Pure state on an explicit clock, so it is tested without a browser (scripts/probes/braid-run-gesture-check.js).
 *
 *   var g = BraidRunGesture.create();  g.press(now); g.release(now); g.cancel(); g.state() -> 'idle'|'run'|'sprint'
 *   g.downgrade()  // out of breath: a held sprint becomes a run until the next tap-and-hold
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidRunGesture = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var TAP = 250, // ms: a press released this soon is a tap
    WINDOW = 300, // ms: from a tap's release to the press that makes it a sprint
    BLOWN = 0.02, // stamina at which a sprint is blown (world.js: there the dash becomes a jog)
    REARM = 0.35; // stamina he needs back before a new sprint
  function create(opts) {
    var tapMs = (opts && opts.tap) || TAP,
      windowMs = (opts && opts.window) || WINDOW;
    var held = false,
      blown = false,
      mode = 'idle',
      pressAt = null,
      tapAt = null; // release time of the last tap, while it can still start a sprint
    return {
      press: function (now) {
        if (held) return mode; // a second "press" with no release (key repeat) is not an edge
        held = true;
        pressAt = now;
        mode = tapAt != null && now - tapAt <= windowMs ? 'sprint' : 'run';
        tapAt = null;
        return mode;
      },
      release: function (now) {
        if (!held) return mode;
        held = false;
        // Only a short press that was not itself the sprint press arms the next one.
        tapAt = mode === 'run' && now - pressAt <= tapMs ? now : null;
        mode = 'idle';
        pressAt = null;
        return mode;
      },
      cancel: function () {
        held = false;
        blown = false;
        mode = 'idle';
        pressAt = tapAt = null;
      },
      downgrade: function () {
        if (mode === 'sprint') mode = 'run';
      },
      state: function () {
        return mode;
      },
      /* The gait to ask the world for: 'walk' (no Run, or steadying his aim), 'run' or 'sprint'. Blown in a
         sprint he settles to a run and stays there; only a fresh tap-and-hold, once his stamina is back to
         REARM, sprints again. */
      gait: function (stamina, aiming) {
        var st = stamina == null ? 1 : stamina;
        if (mode === 'sprint') {
          if (st <= BLOWN)
            blown = true; // out of breath now
          else if (blown && st >= REARM) blown = false; // a fresh sprint with his breath back
          if (blown) mode = 'run'; // blown, or not yet rearmed: a run until the next tap-and-hold
        }
        return aiming ? 'walk' : mode === 'idle' ? 'walk' : mode;
      },
      blown: function () {
        return blown;
      },
      held: function () {
        return held;
      }
    };
  }
  return { create: create, TAP: TAP, WINDOW: WINDOW, BLOWN: BLOWN, REARM: REARM };
});
