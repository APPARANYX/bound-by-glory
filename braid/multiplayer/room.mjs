// Sole authority for seat ownership. All movement, combat and sensing stay in BRAID.
import World from '../world.js';
import { assignedSnapshot, makeEncoder } from './public/snapshot.mjs';

const active = b => b.alive && !b.downed;
const INPUT_TTL = 350;
const idle = { x: 0, z: 0 };
const actions = new Set(['type', 'seq', 'x', 'z', 'aim', 'stance', 'fire', 'steady', 'sprint', 'treat']);

export function validInput(p) {
  return (
    p?.type === 'input' &&
    Object.keys(p).every(k => actions.has(k)) &&
    Number.isSafeInteger(p.seq) &&
    p.seq >= 0 &&
    Number.isFinite(p.x) &&
    Math.abs(p.x) <= 1 &&
    Number.isFinite(p.z) &&
    Math.abs(p.z) <= 1 &&
    Number.isFinite(p.aim) &&
    Math.abs(p.aim) <= Math.PI * 2 &&
    [0, 1, 2].includes(p.stance) &&
    ['fire', 'steady', 'sprint', 'treat'].every(k => p[k] === undefined || typeof p[k] === 'boolean')
  );
}

function medicTarget(m, soldiers) {
  let index = -1,
    nearest = Infinity;
  for (const b of soldiers) {
    if (b === m || b.side !== m.side || !b.alive || (b.helper && b.helper !== m.id)) continue;
    const hurt = b.woundAt > (b.dressedAt ?? -1e9) && b.hp < 0.8 * b.maxHp;
    if (!b.downed && !(b.bleedMinor || b.bleedMajor || hurt)) continue;
    const d = (b.x - m.x) ** 2 + (b.z - m.z) ** 2;
    // Within reach, a man on the ground always takes priority.
    const score = d + (b.downed ? 0 : 3);
    if (d <= 1.6 ** 2 && score < nearest) {
      nearest = score;
      index = b.idx;
    }
  }
  return index;
}

// Never pass a large room through the legacy coordinate format.
export function mapScenario(size, assigned) {
  if (size === 500) return 'meeting';
  if (size !== 2000 && size !== 5000) throw new RangeError('Expected 500, 2000 or 5000 metres');
  if (!assigned) throw new RangeError('Large maps need an assigned snapshot');
  return 'countryside';
}

export class Room {
  constructor({
    seed = 7,
    squads = 25,
    duration = 900,
    g8Visibility = false,
    wideControl = false,
    round = 1,
    size = 500
  } = {}) {
    if (!Number.isInteger(squads) || squads < 1 || squads > 25) throw new Error('Expected 1 to 25 squads');
    if (!Number.isInteger(round) || round < 1 || round > 0xffffffff) throw new RangeError('Invalid round');
    this.round = round;
    this.assignment = 0;
    // The format-only control is internal to the loopback load harness.
    if (wideControl === true && g8Visibility === true) throw new Error('Choose one view');
    this.wideControl = wideControl === true;
    this.shared = g8Visibility === true || this.wideControl;
    const scenario = mapScenario(size, this.shared);
    this.world = World.createBattle({
      size,
      g8Visibility: g8Visibility === true,
      seed,
      scenario,
      squads,
      perSquad: 8,
      duration,
      multiplayer: true,
      trueFlight: true,
      config: { thinkBudget: 512, mailBudget: 1024 }
    });
    this.seats = new Map();
    const b = this.world;
    this.soldiers = b.order.map(id => b.bodies[id]);
    const groups = [new Map(), new Map()];
    this.squads = [];
    for (const m of this.soldiers) {
      const group = groups[m.side];
      if (!group.has(m.squad)) group.set(m.squad, group.size + 1);
      this.squads[m.idx] = group.get(m.squad);
    }
    if (b.size !== size || b.objectives.length !== 3) throw new Error('Unexpected room map');
    this.encoder = this.shared ? assignedSnapshot([2], b.size).makeEncoder(this) : makeEncoder(this);
    this.info = {
      ...(this.shared ? { round, snapshotVersion: 2 } : {}),
      capacity: this.soldiers.length,
      size: b.size,
      seed,
      duration,
      scenario,
      objectives: b.objectives.map(({ id, x, z, r }) => ({ id, x, z, r }))
    };
    this.terrain = { features: b.covers, roads: b.terrain.roads, scenery: b.terrain.scenery };
  }
  status() {
    const alive = [0, 0];
    for (const m of this.soldiers) if (active(m)) alive[m.side]++;
    return { players: this.seats.size, alive, time: this.world.time, ended: this.world.ended };
  }
  deploy(key, choice, squad) {
    const old = this.seats.get(key);
    if (this.world.ended || (!old && !['auto', 'us', 'ge'].includes(choice)) || (old && active(old.body)))
      return null;
    const counts = [0, 0];
    for (const s of this.seats.values()) counts[s.body.side]++;
    const side = old?.body.side ?? (choice === 'auto' ? +(counts[0] > counts[1]) : +(choice === 'ge'));
    // Keep a downed seat reserved for its player in case a medic revives them.
    const occupied = new Set(Array.from(this.seats.values(), s => s.body.idx));
    const free = m =>
      active(m) && !occupied.has(m.idx) && (squad === undefined || this.squads[m.idx] === squad);
    const m =
      this.soldiers.find(m => m.squad === old?.body.squad && free(m)) ||
      this.soldiers.find(m => m.side === side && free(m)) ||
      (!old && choice === 'auto' && this.soldiers.find(free));
    if (!m || !this.world.rt.claimRemote(m.idx)) return null;
    if (old) this.leave(key);
    const scope = this.shared ? { round: this.round, assignment: ++this.assignment } : {};
    const seat = { ...scope, body: m, seq: old?.seq ?? -1, pressed: false };
    this.seats.set(key, seat);
    return {
      ...scope,
      id: m.idx,
      squad: this.squads[m.idx],
      team: m.side,
      weapon: (m.sidearm?.w || m.weapon).label,
      role: m.role
    };
  }
  leave(key) {
    const seat = this.seats.get(key);
    if (!seat) return;
    this.world.rt.releaseRemote(seat.body.idx);
    this.seats.delete(key);
  }
  input(key, p, now) {
    const seat = this.seats.get(key);
    if (this.world.ended || !seat || !validInput(p) || p.seq <= seat.seq || !active(seat.body)) return false;
    seat.seq = p.seq;
    seat.input = p;
    seat.at = now;
    if (p.fire) seat.pressed = true;
    return true;
  }
  tick(now, observeInput) {
    const b = this.world;
    for (const s of this.seats.values()) {
      const m = s.body;
      if (!active(m)) {
        observeInput?.(m.idx, 'inactive');
        s.input = null;
        s.pressed = false;
        continue;
      }
      // If a medic revived this body, reacquire it before the next decision.
      if (!b.rt.isRemote(m.idx)) b.rt.claimRemote(m.idx);
      const p = s.input && now - s.at <= INPUT_TTL ? s.input : idle;
      // The diagnostic observes the same selected request as the owning
      // controller, after expiry and before any per-tick state changes.
      observeInput?.(m.idx, p === idle ? 'idle' : 'input', p, p !== idle && (p.fire || s.pressed));
      const len = Math.hypot(p.x, p.z);
      const mode = p.stance === 2 ? 'crawl' : p.sprint ? 'dash' : p.steady ? 'slow' : 'walk';
      b.rt.inputRemote(m.idx, {
        move: len > 0.05 ? { x: m.x + (5 * p.x) / len, z: m.z + (5 * p.z) / len, mode } : null,
        stance: p.stance,
        aim: p.aim ?? m.heading,
        steady: p.steady,
        fire: p !== idle && (p.fire || s.pressed) ? 3 : 0,
        treat: p.treat && m.role === 4 ? medicTarget(m, this.soldiers) : -1
      });
      s.pressed = false;
    }
    b.step();
    const state = this.status();
    this.encoder.prepare(state.alive);
    const frames = [];
    for (const [key, s] of this.seats) {
      const m = s.body;
      frames.push({
        round: s.round,
        assignment: s.assignment,
        key,
        x: m.x,
        z: m.z,
        alive: active(m),
        bytes: this.encoder.encode(s)
      });
    }
    return { state, frames, winner: b.winner };
  }
}
