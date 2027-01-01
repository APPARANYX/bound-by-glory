'use strict';

// Offline RF journal, seconds from battle start. Source sequence starts at 1.
// A fresh watermark certifies completeness. No eligibility queries or world imports.
const id = x => typeof x === 'string' && x.length > 0;
const seconds = x => Number.isFinite(x) && x >= 0;
function fresh(ctx, r, age = 30) {
  return !!r && id(ctx.battle) && [0, 1].includes(ctx.side) &&
    r.battle === ctx.battle && r.side === ctx.side && seconds(ctx.now) &&
    seconds(r.at) && r.at <= r.received && Number.isFinite(r.received) &&
    r.received <= ctx.now && ctx.now - r.at <= age;
}

function replay(ctx, report) {
  if (!fresh(ctx, report)) return null;
  const { enabled, size, events, through, pool } = report;
  if (enabled === false) return { enabled, pool: 0, arrivals: [], protectedIds: [] };
  if (enabled !== true || !Number.isSafeInteger(size) || size < 1 ||
      !Array.isArray(events) || through !== events.length) return null;
  const posts = new Map(), requests = new Set(), arrivals = [], failures = [];
  let balance = 2 * size, wasted = 0, pending = null, tick = 20, last = 0;
  for (const [index, e] of events.entries()) {
    if (!e || e.seq !== index + 1 || !seconds(e.at) || e.at < last ||
        e.at > report.at || e.at > tick || !id(e.id)) return null;
    last = e.at;
    switch (e.kind) {
      case 'income': {
        if (e.at !== tick || !Array.isArray(e.held) || !e.held.every(id) ||
            new Set(e.held).size !== e.held.length) return null;
        tick += 20;
        balance += e.held.length;
        wasted += Math.max(0, balance - 4 * size);
        balance = Math.min(balance, 4 * size);
        break;
      }
      case 'pending':
        if (pending || balance < size || requests.has(e.id)) return null;
        requests.add(e.id);
        pending = { id: e.id, due: e.at + 30 };
        break;
      case 'cancel':
        if (pending?.id !== e.id) return null;
        pending = null;
        break;
      case 'post':
        if (posts.has(e.id) || !id(e.area)) return null;
        posts.set(e.id, { area: e.area, coolUntil: 0, lost: false });
        break;
      case 'lost':
        if (!posts.has(e.id) || posts.get(e.id).lost) return null;
        posts.get(e.id).lost = true;
        break;
      case 'failed':
        if (!posts.has(e.id)) return null;
        failures.push({ post: e.id, at: e.at });
        break;
      case 'arrival': {
        if (pending?.id !== e.id || e.at < pending.due || !id(e.area) ||
            !id(e.squad) || !id(e.epoch) || arrivals.some(a => a.squad === e.squad)) return null;
        if (e.post !== null) {
          const p = posts.get(e.post);
          if (!p || p.lost || p.area !== e.area || p.coolUntil > e.at) return null;
          p.coolUntil = e.at + 60;
        }
        arrivals.push({ id: e.id, squad: e.squad, epoch: e.epoch, area: e.area, at: e.at });
        balance -= size;
        pending = null;
        break;
      }
      default: return null;
    }
  }
  if (pool !== balance || tick <= report.at || !Array.isArray(report.held) ||
      !report.held.every(id) || new Set(report.held).size !== report.held.length) return null;
  const committed = pending ? size : 0;
  // Conservatively protect each contributor when there is any headroom.
  const protectedIds = tick >= ctx.now && pool < 4 * size ? [...report.held] : [];
  return { enabled, pool, committed, free: pool - committed, pending, arrivals,
    wasted, posts: Object.fromEntries(posts), failures, protectedIds, tick,
    overdue: !!pending && pending.due < ctx.now, missingTick: tick < ctx.now };
}

module.exports = { replay, fresh, id, seconds };
