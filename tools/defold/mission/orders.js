// Authoring contract shared by the iframe and the isolated Defold field factory.
(function (root) {
  'use strict';
  const base = root.MissionEngine,
    sides = ['us', 'ge'];
  const kinds = {
    us: ['M5A1 Stuart', 'M4A3 Sherman', 'M4A3E2 Jumbo'],
    ge: ['Panzer II Luchs', 'Panzer IV H', 'Tiger I']
  };
  const modes = {
    move: 'Move to position',
    hold: 'Hold position',
    follow: 'Follow route',
    once: 'Patrol once, then hold',
    loop: 'Continuous patrol',
    home: 'Return to start',
    wait: 'Wait for trigger'
  };
  const events = {
    start: 'Mission starts',
    time: 'Elapsed seconds',
    reach: 'Waypoint reached',
    enter: 'Unit enters sector',
    leave: 'Unit leaves sector',
    capture: 'Objective captured',
    loss: 'Objective lost',
    removed: 'Obstacle removed',
    engineer: 'Work completed',
    group: 'Group at destination',
    previous: 'Order completed'
  };
  const tracks = {
    '01': '01 · Over the Shingle',
    '02': '02 · Iron Tide',
    '09': '09 · When the Bells Return'
  };
  const actions = {
    once: 'Play once',
    loop: 'Loop',
    finish: 'Finish current pass',
    extra: 'Finish, then play once more',
    stop: 'Stop immediately'
  };
  const limits = {
    inside: 'Stay inside',
    exclude: 'Restricted area',
    lock: 'Lock after entering',
    watch: 'Observation only'
  };
  const error = s => {
    throw Error(s);
  };
  function num(x, max, min = 0) {
    return Number.isFinite(x) && x >= min && x <= max
      ? x
      : error('Value must be between ' + min + ' and ' + max + '.');
  }
  function list(a, n, fn) {
    if (!Array.isArray(a) || a.length > n) error('Expected a list of at most ' + n + ' items.');
    return a.map(fn);
  }
  const pick = (x, set) => (set.includes(x) ? x : error('Unknown scenario option.'));
  const id = x =>
    typeof x === 'string' && /^[A-Za-z0-9_-]{1,48}$/.test(x) ? x : error('Invalid scenario identifier.');
  const name = o => ({ id: id(o.id), name: typeof o.name === 'string' ? o.name.slice(0, 60) : o.id });
  const flag = (x, d = false) => (x === undefined ? d : pick(x, [true, false]));
  function upgrade(m) {
    if (m.version === 2) return m;
    return sanitize({ ...m, version: 2, plan: {} });
  }
  function sanitize(raw) {
    if (raw?.version !== 2) return base.sanitize(raw);
    const m = base.sanitize({ ...raw, version: 1 }),
      p = raw.plan;
    if (!p || typeof p !== 'object' || Array.isArray(p)) error('Missing scenario plan.');
    m.version = 2;
    const pt = o => ({ x: num(o.x, m.size), z: num(o.z, m.size) });
    const rule = r => ({
      respawn: flag(r?.respawn),
      pool: num(r?.pool ?? 16, 128),
      delay: num(r?.delay ?? 30, 600),
      income: flag(r?.income, true)
    });
    const conditions = o =>
      list(o.when ?? [], 12, c => ({
        event: pick(c.event, Object.keys(events)),
        ref: c.ref ? id(c.ref) : '',
        unit: c.unit ? id(c.unit) : '',
        seconds: num(c.seconds ?? 0, 1800)
      }));
    const q = p.policy;
    m.plan = {
      policy: {
        air: flag(q?.air),
        replacements: flag(q?.replacements),
        roster: pick(q?.roster ?? 'fixed', ['fixed', 'dynamic']),
        us: rule(q?.us),
        ge: rule(q?.ge)
      },
      general: list(p.general ?? [], 32, id),
      vehicles: list(p.vehicles ?? [], 16, v => ({
        ...name(v),
        ...pt(v),
        side: pick(v.side, sides),
        kind: pick(v.kind, kinds[v.side]),
        angle: num(v.angle ?? 180, 360, -360)
      })),
      groups: list(p.groups ?? [], 24, g => ({
        ...name(g),
        members: list(g.members, 32, id),
        color: /^#[0-9a-f]{6}$/i.test(g.color) ? g.color : '#e4b456'
      })),
      zones: list(p.zones ?? [], 32, z => ({
        ...name(z),
        mode: pick(z.mode, Object.keys(limits)),
        targets: list(z.targets, 56, id),
        points: list(z.points, 64, pt)
      })),
      jobs: list(p.jobs ?? [], 24, j => ({
        ...name(j),
        ...pt(j),
        length: num(j.length ?? 8, 32, 1),
        angle: num(j.angle ?? 0, 360, -360),
        seconds: num(j.seconds ?? 3, 60, 0.5),
        marker: flag(j.marker)
      })),
      music: list(p.music ?? [], 32, o => ({
        ...name(o),
        side: pick(o.side ?? 'both', ['both', ...sides]),
        action: pick(o.action, Object.keys(actions)),
        track: pick(o.track ?? '01', Object.keys(tracks)),
        logic: pick(o.logic ?? 'all', ['all', 'any']),
        delay: num(o.delay ?? 0, 1800),
        when: conditions(o)
      })),
      orders: list(p.orders ?? [], 96, o => ({
        ...name(o),
        target: id(o.target),
        mode: pick(o.mode, Object.keys(modes)),
        logic: pick(o.logic ?? 'all', ['all', 'any']),
        delay: num(o.delay ?? 0, 1800),
        resume: flag(o.resume, true),
        points: list(o.points ?? [], 48, a => ({ ...pt(a), id: id(a.id), near: num(a.near ?? 3, 20, 1) })),
        when: conditions(o)
      }))
    };
    // Incomplete drafts may still refer to a deleted object. Reserve its ID
    // until those references are repaired, even across save and re-import.
    const taken = new Set(raw.objects.map(o => o.uid));
    const plan = m.plan;
    for (const k of plan.general) taken.add(k);
    for (const a of [
      ...plan.vehicles,
      ...plan.groups,
      ...plan.zones,
      ...plan.jobs,
      ...plan.orders,
      ...plan.music
    ]) {
      taken.add(a.id);
      if (a.target) taken.add(a.target);
      for (const k of a.members || a.targets || []) taken.add(k);
      for (const point of a.points || []) if (point.id) taken.add(point.id);
      for (const c of a.when || []) {
        taken.add(c.unit);
        taken.add(c.ref);
      }
    }
    let next = 1;
    m.objects.forEach((o, i) => {
      while (taken.has('u' + next)) next++;
      o.uid = id(raw.objects[i].uid ?? 'u' + next++);
    });
    return m;
  }
  function units(m) {
    const n = { us: 0, ge: 0 };
    return m.objects
      .filter(o => sides.includes(o.type))
      .map(o => ({
        id: o.uid,
        side: o.type,
        x: o.x,
        z: o.z,
        squad: o.type + '-s' + n[o.type]++,
        name: o.type.toUpperCase() + ' squad ' + n[o.type]
      }))
      .concat(m.plan.vehicles);
  }
  function inside(z, x, y) {
    let ok = false;
    const p = z.points;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const a = p[i],
        b = p[j];
      if (a.z > y !== b.z > y && x < ((b.x - a.x) * (y - a.z)) / (b.z - a.z) + a.x) ok = !ok;
    }
    return ok;
  }
  function cuts(a, b, c, d) {
    const cross = (x, y, u, v) => x * v - y * u;
    const x = b.x - a.x,
      y = b.z - a.z,
      u = d.x - c.x,
      v = d.z - c.z,
      den = cross(x, y, u, v);
    if (!den) return false;
    const t = cross(c.x - a.x, c.z - a.z, u, v) / den,
      s = cross(c.x - a.x, c.z - a.z, x, y) / den;
    return t > 0 && t < 1 && s >= 0 && s <= 1;
  }
  function fence(zones) {
    const locks = new Set();
    function enter(x, z) {
      for (const f of zones) if (f.mode === 'lock' && inside(f, x, z)) locks.add(f.id);
    }
    function allowed(x, z, ax, az) {
      for (const f of zones) {
        if (f.mode === 'watch') continue;
        const open = f.mode === 'lock' && !locks.has(f.id);
        if (open && (ax == null || !inside(f, ax, az))) continue;
        if (inside(f, x, z) === (f.mode === 'exclude')) return false;
        if (
          ax != null &&
          f.points.some((p, i, a) => cuts({ x: ax, z: az }, { x, z }, p, a[(i + 1) % a.length]))
        )
          return false;
      }
      return true;
    }
    return { enter, allowed, locks };
  }
  // Both the editor and the running field use the same effective queue.
  function ordersFor(p, key) {
    if (p.general.includes(key)) return [];
    const personal = p.orders.filter(o => o.target === key);
    if (personal.length) return personal;
    const groups = new Set(p.groups.filter(g => g.members.includes(key)).map(g => g.id));
    return p.orders.filter(o => groups.has(o.target));
  }
  function build(m) {
    const p = m.plan,
      all = units(m),
      groups = new Map(p.groups.map(g => [g.id, g.members]));
    const members = k => groups.get(k) || [k];
    const states = new Map();
    for (const u of all) {
      const orders = ordersFor(p, u.id);
      const zones = p.zones.filter(z => z.targets.some(t => members(t).includes(u.id)));
      const bounds = fence(zones);
      bounds.enter(u.x, u.z);
      states.set(u.id, {
        u,
        orders,
        zones,
        bounds,
        index: 0,
        point: 0,
        entered: new Map(),
        hold: u,
        goal: null,
        ready: null,
        done: new Set()
      });
    }
    const bySquad = new Map([...states.values()].filter(s => s.u.squad).map(s => [s.u.squad, s]));
    const jobs = p.jobs.map((j, i) => ({
      ...j,
      flag: String(i + 1),
      kind: 'work',
      skin: j.marker ? 'marker' : 'rubble',
      label: j.name,
      w: 0.8,
      a: (j.angle * Math.PI) / 180,
      reach: 1.45,
      progress: 0,
      done: false,
      completedAt: null,
      armedUntil: null,
      blastAt: null,
      charge: null
    }));
    const flags = m.objects.filter(o => o.type === 'objective');
    const fact = (side, event, ref, unit = '') => [side, event, ref, unit].join('/');
    const facts = new Set(),
      known = new Map();
    // Each side hears only cues from its own reports and friendly events.
    const music = { us: null, ge: null };
    const pending = sides.flatMap(side =>
      p.music.filter(c => c.side === 'both' || c.side === side).map(c => ({ side, cue: c, ready: null }))
    );
    function matches(c, side, now, unit) {
      if (c.event === 'start') return true;
      if (c.event === 'time') return now >= c.seconds;
      if (c.event === 'group')
        return members(c.ref).every(k => {
          const t = states.get(k);
          // The cursor advances only while present. Finishing is a permanent event.
          return t.orders.length && t.index === t.orders.length;
        });
      if (c.event === 'previous')
        return [...states.values()]
          .filter(t => t.orders.some(v => v.id === c.ref))
          .every(t => t.done.has(c.ref));
      if (c.event === 'reach') return facts.has(fact(side, 'reach', c.ref, c.unit || unit));
      return facts.has(fact(side, c.event, c.ref, c.unit));
    }
    function triggered(o, side, now, unit) {
      return !o.when.length || o.when[o.logic === 'all' ? 'every' : 'some'](c => matches(c, side, now, unit));
    }
    function tick(now, position, belief) {
      for (const side of sides)
        flags.forEach((o, i) => {
          const owner = belief(side, i),
            k = side + ':' + i;
          if (owner == null) return;
          const prev = known.get(k) ?? o.initial;
          if (prev !== owner) {
            if (owner === side) facts.add(fact(side, 'capture', o.uid));
            if (prev === side) facts.add(fact(side, 'loss', o.uid));
          }
          known.set(k, owner);
        });
      for (const j of jobs)
        if (j.done) {
          facts.add(fact('us', 'engineer', j.id));
          if (!j.marker) facts.add(fact('us', 'removed', j.id));
        }
      for (const s of states.values()) {
        const { u } = s,
          r = position(u);
        s.at = r;
        if (!r) continue;
        s.bounds.enter(r.x, r.z);
        for (const zone of p.zones) {
          const yes = inside(zone, r.x, r.z),
            was = s.entered.get(zone.id);
          if (yes !== was && (yes || was !== undefined))
            facts.add(fact(u.side, yes ? 'enter' : 'leave', zone.id, u.id));
          s.entered.set(zone.id, yes);
        }
      }
      for (const s of states.values()) {
        const { u, at: r } = s,
          o = s.orders[s.index];
        if (!r || !o || s.interrupted) continue;
        if (s.ready === null) {
          if (!triggered(o, u.side, now, u.id)) continue;
          s.ready = now + o.delay;
        }
        if (now < s.ready) continue;
        const goal = o.mode === 'home' ? { id: o.id, x: u.x, z: u.z, near: 3 } : o.points[s.point];
        s.goal = goal || null;
        if (goal) {
          if (Math.hypot(r.x - goal.x, r.z - goal.z) > goal.near + (u.squad ? 1 : 2.2)) continue;
          facts.add(fact(u.side, 'reach', goal.id, u.id));
          s.hold = goal;
          if (++s.point < o.points.length) {
            s.goal = o.points[s.point];
            continue;
          }
          if (o.mode === 'loop') {
            s.point = 0;
            s.goal = o.points[0];
            continue;
          }
        }
        s.goal = null;
        s.ready = null;
        s.point = 0;
        s.done.add(o.id);
        s.index++;
      }
      // Commit in list order after recording this tick's arrivals. Each cue fires once.
      for (let i = 0; i < pending.length; i++) {
        const item = pending[i],
          { side, cue } = item;
        if (item.ready === null) {
          if (!triggered(cue, side, now)) continue;
          item.ready = now + cue.delay;
        }
        if (now + 1e-9 < item.ready) continue;
        music[side] = { id: cue.id, action: cue.action, track: cue.track };
        pending.splice(i--, 1);
      }
    }
    function interrupt(s) {
      if (s && s.orders[s.index]?.resume === false) {
        s.point = 0;
        s.goal = null;
        s.ready = null;
      }
    }
    return {
      states,
      music,
      bySquad,
      members,
      jobs,
      tick,
      interrupt,
      policy: p.policy,
      slots: sides.map(side => p.vehicles.filter(v => v.side === side).map(v => states.get(v.id)))
    };
  }
  function armor(m, script) {
    return {
      script,
      jobs: script.jobs,
      ...Object.fromEntries(
        sides.map(side => [side, m.plan.vehicles.filter(v => v.side === side).map(v => v.kind)])
      )
    };
  }
  function validatePlan(m, map) {
    const p = m.plan,
      script = build(m),
      { states, members } = script;
    const ids = new Set(),
      refs = new Map(),
      links = new Map(),
      reachable = new Map([...states.values()].map(s => [s, 0]));
    const register = (k, t) => {
      if (ids.has(k)) error('Duplicate ID ' + k);
      ids.add(k);
      refs.set(k, t);
    };
    for (const o of m.objects) register(o.uid, o.type);
    for (const [list, t] of [
      [p.vehicles, 'vehicle'],
      [p.groups, 'group'],
      [p.zones, 'zone'],
      [p.jobs, 'job'],
      [p.orders, 'order'],
      [p.music, 'music']
    ])
      for (const a of list) register(a.id, t);
    for (const o of p.orders) for (const a of o.points) register(a.id, 'point');
    const unit = k => states.get(k)?.u || error('Unknown unit ' + k);
    const sideOf = k => {
      const team = new Set(members(k).map(x => unit(x).side));
      if (team.size !== 1) error('Choose members from one faction for ' + k);
      return [...team][0];
    };
    for (const g of p.groups) {
      if (new Set(g.members).size !== g.members.length) error('Duplicate group member.');
      sideOf(g.id);
    }
    p.general.forEach(unit);
    for (const z of p.zones) {
      z.targets.forEach(sideOf);
      if (!z.targets.length && z.mode !== 'watch') error(z.name + ' needs a unit or group.');
      const a = z.points,
        n = a.length;
      let area = 0;
      for (let i = 0; i < n; i++) {
        const b = a[i],
          c = a[(i + 1) % n];
        area += b.x * c.z - c.x * b.z;
        for (let j = i + 1; j < n; j++)
          if (cuts(b, c, a[j], a[(j + 1) % n])) error(z.name + ' crosses itself.');
      }
      if (n < 3 || Math.abs(area) < 2) error(z.name + ' needs a polygon with area.');
    }
    const users = o => [...states.values()].filter(s => s.orders.includes(o));
    for (const o of p.orders) {
      const side = sideOf(o.target),
        n = o.points.length;
      if (
        o.mode === 'move'
          ? n !== 1
          : o.mode === 'loop'
            ? n < 2
            : ['hold', 'wait', 'home'].includes(o.mode)
              ? n !== 0
              : n < 1
      )
        error('Check waypoint count for ' + o.name);
      if (o.mode === 'wait' && !o.when.length && !o.delay) error('Set a trigger for ' + o.name);
      links.set(o, dependencies(o, side));
    }
    for (const cue of p.music) {
      if (cue.side === 'both' && cue.when.some(c => !['start', 'time', 'capture', 'loss'].includes(c.event)))
        error('Select one friendly side for ' + cue.name + '. Work events require US.');
      dependencies(cue, cue.side);
    }
    function dependencies(o, side) {
      const deps = [];
      for (const c of o.when) {
        const type = {
          enter: 'zone',
          leave: 'zone',
          reach: 'point',
          loss: 'objective',
          capture: 'objective',
          removed: 'job',
          engineer: 'job',
          group: 'group',
          previous: 'order'
        }[c.event];
        if (type && refs.get(c.ref) !== type) error(o.name + ' needs a valid ' + type + ' reference.');
        if (['enter', 'leave', 'reach'].includes(c.event) && unit(c.unit).side !== side)
          error('Use only friendly unit events.');
        if (c.event === 'previous' || c.event === 'reach') {
          const op = p.orders.find(v =>
            c.event === 'previous' ? v.id === c.ref : v.points.some(a => a.id === c.ref)
          );
          const running = users(op);
          if (
            !running.length ||
            sideOf(op.target) !== side ||
            (c.event === 'reach' && !running.includes(states.get(c.unit)))
          )
            error('Inactive or foreign order in ' + o.name);
          if (c.event === 'previous' && op.mode === 'loop') error('Continuous patrol never completes.');
          const assigned = c.event === 'reach' ? [states.get(c.unit)] : running;
          deps.push(() => assigned.every(s => reachable.get(s) > s.orders.indexOf(op)));
          continue;
        }
        if (c.event === 'group') {
          if (sideOf(c.ref) !== side) error('Use only friendly group events.');
          for (const k of members(c.ref)) {
            const last = states.get(k).orders.at(-1);
            if (!last || last.mode === 'loop') error('Group needs a final destination.');
          }
          const group = members(c.ref).map(k => states.get(k));
          deps.push(() => group.every(s => reachable.get(s) === s.orders.length));
          continue;
        }
        if (
          type === 'job' &&
          (side !== 'us' || (c.event === 'removed' && p.jobs.find(j => j.id === c.ref).marker))
        )
          error('Choose an allied work site or removable obstacle.');
        // Time, reports and other external events do not require an order to run.
        deps.push(() => true);
      }
      return deps;
    }
    for (const s of states.values())
      if (s.orders.slice(0, -1).some(o => o.mode === 'loop')) error('Put continuous patrol last.');
    // Propagate reachable queue prefixes. Each executor must finish its own
    // previous leg, even when just one of several triggers can release it.
    let changed;
    do {
      changed = false;
      for (const [s, start] of reachable) {
        let i = start;
        while (i < s.orders.length) {
          const o = s.orders[i],
            deps = links.get(o);
          if (deps.length && !deps[o.logic === 'all' ? 'every' : 'some'](ready => ready())) break;
          reachable.set(s, ++i);
          changed = true;
        }
      }
    } while (changed);
    for (const [s, i] of reachable) if (i < s.orders.length) error('Circular trigger at ' + s.orders[i].id);
    const terrain = root.BraidTerrain.create(map);
    const vehicles = p.vehicles.length
      ? root.BraidArmor.create({
          option: armor(m, script),
          terrain,
          size: m.size,
          seed: m.seed,
          start: () => ({}),
          sideName: s => sides[s]
        })
      : null;
    for (const j of script.jobs) if (!terrain.free(j.x, j.z, 0.5)) error('Blocked work site ' + j.name);
    let budget = 1024;
    for (const s of states.values()) {
      const { u, bounds } = s,
        k = vehicles?.tanks.find(t => t.scenario === s);
      const ok = bounds.allowed;
      if (
        !u.squad &&
        map.spawn.positions.some(roster =>
          roster.some(sq => sq.members.some(b => Math.hypot(b.x - u.x, b.z - u.z) < 4))
        )
      )
        error('Move ' + u.name + ' clear of the squad.');
      for (const z of s.zones)
        if (
          z.mode === 'lock' &&
          !z.points.some(b => ok(b.x, b.z)) &&
          !ok(
            z.points.reduce((v, b) => v + b.x, 0) / z.points.length,
            z.points.reduce((v, b) => v + b.z, 0) / z.points.length
          )
        )
          error('Conflicting sector ' + z.name + ' for ' + u.name);
      if (!ok(u.x, u.z)) error('Boundary conflicts with start of ' + u.name);
      if (u.squad) {
        const spawn = map.spawn.positions[sides.indexOf(u.side)][+u.squad.split('-s')[1]];
        for (const b of spawn.members) if (!ok(b.x, b.z)) error('Boundary cuts through ' + u.name);
      }
      let a = u;
      for (const o of s.orders) {
        const points =
          o.mode === 'home' ? [{ ...u, near: 3 }] : o.mode === 'loop' ? [...o.points, o.points[0]] : o.points;
        for (const b of points) {
          if (--budget < 0) error('Use at most 1024 assigned stops.');
          const fail = () => error('Unreachable waypoint ' + b.id + ' in ' + o.name + ' for ' + u.name);
          if (!ok(b.x, b.z) || !terrain.free(b.x, b.z, 0.5)) fail();
          if (k) {
            if (!vehicles.checkRoute(k, a, b)) fail();
          } else if (!terrain.path(a.x, a.z, b.x, b.z, 40000, null, ok)) fail();
          bounds.enter(b.x, b.z);
          a = b;
        }
      }
    }
  }
  function battleOptions(raw) {
    if (raw.version !== 2) return base.battleOptions(raw);
    const m = sanitize(raw),
      opt = base.battleOptions({ ...m, version: 1, campaign: false });
    validatePlan(m, opt.missionMap);
    const script = build(m),
      q = script.policy;
    opt.missionMap.script = script;
    return {
      ...opt,
      armor: m.plan.vehicles.length ? armor(m, script) : 0,
      respawn: q.us.respawn || q.ge.respawn,
      airSupport: q.air,
      airGeneral: q.air,
      airBombing: q.air,
      airStrafe: q.air,
      airDrop: false,
      aaSites: false,
      supportScene: null,
      supportPoints: q.air || (q.roster === 'dynamic' && q.replacements)
    };
  }
  function validate(raw) {
    try {
      if (raw.version !== 2) return base.validate(raw);
      battleOptions(raw);
      return [];
    } catch (e) {
      return [e.message];
    }
  }
  root.ScenarioOrders = {
    upgrade,
    units,
    ordersFor,
    build,
    inside,
    fence,
    modes,
    events,
    limits,
    kinds,
    tracks,
    actions
  };
  root.MissionEngine = Object.freeze({
    sanitize,
    validate,
    battleOptions,
    compile: m => base.compile({ ...sanitize(m), version: 1 }),
    start: m => root.BraidWorld.createBattle(battleOptions(m))
  });
})(globalThis);
