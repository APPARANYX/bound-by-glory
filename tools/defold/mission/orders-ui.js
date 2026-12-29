// Orders use the map's normal camera, undo stack, touch gestures and file commands.
const ordersUI = (() => {
  const S = ScenarioOrders,
    colors = ['#e5b355', '#55d8b3', '#ff9482', '#7ac4ff', '#cba6ff'];
  let tab = 'orders',
    selection = '',
    index = -1,
    placing = '',
    insert = -1,
    active = '',
    seq = 0;
  const data = () => mission.plan;
  const us = () => S.units(mission);
  const sets = () => [...us(), ...data().groups];
  const current = () => data()[tab]?.find?.(a => a.id === selection);
  const route = () => tab === 'orders' && current();
  const id = () => {
    let k;
    do {
      k = 's' + ++seq;
    } while (JSON.stringify(mission).includes('"' + k + '"'));
    return k;
  };
  const opts = items => Object.fromEntries(items.map(o => [o.id, o.name || o.id]));
  const b = (label, k, v = '', cls = '') =>
    '<button class="' +
    cls +
    '" data-do="scenario" data-s="' +
    k +
    '" data-v="' +
    html(v) +
    '">' +
    html(label) +
    '</button>';
  const input = (title, k, value, type = 'text', extra = '') =>
    '<label>' +
    html(title) +
    '<input data-sc="' +
    k +
    '" type="' +
    type +
    '" value="' +
    html(value) +
    '" ' +
    extra +
    '></label>';
  const num = (title, k, v, lo = 0, hi = mission.size) =>
    input(title, k, v, 'number', 'min="' + lo + '" max="' + hi + '" step="any"');
  const select = (title, k, v, choices) =>
    '<label>' +
    html(title) +
    '<select data-sc="' +
    k +
    '">' +
    Object.entries(choices)
      .map(
        ([key, label]) =>
          '<option value="' +
          html(key) +
          '" ' +
          (key === v ? 'selected' : '') +
          '>' +
          html(label) +
          '</option>'
      )
      .join('') +
    '</select></label>';
  const toggle = (title, k, v) =>
    '<label class="choice"><input type="checkbox" data-sc="' +
    k +
    '" ' +
    (v ? 'checked' : '') +
    '>' +
    html(title) +
    '</label>';
  const change = fn => {
    const m = structuredClone(mission);
    fn(
      m.plan,
      m.plan[tab]?.find?.(v => v.id === selection)
    );
    return commit(m, { paint: false });
  };
  const color = k => {
    const p = data(),
      g = p.groups.find(g => g.id === k || g.members.includes(k));
    return (
      g?.color ||
      colors[
        Math.max(
          0,
          us().findIndex(u => u.id === k)
        ) % colors.length
      ]
    );
  };
  const targets = () => sets().find(u => u.id === active);
  function choose(k, v) {
    tab = k;
    selection = v || '';
    index = insert = -1;
    placing = '';
    if (route()) active = current().target;
  }
  function open() {
    if (mission.version === 1 && !commit(S.upgrade(mission))) return;
    if (sel >= 0 && ['us', 'ge'].includes(mission.objects[sel]?.type)) active = mission.objects[sel].uid;
    if (!targets()) active = us()[0]?.id || '';
    choose('orders', data().orders.find(o => o.target === active)?.id);
    setTool('orders', -1, true);
  }
  const eventRefs = (c, o) => {
    const p = data(),
      list = {
        enter: p.zones,
        leave: p.zones,
        engineer: p.jobs,
        removed: p.jobs.filter(j => !j.marker),
        group: p.groups,
        previous: p.orders.filter(v => v !== o),
        reach: p.orders.flatMap(v => v.points.map((a, i) => ({ id: a.id, name: v.name + ' / ' + (i + 1) })))
      };
    list.loss = list.capture = objects('objective').map((a, i) => ({
      id: a.uid,
      name: a.name || 'Objective ' + (i + 1)
    }));
    return list[c.event];
  };
  const playsTrack = o => o.action === 'once' || o.action === 'loop';
  const musicLabel = o => S.actions[o.action] + (playsTrack(o) ? ' · ' + S.tracks[o.track] : '');
  function conditions(o) {
    let out =
      '<h3>Start when</h3>' + select('Conditions', 'logic', o.logic, { all: 'ALL · AND', any: 'ANY · OR' });
    const names = [];
    o.when.forEach((c, i) => {
      const refs = eventRefs(c, o),
        key = 'when.' + i + '.',
        name = refs?.find(r => r.id === c.ref)?.name;
      const unit = us().find(u => u.id === c.unit);
      names.push(
        html(
          [S.events[c.event], unit?.name, name, c.event === 'time' ? c.seconds + 's' : '']
            .filter(Boolean)
            .join(' · ')
        )
      );
      out += '<section>' + select('Event ' + (i + 1), key + 'event', c.event, S.events);
      if (c.event === 'time') out += num('Seconds', key + 'seconds', c.seconds, 0, 1800);
      if (['enter', 'leave', 'reach'].includes(c.event))
        out += select('Unit', key + 'unit', c.unit, { '': 'Choose a unit', ...opts(us()) });
      if (refs) out += select('Source', key + 'ref', c.ref, { '': 'Choose source', ...opts(refs) });
      out += b('Remove condition', 'unwhen', i, 'flat') + '</section>';
    });
    return (
      out +
      b('+ Condition', 'when') +
      num('Delay (seconds)', 'delay', o.delay, 0, 1800) +
      '<div class="chain">' +
      (names.length ? names.join(o.logic === 'all' ? ' <b>AND</b> ' : ' <b>OR</b> ') : 'Ready') +
      '<br>↓ ' +
      (o.delay ? o.delay + 's' : '') +
      '<br><strong>' +
      html(o.name) +
      '</strong><br>↓<br>' +
      html(tab === 'music' ? musicLabel(o) : targets()?.name || 'Select target') +
      '</div>'
    );
  }
  function points(o) {
    let h =
      '<h3>' +
      (route() ? 'Waypoints' : 'Vertices') +
      '</h3><small>Click map to append. Drag numbered points. Select a row to insert after it.</small>';
    o.points.forEach((v, i) => {
      h +=
        '<div class="scrow">' +
        b(i + 1 + ' · ' + round(v.x) + ' / ' + round(v.z), 'point', i, index === i ? 'on' : '') +
        b('↑', 'up', i) +
        b('↓', 'down', i) +
        b('×', 'remove', i) +
        '</div>';
    });
    const a = o.points[index],
      k = 'points.' + index + '.';
    if (a)
      h +=
        '<section>' +
        num('East', k + 'x', a.x) +
        num('North', k + 'z', a.z) +
        (route() ? num('Arrival radius', k + 'near', a.near, 1, 20) : '') +
        b(insert >= 0 ? 'Cancel insert' : 'Insert after ' + (index + 1), 'insert') +
        '</section>';
    return h;
  }
  function settings() {
    const p = data().policy;
    let h =
      toggle('Air support', 'air', p.air) +
      select('Vehicle roster', 'roster', p.roster, { fixed: 'Fixed', dynamic: 'Dynamic' });
    h +=
      p.roster === 'dynamic'
        ? toggle('Replace vehicles', 'replacements', p.replacements)
        : '<small>Fixed rosters have no replacements.</small>';
    for (const k of ['us', 'ge'])
      h +=
        '<section><h3>' +
        k.toUpperCase() +
        '</h3>' +
        toggle('Respawn squads', k + '.respawn', p[k].respawn) +
        num('Reinforcements', k + '.pool', p[k].pool, 0, 128) +
        num('Respawn delay (s)', k + '.delay', p[k].delay, 0, 600) +
        toggle('Objective income', k + '.income', p[k].income) +
        '</section>';
    return (
      h +
      num('Duration (s)', 'map.duration', mission.duration, 60, 1800) +
      select('Victory', 'map.victory', mission.victory, {
        points: 'Points',
        us: 'US takes all',
        ge: 'Germany takes all'
      })
    );
  }
  function details() {
    const p = data(),
      o = current(),
      tabs = {
        orders: 'Routes',
        vehicles: 'Vehicles',
        groups: 'Groups',
        zones: 'Sectors',
        jobs: 'Work',
        policy: 'Rules',
        music: 'Music'
      };
    let h =
      '<div class="cap"><h2>ORDERS &amp; TRIGGERS</h2>' +
      b('Done', 'done') +
      '</div><div class="scTabs">' +
      Object.entries(tabs)
        .map(([k, title]) => b(title, 'tab', k, tab === k ? 'on' : ''))
        .join('') +
      '</div>';
    if (tab === 'orders') {
      const who = targets();
      h += select('Vehicle, squad or group', 'targetUnit', active, { '': 'Select target', ...opts(sets()) });
      if (who && !who.members) h += toggle('General control', 'general', p.general.includes(active));
      h += '<small>Individual orders override group routes. Unassigned units follow their general.</small>';
      p.orders
        .filter(a => a.target === active)
        .forEach((a, i) => {
          h +=
            '<div class="scrow">' +
            b(i + 1 + ' · ' + a.name, 'select', a.id, a === o ? 'on' : '') +
            b('↑', 'earlier', a.id) +
            b('↓', 'later', a.id) +
            '</div>';
        });
      h += b('+ Order', 'add');
      for (const a of p.orders)
        if (!sets().some(t => t.id === a.target))
          h += b('Missing target · ' + a.name, 'select', a.id, 'danger');
    } else if (tab === 'music') {
      h += '<small>Each cue fires once. When cues fire together, the last one in the list wins.</small>';
      for (const cue of p.music)
        h +=
          '<div class="scrow">' +
          b(cue.name + ' · ' + musicLabel(cue), 'select', cue.id, cue === o ? 'on' : '') +
          b('↑', 'earlier', cue.id) +
          b('↓', 'later', cue.id) +
          '</div>';
      h += b('+ Music cue', 'add');
    } else if (tab === 'policy') h += settings();
    else {
      h += select(tabs[tab], 'select', selection, { '': 'Select…', ...opts(p[tab]) });
      h += b(
        placing
          ? 'Cancel placement'
          : { vehicles: '+ Place vehicle', groups: '+ Group', zones: '+ Draw sector', jobs: '+ Place site' }[
              tab
            ],
        'add'
      );
      if (placing) h += '<small>Click the map to place.</small>';
    }
    if (o) {
      h += '<hr>' + input('Name', 'name', o.name);
      if (tab === 'orders') {
        h +=
          select('Assign to', 'target', o.target, { '': 'Choose unit or group', ...opts(sets()) }) +
          select('Order', 'mode', o.mode, S.modes) +
          toggle('Resume after interruption', 'resume', o.resume);
        if (!['hold', 'home', 'wait'].includes(o.mode)) h += points(o);
        h += conditions(o);
      }
      if (tab === 'music') {
        h +=
          select('Who hears it', 'side', o.side, { both: 'Both sides', us: 'US', ge: 'Germany' }) +
          select('Playback', 'action', o.action, S.actions);
        if (playsTrack(o)) h += select('Soundtrack', 'track', o.track, S.tracks);
        else
          h +=
            '<small>Applies to the current mission track. If nothing is playing, the cue stays silent.</small>';
        h +=
          '<small>For unit, group or order events, choose the matching side. Work events are US only.</small>' +
          conditions(o);
      }
      if (tab === 'vehicles') {
        h +=
          select('Faction', 'side', o.side, { us: 'US', ge: 'Germany' }) +
          select('Vehicle', 'kind', o.kind, Object.fromEntries(S.kinds[o.side].map(k => [k, k]))) +
          b('Edit route', 'route', o.id);
      }
      if (tab === 'vehicles' || tab === 'jobs') {
        h += num('East', 'x', o.x) + num('North', 'z', o.z) + num('Heading (°)', 'angle', o.angle, -360, 360);
        if (tab === 'jobs')
          h +=
            toggle('Task marker only', 'marker', o.marker) +
            num('Seconds', 'seconds', o.seconds, 0.5, 60) +
            num('Obstacle length', 'length', o.length, 1, 32) +
            '<small>US field work · use the in-game work control at the site.</small>';
      }
      if (tab === 'groups' || tab === 'zones') {
        const group = tab === 'groups';
        if (group)
          h += input('Route color', 'color', o.color, 'color') + b('Edit group route', 'route', o.id);
        else h += select('Boundary', 'mode', o.mode, S.limits) + points(o);
        h += '<h3>' + (group ? 'Members' : 'Applies to') + '</h3>';
        for (const u of group ? us() : sets())
          h += toggle(u.name, 'member.' + u.id, (group ? o.members : o.targets).includes(u.id));
      }
      h += '<div class="scrow">' + b('Duplicate', 'clone') + b('Delete', 'delete', '', 'danger') + '</div>';
    }
    h +=
      '<hr>' +
      b('Check scenario', 'check') +
      b('Load four crossings', 'example') +
      '<small>Opens a copy of The Shingle. Undo restores this map.</small>';
    panel.innerHTML = '<div class="sc">' + h + '</div>';
    $('editChip').hidden = false;
    $('editChip').querySelector('button').textContent = 'Orders';
    $('hint').textContent =
      tab === 'music'
        ? 'Choose a track, playback and trigger in Music'
        : placing
          ? 'Click to place · Esc to stop'
          : insert >= 0
            ? 'Click to insert waypoint'
            : 'Click to add · Drag to move · Space + drag to pan';
  }
  function act(k, v) {
    const o = current(),
      i = Number(v),
      p = data();

    if (k === 'done') return setTool('select');
    if (['tab', 'select', 'route', 'targetUnit'].includes(k)) panel.scrollTop = 0;
    if (k === 'check') {
      const errors = E.validate(mission);
      return message(
        errors.length ? 'CHECK SCENARIO' : 'READY TO PLAY',
        errors.join(' ') || 'All routes and references passed. Choose Play to deploy.'
      );
    }
    if (k === 'example') {
      adopt(crossingsExample);
      active = mission.plan.vehicles[0].id;
      open();
      resetView(true);
      redraw();
      return;
    }
    if (k === 'tab') {
      choose(v, v === 'orders' ? p.orders.find(a => a.target === active)?.id : p[v]?.[0]?.id);
    }
    if (k === 'select') choose(tab, v);
    if (k === 'route' || k === 'targetUnit') {
      active = v;
      choose('orders', p.orders.find(a => a.target === active)?.id);
    }
    if (k === 'add') {
      if (['vehicles', 'jobs'].includes(tab)) {
        placing = placing ? '' : tab;
        closeSides();
      } else {
        if (tab === 'orders' && !targets()) return toast('Choose a unit or group first.');
        const a = {
          id: id(),
          name:
            { groups: 'Group', zones: 'Sector', orders: 'Route', music: 'Cue' }[tab] +
            ' ' +
            (p[tab].length + 1)
        };
        if (tab === 'groups')
          Object.assign(a, { members: [], color: colors[p.groups.length % colors.length] });
        if (tab === 'music') Object.assign(a, { action: 'once', track: '01', when: [{ event: 'start' }] });
        if (tab === 'orders') Object.assign(a, { target: active, mode: 'follow', points: [] });
        if (tab === 'zones') Object.assign(a, { mode: 'watch', targets: [], points: [] });
        if (
          change(q => {
            q[tab].push(a);
            if (tab === 'orders') q.general = q.general.filter(x => x !== active);
          })
        )
          choose(tab, a.id);
      }
    }
    if (k === 'delete' && o) {
      change(q => {
        q[tab] = q[tab].filter(a => a.id !== o.id);
        q.general = q.general.filter(x => x !== o.id);
        for (const g of q.groups) g.members = g.members.filter(x => x !== o.id);
        for (const z of q.zones) z.targets = z.targets.filter(x => x !== o.id);
      });
      choose(tab);
    }
    if (k === 'clone' && o) {
      const copy = structuredClone(o);
      copy.id = id();
      copy.name += ' copy';
      if (route()) for (const a of copy.points) a.id = id();
      if (copy.x != null) copy.x = Math.min(mission.size - 5, copy.x + 12);
      if (change(q => q[tab].push(copy))) choose(tab, copy.id);
    }
    if (k === 'earlier' || k === 'later')
      change(q => {
        const items = q[tab],
          a = items.find(t => t.id === v),
          list = tab === 'music' ? items : items.filter(t => t.target === active),
          j = items.indexOf(a),
          l = items.indexOf(list[list.indexOf(a) + (k === 'earlier' ? -1 : 1)]);
        if (l >= 0) [items[j], items[l]] = [items[l], a];
      });
    if (k === 'point') {
      index = i;
      insert = -1;
      const a = o.points[i];
      cam.x = a.x;
      cam.z = a.z;
      constrain();
    }
    if (k === 'insert') {
      insert = insert < 0 ? index + 1 : -1;
      closeSides();
    }
    if (k === 'up' || k === 'down' || k === 'remove') {
      const j = clamp(i + (k === 'up' ? -1 : 1), 0, o.points.length - 1);
      change((q, a) => {
        const t = a.points.splice(i, 1)[0];
        if (k !== 'remove') a.points.splice(j, 0, t);
      });
      index = k === 'remove' ? -1 : j;
      insert = -1;
    }
    if (k === 'when' || k === 'unwhen')
      change((q, a) => (k === 'when' ? a.when.push({ event: 'start' }) : a.when.splice(i, 1)));
    refresh(false);
  }
  function property(el) {
    const k = el.dataset.sc,
      v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value;
    if (['select', 'targetUnit'].includes(k)) return act(k, v);
    if (el.type === 'number' && (!el.validity.valid || !el.value)) {
      toast('Check the number');
      return details();
    }
    if (k === 'target') {
      if (v) {
        active = v;
        change((p, o) => (o.target = v));
      } else details();
      return;
    }
    if (k.startsWith('map.')) {
      commit({ ...mission, [k.slice(4)]: v }, { paint: false });
      return;
    }
    change((p, o) => {
      if (k === 'general' || k.startsWith('member.')) {
        const a = k === 'general' ? p.general : o.members || o.targets,
          key = k === 'general' ? active : k.slice(7);
        if (v) a.push(key);
        else if (a.includes(key)) a.splice(a.indexOf(key), 1);
        return;
      }
      const keys = k.split('.'),
        leaf = keys.pop(),
        obj = keys.reduce((a, t) => a[t], tab === 'policy' ? p.policy : o);
      obj[leaf] = v;
      if (leaf === 'event') {
        obj.ref = '';
        obj.unit = '';
        obj.seconds = 0;
      }
      if (k === 'side' && tab === 'vehicles') o.kind = S.kinds[v][0];
      if (k === 'mode' && tab === 'orders') {
        if (['hold', 'home', 'wait'].includes(v)) o.points = [];
        if (v === 'move') o.points = o.points.slice(0, 1);
        index = insert = -1;
      }
    });
  }
  function draw() {
    const p = data(),
      o = current(),
      units = us(),
      paths = new Map();
    const drag = gesture?.mode === 'scenario' && gesture.preview ? gesture : null;
    const pt = a => {
      const moving =
        drag && ((drag.entity === a.id && a.id) || (drag.i != null && o?.points?.[drag.i] === a));
      const v = moving ? drag.preview : a;
      return xy(v.x, v.z);
    };
    function dot(a, n, c, r = 9) {
      const [x, y] = pt(a);
      circle(x, y, r);
      g.fillStyle = c;
      g.fill();
      g.strokeStyle = '#101b1e';
      g.lineWidth = 2;
      g.stroke();
      g.fillStyle = '#13201c';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = 'bold 11px sans-serif';
      g.fillText(n, x, y + 0.5);
    }
    function arrow(a, b, c, selected) {
      const [x, y] = pt(a),
        [u, v] = pt(b);
      g.save();
      g.strokeStyle = c;
      g.fillStyle = c;
      g.lineWidth = selected ? 3 : 1.8;
      line(x, y, u, v);
      if (Math.hypot(u - x, v - y) > 24) {
        g.translate((x + u) / 2, (y + v) / 2);
        g.rotate(Math.atan2(v - y, u - x));
        g.beginPath();
        g.moveTo(6, 0);
        g.lineTo(-5, -5);
        g.lineTo(-5, 5);
        g.closePath();
        g.fill();
      }
      g.restore();
    }
    g.save();
    for (const z of p.zones) {
      if (!z.points.length) continue;
      const c = z.mode === 'exclude' ? '#ff8473' : z.targets.length ? color(z.targets[0]) : '#a6d9ff';
      g.beginPath();
      z.points.forEach((a, i) => (i ? g.lineTo(...pt(a)) : g.moveTo(...pt(a))));
      g.closePath();
      g.fillStyle = c + '27';
      g.fill();
      g.strokeStyle = c;
      g.lineWidth = z === o ? 3 : 2;
      g.setLineDash([7, 4]);
      g.stroke();
      g.setLineDash([]);
      const [x, y] = pt(z.points[0]);
      label(z.name + ' / ' + S.limits[z.mode], x, y - 18, undefined, c);
      if (z === o) z.points.forEach((a, i) => dot(a, i + 1, i === index ? '#fff' : c));
    }
    for (const a of p.orders) {
      const group = p.groups.find(t => t.id === a.target),
        who = units.filter(t => (group ? group.members.includes(t.id) : t.id === a.target));
      const c = color(a.target),
        chosen = a === o;
      if (chosen) {
        const dest = a.points[0] || who[0];
        if (dest)
          for (const condition of a.when) {
            const ref = condition.ref;
            const origin =
              p.jobs.find(t => t.id === ref) ||
              p.zones.find(t => t.id === ref)?.points[0] ||
              objects('objective').find(t => t.uid === ref) ||
              p.orders.find(t => t.id === ref)?.points.at(-1) ||
              p.orders.flatMap(t => t.points).find(t => t.id === ref);
            if (!origin) continue;
            g.save();
            g.setLineDash([3, 5]);
            arrow(origin, dest, '#fff4b6', true);
            g.restore();
          }
      }
      g.globalAlpha = chosen ? 1 : a.target === active ? 0.9 : 0.64;
      let points = a.points;
      if (a.mode === 'home' && who.length) points = [who[0]];
      if (!points.length) continue;
      for (const u of who) {
        const start = paths.get(u.id) || u;
        arrow(start, points[0], c, chosen);
        paths.set(u.id, points.at(-1));
      }
      for (let i = 1; i < points.length; i++) arrow(points[i - 1], points[i], c, chosen);
      if (a.mode === 'loop') arrow(points.at(-1), points[0], c, chosen);
      points.forEach((v, i) => dot(v, i + 1, chosen && index === i ? '#fff' : c, chosen ? 11 : 8));
    }
    g.globalAlpha = 1;
    p.vehicles.forEach((v, i) => {
      const [x, y] = pt(v);
      g.save();
      g.translate(x, y);
      g.rotate((v.angle * Math.PI) / 180);
      g.fillStyle = color(v.id);
      g.strokeStyle = '#111e19';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, -18);
      g.lineTo(9, 0);
      g.lineTo(-9, 0);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();
      dot(v, 'V' + (i + 1), v === o || v.id === active ? '#fff' : color(v.id), 12);
    });
    for (const a of p.jobs) {
      const [x, y] = pt(a);
      if (!a.marker) {
        g.save();
        g.translate(x, y);
        g.rotate((a.angle * Math.PI) / 180);
        g.fillStyle = '#ffae6a';
        g.fillRect((-a.length * scale()) / 2, -2, a.length * scale(), 4);
        g.restore();
      }
      dot(a, 'W', '#ffc37f');
      label(a.name, x, y - 18);
    }
    for (const u of units)
      if (u.squad && u.id === active) {
        circle(...pt(u), 20);
        g.lineWidth = 3;
        g.strokeStyle = color(u.id);
        g.stroke();
      }
    g.restore();
  }
  function begin(x, y) {
    if (tab === 'music') return {};
    const o = current(),
      near = a => {
        const [u, v] = xy(a.x, a.z);
        return Math.hypot(x - u, y - v) < (coarse() ? 17 : 12);
      };
    if (placing) return {};
    const i = o?.points?.findIndex(near) ?? -1;
    if (i >= 0 && insert < 0) return { i };
    if (tab === 'zones' || insert >= 0) return {};
    const a = [...data().jobs, ...us()].find(near);
    if (a) return { entity: a.id };
    return {};
  }
  function finish(a, p) {
    if (tab === 'music') return;
    const o = current();
    if (placing) {
      const vehicle = placing === 'vehicles',
        key = id(),
        item = { ...p, id: key, name: (vehicle ? 'Vehicle ' : 'Work ') + (data()[placing].length + 1) };
      if (vehicle) Object.assign(item, { side: 'us', kind: S.kinds.us[0] });
      if (change(q => q[placing].push(item))) {
        if (vehicle) active = key;
        choose(tab, key);
      }
    } else if (a.i != null) {
      index = a.i;
      if (a.moved) change((q, v) => Object.assign(v.points[index], p));
    } else if (a.entity) {
      const k = data().jobs.some(j => j.id === a.entity)
        ? 'jobs'
        : data().vehicles.some(v => v.id === a.entity)
          ? 'vehicles'
          : '';
      if (k && a.moved)
        change(q =>
          Object.assign(
            q[k].find(j => j.id === a.entity),
            p
          )
        );
      else if ((k && tab !== 'orders') || k === 'jobs') choose(k, a.entity);
      else act('route', a.entity);
    } else if (o?.points && !['wait', 'hold', 'home'].includes(o.mode)) {
      index = insert >= 0 ? insert : o.mode === 'move' ? 0 : o.points.length;
      change((q, v) => {
        const point = route() ? { ...p, id: id(), near: 3 } : p;
        if (v.mode === 'move' && v.points.length) Object.assign(v.points[0], p);
        else v.points.splice(index, 0, point);
      });
      insert = -1;
    } else toast('Select a route or sector first.');
    refresh(false);
  }
  return { open, details, act, property, draw, begin, finish };
})();
