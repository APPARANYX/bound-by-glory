// Only the derived campaign worker uses this adapter. Share the world's pace
// calculation and the normal turn, posture, gait, fatigue and casualty paths.
module.exports = function installLanding({ read, replace, after, source }) {
  const tag = 'function startBattle(options) {';
  replace(tag, read('higgins.js') + '\n' + tag);
  const init =
    'Object.assign(options,globalThis.MissionEngine.battleOptions({...roadChapter,campaign:true}));';
  replace(
    init,
    `const landing=options.road===1&&options.higgins===true?omahaLanding(roadChapter):null;
    Object.assign(options,globalThis.MissionEngine.battleOptions({...roadChapter,campaign:true,...(landing?landing.map:{})}));
    if(landing){
      landing.place(options.missionMap.spawn);
      options.missionMap.landing=landing;
    }`
  );
  after(
    'const chapter = opts.missionMap && opts.missionMap.campaign;',
    'const decks=opts.missionMap && opts.missionMap.landing; if(decks) decks.board(bodyList(0),terrain);'
  );
  replace('settleBody(bodies[id]);', 'if(!decks||!decks.has(bodies[id]))settleBody(bodies[id]);');
  const begin =
    '        for (var k = 0; k < all.length; k++) {\n          var b = all[k];\n          if (!b.alive) continue;\n          if (b.downed) {';
  replace(begin, '        if(decks) decks.advance(time);\n' + begin);
  const pace = source.match(
    /var dash = \(b\.stamina == null[\s\S]*?if \(it\.stance === 'prone'\) speed \*= 0\.42;/
  );
  if (!pace || pace[0].length > 1500) throw Error('Review infantry gait calculation');
  replace(pace[0], 'var speed=infantryPace(b,it);');
  const move = 'function moveBody(b, it, dt) {';
  replace(move, 'function infantryPace(b,it){' + pace[0] + 'return speed;}\n' + move);
  const truck = '          /* On a truck (trucks.js):';
  replace(
    truck,
    `          var onDeck=decks && decks.has(b);
          var exitRamp=decks && decks.clearRamp(b,b.idx===rt.player);
          if(exitRamp){
            it={...it,move:true,mode:'walk',stance:'stand',x:exitRamp.x,z:exitRamp.z,aim:Math.PI};
          }
          if(onDeck && b.idx!==rt.player){
            it.stance='stand'; it.aim=Math.PI;
            it.move=decks.open; it.mode='walk';
            it.treat=it.drag=-1;
          }
` + truck
  );
  replace('var goal = it.move ? fixGoal(b, it) : it;', 'var goal = !onDeck && it.move ? fixGoal(b,it) : it;');
  const walk = source.match(
    /moveBody\(b, goal, dt\);[\s\S]*?if \(rt\.flags\.terrainIntel\) notePassage\(b, dt\);/
  );
  if (!walk || walk[0].length > 550) throw Error('Review ground locomotion');
  replace(
    walk[0],
    `var stepLen;
    if(onDeck) stepLen=decks.walk(b,it,dt,b.idx===rt.player,infantryPace(b,it));
    else {${walk[0].replace('var stepLen', 'stepLen')}}`
  );
  for (const name of ['a', 'c'])
    replace(
      'if (' + name + '.aboard) continue;',
      'if (' + name + '.aboard || (decks&&decks.has(' + name + '))) continue;'
    );
  replace(
    'if (!m.alive || !m.previous) continue;',
    'if (!m.alive || !m.previous || (decks&&decks.has(m))) continue;'
  );
  after('bodyList: bodyList,', 'landing: decks,');
  // Keep hulls out of the static ground layer, including packed wakes and
  // ramp shadows. Reuse the mesh when only its translation has changed.
  after(
    '    drawPools();',
    `    if(b.landing){
      g.lists.boat=[];
      g.layer='boat';
      b.landing.draw(g,scale,offView);
      g.layer='u';
    }`
  );
  after('      u: g.lists.u,', '      boat:g.lists.boat, boatShift:b.landing?.shift,');
  const keys = "['u', 'e', 's', 'w', 'a', 'x', 'j', 'y']";
  replace('for (const k of ' + keys + ')', 'for (const k of Object.keys(lists))');
  after('out.status = audio.status();', 'if(b.landing && s.on && b.time<=17.7)out.beach=b.time;');
};
