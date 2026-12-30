// Defold presentation and input only. Engineers.js owns all timings, reach,
// interruptions and completion. No sheet is selected by changing the man's role.
'use strict';
const assert = require('node:assert/strict');

function workFrame(body, now) {
  const j = body.engineering;
  if (!j || !body.alive || body.downed || body.moving || body.gun || now == null) return null;
  const demo = j.kind === 'demo',
    book = demo ? BOOKS.rifleman : BOOKS.medic;
  const s = sheet(book, FACTION[body.side], demo ? 'satchel-place' : 'treat');
  if (!s) return null;
  const age = Math.max(0, now - j.at),
    n = s.clip.frames;
  const k = demo ? Math.min(n - 1, Math.floor((n * age) / j.seconds)) : frameOf(s.clip, age);
  // The hands in these two source takes sit slightly to the right of the
  // spine. Correct the art only. Body and camera face the actual worksite.
  const angle = demo ? 0.045 : 0.1 + 0.16 * Math.sin((Math.PI * k) / (n - 1));
  const size = sizeOf('crouch');
  return {
    s,
    book,
    k,
    facing: j.heading - angle,
    mul: size * (body.build || 1),
    size,
    stance: 'crouch',
    at: now
  };
}
// The driver's previous pose excludes turns in place and blocked orders.
// Latch in this battle's presentation scope so a stopped tank or a missed
// display frame cannot undo a crossing. Ignore the starting wrecks.
function crossingMusic(tanks) {
  if (crossingPhase === 'across') return crossingPhase;
  let pending = false;
  for (const k of tanks) {
    if (!k.lane || k.wreck || !k.tracks) continue;
    if (!k.crossed) pending = true;
    if (k.released && k.lane.done && k.prev && (k.x !== k.prev.x || k.z !== k.prev.z))
      crossingPhase = 'moving';
  }
  if (crossingPhase && !pending) crossingPhase = 'across';
  return crossingPhase;
}
function missionWork(b, man) {
  const status = b.engineers.status(man),
    site = status.site;
  if (!status.total || !man) return;
  const info = { done: status.done, total: status.total };
  if (b.survivors) {
    info.survivors = b.survivors();
    if (b.armor) info.crossingMusic = crossingMusic(b.armor.tanks);
    const lanes = status.sites.filter(s => s.skin === 'teeth');
    const stock =
      status.sites.filter(s => s.skin === 'marker' && s.done).length * 2 -
      lanes.filter(s => s.done || s.armedUntil != null).length;
    info.phase = lanes.filter(s => s.done).length + '/4 lanes';
    info.satchels = stock;
    if (b.engineers.complete) {
      const distance = s => Math.hypot(man.x - s.x, man.z - s.z);
      const remaining = b.sectors.filter(s => !s.done).sort((a, b) => distance(a) - distance(b));
      delete info.satchels;
      info.total = b.sectors.length;
      info.done = info.total - remaining.length;
      info.phase = info.done + '/4 sectors';
      const next = remaining[0];
      if (next)
        Object.assign(info, {
          sector: true,
          x: next.x,
          z: next.z,
          flag: next.flag,
          label: next.label,
          distance: distance(next),
          fraction: info.done / info.total
        });
      else info.fraction = 1;
    }
  }
  if (b.landing && b.landing.has(man)) info.landing = b.landing.phase;
  if (site) {
    Object.assign(info, {
      x: site.x,
      z: site.z,
      label: site.label,
      flag: site.flag,
      distance: status.distance,
      reach: status.reach,
      ready: status.ready,
      working: status.working,
      fraction: status.progress,
      fuse: site.armedUntil == null ? 0 : Math.max(0, site.armedUntil - b.time),
      medic: man.role === 4,
      mounted: !!man.gun || !!man.aboard
    });
  }
  return info;
}
module.exports = function worker(src) {
  function replace(a, b) {
    assert(
      src.includes(a) && src.indexOf(a) === src.lastIndexOf(a),
      'Missing or ambiguous campaign hook ' + a.slice(0, 65)
    );
    src = src.replace(a, () => b);
  }
  const ordinary = '  function frameFor(body, now) {';
  replace(
    ordinary,
    workFrame.toString() +
      '\n' +
      ordinary +
      `
    if (body.engineering) {
      const job = workFrame(body, now);
      if (job) return (last[body.id] = job);
    }`
  );
  replace(
    '    const m = P.body;',
    `    const m = P.body;
    if (m.engineering) {
      pl.yaw=m.engineering.heading;
      pl.owed=0;
    }`
  );
  replace(
    '    rt.playerInput(p);',
    `    if (b.engineers) b.engineers.input(m,!!inp.engineer && !pl.grenade && !inp.grenade && !inp.firing && !inp.care);
    rt.playerInput(p);`
  );
  replace(
    '      locked: team !== null,',
    `      locked: team !== null,
      survivors:b.survivors?.(),
      jobs: b.engineers ? b.engineers.sites.concat(b.sectors||[]).map(s=>({flag:s.flag,label:s.label,done:s.done})) : undefined,`
  );
  const frame = '  function frame(input) {';
  replace(
    frame,
    '  let crossingPhase, lastMusic;\n' +
      crossingMusic.toString() +
      '\n' +
      missionWork.toString() +
      '\n  const roadPainted = new Set(), roadCharges = new Set();\n' +
      frame
  );
  const impacts = '    if (impacts.length) data.impacts = impacts.splice(0);';
  replace(
    impacts,
    `    if (b.engineers) {
      data.road = missionWork(b, m);
      // Notify the local painter through the native tile invalidation path.
      // The tagged event never causes combat damage or explosion stats.
      for (const site of b.engineers.sites) if (site.armedUntil && site.charge && !roadCharges.has(site.id)) {
        impacts.push([site.x,site.z,b.time,{placed:site.id,bag:site.charge,extent:site.length/2+3}]);
        roadCharges.add(site.id);
      }
      for (const site of b.engineers.sites) if (site.done && !roadPainted.has(site.id)) {
        impacts.push([site.x,site.z,b.time,{road:site.id,extent:site.length/2+3}]);
        roadPainted.add(site.id);
      }
    }
    // Music-only missions have no engineer HUD. Send just the listener's new cue.
    if (authored && played && !b.ended) {
      const cue = options.missionMap.script?.music[played.side === 0 ? 'us' : 'ge'];
      if (cue && cue !== lastMusic) {
        lastMusic = cue;
        if (!data.road) data.road = {};
        data.road.music = cue;
      }
    }
` + impacts
  );
  replace(
    '    if (q.impacts) for (const i of q.impacts) impact.apply(T, i);',
    `    if (q.impacts) for (const i of q.impacts) {
      if (i[3]?.placed && b.engineers) {
        const job=b.engineers.sites.find(s=>s.id===i[3].placed);
        if (job) job.charge=i[3].bag;
      } else if (i[3]?.road && b.engineers) {
        const job=b.engineers.sites.find(s=>s.id===i[3].road);
        if (job) {job.done=true; job.completedAt=i[2]; job.progress=1;}
      } else impact.apply(T, i);
    }`
  );
  const layer = "    if (q.layer === 'ground' && climate) {";
  replace(
    layer,
    `    if (q.layer==='over' && b.engineers) {
      for (const site of b.engineers.sites) {
        const [x,y]=xy(site.x,site.z);
        const pad=L*(site.length+3);
        if (x < -pad || y < -pad || x > c.width+pad || y > c.height+pad) continue;
        g.save();
        g.translate(x,y);
        g.scale(L,L);
        g.rotate(-site.a);
        if (!persistentScenery || site.skin!=='teeth' || site.done) globalThis.BraidEngineerArt.draw(g,site);
        g.restore();
        if (site.charge && !site.done) {
          const bag=site.charge;
          g.save();
          g.translate(...xy(bag.x,bag.z));
          g.scale(L,L);
          g.rotate(bag.heading);
          g.fillStyle='#251e13';g.fillRect(-.23,-.14,.47,.32);
          g.fillStyle='#b6965f';g.fillRect(-.22,-.15,.44,.27);
          g.fillStyle='#60492e';
          for (const strap of [-.16,.12]) g.fillRect(strap,-.15,.04,.27);
          g.fillStyle='#ffdda3';g.fillRect(.17,-.22,.06,.09);
          g.restore();
        }
      }
    }
` + layer
  );
  return src;
};
