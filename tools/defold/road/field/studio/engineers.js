// Open the Road. Site data and simulation are shared by standalone and Defold.
// The battle clock owns turning, contact, work, fuses and completion.
(function (root) {
  'use strict';
  const reach = 1.54;
  // flag, operation, material, caption, seconds, world X/Z, span, depth, direction.
  // Each temporary obstruction covers just part of an authored crossing. Keep
  // the flags, initial deployments, other open routes and map JSON intact.
  const plans = {
    1: [['C', 'wire', 'wire', 'Cut the wire', 2.4, 225.125, 229.14, 6, 0.66, 0.079]],
    2: [
      ['B', 'demo', 'wall', 'Breach the wall', 2, 233.25, 251.68, 9.6, 0.85, 0.559],
      ['C', 'work', 'rubble', 'Clear the road', 2.6, 340.25, 170.74, 5.7, 0.76, 1.055]
    ],
    3: [], // Hold the rear guard until relief. No artificial work order.
    4: [
      ['B', 'work', 'rubble', 'Repair the lower road', 3, 230.44, 197, 5.65, 0.76, 0.245],
      ['C', 'work', 'rubble', 'Repair the upper road', 3, 373.64, 272.15, 5.25, 0.76, 0.381]
    ],
    5: [['B', 'demo', 'bank', 'Open the earth bank', 2, 224.55, 250.45, 8.65, 0.88, 0.927]],
    6: [
      ['B', 'demo', 'bank', 'Breach bank II', 2, 199.85, 306.01, 7.5, 0.88, 1.11],
      ['D', 'demo', 'bank', 'Breach bank IV', 2, 384.95, 224.76, 7.5, 0.88, -0.249],
      ['F', 'work', 'marker', 'Mark the final crossing', 2.4, 165.2, 155.39, 0.55, 0.55, 0.17]
    ]
  };
  function sites(chapter, crossing = false) {
    const orders =
      chapter === 1 && crossing
        ? [
            ['A', 'work', 'marker', 'Collect 2 satchels · lanes 1–2', 1.2, 128, 279, 0.55, 0.55, 0],
            ['B', 'work', 'marker', 'Collect 2 satchels · lanes 3–4', 1.2, 369, 273, 0.55, 0.55, 0],
            ...[106, 198, 306, 395].map((x, i) => [
              String(i + 1),
              'demo',
              'teeth',
              'Clear dragon’s teeth',
              2,
              x,
              206,
              20,
              1.3,
              0
            ])
          ]
        : plans[chapter] || [];
    return orders.map(([flag, kind, skin, label, seconds, x, z, length, w, a]) => ({
      id: String(chapter) + flag,
      flag,
      kind,
      skin,
      label,
      seconds,
      x,
      z,
      length,
      w,
      a,
      reach: skin === 'marker' ? (crossing ? 2 : 0.95) : w / 2 + (kind === 'demo' ? 1.1 : 0.95),
      progress: 0,
      done: false,
      completedAt: null,
      armedUntil: null,
      blastAt: null,
      charge: null
    }));
  }
  const angle = (p, s) => Math.atan2(s.x - p.x, s.z - p.z);
  const distance = (p, s) => Math.hypot(s.x - p.x, s.z - p.z);
  const faced = (p, s) => Math.cos(p.heading - angle(p, s)) > 0.99999;
  function create(chapter, terrain, rt, medic, effects, crossing) {
    const list = crossing || sites(chapter),
      blockers = new Map();
    let requested = null,
      candidate = null,
      worker = null,
      active = null,
      left = list.length;
    for (const s of list) {
      if (s.skin === 'marker') continue;
      // Terrain's existing dynamic solid path handles collision, visibility
      // and pathfinding. The ground tile underneath remains the open road.
      const solid = {
        type: s.skin === 'bank' ? 'hedgerow' : 'cwall',
        x: s.x,
        z: s.z,
        a: s.a,
        hw: s.length / 2,
        hd: s.w / 2,
        h: { wire: 0.14, teeth: 1.28, rubble: 0.48, bank: 1.85, wall: 2.45 }[s.skin],
        reach: Math.hypot(s.length / 2, s.w / 2),
        off: false
      };
      terrain.solids.push(solid);
      blockers.set(s, solid);
      terrain.resettle(s.x, s.z, solid.reach + 2);
    }
    // A fresh hit interrupts the task. A dressed or still bleeding wound
    // does not cancel every subsequent attempt via passive HP loss.
    function eligible(p) {
      return !!(
        p &&
        p.idx === rt.player &&
        p.side === 0 &&
        p.role !== medic &&
        p.alive &&
        !p.downed &&
        p.hp > 0 &&
        !p.gun &&
        !p.wantsGun &&
        !p.aboard &&
        !p.toss &&
        !p.lob &&
        !p.dragging &&
        !p.climb &&
        !(p.hitFlash > 0)
      );
    }
    function contact(p, s) {
      if (!eligible(p) || s.done || s.armedUntil != null || !unlocked(s)) return false;
      const d = distance(p, s);
      if (!(d >= 0.12 && d <= s.reach)) return false;
      // Aim at the center of this piece. Test the short reach without
      // counting the workpiece itself, but never reach through other cover.
      const f = blockers.get(s);
      if (f) f.off = true;
      try {
        return !terrain.segmentBlocked(p.x, p.z, s.x, s.z, 0.035);
      } finally {
        if (f) f.off = false;
      }
    }
    // Each supply cache provides one mission token for each of its two
    // lanes. These survive a change of controlled soldier or a casualty.
    function unlocked(s) {
      return !crossing || s.skin !== 'teeth' || list[Math.floor((Number(s.flag) - 1) / 2)].done;
    }
    function status(p) {
      let site = null,
        d = Infinity;
      for (const s of list)
        if (!s.done && unlocked(s)) {
          const n = p ? distance(p, s) : Infinity;
          if (!site || n < d) {
            site = s;
            d = n;
          }
        }
      return {
        sites: list,
        site,
        ready: !!site && contact(p, site),
        working: !!p && worker === p && !!active,
        progress: site ? site.progress : 1,
        distance: site && p ? d : null,
        heading: site && p ? angle(p, site) : null,
        done: list.length - left,
        total: list.length,
        reach: site ? site.reach : reach
      };
    }
    function cancel() {
      if (worker) worker.engineering = null;
      if (active) active.progress = 0;
      active = worker = null;
    }
    function complete(s, time, sound) {
      const f = blockers.get(s);
      if (f) {
        f.off = true;
        terrain.resettle(s.x, s.z, f.reach + 2);
      }
      s.done = true;
      s.completedAt = time;
      s.armedUntil = null;
      s.progress = 1;
      left--;
      if (s.kind === 'demo') {
        s.blastAt = time;
        // One positional cue on completion, independent of the number of rendered frames.
        if (sound) sound({ kind: 'explosion', demolition: true, x: s.x, z: s.z });
        // Scripted engineering charges only remove this obstruction. They
        // do not inject combat grenades or change casualty or weapon rules.
        effects.push({ kind: 'explosion', demolition: true, x: s.x, z: s.z, r: 5, life: 0.7, max: 0.7 });
      } else effects.push({ kind: 'dust', x: s.x, z: s.z, life: 0.6, max: 0.6 });
    }
    function input(p, held) {
      requested = held && p && p.idx === rt.player ? p : null;
    }
    function before(p, it) {
      if (p !== requested) return;
      if (
        it.move ||
        it.roll ||
        it.throw ||
        it.smoke ||
        it.fire ||
        it.satchel ||
        it.rifleGrenade ||
        it.treat >= 0 ||
        it.drag >= 0 ||
        it.steady ||
        !eligible(p)
      )
        return;
      const next = status(p);
      if (!next.ready) return;
      const s = next.site;
      // Turn using normal soldier limits. The pose and work timer start
      // only when both the sight line and the hands are on the site.
      it.aim = next.heading;
      it.stance = 'crouch';
      candidate = s;
    }
    function finish(time, sound) {
      const p = requested,
        s = candidate;
      requested = candidate = null; // holding is renewed by every input tick
      for (const site of list)
        if (site.armedUntil != null && time + 1e-6 >= site.armedUntil) complete(site, time, sound);
      if (worker && (worker !== p || active !== s)) {
        cancel();
        return;
      }
      if (!s || !contact(p, s) || p.moving || !faced(p, s)) {
        cancel();
        return;
      }
      if (!worker) {
        worker = p;
        active = s;
        p.engineering = {
          id: s.id,
          kind: s.kind,
          x: s.x,
          z: s.z,
          heading: angle(p, s),
          at: time,
          seconds: s.seconds,
          progress: 0
        };
      }
      const work = p.engineering;
      work.heading = angle(p, s);
      s.progress = work.progress = Math.min(1, (time - work.at) / s.seconds);
      if (time - work.at + 1e-6 < s.seconds) return;
      worker.engineering = null;
      active = worker = null;
      s.progress = 1;
      if (s.kind === 'demo') {
        // The original satchel-place sheet leaves the bag 62 px ahead
        // at 80 px/m. On the teeth, pin it to the center of the barrier.
        const lead = 62 / 80,
          heading = work.heading;
        s.charge = {
          x: s.skin === 'teeth' ? s.x : p.x + lead * Math.sin(heading),
          z: s.skin === 'teeth' ? s.z : p.z + lead * Math.cos(heading),
          heading,
          at: time
        };
        s.armedUntil = +(time + 10).toFixed(6);
      } else complete(s, time);
    }
    return {
      sites: list,
      status,
      input,
      before,
      finish,
      get complete() {
        return left === 0;
      }
    };
  }
  root.BraidEngineers = Object.freeze({ sites, create, reach });
})(globalThis);
