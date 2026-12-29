// Only the derived Defold campaign worker uses this adapter.
'use strict';
function shingleMission(map) {
  const jobs = globalThis.BraidEngineers.sites(1, true);
  const lanes = jobs.filter(s => s.skin === 'teeth');
  // Replace the decorative teeth and trim only the short scenery segments
  // spanning the four new exits. The painter compiles the same map.
  map.objects = map.objects.filter(
    o =>
      o.skin !== 'teeth' &&
      !(
        ['shingle', 'sandbags'].includes(o.skin) &&
        lanes.some(s => Math.abs((o.x + o.x2) / 2 - s.x) < s.length / 2 + 2)
      )
  );
  const beach = lanes.flatMap(s => [
    [s.x - 4.5, 221, 0],
    [s.x + 4.5, 221, 0]
  ]);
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
  return { us: beach.map(() => 'M5A1 Stuart'), ge: [], beach, jobs, lanes, sectors };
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
      '\nconst support=options.road===1 && options.beachArmor===true ? shingleMission(roadChapter) : null;\n' +
      init
  );
  const paint = 'beachArt.init(roadChapter,options);';
  replace(paint, 'if(support){options.armor=support;options.duration=Infinity;}\n' + paint);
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
   } else k.lane=w.option.lanes[Math.floor(j/2)];
 } else {
 ` + begin
  );
  replace('if (!k.x) return; // no room on this map', 'if (!k.x) return; // no room on this map\n}');
  // Hold until the assigned lane opens. Use ordinary drive, path planning
  // and collision. Support begins only when this vehicle reaches the shingle.
  replace(
    'if (!k.wreck && (tick + k.n) % 3 === 0) {',
    `if(k.lane && !k.wreck && !k.crossed) {
          if(!k.lane.done) continue;
          // Work sites can change without a terrain damage revision.
          if(!k.released){ k.released=true; gridAt=-1; }
          if(k.z>k.lane.z-3){
            if(!k.goal) order(k);
            drive(k,men,w.dt);
            continue;
          }
          k.crossed=true;
        }
        if (!k.wreck && (tick + k.n) % 3 === 0) {`
  );
  after(
    'function order(k) {',
    `if(k.lane && !k.crossed) {
   if(!k.goal || k.goal.id!=='shingle-exit'){
     k.goal={id:'shingle-exit',x:k.lane.x+(k.n%2? 4.5:-4.5),z:k.lane.z-7,near:2};
     k.arrived=false; k.way=null;
   }
   return;
 }`
  );
  after('function serve(k, men, dt) {', 'if(k.lane && !k.crossed)return;');
  after(
    'const px = m[0] + f * L * s + r * W * c,\n              pz = m[1] + f * L * c - r * W * s;',
    'if(k.lane && !k.crossed && pz<k.lane.z+1 && Math.abs(px-k.lane.x)>k.lane.length/2)return false;'
  );
  return source;
}
