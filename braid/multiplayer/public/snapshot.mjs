// Every frame is independent. Integers are little endian, distances in cm.
// The host sends only one soldier's view, never a shared roster to filter locally.
const HEADER = 20,
  BODY = 11,
  EFFECT = 6;
const owners = ['neutral', 'us', 'ge'];
const stances = ['stand', 'crouch', 'prone'];
const effects = ['grenade', 'smoke', 'explosion'];

// Pack each pose once per world step. Copy only the disclosed rows into a
// reusable workspace, slicing the used bytes before the next seat overwrites it.
export function makeEncoder(room) {
  const { world, soldiers, seats } = room;
  const bytes = new ArrayBuffer(HEADER + soldiers.length * BODY + 64 * EFFECT);
  const out = new Uint8Array(bytes);
  const v = new DataView(bytes);
  const teams = [[], []],
    rows = [];
  for (const b of soldiers) {
    const pose = new DataView(new ArrayBuffer(BODY));
    const row = { b, pose, bytes: new Uint8Array(pose.buffer) };
    rows[b.idx] = row;
    teams[b.side].push(row);
  }
  function prepare(alive) {
    for (const team of teams) {
      for (const { b, pose } of team) {
        pose.setUint16(0, b.idx, true);
        pose.setUint16(2, Math.round(b.x * 100), true);
        pose.setUint16(4, Math.round(b.z * 100), true);
        pose.setInt16(6, Math.round((b.heading * 32768) / Math.PI), true);
        pose.setUint8(8, b.side | (b.role << 1) | (stances.indexOf(b.stance) << 4));
        pose.setUint8(
          9,
          (b.alive ? 1 : 0) |
            (b.downed ? 2 : 0) |
            (b.moving ? 4 : 0) |
            (b.flash > 0 ? 8 : 0) |
            (world.rt.isRemote(b.idx) ? 16 : 0)
        );
        pose.setUint8(10, room.squads[b.idx]);
      }
    }
    v.setUint8(0, 0x53);
    v.setUint32(1, Math.round(world.time * 10), true);
    v.setUint16(5, seats.size, true);
    v.setUint8(7, alive[0]);
    v.setUint8(8, alive[1]);
    for (let i = 0; i < 3; i++) v.setUint8(9 + i, owners.indexOf(world.objectives[i].owner));
  }
  function encode(seat) {
    const m = seat.body;
    const active = m.alive && !m.downed;
    v.setUint8(12, m.sidearm?.ammo ?? m.ammo);
    v.setUint8(13, Math.max(0, Math.ceil(m.reload * 10)));
    v.setUint8(14, Math.round(m.stamina * 255));
    v.setUint8(15, Math.max(0, Math.ceil(m.hp)));
    v.setUint8(16, Math.ceil(m.maxHp));
    let at = HEADER;
    function contacts(indices, downed) {
      if (!indices) return;
      for (const i of indices) {
        const row = rows[i];
        if (!row || row.b.side === m.side || !row.b.alive || !!row.b.downed !== downed) continue;
        out.set(row.bytes, at);
        // No opponent squad or possession flag.
        out[at + 9] &= 15;
        out[at + 10] = 0;
        at += BODY;
      }
    }
    if (active) {
      for (const { b, bytes: pose } of teams[m.side]) {
        if (!b.alive || (b.squad !== m.squad && (b.x - m.x) ** 2 + (b.z - m.z) ** 2 > 125 ** 2)) continue;
        out.set(pose, at);
        at += BODY;
      }
      contacts(m.visible, false);
      contacts(m.visibleDown, true);
    } else {
      out.set(rows[m.idx].bytes, at);
      at += BODY;
    }
    v.setUint16(17, (at - HEADER) / BODY, true);
    let count = 0;
    function add(f, kind) {
      if (count >= 64 || (f.x - m.x) ** 2 + (f.z - m.z) ** 2 > 125 ** 2) return;
      v.setUint8(at, kind);
      v.setUint16(at + 1, Math.round(f.x * 100), true);
      v.setUint16(at + 3, Math.round(f.z * 100), true);
      v.setUint8(at + 5, Math.round((f.r || 0) * 10));
      at += EFFECT;
      count++;
    }
    if (active) {
      for (const f of world.grenades)
        if (f.landed || (f.x - m.x) ** 2 + (f.z - m.z) ** 2 < 20 ** 2) add(f, 0);
      for (const f of world.smokes) add(f, 1);
      for (const f of world.effects) if (f.kind === 'explosion') add(f, 2);
    }
    v.setUint8(19, count);
    return bytes.slice(0, at);
  }
  return { prepare, encode };
}

export function decode(bytes) {
  const v = new DataView(bytes);
  const n = v.getUint16(17, true),
    k = v.getUint8(19);
  if (v.getUint8(0) !== 0x53 || HEADER + n * BODY + k * EFFECT !== v.byteLength)
    throw new Error('Bad battle frame');
  const bodies = [],
    fx = [];
  let at = HEADER;
  for (let i = 0; i < n; i++, at += BODY) {
    const id = v.getUint16(at, true),
      pose = v.getUint8(at + 8),
      flags = v.getUint8(at + 9);
    bodies.push({
      id,
      idx: id,
      x: v.getUint16(at + 2, true) / 100,
      z: v.getUint16(at + 4, true) / 100,
      heading: (v.getInt16(at + 6, true) * Math.PI) / 32768,
      side: pose & 1,
      role: (pose >> 1) & 7,
      stance: stances[pose >> 4],
      alive: !!(flags & 1),
      downed: !!(flags & 2),
      moving: !!(flags & 4),
      flash: flags & 8 ? 0.08 : 0,
      human: !!(flags & 16),
      squad: v.getUint8(at + 10)
    });
  }
  for (let i = 0; i < k; i++, at += EFFECT)
    fx.push({
      kind: effects[v.getUint8(at)],
      x: v.getUint16(at + 1, true) / 100,
      z: v.getUint16(at + 3, true) / 100,
      r: v.getUint8(at + 5) / 10
    });
  return {
    time: v.getUint32(1, true) / 10,
    players: v.getUint16(5, true),
    alive: [v.getUint8(7), v.getUint8(8)],
    owners: [9, 10, 11].map(i => owners[v.getUint8(i)]),
    ammo: v.getUint8(12),
    reload: v.getUint8(13) / 10,
    stamina: v.getUint8(14) / 255,
    hp: v.getUint8(15),
    maxHp: v.getUint8(16),
    bodies,
    effects: fx
  };
}
