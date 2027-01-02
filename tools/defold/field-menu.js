// Runs inside the live simulation worker. The menu never consumes a spectator frame.
// Capture only the printed terrain, before any battle damage can disclose a hit.
function fieldMap(b) {
  const t = b.terrain,
    w = t.watercourse;
  const marks = [],
    banks = [];
  for (const f of t.features) {
    if (!/^(building|hedgerow|hedge|wall|cwall|trench|foxhole|tree|woods|wood|forest|crater)$/.test(f.type))
      continue;
    if (f.type === 'trench' && Number.isFinite(f.x2)) {
      marks.push(['line', f.x, f.z, f.x2, f.z2]);
    } else {
      const radius = (b.customMission && f.canopy) || f.r || 2;
      marks.push([f.type, f.x, f.z, f.hw || radius, f.hd || radius, f.a || 0]);
    }
  }
  if (w) {
    for (let i = 0; i <= 100; i++) {
      const x = (b.size * i) / 100;
      banks.push([x, w.north(x), w.sea ? 0 : w.south(x)]);
    }
    for (const f of w.bridges) marks.push(['bridge', f.x, f.z, f.hw, f.hd, 0]);
  }
  const roads = (t.roads || []).filter(r => r.pts).map(r => r.pts.map(([x, z]) => [x, z]));
  const chart = { marks, roads, banks };
  if (b.customMission && t.scenery?.missionFields)
    chart.fields = t.scenery.missionFields.map(f => [f.x, f.z, f.w, f.h, (f.angle * Math.PI) / 180, f.crop]);
  return chart;
}

function fieldMenu(b, ctl, life) {
  const rt = b.rt;
  let team = null,
    chart;
  const assembly = new Map();
  const parent = m => rt.ext[rt.i.parent[m.idx]] || m.squad;
  function state(m) {
    if (!m.alive) return 'dead';
    if (m.downed || !rt.i.alive[m.idx]) return 'down';
    return m.idx === rt.player ? 'you' : 'ai';
  }
  function snapshot(side, error) {
    const hq = rt.idOf(side ? 'ge-hq' : 'us-hq');
    const reports = rt.reports[hq] || {};
    const groups = new Map(),
      contacts = [],
      posts = [],
      vehicles = [];
    const me = rt.player >= 0 && b.bodies[rt.ext[rt.player]];
    const viewer = me && me.side === side && state(me) === 'you' ? me : null;
    for (const id of b.order) {
      const m = b.bodies[id];
      if (m.side !== side) continue;
      const key = parent(m);
      if (!groups.has(key)) groups.set(key, { id: key, men: [] });
      const group = groups.get(key);
      const gun = m.sidearm ? m.sidearm.w : m.weapon;
      group.men.push({
        id,
        role: m.role,
        weapon: gun ? gun.label : 'Medical kit',
        state: state(m),
        riding: !!m.aboard,
        mounted: !!m.gun
      });
      // Initial assembly is friendly deployment information. Once running, positions
      // come only from a player fix or the most recent delivered HQ report.
      if (b.time === 0 && !assembly.has(key)) assembly.set(key, [m.x, m.z]);
      if (m === viewer) group.at = [m.x, m.z, 0];
    }
    const valid = v => Number.isFinite(v) && v >= 0 && v <= rt.t;
    function contact(t, age, source) {
      if (age >= 0 && age < life && Number.isFinite(t.x) && Number.isFinite(t.z))
        contacts.push({ x: t.x, z: t.z, age, source });
    }
    for (const group of groups.values()) {
      const r = reports[group.id];
      const initial = assembly.get(group.id);
      if (!group.at && initial && !r) group.at = [...initial, b.time];
      if (!r || !valid(r.src) || !valid(r.t) || r.src > r.t) continue;
      if (!group.at && Number.isFinite(r.x) && Number.isFinite(r.z)) group.at = [r.x, r.z, rt.t - r.src];
      group.order = r.order || r.objective || '';
      group.status = r.status;
      const c = r.contact;
      if (c && valid(c.observedAt) && c.observedAt <= r.src) contact(c, rt.t - c.observedAt, 'report');
    }
    if (viewer && rt.flags?.g8Visibility) {
      const frame = b.observationAt(viewer);
      if (frame && frame.epoch === rt.epoch && frame.at === b.time) {
        for (const row of frame.live) contact(row, 0, 'seen');
        for (const row of frame.downed) contact(row, 0, 'seen');
        for (const mark of frame.marks) contact(mark, b.time - mark.observedAt, 'historical');
      }
    } else if (viewer) {
      for (const t of rt.beliefs(viewer.idx)) contact(t, t.age, t.source);
    }
    const objectives = b.objectives.map(({ id, x, z, r }) => {
      let owner = null;
      for (let i = viewer ? viewer.idx : hq, n = 0; i >= 0 && n < 4; i = rt.i.parent[i], n++) {
        const belief = rt.objBelief[i] && rt.objBelief[i][id];
        if (belief) {
          owner = belief.owner;
          break;
        }
      }
      return { id, x, z, r, owner };
    });
    if (b.reinforce) {
      for (const p of b.reinforce.posts)
        if (p.side === side && p.state !== 'destroyed') posts.push([p.x, p.z, p.state === 'built']);
    }
    for (const [kind, list] of [
      ['tank', b.armor?.tanks],
      ['truck', b.trucks?.trucks]
    ]) {
      for (const v of list || []) {
        if (v.side !== side || v.wreck) continue;
        if (
          !b.time ||
          (viewer &&
            (viewer.aboard === v.id ||
              Math.hypot(v.x - viewer.x, v.z - viewer.z) < (kind === 'tank' ? 45 : 90)))
        )
          vehicles.push([v.x, v.z, kind]);
      }
    }
    return {
      side,
      locked: team !== null,
      time: b.time,
      size: b.size,
      ended: b.ended,
      winner: b.ended ? b.winner : undefined,
      error,
      groups: [...groups.values()],
      objectives,
      contacts,
      posts,
      vehicles,
      hq: hq >= 0 ? [rt.f.x[hq], rt.f.z[hq]] : null,
      // A wiped side is kept in play by world.js only while a replacement is possible.
      awaitingRelief:
        team !== null &&
        !b.ended &&
        !!b.reinforce?.sides[side] &&
        ![...groups.values()].some(g => g.men.some(m => m.state === 'ai' || m.state === 'you')),
      pool: b.reinforce?.sides[side]?.pool,
      chart
    };
  }
  return request => {
    if (!chart && b.time === 0) chart = fieldMap(b);
    const side = team ?? (request.side === 1 ? 1 : 0);
    if (request.side !== side) return snapshot(side, 'That faction is unavailable.');
    if (request.id === undefined) return snapshot(side);
    const m = typeof request.id === 'string' && Object.hasOwn(b.bodies, request.id) && b.bodies[request.id];
    if (
      !b.ended &&
      m &&
      m.side === side &&
      parent(m) === request.group &&
      state(m) === 'ai' &&
      ctl.deploy(m)
    ) {
      team = side;
      return { ok: true };
    }
    return snapshot(side, 'That soldier is unavailable. Choose another role.');
  };
}
