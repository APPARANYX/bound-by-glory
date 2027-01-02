// Every frame is independent. Integers are little endian, distances in cm.
// The host sends only one soldier's view, never a shared roster to filter locally.
// V2 adds a uint16 mark count after the common header, two signed
// int32 cm fields per position, and x/z/seenTick/expiresTick per mark.
const MARK = 16;
const noMarks = Object.freeze([]);
const legacy = { tag: 0x53, HEADER: 20, BODY: 11, EFFECT: 6, width: 2 };
const wide = { tag: 0x54, HEADER: 22, BODY: 15, EFFECT: 10, width: 4 };

// Only paired clients accept the assigned format. Extend the v2 header by
// round (u32), assignment (u32) and controlled character (u16). Never put
// the transport key, personal token or observer history on another seat.
const assigned = { ...wide, tag: 0x55, HEADER: 32 };
export function assignedSnapshot(supported, size) {
  negotiateSnapshot(2, supported, { minX: 0, minZ: 0, maxX: size, maxZ: size });
  return Object.freeze({
    makeEncoder: room => encoderFor(room, assigned, true),
    decode: bytes => decodeAs(bytes, assigned)
  });
}

// Host selects the format for a round. A peer may refuse it but cannot
// downgrade it. Bounds are absolute metres, including the map origin.
export function negotiateSnapshot(version, supported, { minX, minZ, maxX, maxZ }) {
  if ((version !== 1 && version !== 2) || !Array.isArray(supported) || !supported.includes(version))
    throw new Error('Incompatible snapshot version');
  const format = version === 2 ? wide : legacy;
  const lo = format === wide ? -2147483648 : 0;
  const hi = format === wide ? 2147483647 : 65535;
  if (minX > maxX || minZ > maxZ || [minX, minZ, maxX, maxZ].some(
    value => !Number.isFinite(value) || value < lo / 100 || value > hi / 100
  )) throw new RangeError('Unsupported snapshot bounds');
  return Object.freeze({
    version,
    makeEncoder: room => encoderFor(room, format, true),
    decode: bytes => decodeAs(bytes, format)
  });
}

function writePosition(view, at, point, format, negotiated = true) {
  if (format === legacy) {
    if (negotiated && (!Number.isFinite(point.x) || !Number.isFinite(point.z) ||
        point.x < 0 || point.z < 0 || point.x > 655.35 || point.z > 655.35))
      throw new RangeError('Invalid snapshot coordinate');
    view.setUint16(at, Math.round(point.x * 100), true);
    view.setUint16(at + 2, Math.round(point.z * 100), true);
    return;
  }
  view.setInt32(at, centimetres(point.x), true);
  view.setInt32(at + 4, centimetres(point.z), true);
}

function centimetres(m) {
  if (!Number.isFinite(m) || m < -21474836.48 || m > 21474836.47)
    throw new RangeError('Invalid snapshot coordinate');
  return Math.round(m * 100);
}

function validateMark(seen, expires, tick) {
  if (!Number.isInteger(seen) || !Number.isInteger(expires) || seen < 0 || seen > tick ||
      tick >= expires || expires > 0xffffffff || expires - seen > 50)
    throw new RangeError('Invalid historical time');
}

const publicFields = new Set(['kind', 'x', 'z', 'life', 'max', 'r', 'rMax', 'age']);
const independentEffect = f => Object.keys(f).every(key => publicFields.has(key));
const owners = ['neutral', 'us', 'ge'];
const stances = ['stand', 'crouch', 'prone'];
const effects = ['grenade', 'smoke', 'explosion'];

// Pack each pose once per world step. Copy only the disclosed rows into a
// reusable workspace, slicing the used bytes before the next seat overwrites it.
export function makeEncoder(room) {
  return encoderFor(room, legacy);
}

function encoderFor(room, format, negotiated = false) {
  const { HEADER, BODY, EFFECT, tag } = format;
  const end = BODY - 1;
  const markCapacity = format !== legacy ? room.soldiers.length : 0;
  const { world, soldiers, seats } = room;
  const bytes = new ArrayBuffer(HEADER + soldiers.length * BODY + 64 * EFFECT + markCapacity * MARK);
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
  let ready = false;
  function prepare(alive) {
    ready = false;
    for (const team of teams) {
      for (const { b, pose } of team) {
        pose.setUint16(0, b.idx, true);
        writePosition(pose, 2, b, format, negotiated);
        pose.setInt16(end - 4, Math.round((b.heading * 32768) / Math.PI), true);
        pose.setUint8(end - 2, b.side | (b.role << 1) | (stances.indexOf(b.stance) << 4));
        pose.setUint8(
          end - 1,
          (b.alive ? 1 : 0) |
            (b.downed ? 2 : 0) |
            (b.moving ? 4 : 0) |
            (b.flash > 0 ? 8 : 0) |
            (world.rt.isRemote(b.idx) ? 16 : 0)
        );
        pose.setUint8(end, room.squads[b.idx]);
      }
    }
    v.setUint8(0, tag);
    v.setUint32(1, Math.round(world.time * 10), true);
    v.setUint16(5, seats.size, true);
    v.setUint8(7, alive[0]);
    v.setUint8(8, alive[1]);
    for (let i = 0; i < 3; i++) v.setUint8(9 + i, owners.indexOf(world.objectives[i].owner));
    ready = true;
  }
  function encode(seat, marks = noMarks) {
    if (negotiated && !ready) throw new Error('Snapshot not prepared');
    if (!Array.isArray(marks) || marks.length > markCapacity) throw new RangeError('Invalid marker count');
    const m = seat.body;
    const scoped = format === assigned;
    const personal = scoped && !room.wideControl;
    const frame = personal ? world.observationAt(m) : null;
    if (scoped) {
      if (!Number.isInteger(seat.round) || seat.round <= 0 || seat.round > 0xffffffff ||
          !Number.isInteger(seat.assignment) || seat.assignment <= 0 || seat.assignment > 0xffffffff ||
          !Number.isInteger(m.idx) || m.idx < 0 || m.idx > 65535)
        throw new RangeError('Invalid assignment');
      if (frame && (frame.at !== world.time || frame.epoch !== world.rt.epoch))
        throw new Error('Stale observation');
      v.setUint32(22, seat.round, true);
      v.setUint32(26, seat.assignment, true);
      v.setUint16(30, m.idx, true);
      marks = frame ? frame.marks.map(point => ({
        x: point.x, z: point.z, seenTick: Math.round(point.observedAt * 10),
        expiresTick: Math.round(point.expiresAt * 10)
      })) : noMarks;
      if (marks.length > markCapacity) throw new RangeError('Invalid history');
    }
    const active = m.alive && !m.downed;
    v.setUint8(12, m.sidearm?.ammo ?? m.ammo);
    v.setUint8(13, Math.max(0, Math.ceil(m.reload * 10)));
    v.setUint8(14, Math.round(m.stamina * 255));
    v.setUint8(15, Math.max(0, Math.ceil(m.hp)));
    v.setUint8(16, Math.ceil(m.maxHp));
    let at = HEADER;
    function contacts(indices, downed) {
      if (!indices) return;
      for (const contact of indices) {
        const row = rows[personal ? contact.idx : contact];
        if (!row || row.b.side === m.side || !row.b.alive || !!row.b.downed !== downed) continue;
        out.set(row.bytes, at);
        // World captures the observed location before the next movement.
        if (personal) writePosition(v, at + 2, contact, format);
        // No opponent squad or possession flag.
        out[at + end - 1] &= 15;
        out[at + end] = 0;
        at += BODY;
      }
    }
    if (active) {
      for (const { b, bytes: pose } of teams[m.side]) {
        if (!b.alive || (b.squad !== m.squad && (b.x - m.x) ** 2 + (b.z - m.z) ** 2 > 125 ** 2)) continue;
        out.set(pose, at);
        at += BODY;
      }
      contacts(personal ? frame?.live : m.visible, false);
      contacts(personal ? frame?.downed : m.visibleDown, true);
    } else {
      out.set(rows[m.idx].bytes, at);
      at += BODY;
    }
    v.setUint16(17, (at - HEADER) / BODY, true);
    let count = 0;
    function add(f, kind) {
      if (count >= 64 || (f.x - m.x) ** 2 + (f.z - m.z) ** 2 > 125 ** 2) return;
      v.setUint8(at, kind);
      writePosition(v, at + 1, f, format, negotiated);
      v.setUint8(at + EFFECT - 1, Math.round((f.r || 0) * 10));
      at += EFFECT;
      count++;
    }
    if (active) {
      // In a personal round only independent, already public area effects
      // survive. No actor action, flight, owner or other linked cue.
      if (!scoped) for (const f of world.grenades)
        if (f.landed || (f.x - m.x) ** 2 + (f.z - m.z) ** 2 < 20 ** 2) add(f, 0);
      const independent = f => !scoped || independentEffect(f);
      for (const f of world.smokes) if (independent(f)) add(f, 1);
      for (const f of world.effects) if (f.kind === 'explosion' && independent(f)) add(f, 2);
    }
    v.setUint8(19, count);
    if (format !== legacy) {
      // Caller supplies only this seat's permitted direct history. Do not
      // serialize a subject id, pose, owner or link to a live row.
      v.setUint16(20, active ? marks.length : 0, true);
      if (active) for (const mark of marks) {
        validateMark(mark.seenTick, mark.expiresTick, v.getUint32(1, true));
        writePosition(v, at, mark, format);
        v.setUint32(at + 8, mark.seenTick, true);
        v.setUint32(at + 12, mark.expiresTick, true);
        at += MARK;
      }
    }
    return bytes.slice(0, at);
  }
  return { prepare, encode };
}

export function decode(bytes) {
  return decodeAs(bytes, legacy);
}

function decodeAs(bytes, format) {
  const { HEADER, BODY, EFFECT, width, tag } = format;
  const end = BODY - 1;
  const v = new DataView(bytes);
  if (v.byteLength < HEADER || v.getUint8(0) !== tag) throw new Error('Bad battle frame');
  const distance = offset =>
    (format !== legacy ? v.getInt32(offset, true) : v.getUint16(offset, true)) / 100;
  const count = format !== legacy ? v.getUint16(20, true) : 0;
  const n = v.getUint16(17, true),
    k = v.getUint8(19);
  if (HEADER + n * BODY + k * EFFECT + count * MARK !== v.byteLength)
    throw new Error('Bad battle frame');
  const bodies = [],
    fx = [];
  let at = HEADER;
  for (let i = 0; i < n; i++, at += BODY) {
    const id = v.getUint16(at, true),
      pose = v.getUint8(at + end - 2),
      flags = v.getUint8(at + end - 1);
    bodies.push({
      id,
      idx: id,
      x: distance(at + 2),
      z: distance(at + 2 + width),
      heading: (v.getInt16(at + end - 4, true) * Math.PI) / 32768,
      side: pose & 1,
      role: (pose >> 1) & 7,
      stance: stances[pose >> 4],
      alive: !!(flags & 1),
      downed: !!(flags & 2),
      moving: !!(flags & 4),
      flash: flags & 8 ? 0.08 : 0,
      human: !!(flags & 16),
      squad: v.getUint8(at + end)
    });
  }
  for (let i = 0; i < k; i++, at += EFFECT)
    fx.push({
      kind: effects[v.getUint8(at)],
      x: distance(at + 1),
      z: distance(at + 1 + width),
      r: v.getUint8(at + EFFECT - 1) / 10
    });
  const frame = {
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
  if (format === assigned) {
    frame.round = v.getUint32(22, true);
    frame.assignment = v.getUint32(26, true);
    frame.id = v.getUint16(30, true);
    frame.tick = v.getUint32(1, true);
  }
  if (format !== legacy) {
    frame.marks = [];
    for (let i = 0; i < count; i++, at += MARK) {
      const seenTick = v.getUint32(at + 8, true);
      const expiresTick = v.getUint32(at + 12, true);
      validateMark(seenTick, expiresTick, v.getUint32(1, true));
      frame.marks.push({ x: distance(at), z: distance(at + 4), seenTick, expiresTick });
    }
  }
  return frame;
}
