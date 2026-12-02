/* Squad Leader fire-and-movement sub-module (extracted from 16-squad-plan-stability.js).
   Each tick it reads Engagement's squad report, detaches fled men, runs the retained Squad Leader skills
   (recon lease lifecycle, clear contact, stress review and course of action for controlled squads) and
   hands the squad to the tactical controller's fireAndMovement dispatch, which owns fire control and
   bounds. Phase E E1 deleted the legacy bound rotation that followed the dispatch. The stress levers
   (teamStress, leadStress, stressReview) stay exported for 16. */
(function (root) {
  'use strict';
  if (root._squadLeaderFireAndMovement) return;

  /* Factory: called by 16-squad-plan-stability.js after the fire-control, buddy-pairs,
     scouts-forward, leaderless, morale/COA and clear-contact re-attaches are in scope.
     detachFled and requestReview are hoisted function declarations in the parent closure. */
  root._squadLeaderFireAndMovement = function (ctx) {
    var root = ctx.root,
      detachFled = ctx.detachFled,
      updateRecon = ctx.updateRecon,
      controllerSuccession =
        ctx.controllerSuccession ||
        function () {
          return false;
        },
      updateClearContact = ctx.updateClearContact,
      updateCOA = ctx.updateCOA,
      requestReview = ctx.requestReview,
      SL_STRESS = ctx.SL_STRESS,
      LEAD_TUNING = ctx.LEAD_TUNING,
      COA_ON = ctx.COA_ON;
    /* Opt-out for the controlled-squad reviews above, which exist only under ?tacticalController=new. */
    var CONTROLLER_REVIEWS = !/[?&]controllerSquadReviews=(?:0|off|false)(?:&|#|$)/i.test(
      typeof location !== 'undefined' ? location.search || '' : ''
    );
    function teamStress(men) {
      var M = root.BattleSoldierMind;
      return M && M.teamStress ? M.teamStress(men) : 0;
    }
    function leadStress(sq) {
      var M = root.BattleSoldierMind;
      return M && M.leadStress ? M.leadStress(sq) : 0;
    }
    /* review: the squad has stayed shaken in contact long enough that its brief is worth a second look. */
    function stressReview(sq, battle) {
      if (!SL_STRESS.review) return;
      var living = 0,
        m = sq.members || [];
      for (var i = 0; i < m.length; i++) if (m[i] && !m[i].dead) living++;
      if (living < LEAD_TUNING.reviewMin || leadStress(sq) < LEAD_TUNING.reviewAt) {
        sq._slStressSince = null;
        return;
      }
      if (sq._slStressSince == null) sq._slStressSince = battle.time;
      else if (battle.time - sq._slStressSince >= LEAD_TUNING.reviewAfter)
        requestReview(battle, sq, 'squad stress');
    }
    /* Fire and movement: Engagement reports the squad's contact and base of fire; the controller decides. */
    function fireAndMovement(sq, battle) {
      var E = root.BattleEngagement;
      if (!E || !sq || !battle) return;
      var r = E.updateSquad(sq, battle);
      if (!r) return;
      if (r.fled && r.fled.length && sq.fledId == null) detachFled(sq, battle, r.fled);
      /* Contact reporting and fled-member detachment above are retained; recon, fire control, COA and
         bound selection below belong to whichever controller owns the squad. */
      var TC = root.BattleTacticalController;
      /* Recon is a retained Squad Leader skill under any controller: its lease lifecycle (contact,
         timeout, arrival) runs here for every squad, and the provider yields while it holds. */
      updateRecon(sq, battle, r);
      /* The structure security chain runs inside the controller's fireAndMovement (13c, the structure skill). */
      /* Clearing the last contact is Squad Leader intent (a point for the anchor to advance on), not a tactical
         skill: a controlled squad gets the same order, and the march follows the anchor. With no leader
         (succession, 15d) nobody may start, move or end one: the inherited order stands as it was. */
      if (
        TC &&
        root.BattleTacticalMarchProvider &&
        root.BattleTacticalMarchProvider.clear &&
        TC.controls(battle, sq) &&
        !controllerSuccession(battle, sq)
      )
        updateClearContact(sq, battle, r);
      /* Stress review and the course of action are Squad Leader judgement, not tactical skills: a controlled
         squad keeps them, so shaken men still ask the General to look at the brief and a squad that scores
         'defend' is known to hold (13e declines new covered bounds then). ?controllerSquadReviews=0 restores
         the old skip. */
      if (CONTROLLER_REVIEWS && TC && TC.controls(battle, sq)) {
        if (sq.inContact) {
          stressReview(sq, battle);
          if (COA_ON) updateCOA(sq);
        } else if (SL_STRESS.review) sq._slStressSince = null;
      }
      /* Phase E E1: the controller owns recon starts, fire control, the course of action and bounds through
         this dispatch. The Squad Leader's own choices that followed it (local plan, postures, leaderless hold,
         fire control, COA, bound rotation) were deleted with the legacy Meso layer; a squad no controller
         has taken yet makes no Meso decision here. */
      if (TC) TC.dispatch(battle, sq, 'fireAndMovement', r);
    }

    return {
      teamStress: teamStress,
      leadStress: leadStress,
      stressReview: stressReview,
      fireAndMovement: fireAndMovement
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
