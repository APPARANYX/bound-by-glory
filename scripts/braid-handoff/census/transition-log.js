// Observer-only change log per soldier (kind 0). Wraps rt.move, rt.hold and battle.step and records:
//   act   his action changed (rt.actionName)
//   task  his order changed (role, posture, target, bound, building, door, slot)
//   goal  a new move goal (more than 1 m away, a new mode, or a new soldier-tactics call site), with the site
//   hold  the first hold after moving
// It writes nothing into the battle; census-job.sh checks that the audit is byte-identical with and without it.
//
//   TR_OUT=<out.jsonl> BRAID_ROOT=<tree> node transition-log.js <probe.js> [probe args]
'use strict';
var path = require('path'),
  fs = require('fs');
var root = path.resolve(process.env.BRAID_ROOT);
var W = require(path.join(root, 'braid', 'world.js')),
  orig = W.createBattle;
var ev = [];

// Up to three soldier-tactics frames, innermost first, while the frame is a movement helper.
function site() {
  var st = new Error().stack.split('\n'),
    out = [];
  for (var k = 2; k < st.length && out.length < 3; k++) {
    var m = st[k].match(/at (?:(\S+) )?\(?.*soldier[\/\\]tactics\.js:(\d+):\d+\)?/);
    if (m) {
      out.push((m[1] || 'anon').replace(/^Object\./, '') + ':' + m[2]);
      if (!/^(moveTo|goToSpot|keepSpot|useCoverStance|cornerCheck|haulToShelter):/.test(out[out.length - 1]))
        break;
    }
  }
  return out.join('<') || '?';
}
function r1(v) {
  return v == null ? '' : Math.round(v);
}

W.createBattle = function (o) {
  var b = orig.apply(this, arguments),
    rt = b.rt,
    step = b.step,
    last = [],
    lastTask = [],
    lastGoal = [],
    lastHold = [];
  var oM = rt.move,
    oH = rt.hold;
  rt.move = function (i, x, z, mode) {
    if (rt.i.kind[i] === 0) {
      var g = lastGoal[i];
      var s =
        rt.actionName[i] === 'clear' || !g || Math.hypot(g.x - x, g.z - z) > 1 || g.mode !== mode
          ? site()
          : g.site;
      if (!g || Math.hypot(g.x - x, g.z - z) > 1 || g.mode !== mode || g.site !== s || lastHold[i]) {
        ev.push({
          t: +rt.t.toFixed(2),
          id: rt.ext[i],
          e: 'goal',
          x: +(+x).toFixed(1),
          z: +(+z).toFixed(1),
          m: mode,
          s: s,
          a: rt.actionName[i],
          fx: +rt.f.x[i].toFixed(2),
          fz: +rt.f.z[i].toFixed(2)
        });
        lastGoal[i] = { x: x, z: z, mode: mode, site: s };
      }
      lastHold[i] = 0;
    }
    return oM.apply(this, arguments);
  };
  rt.hold = function (i) {
    if (rt.i.kind[i] === 0 && !lastHold[i]) {
      ev.push({ t: +rt.t.toFixed(2), id: rt.ext[i], e: 'hold', a: rt.actionName[i] });
      lastHold[i] = 1;
    }
    return oH.apply(this, arguments);
  };
  b.step = function () {
    var r = step.apply(b, arguments);
    for (var i = 0; i < rt.n; i++) {
      if (rt.i.kind[i] !== 0) continue;
      var a = rt.actionName[i];
      if (a !== last[i]) {
        ev.push({
          t: +rt.t.toFixed(2),
          id: rt.ext[i],
          e: 'act',
          a: a,
          fx: +rt.f.x[i].toFixed(2),
          fz: +rt.f.z[i].toFixed(2)
        });
        last[i] = a;
      }
      var tk = rt.tasks[i];
      var key = tk
        ? [
            tk.roleCode,
            tk.posture,
            r1(tk.x),
            r1(tk.z),
            r1(tk.boundX),
            r1(tk.boundZ),
            tk.bld,
            tk.door,
            tk.slot
          ].join('|')
        : 'none';
      if (key !== lastTask[i]) {
        ev.push({
          t: +rt.t.toFixed(2),
          id: rt.ext[i],
          e: 'task',
          role: tk ? tk.roleCode : -1,
          key: key,
          tx: tk ? r1(tk.x) : null,
          tz: tk ? r1(tk.z) : null,
          fx: +rt.f.x[i].toFixed(2),
          fz: +rt.f.z[i].toFixed(2)
        });
        lastTask[i] = key;
      }
    }
    return r;
  };
  return b;
};
process.on('exit', function () {
  fs.writeFileSync(process.env.TR_OUT, ev.map(JSON.stringify).join('\n'));
});
var probe = path.resolve(process.argv[2]);
process.argv.splice(1, 2, probe);
require(probe);
