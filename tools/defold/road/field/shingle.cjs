// Only the derived Defold campaign worker uses this adapter.
'use strict';
function shingleMission(map, staged, patrol) {
  const jobs = globalThis.BraidEngineers.sites(1, true);
  const lanes = jobs.filter(s => s.skin === 'teeth');
  // Replace the infantry map’s wire and decorative teeth. Trim scenery
  // across the four exits. The painter and collision use this same map.
  map.objects = map.objects.filter(
    o =>
      o.skin !== 'teeth' &&
      o.skin !== 'wire' &&
      !(
        ['shingle', 'sandbags'].includes(o.skin) &&
        lanes.some(s => Math.abs((o.x + o.x2) / 2 - s.x) < s.length / 2 + 2)
      )
  );
  const beach = lanes.flatMap(s => [
    [s.x - 4.5, 221, 0],
    [s.x + 4.5, 221, 0]
  ]);
  // Start and first stop share a column. The second stop is two thirds
  // from the tide line to the teeth. The fifth hull starts inland of
  // the long gate across the left half of the third approach.
  const routes = staged
    ? [
        [94.5, 94.5],
        [109.5, 115.5],
        [199.5, 193.5],
        [208.5, 202.5],
        [301.5, 304.5],
        [325.5, 313.5],
        [379.5, 385.5],
        [394.5, 397.5]
      ].map(([first, second], i) => {
        const lane = lanes[Math.floor(i / 2)];
        const tide = map.objects.find(o => o.skin === 'tide' && o.x <= lane.x && lane.x <= o.x2);
        const shore = tide.z + ((tide.z2 - tide.z) * (lane.x - tide.x)) / (tide.x2 - tide.x);
        const startZ = i === 4 ? 274.5 : 282;
        beach[i] = [first, startZ, 0];
        return [
          { id: 'shingle-land', x: first, z: startZ - 7.5, near: 2 },
          { id: 'shingle-beach', x: second, z: lane.z + (shore - lane.z) / 3, near: 2 },
          { id: 'shingle-exit', x: lane.x + (i % 2 ? 4.5 : -4.5), z: lane.z - 7, near: 2 }
        ];
      })
    : null;
  // One continuous line for the four-lane mission. The engineer job is
  // the removable bottom of each U. Its shoulders stay on the map.
  function run(skin, w, points) {
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1],
        [x2, z2] = points[i];
      map.objects.push({ type: 'wall', skin, w, x, z, x2, z2 });
    }
  }
  // Follow each bend of the wire with a second, mixed row a few metres
  // inland. Stop both rows at the lips, leaving the crossings clear.
  function wire(points) {
    run('wire', 1.32, points);
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1],
        [x2, z2] = points[i];
      const count = Math.max(1, Math.round((x2 - x) / 15));
      const at = t => [x + (x2 - x) * t, z + (z2 - z) * t - 3.25];
      for (let j = 0; j < count; j++) {
        const split = j + (j % 2 ? 0.55 : 0.68);
        run('stakes', 1.8, [at((j + 0.04) / count), at((split - 0.04) / count)]);
        run('hedgehog', 1.75, [at((split + 0.04) / count), at((j + 0.96) / count)]);
      }
    }
  }
  const depth = 9;
  const line = lanes[0].z + depth;
  const bends = [
    [
      [50, line + 7],
      [72, line]
    ],
    [[155, line + 1.5]],
    [
      [256.875, line + 1.5],
      [276.875, line - 0.75]
    ],
    [[348.125, line + 0.5]],
    [[433, line - 1.5]]
  ];
  let edge = [0, line];
  for (const [i, lane] of lanes.entries()) {
    const { x, z, length, w } = lane;
    const shoulder = sign => {
      const end = x + (sign * length) / 2;
      const lip = [end + sign * 8, z + depth];
      run('teeth', w, [[end, z], [end + sign * 4, z + 1], [end + sign * 7, z + 4], lip]);
      return lip;
    };
    wire([edge, ...bends[i], shoulder(-1)]);
    edge = shoulder(1);
  }
  wire([edge, ...bends[lanes.length], [map.size, line + 1]]);
  beach.push([105, 300, 1.06, true], [285, 296, -0.73, true], [392, 301, 0.63, true]);
  const sectors = map.objects
    .filter(o => o.skin === 'pillbox')
    .sort((a, b) => a.x - b.x)
    .map((o, i) => ({
      x: o.x,
      z: o.z,
      flag: String(i + 1),
      label: 'Secure sector ' + (i + 1),
      visited: false,
      done: false,
      works: [o]
    }));
  for (const o of map.objects) {
    if (o.type !== 'trench' && o.type !== 'nest') continue;
    const x = (o.x + (o.x2 ?? o.x)) / 2;
    const sector = sectors.reduce((a, b) => (Math.abs(a.x - x) < Math.abs(b.x - x) ? a : b));
    sector.works.push(o);
  }
  // One pass along the two rows of works in each sector of m01, then hold.
  // Paired routes use different ground. These coordinates are map data, never
  // taken from occupants, vision or the sector completion checks.
  const patrols =
    staged && patrol
      ? [
          [
            [76, 191],
            [48, 178],
            [15, 181]
          ],
          [
            [94, 175],
            [29, 164],
            [69, 171]
          ],
          [
            [169, 181],
            [124, 174],
            [100, 164]
          ],
          [
            [225, 178],
            [195, 164],
            [157, 165]
          ],
          [
            [266, 180],
            [285, 165],
            [319, 166]
          ],
          [
            [333, 182],
            [358, 174],
            [386, 165]
          ],
          [
            [417, 170],
            [450, 164],
            [481, 168]
          ],
          [
            [409, 187],
            [470, 181],
            [431, 186]
          ]
        ].map((points, i) =>
          points.map(([x, z], j) => ({
            id: 'patrol-' + lanes[Math.floor(i / 2)].flag + '-' + (j + 1),
            x,
            z,
            near: 5
          }))
        )
      : null;
  return {
    us: beach.map(() => 'M5A1 Stuart'),
    ge: [],
    beach,
    routes,
    patrols,
    parties: [0, 0],
    jobs,
    lanes,
    sectors
  };
}

// Score control of the authored works. No knowledge of defender positions
// is passed to the vehicle controller or included in a player's orders.
function sweep(sectors, friends, defenders) {
  function inside(m, o) {
    const x = m.x - o.x,
      z = m.z - o.z;
    if (o.skin === 'pillbox') {
      const a = (o.angle * Math.PI) / 180,
        c = Math.cos(a),
        s = Math.sin(a);
      return Math.abs(x * c + z * s) <= o.w / 2 + 1 && Math.abs(-x * s + z * c) <= o.h / 2 + 1;
    }
    if (o.type === 'nest') return Math.hypot(x, z) <= 3;
    const dx = o.x2 - o.x,
      dz = o.z2 - o.z;
    const t = Math.max(0, Math.min(1, (dx * x + dz * z) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - dx * t, z - dz * t) <= o.w / 2 + 1;
  }
  for (const area of sectors) {
    if (!area.visited)
      area.visited = friends.some(
        m => (m.z < 203 && Math.hypot(m.x - area.x, m.z - area.z) <= 13) || area.works.some(o => inside(m, o))
      );
    area.done = area.visited && !defenders.some(m => area.works.some(o => inside(m, o)));
  }
  return sectors.every(s => s.done);
}

module.exports = function shingle({ replace, after, read }) {
  const init = 'const landing=options.road===1&&options.higgins===true?omahaLanding(roadChapter):null;';
  replace(
    init,
    shingleMission.toString() +
      '\nconst support=options.road===1 && options.beachArmor===true ? shingleMission(roadChapter,options.beachWaypoints!==false,options.beachPatrol!==false) : null;\n' +
      init
  );
  const paint = 'beachArt.init(roadChapter,options);';
  replace(
    paint,
    'if(support){support.landing=landing; options.armor=support;options.duration=Infinity;}\n' + paint
  );
  const create = 'globalThis.BraidEngineers.create(chapter, terrain, rt, ROLE.medic, effects)';
  replace(
    create,
    'globalThis.BraidEngineers.create(chapter, terrain, rt, ROLE.medic, effects, opts.armor?.jobs)'
  );
  const setup = 'const chapter = opts.missionMap && opts.missionMap.campaign;';
  after(
    setup,
    sweep.toString() +
      `
    const sectors=chapter===1 ? opts.armor?.sectors : null;
    const landingRoster=sectors ? bodyList(0) : null;
    const survivors=landingRoster ? () => ({
      alive:landingRoster.filter(m=>m.alive).length,
      total:landingRoster.length, minimum:Math.floor(landingRoster.length/2)+1
    }) : null;`
  );
  after('landing: decks,', 'survivors, sectors,');
  after(
    'if (engineers && engineers.sites.length) {',
    `
    if (survivors) {
      const {alive, minimum}=survivors();
      const lost=alive<minimum || us===0;
      const won=engineers.complete && sweep(sectors,fightingList(0),fightingList(1)) &&
        objectives.every(o=>o.owner==='us');
      if(lost || won) { ended=true; winner=lost?'ge':'us'; }
      return;
    }`
  );
  // Attach only to the waypoint mission. Use the world clock, after
  // vehicle arrivals, before the mission checks who occupies the works.
  after(
    'var reinforce = RESPAWN ? { sides: [], posts: [], log: [], nextIncome: RF.INCOME_S } : null;',
    shingleDefenders.toString() +
      `
    const replaceDefenders = sectors && opts.armor.routes && opts.beachRespawn !== false
      ? shingleDefenders() : null;`
  );
  after('if (reinforce) reinforceStep(dt);', 'if(replaceDefenders) replaceDefenders();');
  // The corpse cache belongs to one life. Do not reveal a later death of
  // the same roster member just because the player saw an earlier one.
  after(
    'b.step();\n      feel.scan(b);',
    `
      if (seenOnce && b.defenderReturns !== seenOnce.returns) {
        for (const m of seenOnce.at.keys()) if(m.alive) seenOnce.at.delete(m);
        seenOnce.returns=b.defenderReturns;
      }`
  );
  after('survivors, sectors,', 'get defenderReturns(){return replaceDefenders?.count || 0;},');
  const armor = read('../../../../braid/armor.js');
  replace(armor, adaptArmor(armor));
};

function adaptArmor(source) {
  function replace(from, to) {
    if (source.split(from).length !== 2) throw Error('Review Shingle vehicle hook ' + from);
    source = source.replace(from, () => to);
  }
  const after = (from, code) => replace(from, from + '\n' + code);
  const begin = 'const back = line.north ? 1 : -1,';
  replace(
    begin,
    `if(w.option.beach) {
   const [x,z,angle,old]=w.option.beach[j];
   k.heading=k.turret=PI+angle;
   if(!fits(k,x,z,k.heading) || tanks.some(o=>overlap(k,x,z,k.heading,o)))
     throw Error('Obstructed Shingle vehicle '+j);
   k.x=x; k.z=z;
   if(old) {
     k.wreck=true; k.loss='smolder'; k.destroyedAt=-5-j*1.31;
     k.crew.exposed=false;
   } else {
     k.lane=w.option.lanes[Math.floor(j/2)];
     if(w.option.routes){
       k.route=w.option.routes[j];
       k.stage=0;
       if(!w.option.patrols){
         const area=w.option.sectors[Math.floor(j/2)];
         k.clearance={id:'clear-'+area.flag,x:area.x,z:area.z,priority:3};
       }
     }
   }
 } else {
 ` + begin
  );
  replace('if (!k.x) return; // no room on this map', 'if (!k.x) return; // no room on this map\n}');
  // Advance the two landing parties independently, including when an
  // early arrival moves on again before its vehicles reach the first stop.
  after('let men = w.men();', `if(w.option.routes) beachProgress(w.option,men,w.size);`);
  const tick = 'if (!k.wreck && (tick + k.n) % 3 === 0) {';
  replace(
    tick,
    `if(k.route && !k.wreck && !k.crossed){
          beachOrder(k);
          if(!k.stage)continue;
        }
        if(k.lane && !k.route && !k.wreck && !k.crossed) {
          if(!k.lane.done) continue;
          if(!k.released){ k.released=true; gridAt=-1; }
          if(k.z>k.lane.z-3){
            if(!k.goal) order(k);
            drive(k,men,w.dt);
            continue;
          }
          k.crossed=true;
        }
        ` + tick
  );
  const order = 'function order(k) {';
  replace(
    order,
    `
    ${beachProgress.toString()}
    ${beachOrder.toString()}
    ${patrolOrder.toString()}
    ` +
      order +
      `
      if(k.lane && !k.crossed){
        if(!k.route && (!k.goal || k.goal.id!=='shingle-exit')){
          k.goal={id:'shingle-exit',x:k.lane.x+(k.n%2?4.5:-4.5),z:k.lane.z-7,near:2};
          k.arrived=false; k.way=null;
        }
        return;
      }
      if(k.patrol) return patrolOrder(k);`
  );
  after('function serve(k, men, dt) {', 'if(k.lane && !k.crossed && !k.stage)return;');
  // Rollback: offer a mapped sector to normal support selection in clearing stance.
  // Do not supply defender locations or the sector occupancy result.
  replace(
    'for (const o of w.objectives) {',
    'for (const o of k.crossed && k.clearance ? [k.clearance,...w.objectives] : w.objectives) {'
  );
  // Choosing a cannon round would also stop the driver to take the shot.
  after('if (lay) k.aimAt = lay;', 'if(k.route && !k.crossed) k.aimAt=man;');
  after('function fire(k, men) {', 'if(k.route && !k.crossed)return;');
  replace('if (w.angles) angle(k);', 'if (w.angles && !k.patrol && (!k.route || k.crossed)) angle(k);');
  // Route start, expansion and smoothing must agree with the driver. Keep
  // this per vehicle: an unopened crossing still needs beach access.
  after('const shut = (cx, cz, through) => {', 'if(k.patrol && (cz+0.5)*CELL > k.patrol.limit) return true;');
  replace(
    '&& open(sx + i, sz + j)',
    '&& (!k.patrol || (sz+j+0.5)*CELL <= k.patrol.limit) && open(sx + i, sz + j)'
  );
  // The driver also moves off-path (reversing, coasting or avoiding a jam).
  replace(
    'if (!foul(nx, nz, h))',
    `const inland = !k.patrol || nz <= k.patrol.limit;
      if (inland && !foul(nx, nz, h))`
  );
  replace('else if (k.v && !foul(nx, nz, k.heading))', 'else if (inland && k.v && !foul(nx, nz, k.heading))');
  after(
    'const px = m[0] + f * L * s + r * W * c,\n              pz = m[1] + f * L * c - r * W * s;',
    'if(k.lane && !k.crossed && pz<k.lane.z+1 && Math.abs(px-k.lane.x)>k.lane.length/2)return false;'
  );
  require('../../mission/adapter.cjs').vehicles({ after, replace });
  return source;
}
module.exports.adaptArmor = adaptArmor;

// Installed inside the derived armor factory. No independent clock or poses.
function beachProgress(mission, men, size) {
  const { parties, landing, jobs } = mission;
  if (parties[0] === 2 && parties[1] === 2) return;
  for (const m of men) {
    if (m.side !== 0 || m.downed || landing?.has(m)) continue;
    const side = m.x < size / 2 ? 0 : 1;
    parties[side] = Math.max(parties[side], m.z <= jobs[side].z ? 2 : 1);
  }
}

function beachOrder(k) {
  const signal = w.option.parties[k.lane.x < w.size / 2 ? 0 : 1];
  if (!k.stage) {
    if (!signal) return;
    k.stage = 1;
  } else if (k.arrived && k.goal) {
    if (k.stage === 1 && signal === 2) k.stage = 2;
    else if (k.stage === 2 && k.lane.done) {
      k.stage = 3;
      k.released = true;
      gridAt = -1; // Engineer work may leave terrain.damage.revision unchanged.
    } else if (k.stage === 3 && k.z < k.lane.z - 3 && hypot(k.x - k.goal.x, k.z - k.goal.z) < 4.3) {
      // Allow the route's 2 m search and the driver's 2.2 m arrival radius.
      k.stage = 4;
      k.crossed = true;
      if (w.option.patrols) {
        k.patrol = { stops: w.option.patrols[k.n], index: 0, limit: k.lane.z - 3 };
        k.trail.length = 0;
      }
      k.way = k.goal = null;
      k.arrived = false;
      order(k);
      return;
    }
  }
  const next = k.route[k.stage - 1];
  if (k.goal !== next) {
    k.goal = next;
    k.way = null;
    k.arrived = false;
    k.avoid = null;
  }
}

function patrolOrder(k) {
  const p = k.patrol;
  if (k.falling || k.drill || !k.tracks) return;
  // Keep the driver's active route. A blocked intermediate stop can be
  // skipped. At the final stop respect the driver's normal retry timer.
  if (k.goal && !k.arrived) return;
  const last = p.stops.length - 1;
  if (k.arrived && p.index < last) p.index++;
  while (p.index < last && k.shut[p.stops[p.index].id] > time) p.index++;
  const next = p.stops[p.index];
  if (k.goal === next || k.shut[next.id] > time) return;
  k.goal = next;
  k.way = k.avoid = null;
  k.arrived = false;
}

// The web game indexes actors by object identity. Restore a fallen defender's
// original slot in place, without exhausting the fixed runtime or swelling
// the draw list. Captured once, after kit issue and before the first tick.
function shingleDefenders() {
  const columns = [...Object.values(rt.i), ...Object.values(rt.f)];
  const slots = bodyList(1).map(m => {
    const body = { ...m };
    delete body.beachPost; // opening seat assignment has expired
    if (m.sidearm) body.sidearm = { ...m.sidearm };
    const parent = rt.i.parent[m.idx];
    return { m, body, parent, values: columns.map(column => column[m.idx]) };
  });
  const groups = opts.armor.lanes.map(lane => ({ lane, pair: armor.tanks.filter(k => k.lane === lane) }));
  let closed = false;
  function tickDefenders() {
    if (closed) return;
    // Losing a whole pair still requires clearing its lane. A mobile tank
    // holds the gate until actual waypoint arrival, including on the last tick.
    if (groups.every(({ lane, pair }) => lane.done && pair.every(k => k.crossed || k.wreck || !k.tracks))) {
      closed = true;
      return;
    }
    for (const slot of slots) {
      const m = slot.m;
      if (m.alive || m.diedAt == null || time + 1e-6 < m.diedAt + RF.DELAY_S) continue;
      const point = space(slot.body);
      if (!point) continue;
      restore(slot, point);
      tickDefenders.count++;
    }
  }
  tickDefenders.count = 0;
  return tickDefenders;

  function space(home) {
    const others = bodyList(null, true);
    for (let r = 0; r <= 12; r += 2) {
      for (let j = 0; j < (r ? 12 : 1); j++) {
        const x = home.x + r * Math.sin((j * Math.PI) / 6),
          z = home.z + r * Math.cos((j * Math.PI) / 6);
        if (free(x, z, WALL_MARGIN) && !others.some(m => (m.x - x) ** 2 + (m.z - z) ** 2 < 1.5 ** 2))
          return [x, z];
      }
    }
    return null;
  }

  function restore({ m, body, parent, values }, [x, z]) {
    const i = m.idx;
    for (const key of Object.keys(m)) if (!(key in body)) delete m[key];
    Object.assign(m, body, { visible: new Set() });
    if (body.sidearm) m.sidearm = { ...body.sidearm };
    if (rt.i.parent[i] !== parent) rt.reparent(i, parent);
    for (let c = 0; c < columns.length; c++) columns[c][i] = values[c];
    sightDown[i] = null;
    moveBodyTo(m.id, x, z);
    rt.tr.sub.fill(-1, i * Braid.TRACKS, (i + 1) * Braid.TRACKS);
    for (const key of [
      'tasks',
      'orders',
      'goalResults',
      'lastDirective',
      'smokePending',
      'smokeResults',
      'smokeIntents',
      'satchelIntents',
      'rifleGrenadeIntents',
      'sight',
      'reports',
      'objBelief',
      'avoidPts',
      'coverState',
      'downEnemy',
      'pinTrail',
      'panicPlan',
      '_taskKeys',
      '_taskAt',
      'decisions'
    ]) {
      if (rt[key]) rt[key][i] = null;
    }
    rt.smokeResolvedAt[i] = 0;
    rt.actionName[i] = 'idle';
    rt.f.lastDecay[i] = time;
    rt.f.thinkAt[i] = Infinity;
    if (!rt.i.alive[parent]) {
      rt.i.alive[parent] = 1;
      rt.actionName[parent] = 'idle';
      rt.f.thinkAt[parent] = Infinity;
      rt.f.leaderlessUntil[parent] = 0;
      rt.tasks[parent] = rt.orders[parent] = null;
      rt.schedule(rt.i.parent[parent], time + dt);
    }
    if (
      rt.i.role[i] === ROLE.sergeant &&
      rt.children[parent].some(j => j !== i && rt.i.alive[j] && rt.i.role[j] === ROLE.sergeant)
    )
      rt.i.role[i] = ROLE.rifleman;
    rt.schedule(parent, time + dt);
    rt.schedule(i, time + dt);
  }
}
