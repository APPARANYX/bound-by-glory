'use strict';
const {score} = require('./score.cjs');

// Astra #905 part 3. Hypotheses for controlled comparisons, never capability grants.
// Order: gain, efficiency, loss headroom, time headroom, access, weakness, cover, reserve.
const profiles = Object.freeze({
  blitzkrieg:Object.freeze([22,10,10,18,12,14,6,8]),
  setPiece:Object.freeze([22,10,15,8,17,6,14,8]),
  defensive:Object.freeze([20,8,18,7,11,6,14,16])
});
// Explicit scenario formation briefs. Never infer a profile from the side field.
// Same orders for either faction produce identical weights.
const briefs = Object.freeze({
  'US D-Day landing':'setPiece',
  'German mobile exploitation':'blitzkrieg',
  'US mobile exploitation':'blitzkrieg',
  'German prepared defence':'defensive',
  'US prepared defence':'defensive',
  'German deliberate assault':'setPiece'
});
function compareDoctrine(flags,picture,brief) {
  if (flags?.axisScorer !== true) return undefined;
  const name = Object.hasOwn(briefs,brief) ? briefs[brief] : brief;
  if (!Object.hasOwn(profiles,name)) return {choice:null,reason:'unknown mission profile'};
  return score(flags,picture,profiles[name]);
}
module.exports={profiles,briefs,compareDoctrine};
