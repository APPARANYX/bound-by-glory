/* simWorker (Ivan 2026-12-20, after the iPhone hitch census on #1074): the battle simulation in a background
 * thread. On a phone one tick costs 25-45 ms, and on the page's own thread it landed in one frame ten times a
 * second. Here it runs off that thread, and after every tick it posts what the Lab draws from; lab.js copies
 * that into its own copy of the battle (made from the same options, so terrain and roster match) and draws.
 * Stage 1: the map view only (no played soldier, no A/B). lab.js ?simWorker=1 turns it on.
 *
 * Messages in: {cmd:'init', scripts:[urls], opts}, {cmd:'run', running, speed}. Out: {type:'ready'},
 * {type:'snap', ...} once per tick, {type:'error', message}. */
/* global importScripts, BraidWorld */
'use strict';
var battle = null,
  running = false,
  speed = 1,
  acc = 0,
  last = 0,
  timer = 0,
  /* Ticks posted and not yet taken in by lab.js (it acks each frame). The worker stays at most AHEAD ticks in
     front of the page, so a slow page never builds a backlog (Kit, #1076 7880273509: at 16x a pause drained
     200 s of queued ticks) and pause stops within a tick or two. */
  inflight = 0,
  AHEAD = 2,
  sentOrder = -1,
  sentSound = 0,
  sentMarks = [], // the marks lab.js holds, in order (world.js only pushes at the end and shifts at the start)
  // The runtime's own data the Lab reads, directly or through intent/beliefs/objective/explain on its copy.
  RT_KEYS = [
    'n',
    't',
    'ext',
    'actionName',
    'orders',
    'objBelief',
    'traces',
    'tr',
    'objectives',
    'mailHeap',
    'decisions',
    // stage 2: the played soldier's state, and whose decisions are recorded
    'player',
    'playerThrow',
    'playerSmoke',
    'playerSteady',
    'playerElev',
    'playerFast',
    'playerEvenCrawl',
    'playerRoll',
    'inspect'
  ],
  // What lab.js may do to this battle (stage 2). inspect is a field, the rest are Runtime methods.
  CALLS = { possess: 1, release: 1, playerInput: 1, steerDrop: 1, inspect: 1 };

// A list that only grows at the end and drops from the front (marks, rt.traces): what lab.js drops and adds.
function listDelta(list, sent) {
  var lastRef = sent.length ? sent[sent.length - 1] : null,
    idx = lastRef ? list.lastIndexOf(lastRef) : -1,
    keep = idx + 1,
    out = { drop: idx < 0 ? sent.length : sent.length - keep, add: list.slice(keep) };
  return { delta: out, sent: list.slice() };
}
function marksDelta(marks) {
  var d = listDelta(marks, sentMarks);
  sentMarks = d.sent;
  return d.delta;
}
/* Stage 3, fewer bytes a tick: a dead man whose record has not changed since it was last sent is left out
   (late in a battle a third of the roster), and the runtime's belief tracks and decision log (rt.tr,
   rt.decisions, ~100 KB) go only while someone is inspected or played, the only times lab.js reads them. */
/* Per field: a man's record goes with only the fields that changed since it was last sent (most of a soldier's
   ~60 fields hold still from tick to tick), so lab.js decodes and throws away far less each tick; a field that
   went away is named in __gone. A dead man who has settled sends nothing. */
var sentBody = Object.create(null), // id -> { field: JSON last sent }
  sentTraces = [];
var sentF = Object.create(null),
  sentI = Object.create(null),
  sentBriefs = Object.create(null); // hq -> JSON last sent
// A copy of arr[0..n) if it differs from what was last sent for this key, else null.
function changed(sent, key, arr, n) {
  var was = sent[key];
  if (was && was.length === n) {
    var same = true;
    for (var q = 0; q < n; q++)
      if (was[q] !== arr[q] && !(was[q] !== was[q] && arr[q] !== arr[q])) {
        same = false;
        break;
      }
    if (same) return null;
  }
  var copy = arr.slice(0, n);
  sent[key] = copy.slice();
  return copy;
}
function bodiesToSend(bodies, player) {
  var out = {};
  for (var id in bodies) {
    var m = bodies[id],
      was = sentBody[id],
      part = null,
      k,
      j;
    if (!was) {
      was = sentBody[id] = Object.create(null);
      part = {};
    }
    for (k in m) {
      // A Set always stringifies to {}. Track its members for the landed
      // player's sight changes, while still sending the original Set.
      j = JSON.stringify(m.idx === player && m[k] instanceof Set ? Array.from(m[k]) : m[k]);
      if (j === undefined) j = 'u';
      if (was[k] === j) continue;
      was[k] = j;
      (part || (part = {}))[k] = m[k];
    }
    for (k in was) {
      if (k in m) continue;
      delete was[k];
      part = part || {};
      (part.__gone || (part.__gone = [])).push(k);
    }
    if (part) out[id] = part;
  }
  return out;
}
/* Each general's brief, finished here: it reads his plans and ledgers, which stay in the worker (on lab.js's own
   copy they stay as they were at the start). Only a brief with something new in it goes; its clock alone is not. */
function briefsToSend(b) {
  var out = {};
  (b.rt.plans || []).forEach(function (plan, hq) {
    var brief = b.tactics.brief(b.rt, hq),
      j = JSON.stringify(Object.assign({}, brief, { t: 0 }));
    if (sentBriefs[hq] === j) return;
    sentBriefs[hq] = j;
    out[hq] = brief;
  });
  return out;
}
function snapshot() {
  var b = battle,
    rt = b.rt,
    f = {},
    i = {},
    rtx = {},
    objs = b.objectives.map(function (o) {
      return Object.assign({}, o);
    }),
    k;
  // Only the runtime arrays that changed since last sent (many fields hold still, e.g. a dead man's).
  for (k in rt.f) if ((f[k] = changed(sentF, k, rt.f[k], rt.n)) === null) delete f[k];
  for (k in rt.i) if ((i[k] = changed(sentI, k, rt.i[k], rt.n)) === null) delete i[k];
  var detail = rt.inspect >= 0 || rt.player >= 0;
  RT_KEYS.forEach(function (key) {
    if (key === 'traces' || (!detail && (key === 'tr' || key === 'decisions'))) return;
    if (Object.prototype.hasOwnProperty.call(rt, key) && typeof rt[key] !== 'function') rtx[key] = rt[key];
  });
  var td = listDelta(rt.traces || [], sentTraces);
  sentTraces = td.sent;
  // Parent arrays change on arrivals and transfers. Ship the matching child lists
  // only on these ticks so their ordering remains identical to the simulation.
  if (i.parent) rtx.children = rt.children.slice(0, rt.n);
  // Sequence numbers handle multiple snapshots per tick and lag-test skips.
  var first = b.sounds.length;
  while (first && b.sounds[first - 1].seq > sentSound) first--;
  var sounds = b.sounds.slice(first);
  if (sounds.length) sentSound = sounds[sounds.length - 1].seq;
  var orderLen = sentOrder;
  sentOrder = b.order.length;
  return {
    type: 'snap',
    time: b.time,
    ended: b.ended,
    winner: b.winner,
    f: f,
    i: i,
    rt: rtx,
    briefs: briefsToSend(b),
    bodies: bodiesToSend(b.bodies, rt.steerDrop || rt.flags.g8Visibility ? rt.player : -1),
    ...(rt.flags.g8Visibility && rt.player >= 0
      ? { observer: rt.player, direct: b.observationAt(b.bodies[rt.ext[rt.player]]) }
      : {}),
    traces: td.delta,
    marks: marksDelta(b.marks),
    effects: b.effects,
    grenades: b.grenades,
    smokes: b.smokes,
    stats: b.stats,
    ...(b.mortar ? { mortar: b.mortar } : {}),
    ...(sounds.length ? { sounds } : {}),
    ...(b.reinforce ? { reinforce: { sides: b.reinforce.sides, posts: b.reinforce.posts } } : {}),
    objectives: objs,
    order: b.order.length !== orderLen ? b.order : null, // new men (respawns) only
    // The panel reads these, and on lab.js's copy they would read its own (never stepped) world state.
    summary: b.summary(),
    metrics: b.metrics()
  };
}
function tick() {
  timer = 0;
  if (!battle || !running || battle.ended) return;
  var now = Date.now();
  acc += Math.min(0.12, (now - last) / 1000) * speed;
  last = now;
  var steps = 0;
  while (acc >= battle.dt && steps < 100 && !battle.ended && inflight < AHEAD) {
    battle.step();
    acc -= battle.dt;
    steps++;
    try {
      self.postMessage(snapshot());
      inflight++;
    } catch (err) {
      self.postMessage({ type: 'error', message: 'snapshot: ' + (err && err.message) });
      running = false;
      return;
    }
  }
  if (inflight >= AHEAD) {
    acc = Math.min(acc, battle.dt); // waiting on the page: no time owed beyond one tick
    return; // the next ack starts the loop again
  }
  timer = setTimeout(tick, Math.max(4, Math.round(((battle.dt - acc) * 1000) / Math.max(0.25, speed))));
}
self.onmessage = function (e) {
  var m = e.data || {};
  try {
    if (m.cmd === 'init') {
      if (!battle) importScripts.apply(self, m.scripts || []);
      battle = BraidWorld.createBattle(m.opts);
      sentMarks = [];
      sentTraces = [];
      sentBody = Object.create(null);
      sentF = Object.create(null);
      sentI = Object.create(null);
      sentBriefs = Object.create(null);
      sentOrder = -1;
      sentSound = 0;
      acc = 0;
      inflight = 0;
      running = false;
      self.postMessage({ type: 'ready', time: battle.time });
    } else if (m.cmd === 'call') {
      if (battle && CALLS[m.fn] && (m.fn !== 'steerDrop' || battle.rt.steerDrop)) {
        if (m.fn === 'inspect') battle.rt.inspect = m.args[0];
        else battle.rt[m.fn].apply(battle.rt, m.args || []);
      }
    } else if (m.cmd === 'ack') {
      inflight = Math.max(0, inflight - (m.n || 0));
      if (running && !timer) {
        last = Date.now();
        tick();
      }
    } else if (m.cmd === 'skip') {
      /* lagTest (Ivan 2026-12-20): run the battle to m.to as fast as it goes, drawing nothing, then send one tick.
         The deltas stay right across the gap (listDelta drops what went and adds what came; bodies and arrays
         by field). Steps in 200 ms chunks, so a stop or a new message is never held up long. */
      if (timer) clearTimeout(timer);
      timer = 0;
      running = false;
      var t0 = Date.now(),
        from = battle.time;
      (function chunk() {
        var end = Date.now() + 200;
        while (!battle.ended && battle.time < m.to && Date.now() < end) battle.step();
        if (!battle.ended && battle.time < m.to) {
          self.postMessage({ type: 'skipping', time: battle.time });
          return void setTimeout(chunk, 0);
        }
        self.postMessage(snapshot());
        inflight++;
        self.postMessage({ type: 'skipped', from: from, time: battle.time, ms: Date.now() - t0 });
      })();
    } else if (m.cmd === 'run') {
      running = !!m.running;
      speed = m.speed || 1;
      last = Date.now();
      if (running && !timer) tick();
    }
  } catch (err) {
    self.postMessage({ type: 'error', message: (err && err.stack) || String(err) });
  }
};
