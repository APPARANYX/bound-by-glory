/* BRAID tactics public facade. Internal implementation is split by echelon and concern. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = factory(
      require('./tactics/core/tactics.js'),
      require('./tactics/soldier/tactics.js'),
      require('./tactics/squad/tactics.js'),
      require('./tactics/force/tactics.js'),
      require('./tactics/post/tactics.js')
    );
  else
    root.BraidTactics = factory(
      root.BraidTacticsCore,
      root.BraidTacticsSoldier,
      root.BraidTacticsSquad,
      root.BraidTacticsForce,
      root.BraidTacticsPost
    );
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Core, Soldier, Squad, Force, Post) {
  'use strict';

  return {
    ROLE: Core.ROLE,
    TASK: Core.TASK,
    defaults: Core.defaults,
    doctrine: Core.doctrine,
    context: Core.context,
    prepare: Force.prepare,
    brief: Force.brief,
    record: Post.record,
    VERDICT: Core.VERDICT,
    post: Post.post,
    coverFor: Soldier.coverFor,
    formationPoint: Soldier.formationPoint,
    moveKeepTier: Soldier.moveKeepTier,
    moveRelease: Soldier.moveRelease,
    tables: [Soldier.table, Squad.table, Force.table]
  };
});
