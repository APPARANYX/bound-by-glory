'use strict';

// G5k (specs/024-g5-acceptance). Whole battles as the game plays them, with and without G5, and what each of the pass marks needs.
// Offline only: nothing in the game loads this file.
//   node braid/general-acceptance.cjs meeting:183 both          one battle, one JSON line. none, both, us or ge has G5
//   node braid/general-acceptance.cjs meeting:183 us --until=300 --with=radioMan=0 --set='{"trucks":0}'
//   node braid/general-acceptance.cjs --judge results.jsonl     the pass marks, from any number of lines
const crypto = require('node:crypto');
const fs = require('node:fs');
const Momentum = require('../scripts/braid-handoff/census/generals/momentum-census.js');
const { battleOptions } = require('./battle-setup.js');
const { heldOut } = require('./opportunity-census.cjs');

const SIDES = ['us', 'ge'];
const RECORDS = ['Evidence', 'Courses', 'Links', 'Comparison', 'Shelter', 'Costs']
  .map(k => 'strongpoint' + k)
  .concat('g5Opportunity', 'g5Diagnostics', 'g5Estimates');
const PLAYED = { trucks: 2, aaSites: true, aaMemory: true }; // live.script, unless the player asks for something else
const FLIP_S = 10; // an order back to where he had just been sent away from

function setup(scenario, seed, who, { search = '', set = {} } = {}) {
  if (heldOut(scenario, seed)) throw Error(scenario + ' ' + seed + ' is held out for validation');
  const g5 = who === 'none' ? [] : [...(who === 'records' ? RECORDS : [...RECORDS, 'sizedDrop'])];
  const query = '?' + [...g5.map(k => k + '=1'), ...(search ? [search] : [])].join('&');
  return { ...battleOptions({ scenario, seed, search: query }), ...PLAYED, ...set };
}

function play(scenario, seed, who, until = 1200, extra) {
  const lead = Object.fromEntries(SIDES.map(s => [s, 0]));
  const hash = crypto.createHash('sha256');
  const flights = [];
  const flying = {};
  const sent = {};
  const landed = [];
  let flips = 0;
  let next = 0;
  let steps = 0;
  const errors = [];
  const { error } = console;
  console.error = (...a) => errors.push(a.join(' ').slice(0, 200));
  const prepare = b => {
    const { rt } = b;
    const { send } = rt;
    rt.send = function (from, to, kind, data) {
      if (kind === 'directive' && rt.i.kind[from] === 2) {
        const log = (sent[to] ||= []);
        if (log.at(-1)?.at !== data.objectiveId) log.push({ t: rt.t, at: data.objectiveId });
        const [a, , c] = log.slice(-3);
        if (log.length > 2 && log.at(-1).t === rt.t && a.at === c.at && c.t - a.t < FLIP_S) flips++;
      }
      return send.apply(this, arguments);
    };
  };
  const hook = b => {
    const { rt } = b;
    steps++;
    for (const side of SIDES) {
      const hq = rt.idOf(side + '-hq');
      const ledger = rt.ledgers?.[hq];
      if (!ledger) continue;
      // The other general has no wish for a flight. His ordinary drops of eight are left to him.
      if (SIDES.includes(who) && who !== side && !Object.getOwnPropertyDescriptor(ledger, 'wish')?.get)
        Object.defineProperty(ledger, 'wish', { get: () => null, set() {}, configurable: true });
      const drop = ledger.airByKind?.drop;
      if (!drop || drop.squads == null) continue;
      if (flying[side]?.id !== drop.id) {
        const place = rt.objectives.get(drop.axis.id);
        flying[side] = { id: drop.id, side, t: Math.round(b.time), at: drop.axis.id, was: place.owner };
        Object.assign(flying[side], { squads: drop.squads, reserve: b.summary().reinforce.pool[side] });
        flights.push(flying[side]);
      }
      const flight = flying[side];
      if (flight.status !== drop.status) {
        flight.status = drop.status;
        if (drop.status === 'completed') {
          const names = rt.adapter.landedSquads(hq)?.squads || [];
          Object.assign(flight, { landed: names.length, down: Math.round(b.time) });
          landed.push(...names.map(name => ({ name, flight, t: b.time })));
        }
      }
    }
    for (const l of landed)
      if (l.told == null && rt.orders[rt.idOf(l.name)]) {
        l.told = b.time - l.t;
        l.flight.told = Math.max(l.flight.told || 0, +l.told.toFixed(1));
      }
    if (b.time < next) return;
    next += 5;
    for (const o of b.objectives) if (o.owner !== 'neutral') lead[o.owner] += 5;
    for (const id of b.order) {
      const m = b.bodies[id];
      hash.update([id, m.x, m.z, m.hp, m.alive, m.downed].join());
    }
  };
  const started = process.cpuUsage();
  let battle;
  const trace = Momentum.record(setup(scenario, seed, who, extra), until, hook, {
    prepare: b => ((battle = b), prepare(b))
  });
  console.error = error;
  const { longs, flipFlops, focusChanges } = Momentum.analyse(trace);
  const men = side => battle.order.filter(id => battle.bodies[id].side === SIDES.indexOf(side));
  const per = f => Object.fromEntries(SIDES.map(side => [side, f(side)]));
  for (const f of flights) {
    const took = battle.stats.captures.find(c => c.id === f.at && c.owner === f.side && c.t >= f.t);
    f.took = took ? Math.round(took.t - f.t) : null;
    delete f.id;
  }
  const cpu = process.cpuUsage(started);
  return {
    map: scenario,
    seed,
    who,
    time: Math.round(battle.time),
    lead: lead.us - lead.ge,
    held: lead,
    own: per(side => battle.objectives.filter(o => o.owner === side).length),
    captures: per(side => battle.stats.captures.filter(c => c.owner === side).length),
    lost: per(side => men(side).filter(id => !battle.bodies[id].alive).length),
    came: per(side => men(side).length),
    stall: longs.reduce((n, l) => n + l.windows * 30, 0),
    longs: longs.length,
    flipFlops,
    focusChanges,
    flips,
    flights,
    untold: landed.filter(l => l.told == null).length,
    ms: +((cpu.user + cpu.system) / 1000 / steps).toFixed(3),
    errors: errors.slice(0, 3),
    digest: hash.digest('hex').slice(0, 16)
  };
}

// ---- the judge -----------------------------------------------------------------------------------------------------------

const total = o => o.us + o.ge;
const sum = (rows, f) => rows.reduce((n, r) => n + f(r), 0);
function range(groups, f, draws = 4000) {
  let z = 12345;
  const roll = n => Math.floor((((z = (z * 1103515245 + 12345) % 2147483648) / 2147483648) * n) % n);
  const out = Array.from({ length: draws }, () => f(groups.map(() => groups[roll(groups.length)]))).sort(
    (a, b) => a - b
  );
  return [out[Math.floor(draws * 0.025)], out[Math.ceil(draws * 0.975) - 1]].map(Math.round);
}

function judge(rows) {
  const battles = {};
  for (const r of rows) (battles[r.map + ':' + r.seed] ||= {})[r.who] = r;
  const pairs = Object.values(battles).filter(b => b.none && b.both);
  const ratio = f =>
    +(
      sum(pairs, b => f(b.both)) /
      Math.max(
        1,
        sum(pairs, b => f(b.none))
      )
    ).toFixed(3);
  // His gain, one side at a time, against the same battle without.
  const gains = Object.values(battles)
    .filter(b => b.none && b.us && b.ge)
    .map(b => ({
      map: b.none.map,
      seed: b.none.seed,
      us: b.us.lead - b.none.lead,
      ge: b.none.lead - b.ge.lead
    }));
  const each = list => list.flatMap(g => [g.us, g.ge]);
  const mean = list => sum(list, total) / (2 * list.length);
  const line = list => ({
    battles: list.length,
    better: each(list).filter(v => v > 15).length,
    worse: each(list).filter(v => v < -15).length,
    same: each(list).filter(v => Math.abs(v) <= 15).length,
    mean: Math.round(mean(list)),
    range: list.length > 1 ? range(list, mean) : null
  });
  const maps = [...new Set(rows.map(r => r.map))];
  const flights = rows.flatMap(r => r.flights);
  const flew = flights.filter(f => f.status === 'completed');
  const gain = gains.length ? line(gains) : null;
  const perMap = Object.fromEntries(
    maps.map(map => {
      const mine = pairs.filter(b => b.none.map === map);
      const share = who =>
        sum(mine, b => b[who].held.us) /
        Math.max(
          1,
          sum(mine, b => total(b[who].held))
        );
      const list = gains.filter(g => g.map === map);
      return [
        map,
        {
          ...(list.length ? line(list) : {}),
          usShare: mine.length ? [share('none'), share('both')].map(v => +v.toFixed(2)) : null
        }
      ];
    })
  );
  const marks = {
    captures: { got: ratio(r => total(r.captures)), mark: '0.90 or more' },
    lost: { got: ratio(r => total(r.lost)), mark: '1.10 or less' },
    stall: { got: ratio(r => r.stall), mark: '1.10 or less' },
    flipFlops: {
      got: [sum(pairs, b => b.none.flipFlops), sum(pairs, b => b.both.flipFlops)],
      mark: '2 more at most'
    },
    flips: { got: [sum(pairs, b => b.none.flips), sum(pairs, b => b.both.flips)], mark: '2 more at most' },
    gain: { got: gain && gain.range, mark: 'all of it above 0' },
    noMapWorse: {
      got: maps.filter(m => perMap[m].range && perMap[m].range[1] < 0),
      mark: 'no map with all of its range below 0'
    },
    flights: {
      got: flew.filter(f => f.squads < 2 || f.squads > 4 || f.landed > f.squads).length,
      mark: 'none under 16 men or over 32'
    },
    untold: { got: sum(rows, r => r.untold), mark: 'no squad that landed without an order' },
    errors: { got: sum(rows, r => r.errors.length), mark: 'none' }
  };
  const ok = {
    captures: marks.captures.got >= 0.9,
    lost: marks.lost.got <= 1.1,
    stall: marks.stall.got <= 1.1,
    flipFlops: marks.flipFlops.got[1] <= marks.flipFlops.got[0] + 2,
    flips: marks.flips.got[1] <= marks.flips.got[0] + 2,
    gain: !!gain && gain.range[0] > 0,
    noMapWorse: !marks.noMapWorse.got.length,
    flights: !marks.flights.got,
    untold: !marks.untold.got,
    errors: !marks.errors.got
  };
  for (const k of Object.keys(marks)) marks[k].pass = ok[k];
  return {
    battles: pairs.length,
    gain,
    marks,
    perMap,
    flights: { asked: flights.length, flew: flew.length, took: flew.filter(f => f.took != null).length },
    ms: ['none', 'both'].map(who => +(sum(pairs, b => b[who].ms) / Math.max(1, pairs.length)).toFixed(3))
  };
}

module.exports = { judge, play, setup, RECORDS, PLAYED };

if (require.main === module) {
  const args = process.argv.slice(2);
  const value = name => args.find(a => a.startsWith('--' + name + '='))?.slice(name.length + 3);
  if (args[0] === '--judge') {
    const read = file => fs.readFileSync(file, 'utf8').trim().split('\n').map(JSON.parse);
    console.log(JSON.stringify(judge(args.slice(1).flatMap(read)), null, 1));
  } else {
    const [scenario, seed] = args[0].split(':');
    const extra = { search: value('with'), set: JSON.parse(value('set') || '{}') };
    console.log(JSON.stringify(play(scenario, +seed, args[1] || 'none', +(value('until') || 1200), extra)));
  }
}
