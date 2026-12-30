// Optional opening for The Shingle. No changes to the shared Lab controller,
// Quick Play, or the other campaign chapters.
'use strict';

function beachPosts(map) {
  const seats = globalThis.BraidNests;
  const squads = map.spawn.positions[1].slice();
  for (const post of map.nests) {
    if (post.side !== 1 || !squads.length) continue;
    const distance = p => Math.hypot(p.x - post.x, p.z - post.z);
    const squad = squads.reduce((a, b) => (distance(a) < distance(b) ? a : b));
    squads.splice(squads.indexOf(squad), 1);
    // Use the existing roster slot, before spawning either simulation.
    // The native man-gun action still owns sitting, leaving and replacement.
    const member = squad.members[1];
    Object.assign(member, seats.at(post, post.a, seats.PLACE.gunner));
    member.beachPost = post;
    // Keep the opening posts staffed after the landing ends.
    post.autoFill = true;
    post.beachRange = map.size / 2;
  }
}

module.exports = function installBeachRange({ replace, after }) {
  const place = 'landing.place(options.missionMap.spawn);';
  replace(
    place,
    beachPosts.toString() +
      '\n' +
      place +
      '\nif(options.beachRange===true && options.beachArmor===true) beachPosts(options.missionMap);'
  );
  after(
    'heading: placement ? placement.heading : north ? Math.PI : 0,',
    'beachPost: placement?.members[m].beachPost,'
  );
  // During the landing offer the assigned post as local work, even if
  // the squad task is elsewhere. No target or enemy knowledge supplied.
  after(
    'rt.adapter.gunFor = function (id, x, z, foe) {',
    `
          const post=bodies[id].beachPost;
          if(post && decks && !decks.open){
            x=post.x+Math.sin(post.a)*10;
            z=post.z+Math.cos(post.a)*10;
          }`
  );
  after('places: nestPlaces,', 'landing: opts.missionMap?.landing,');
  after(
    'side: p.side, // whose make',
    'get beachRange(){return w.landing && !w.landing.open ? p.beachRange : undefined;},'
  );
  replace('d > 3 && d < 115 &&', 'd > 3 && d < (g.beachRange || 115) &&');
  // Widen the distance check only for a seated defender observing a
  // passenger. Existing visibility, stance, recognition and cover apply.
  const look = 'function perception() {';
  replace(
    look,
    `function beachLimit(observer,other){
    if(!decks || decks.open || !other || observer.side!==1 || observer.gun?.role!=='gunner' || !decks.has(other)) return 0;
    return nests.guns.find(g=>g.id===observer.gun.id)?.beachRange || 0;
  }
  ` + look
  );
  after('if (o.moving) range *= 1.18;', 'if (decks && b.gun) range *= (beachLimit(b,o) || 112)/112;');
  replace(
    'if (d > 120 || !clearLane(b, target, tx, tz, d)) return;',
    'if (d > (beachLimit(b,target) || 120) || !clearLane(b, target, tx, tz, d)) return;'
  );
};
