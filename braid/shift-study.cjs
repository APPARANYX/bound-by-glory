'use strict';

// G5h part A. Would it have paid to send men elsewhere? A prototype on paper, offline only: nothing in the game loads
// this file and no battle changes. It plays a battle as it is, notes every 5 s what each general believes and what is
// true, and afterwards asks at each moment: by the map, could he have sent a squad, or the whole attack, to another
// objective, and what stood there when it would have arrived?
//   node braid/shift-study.cjs meeting:132                  one battle in words
//   node braid/shift-study.cjs meeting:132 --json > a.json  the notes, to be judged again without playing it again
//   node braid/shift-study.cjs --merge a.json b.json        several together
const { options } = require('./opportunity-census.cjs');
const { createBattle } = require('./world.js');
const { evidence } = require('./tactics/force/tactics.js');

const SIDES = ['us', 'ge'];
const EVERY = 5; // s between two notes
const EYES_M = 150; // m: as in the force, a squad this near an objective has eyes on it
const PACE = 1.5; // m/s as the crow flies, round houses and hedges included. Checked against every reported walk (trips).
const RALLY_M = 60; // m back a squad goes to break off, the length of the pull-back the generals already order
const NEAR_M = 50; // m beyond the circle in which an enemy could dispute it
const LIGHT = 4; // men: half a squad
const LATER = 180; // s: how long an attack gets to show a result
const gap = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const add = (into, key, n = 1) => (into[key] = (into[key] || 0) + n);

// What his squads' delivered reports say of an objective: seen or not, and how many separate enemy groups.
function believed(rt, hq, o) {
  let seen = false;
  const groups = [];
  for (const r of Object.values(rt.reports[hq] || {})) {
    if (!r || !evidence.fresh(rt, r)) continue;
    const near = gap(r.x, r.z, o.x, o.z) <= o.r + EYES_M;
    const contact = evidence.contactFresh(rt, r);
    if (near && (contact || !r.contact)) seen = true;
    if (!contact || (!near && gap(r.contact.x, r.contact.z, o.x, o.z) >= o.r + EYES_M)) continue;
    const conf = r.contact.conf > 0 ? r.contact.conf : 0.5;
    const same = groups.find(g => gap(g.x, g.z, r.contact.x, r.contact.z) < 15);
    if (!same) groups.push({ x: r.contact.x, z: r.contact.z, conf });
    else same.conf = Math.max(same.conf, conf);
  }
  if (!seen) return null;
  return {
    groups: groups.length,
    opposition: Math.min(
      2.5,
      groups.reduce((s, g) => s + g.conf, 0)
    )
  };
}

function record(scenario, seed, { until = 1200, extra = [] } = {}) {
  const b = createBattle(options(scenario, seed, extra));
  const { rt } = b;
  const list = [...rt.objectives.values()];
  const places = {};
  for (const o of list) places[o.id] = { x: o.x, z: o.z, r: o.r };
  const trips = new Map();
  const notes = [];
  function note() {
    const now = { t: b.time, owner: {}, men: {}, sides: {}, squads: {} };
    const men = b.fightingList(null);
    for (const o of b.objectives) now.owner[o.id] = o.owner;
    for (const o of list) {
      // Truth, for the judge alone: [in the circle, within NEAR_M, within 100 m] for each side.
      const count = [0, 1].map(side => {
        const far = men.filter(m => m.side === side).map(m => gap(m.x, m.z, o.x, o.z) - o.r);
        return [0, NEAR_M, 100].map(d => far.filter(f => f <= d).length);
      });
      now.men[o.id] = { us: count[0], ge: count[1] };
    }
    for (const m of men) add(now.squads, rt.ext[rt.i.parent[m.idx]]);
    for (const side of SIDES) {
      const hq = rt.idOf(side + '-hq');
      const brief = rt.i.alive[hq] && b.tactics.brief(rt, hq);
      if (!brief) continue;
      const inbox = rt.reports[hq] || {};
      now.sides[side] = {
        focus: brief.consolidate || brief.focus,
        consolidating: !!brief.consolidate,
        held: brief.held,
        believed: Object.fromEntries(list.map(o => [o.id, believed(rt, hq, o)])),
        squads: brief.orders.map(({ squad, role, objective }) => {
          const r = inbox[squad];
          const known = !!r && evidence.fresh(rt, r, true);
          return {
            squad,
            role,
            objective,
            known,
            x: r?.x,
            z: r?.z,
            contact: !!r?.contact
          };
        })
      };
      for (const r of rt.reports.ground?.[hq] || []) {
        const area =
          places[r.approach] ||
          (rt.assemblyAreas?.[hq] || [])
            .filter(a => a.id === r.approach)
            .map(a => ({ ...a, r: a.radius }))[0];
        const to = places[r.axis];
        if (!area || !to) continue;
        const metres = gap(area.x, area.z, to.x, to.z) - area.r - to.r;
        if (metres >= 20)
          trips.set([r.source, r.observation, r.approach, r.axis].join(), [metres, r.travelSeconds]);
      }
    }
    notes.push(now);
  }
  note();
  while (b.time < until && !b.ended) {
    b.step();
    if (b.time + 1e-9 >= notes.length * EVERY) note();
  }
  return { scenario, seed, time: b.time, places, trips: [...trips.values()], notes };
}

// The march a general can work out from his map. In a fight, first back out of it, then go.
function march(from, to) {
  const metres = Math.max(0, gap(from.x, from.z, to.x, to.z) - to.r);
  return ((from.contact ? RALLY_M : 0) + metres) / PACE;
}
const standing = seen => (!seen ? 'not seen' : !seen.groups ? 'seen empty' : 'seen held');

// The squads of his attack, or the ones holding while he gathers for the next, and what he believes they face. Reserve,
// garrisons and squads in distress stay where they are.
function attack(places, his) {
  if (!places[his.focus] || (his.held.includes(his.focus) && !his.consolidating)) return null;
  const squads = his.squads.filter(s => ['main effort', 'holding', 'supporting'].includes(s.role));
  const facing = his.believed[his.focus];
  if (!facing || squads.length < 2 || squads.some(s => !s.known)) return null;
  // One may leave when the ones that stay are still as many as the enemy groups reported in front of them.
  return { squads, facing, spare: squads.length - 1 >= Math.max(1, facing.groups) };
}
const ways = (squads, place) =>
  squads.map(s => ({ ...s, seconds: march(s, place) })).sort((a, b) => a.seconds - b.seconds);

// What he could consider at one moment, from his beliefs and the map alone.
function openings(places, his) {
  const now = attack(places, his);
  const out = [];
  for (const [id, place] of now ? Object.entries(places) : []) {
    if (id === his.focus || his.held.includes(id)) continue;
    if (now.squads.some(s => s.objective === id)) continue; // already on its way there
    const there = his.believed[id];
    const list = ways(now.squads, place);
    const base = { to: id, front: his.focus, standing: standing(there), groups: there?.groups ?? null };
    if (now.spare && !(there?.groups > 1))
      out.push({
        ...base,
        kind: 'one squad',
        squad: list[0].squad,
        breaksOff: list[0].contact,
        seconds: list[0].seconds
      });
    // The whole attack goes there first, if fewer are reported there or nobody has looked.
    if (!there || there.groups < now.facing.groups)
      out.push({
        ...base,
        kind: 'whole attack',
        breaksOff: list.some(s => s.contact),
        seconds: list[list.length - 1].seconds
      });
  }
  return out;
}

// Each opening once, from when it first shows until it has been gone for a minute, graded by what was true.
function judge({ scenario, seed, places, notes }) {
  const cases = [];
  const last = new Map();
  const moments = {};
  const end = notes[notes.length - 1].t;
  const at = t => notes[Math.min(notes.length - 1, Math.ceil((t - 1e-9) / EVERY))];
  const taken = (side, id, from) => notes.find(n => n.t >= from && n.owner[id] === side)?.t ?? null;
  for (const n of notes)
    for (const side of SIDES) {
      const his = n.sides[side];
      if (!his) continue;
      const foe = side === 'us' ? 'ge' : 'us';
      const found = openings(places, his);
      add(moments, 'all');
      for (const kind of ['one squad', 'whole attack'])
        for (const how of ['seen empty', 'seen held', 'not seen'])
          if (found.some(f => f.kind === kind && f.standing === how)) add(moments, kind + ', ' + how);
      for (const f of found) {
        const key = [side, f.kind, f.to].join();
        const before = last.get(key);
        last.set(key, n.t);
        if (before != null && n.t - before <= 60) continue;
        const arrival = n.t + f.seconds;
        const row = { scenario, seed, side, t: n.t, ...f, seconds: Math.round(f.seconds), arrival };
        cases.push(row);
        if (n.owner[f.to] === side)
          row.found = 'already his'; // true, though he has not heard
        else if (arrival > end) row.found = 'battle over';
        else {
          const then = at(arrival);
          const [inside, near] = then.men[f.to][foe];
          row.enemy = near;
          row.found =
            then.owner[f.to] === side
              ? 'taken by then'
              : !near
                ? 'open'
                : near <= LIGHT
                  ? 'lightly held'
                  : 'held';
          row.inside = inside;
          const took = taken(side, f.to, arrival);
          row.sooner = took == null ? null : Math.round(took - arrival);
          // How long it went on standing open. The enemy did not know of the squad, so this is no promise it would hold.
          const back = notes.find(m => m.t >= then.t && m.men[f.to][foe][1]);
          if (row.found === 'open') row.openFor = Math.round((back?.t ?? end) - then.t);
        }
        // The attack he was making: did it bring him its objective, and how do the men there compare without that squad?
        const won = taken(side, f.front, n.t);
        row.frontTaken = n.owner[f.front] === side || (won != null && won - n.t <= LATER);
        row.frontCut = !row.frontTaken && end - n.t < LATER;
        const [, , ours] = n.men[f.front][side];
        const [, , theirs] = n.men[f.front][foe];
        row.front100 = [Math.max(0, ours - (f.squad ? n.squads[f.squad] || 0 : 0)), theirs];
      }
    }
  return { cases, moments };
}

// Every objective a side lost: had he been told of the enemy there, and could a spare squad have been back in time?
// `slower` stretches the march, for a walk that takes longer than the map says.
function losses({ places, notes }, slower = 1) {
  const out = [];
  for (let i = 1; i < notes.length; i++)
    for (const side of SIDES)
      for (const [id, place] of Object.entries(places)) {
        if (notes[i - 1].owner[id] !== side || notes[i].owner[id] === side) continue;
        const foe = side === 'us' ? 'ge' : 'us';
        const row = { side, id, t: notes[i].t, warned: null, relief: null, breaksOff: null };
        row.men = [side, foe].map(who => notes[i].men[id][who][1]); // his and theirs, there when it fell
        out.push(row);
        for (const n of notes.slice(Math.max(0, i - LATER / EVERY), i)) {
          const his = n.sides[side];
          if (!his?.held.includes(id) || !his.believed[id]?.groups) continue;
          row.warned ??= row.t - n.t;
          const now = his.focus !== id && attack(places, his);
          const way = now?.spare && ways(now.squads, place)[0];
          if (!way || n.t + slower * way.seconds > row.t) continue;
          row.relief = Math.round(row.t - n.t - slower * way.seconds); // s to spare
          row.breaksOff = way.contact;
          const [ours, theirs] = row.men;
          const more = ours + (n.squads[way.squad] || 0);
          row.balance =
            ours >= theirs ? 'as many already' : more >= theirs ? 'as many with it' : 'still fewer';
          // Did the attack the squad would have left take its own objective?
          const won = notes.find(m => m.t >= n.t && m.owner[his.focus] === side);
          row.attackTook = !!won && won.t - n.t <= LATER;
          break;
        }
      }
  return out;
}

// Pull-backs the generals already order, against squads in contact left in the attack: men lost in the next minute, and
// whether the squad was out of contact. Not a fair trial: he pulls back the squads that are worst off.
function breakOffs({ notes }) {
  const out = { 'pull back': [], 'main effort': [] };
  const steps = 60 / EVERY;
  for (let i = 0; i + steps < notes.length; i++)
    for (const side of SIDES)
      for (const s of notes[i].sides[side]?.squads || []) {
        const role = s.role;
        if (!out[role] || !s.known) continue;
        const was = notes[i - 1]?.sides[side]?.squads.find(q => q.squad === s.squad);
        if (role === 'pull back' ? !was || was.role === role || !was.contact : !s.contact || i % steps)
          continue;
        const men = notes[i].squads[s.squad] || 0;
        if (!men) continue;
        const later = notes[i + steps].sides[side]?.squads.find(q => q.squad === s.squad);
        out[role].push({
          men,
          lost: men - (notes[i + steps].squads[s.squad] || 0),
          clear: !!later && later.known && !later.contact
        });
      }
  return out;
}

const share = (n, of) => (of ? Math.round((100 * n) / of) + '%' : 'none');
const middle = list => (list.length ? list.slice().sort((a, b) => a - b)[Math.floor(list.length / 2)] : null);

function summary(raws) {
  const groups = {};
  const moments = {};
  const battles = {};
  const off = { 'pull back': [], 'main effort': [] };
  const errors = [];
  const lostGround = [];
  let slowRelief = 0;
  for (const raw of raws) {
    const { cases, moments: m } = judge(raw);
    for (const [k, n] of Object.entries(m)) add(moments, k, n);
    lostGround.push(...losses(raw));
    slowRelief += losses(raw, 1.5).filter(r => r.relief != null).length;
    const pulled = breakOffs(raw);
    for (const role of Object.keys(off)) off[role].push(...pulled[role]);
    for (const [metres, seconds] of raw.trips) errors.push(metres / PACE / seconds);
    for (const c of cases) {
      for (const key of [
        c.kind + ', ' + c.standing,
        c.kind + ', ' + (c.breaksOff ? 'breaking off' : 'free to go'),
        c.kind + ', all'
      ]) {
        (groups[key] ||= []).push(c);
        (battles[key] ||= new Set()).add(c.scenario + c.seed + (raw.extra || ''));
      }
    }
  }
  const table = {};
  for (const key of Object.keys(groups).sort()) {
    const rows = groups[key];
    const found = {};
    for (const r of rows) add(found, r.found);
    const graded = rows.filter(r => ['open', 'lightly held', 'held'].includes(r.found));
    const open = graded.filter(r => r.found === 'open');
    const front = rows.filter(r => !r.frontCut);
    table[key] = {
      cases: rows.length,
      battles: battles[key].size,
      found,
      openShare: share(open.length, graded.length),
      marchMiddle: middle(rows.map(r => r.seconds)),
      openForAMinute: open.filter(r => r.openFor >= 60).length,
      openNeverTaken: open.filter(r => r.sooner == null).length,
      openSoonerMiddle: middle(open.filter(r => r.sooner != null).map(r => r.sooner)),
      frontTakenIn180s: share(front.filter(r => r.frontTaken).length, front.length),
      frontStillEven: share(rows.filter(r => r.front100[0] >= r.front100[1]).length, rows.length)
    };
  }
  const lost = Object.fromEntries(
    Object.entries(off).map(([role, list]) => [
      role,
      {
        times: list.length,
        lostPerSquad: list.length ? +(list.reduce((s, r) => s + r.lost, 0) / list.length).toFixed(2) : null,
        clearAfter60s: share(list.filter(r => r.clear).length, list.length)
      }
    ])
  );
  errors.sort((a, b) => a - b);
  const q = p => (errors.length ? +errors[Math.floor(p * (errors.length - 1))].toFixed(2) : null);
  return {
    battles: raws.length,
    moments,
    table,
    objectivesLost: {
      all: lostGround.length,
      warned: lostGround.filter(r => r.warned != null).length,
      warnedMiddle: middle(lostGround.filter(r => r.warned != null).map(r => r.warned)),
      reliefInTime: lostGround.filter(r => r.relief != null).length,
      reliefHalfAsLongAgain: slowRelief,
      reliefBreakingOff: lostGround.filter(r => r.breaksOff).length,
      reliefBalance: lostGround.reduce((sum, r) => (r.balance && add(sum, r.balance), sum), {}),
      reliefFromAttackThatTook: lostGround.filter(r => r.attackTook).length
    },
    breakingOff: lost,
    estimateOverReal: { walks: errors.length, low: q(0.1), middle: q(0.5), high: q(0.9) }
  };
}

module.exports = { record, believed, march, openings, judge, losses, breakOffs, summary, PACE, RALLY_M };

if (require.main === module) {
  const args = process.argv.slice(2);
  const plain = args.filter(a => !a.startsWith('--'));
  if (args.includes('--merge')) {
    const { readFileSync } = require('node:fs');
    console.log(JSON.stringify(summary(plain.map(f => JSON.parse(readFileSync(f, 'utf8')))), null, 1));
  } else {
    const [scenario, seed] = (plain[0] || 'meeting:132').split(':');
    const until = Number(args.find(a => a.startsWith('--until='))?.slice(8) ?? 1200);
    const raw = record(scenario, Number(seed), { until });
    console.log(args.includes('--json') ? JSON.stringify(raw) : JSON.stringify(summary([raw]), null, 1));
  }
}
