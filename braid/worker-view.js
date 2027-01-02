// Read the worker's snapshots into the local display copy. No clock stepping,
// worker startup or simulation decisions belong to this presentation module.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BraidWorkerView = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function setArr(dst, src) {
    if (!dst || !src) return;
    if (dst.set && src.length <= dst.length) dst.set(src);
  }
  // sim-worker.js listDelta: drop from the front, add at the end.
  function listApply(dst, d) {
    if (d.drop) dst.splice(0, d.drop);
    for (var k = 0; k < d.add.length; k++) dst.push(d.add[k]);
  }
  function fill(dst, src) {
    dst.length = 0;
    for (var k = 0; k < src.length; k++) dst.push(src[k]);
  }
  function simApply(b, m) {
    var rt = b.rt,
      firstNew = rt.n,
      k;
    for (k in m.f) setArr(rt.f[k], m.f[k]);
    for (k in m.i) setArr(rt.i[k], m.i[k]);
    for (k in m.rt) rt[k] = m.rt[k];
    // Ground and airborne arrivals both exist first in the worker.
    for (k = firstNew; k < rt.n; k++) rt.ids.set(rt.ext[k], k);
    if (m.reinforce && b.reinforce) Object.assign(b.reinforce, m.reinforce);
    for (var id in m.bodies) {
      var part = m.bodies[id],
        gone = part.__gone;
      if (gone) delete part.__gone;
      if (b.bodies[id]) Object.assign(b.bodies[id], part);
      else b.bodies[id] = part;
      if (gone) for (k = 0; k < gone.length; k++) delete b.bodies[id][gone[k]];
    }
    // Structured cloning changes object identity on every message. Rebind
    // the identities to this local roster for consecutive interpolation only.
    if (rt.flags?.g8Visibility) {
      if (!b.__localObservation) b.__localObservation = b.observationAt;
      const index = m.observer;
      const observer = b.bodies[rt.ext[index]];
      const frame = m.direct;
      const valid =
        observer && m.observer === rt.player && frame && frame.at === m.time && frame.epoch === rt.epoch;
      if (valid) {
        frame.observer = observer;
        for (const rows of [frame.live, frame.downed])
          for (const row of rows) row.generation = b.bodies[rt.ext[row.idx]];
      }
      b.observationAt = actor =>
        valid &&
        actor === observer &&
        actor.alive &&
        !actor.downed &&
        rt.player === index &&
        frame.epoch === rt.epoch &&
        frame.at === b.time
          ? frame
          : null;
    }
    listApply(b.marks, m.marks);
    if (m.traces) {
      if (!Array.isArray(rt.traces)) rt.traces = [];
      listApply(rt.traces, m.traces);
    }
    if (m.order) fill(b.order, m.order);
    b.__summary = m.summary;
    b.__metrics = m.metrics;
    b.__briefs = Object.assign(b.__briefs || {}, m.briefs);
    fill(b.effects, m.effects);
    fill(b.grenades, m.grenades);
    fill(b.smokes, m.smokes);
    if (m.mortar) b.mortar = m.mortar;
    if (m.sounds) {
      for (const e of m.sounds)
        if (!b.sounds.length || e.seq > b.sounds[b.sounds.length - 1].seq) b.sounds.push(e);
      if (b.sounds.length > 800) b.sounds.splice(0, b.sounds.length - 800);
    }
    Object.assign(b.stats, m.stats);
    for (k = 0; k < m.objectives.length && k < b.objectives.length; k++)
      Object.assign(b.objectives[k], m.objectives[k]);
    /* The clock: its getters are put on this copy once, and each tick only changes what they read. Defining
       them anew every tick changed the battle object's shape ten times a second, which costs every function
       that reads it (Ivan's iPhone, #1077: page-side sim 11-15 ms on slow frames). */
    var c = b.__clock;
    if (!c) {
      c = b.__clock = { t: 0, ended: false, winner: null };
      Object.defineProperty(b, 'time', { get: () => c.t, configurable: true });
      Object.defineProperty(b, 'ended', { get: () => c.ended, configurable: true });
      Object.defineProperty(b, 'winner', { get: () => c.winner, configurable: true });
    }
    c.t = m.time;
    c.ended = m.ended;
    c.winner = m.winner;
  }

  function clock(t) {
    var m = Math.floor(t / 60),
      sec = Math.floor(t - m * 60);
    return m + ':' + (sec < 10 ? '0' : '') + sec;
  }
  function forceOf(b, side) {
    var rt = b.rt;
    for (var i = 0; i < rt.n; i++) if (rt.i.kind[i] === 2 && rt.i.side[i] === side) return i;
    return -1;
  }
  function planWords(br) {
    var main = br.main;
    if (br.steps.length > 1) return 'Take ' + br.steps[0] + ' first, then ' + main + ', the main objective.';
    if (br.steps.length && br.steps[0] === main) return 'Take ' + main + ', the main objective, straight.';
    if (br.steps.length) return 'Hold ' + main + ' and take ' + br.steps[0] + '.';
    return 'Hold what we hold' + (br.held.length ? ' (' + br.held.join(', ') + ')' : '') + '.';
  }
  function triggerWords(br) {
    var w =
      br.trigger === 'onFirst'
        ? 'when the main effort is on ' + br.steps[0] + ', down to 60% or held up short of it'
        : br.trigger === 'now'
          ? 'now, to counterattack'
          : 'when the enemy is at an objective we hold';
    return w + ', or at 4:00';
  }
  function termWords(terms) {
    return terms
      .map(function (x) {
        if (x.obj == null)
          return x.time != null ? 'time ' + x.time : 'held +' + x.held + ', threat to it +' + x.threat;
        return (
          x.obj +
          ': value +' +
          x.value +
          ', way ' +
          x.travel +
          ', enemy ' +
          x.threat +
          (x.recon ? ', recon ' + x.recon.toFixed(2) : '') +
          (x.culminated ? ', culminated ' + x.culminated : '')
        );
      })
      .join(' · ');
  }
  // With simWorker the plans are in the worker, and so is the brief it sends (sim-worker.js briefsToSend).
  function briefOf(b, fi) {
    var T = b.tactics;
    return b.__briefs?.[fi] || (T && T.brief && fi >= 0 ? T.brief(b.rt, fi) : null);
  }
  function renderBrief(b, briefSide, briefSeen, el, row) {
    var out = el('brief');
    if (!out) return;
    var fi = forceOf(b, briefSide),
      br = briefOf(b, fi);
    el('briefUs').classList.toggle('active', briefSide === 0);
    el('briefGe').classList.toggle('active', briefSide === 1);
    // A re-brief not yet read on the tab: the tab says so.
    if (br && el('tab-brief').classList.contains('active')) briefSeen[briefSide] = br.rev;
    el('briefTabBtn').textContent = br && br.rev > briefSeen[briefSide] ? 'Brief •' : 'Brief';
    if (!br) {
      out.innerHTML =
        '<span class="muted">No plan: this battle runs objective allocation only (intention off).</span>';
      el('briefPlans').innerHTML = '';
      el('briefLog').innerHTML = '';
      return;
    }
    var barrage = br.barrage,
      cls = br.side,
      groups = {
        'main effort': [],
        supporting: [],
        garrison: [],
        holding: [],
        observe: [],
        'pull back': [],
        'defend in place': [],
        reserve: []
      },
      other = Object.create(null);
    br.orders.forEach(function (o) {
      // Unrecognized missions still belong in the brief, including their squads.
      var role = o.role || 'Unassigned',
        list = Object.prototype.hasOwnProperty.call(groups, role)
          ? groups[role]
          : other[role] || (other[role] = []);
      list.push(o.squad + (o.objective && role !== 'main effort' ? ' (' + o.objective + ')' : ''));
    });
    var extra = Object.keys(other)
      .map(function (role) {
        var label = role.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        return '<p><b>' + label + ':</b> ' + other[role].join(', ') + '.</p>';
      })
      .join('');
    var html =
      '<div class="brief"><p><b class="' +
      cls +
      '">' +
      br.side.toUpperCase() +
      ' general</b> · plan since ' +
      clock(br.committedAt) +
      ' (' +
      br.why +
      ')</p><p><b>Intent:</b> ' +
      planWords(br) +
      (br.steps.length > 1 ? ' Now on step ' + (Math.min(br.step, br.steps.length - 1) + 1) + ' of 2.' : '') +
      '</p><p><b>Main effort:</b> ' +
      (groups['main effort'].join(', ') || 'none yet') +
      (br.focus ? ' on ' + br.focus : '') +
      '.</p>' +
      (barrage
        ? (b.mortar ? '<p><b>Mortar support</b> · ' : '<p><b>Artillery</b> · ') +
          barrage.axis +
          ' · requested ' +
          clock(barrage.at) +
          (b.rt.t <= barrage.end
            ? ' · scheduled through ' + clock(barrage.end)
            : barrage.observedAt != null
              ? ' · report reviewed ' + clock(barrage.observedAt)
              : ' · awaiting a fresh report') +
          '.</p>'
        : '') +
      (groups.supporting.length
        ? '<p><b>Supporting:</b> ' + groups.supporting.join(', ') + ', where the allocation needs them.</p>'
        : '') +
      (groups.garrison.length
        ? '<p><b>Holding taken ground:</b> ' + groups.garrison.join(', ') + '.</p>'
        : '') +
      (groups.holding.length ? '<p><b>Holding ground:</b> ' + groups.holding.join(', ') + '.</p>' : '') +
      (groups.observe.length
        ? '<p><b>Observing:</b> ' + groups.observe.join(', ') + ', watching and reporting.</p>'
        : '') +
      (groups['pull back'].length
        ? '<p><b>Pulling back:</b> ' + groups['pull back'].join(', ') + ', bound by bound under cover.</p>'
        : '') +
      (groups['defend in place'].length
        ? '<p><b>Defending in place:</b> ' + groups['defend in place'].join(', ') + '.</p>'
        : '') +
      extra +
      '<p><b>Reserve:</b> ' +
      (!br.reserve
        ? 'none (fewer than four squads).'
        : !br.reserveAlive && !br.reserveOut
          ? br.reserve + ', lost before it was committed.'
          : br.reserveOut
            ? br.reserve + ' committed at ' + clock(br.reserveWhy.t) + ' (' + br.reserveWhy.why + ').'
            : br.reserve + ' by the HQ; it goes in ' + triggerWords(br) + '.') +
      '</p><p><b>Plans again if</b> ' +
      (br.steps.length
        ? 'the main effort culminates or is spent at ' +
          br.focus +
          ', the enemy there proves much stronger than believed, or an objective we hold is lost.'
        : 'an objective we hold is lost, or the enemy masses at another.') +
      '</p></div>';
    if (br.recon) {
      const r = br.recon;
      const axis = String(r.axis).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      html +=
        '<p><b>Air recon</b> · ' +
        axis +
        ' at ' +
        clock(r.observedAt) +
        ' · flag ' +
        r.owner +
        ' · activity ' +
        r.activity +
        ' · confidence ' +
        Math.ceil(r.confidence * 100) +
        '%</p>';
    }
    const review = br.courseChoice?.opportunity;
    if (review) {
      const esc = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const delay = t => (t == null ? 'outside window' : '+' + t + 's');
      const rows = review.rows.map(row => {
        if (row.reason) return esc(row.axis) + ' · ' + esc(row.reason);
        const gain = row.sooner
          .map(r => r.price + ' points at ' + delay(r.via) + ' vs direct ' + delay(r.direct))
          .join(', ');
        return (
          esc(row.axis) +
          ' first · ' +
          (gain || 'no earlier funding') +
          ' · travel difference ' +
          row.extraTravel +
          's · exposure difference ' +
          row.extraExposure +
          's'
        );
      });
      html +=
        '<p><b>Opportunity review</b> · ' +
        review.points +
        ' points at decision · ' +
        review.held +
        ' believed held. Capture and retention odds pending calibration.</p><p>' +
        (review.reason ? esc(review.reason) : rows.join('<br>')) +
        '</p>' +
        '<p>Assumes capture after five clear seconds and no losses or spending for up to two minutes. ' +
        'Earlier funding does not authorize a purchase or change orders.</p>';
    }
    out.innerHTML = html;
    el('briefPlans').innerHTML =
      '<table><tr><th>plan</th><th>score</th><th>on his beliefs</th></tr>' +
      br.considered
        .map(function (p, k) {
          return (
            '<tr><td>' +
            (k === 0 ? '<b>' + p.id + '</b>' : p.id) +
            (p.kept ? ' (kept +0.15)' : '') +
            '</td><td>' +
            p.score.toFixed(2) +
            '</td><td>' +
            termWords(p.terms) +
            '</td></tr>'
          );
        })
        .join('') +
      '</table>';
    el('briefLog').innerHTML = br.history
      .slice()
      .reverse()
      .map(function (h) {
        return row(clock(h.t), h.why + ' → ' + h.id + (h.kept ? '' : ' (new plan)'));
      })
      .join('');
  }

  return { simApply, briefOf, renderBrief };
});
