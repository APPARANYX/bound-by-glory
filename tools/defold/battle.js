// Called inside the generated game. No timers, DOM or Node dependencies.
function startBattle(options) {
  const b = BraidWorld.createBattle(options);
  const units = b.bodyList(),
    rt = b.rt;
  let last = -1,
    controlled = false,
    revision = -1,
    blasts = -1;
  const valid = (u) => u && u.alive && !u.downed;
  const current = () => units[last];
  function takeNext() {
    for (let n = 1; n <= units.length; n++) {
      const index = (last + n) % units.length,
        u = units[index];
      if (u.side === 0 && valid(u) && rt.possess(u.idx)) {
        last = index;
        controlled = true;
        return;
      }
    }
    controlled = false;
  }
  function command(input) {
    if (input.map) {
      rt.release();
      controlled = false;
    }
    if (input.next || (controlled && !valid(current()))) takeNext();
    if (!controlled) return;
    const m = current();
    const dx = input.dx || 0,
      dz = input.dz || 0,
      length = Math.hypot(dx, dz);
    const aim = input.aim ?? m.heading;
    const mode = input.stance === 2 ? 'crawl' : input.sprint ? 'dash' : input.steady ? 'slow' : 'walk';
    const move = length ? { x: m.x + (dx * 4) / length, z: m.z + (dz * 4) / length, mode } : null;
    let casualty = -1,
      nearest = 3;
    if (input.aid || input.drag)
      for (const u of units) {
        const d = Math.hypot(m.x - u.x, m.z - u.z);
        if (u.side === m.side && u.downed && u.alive && d < nearest) {
          nearest = d;
          casualty = u.idx;
        }
      }
    const range = Math.max(5, Math.min(39, input.range || 20));
    const throwAt = input.throw ? { x: m.x + range * Math.sin(aim), z: m.z + range * Math.cos(aim) } : null;
    rt.playerInput({
      move,
      aim,
      stance: input.stance || 0,
      steady: !!input.steady,
      fast: !!input.sprint,
      fire: input.fire ? 3 : 0,
      elev: input.elev || 0,
      throwAt,
      treat: input.aid ? casualty : -1,
      drag: input.drag ? casualty : -1
    });
  }
  // Sample the world sight query on a grid for a shaded ground overlay.
  // Actual contacts use the observation sets, never this approximation.
  let fog,
    fogAge = 0;
  function shade(p, zoom) {
    const span = (b.size / Math.max(1, zoom || 12)) * 1.2;
    if (!fog || fog.id !== p.idx || Math.abs(fog.span / span - 1) > 0.12 || ++fogAge >= 3) {
      const cells = [];
      for (let j = 0; j < 24; j++)
        for (let i = 0; i < 24; i++) {
          const x = p.x + ((i - 11.5) * span) / 24,
            z = p.z + ((j - 11.5) * span) / 24;
          cells.push(b.los(p.x, p.z, x, z, p.stance, 'stand') ? '0' : '1');
        }
      fog = { id: p.idx, x: p.x, z: p.z, span, bits: cells.join('') };
      fogAge = 0;
    }
    return fog;
  }
  function frame(input) {
    const p = controlled ? current() : null,
      seen = new Set();
    if (p) {
      const u = p;
      for (const id of u.visible) seen.add(id);
      if (u.visibleDown) for (const id of u.visibleDown) seen.add(id);
    }
    const visible = (u) => !p || !u.side || seen.has(u.idx);
    const damage = b.terrain.damage;
    const effects = [];
    for (const e of b.effects) {
      if (e.kind === 'shot' && visible(b.bodies[e.from])) effects.push([1, e.x, e.z, e.tx, e.tz]);
      if (e.kind === 'explosion') effects.push([2, e.x, e.z, e.life, e.r]);
    }
    for (const g of b.grenades) effects.push([3, g.x, g.z, g.h]);
    for (const s of b.smokes) effects.push([4, s.x, s.z, s.r, s.life]);
    const data = {
      time: b.time,
      ended: b.ended,
      winner: b.winner || '',
      player: p ? last + 1 : 0,
      living: [b.fightingList(0).length, b.fightingList(1).length],
      shots: b.stats.shots,
      thrown: b.stats.grenadesThrown,
      explosions: b.stats.explosions,
      revision: damage.revision,
      effects,
      objectives: b.objectives.map((o) => [o.id, o.x, o.z, o.owner]),
      men: units.map((u) =>
        visible(u)
          ? [
              u.x,
              u.z,
              u.heading,
              u.stance,
              u.moving ? u.gait || 'walk' : '',
              u.travel || 0,
              u.alive ? (u.downed ? 1 : 2) : 0,
              u.reload > 0,
              u.flash > 0,
              u.hp,
              u.ammo
            ]
          : false
      )
    };
    if (revision !== damage.revision || blasts !== b.stats.explosions) {
      blasts = b.stats.explosions;
      revision = damage.revision;
      data.scars = damage.scars.map((s) => [s.x, s.z, s.a, s.size, s.broken]);
      data.ruins = b.covers
        .filter((f) => f.type === 'building' && f.collapsed)
        .map((f) => [f.x, f.z, f.a || 0, f.hw, f.hd]);
    }
    if (p) {
      data.fog = shade(p, input.zoom);
      const weapon = p.weapon || p.sidearm;
      data.hud = {
        id: p.id,
        weapon: weapon ? weapon.label : 'Medic',
        ammo: p.ammo || 0,
        hp: p.hp,
        grenades: rt.f.grenades[p.idx],
        stamina: Math.round(100 * p.stamina),
        stance: p.stance
      };
    }
    return data;
  }
  return function tick(json) {
    const input = JSON.parse(json);
    if (!input.peek && !b.ended) {
      command(input);
      b.step();
      if (controlled && !valid(current())) takeNext();
    }
    return JSON.stringify(frame(input));
  };
}
