'use strict';
// Campaign-only input to the existing HQ directive. Keep the four search
// areas independent from objective ownership and the victory evaluator.
function clearingOrders(rt, lanes, sectors) {
  const hq = rt.idOf('us-hq');
  const roster = rt.children[hq].slice();
  const jobs = lanes.map((lane, i) => {
    const area = sectors[i];
    return { lane, flag: area.flag, x: area.x, z: area.z - 8 };
  });
  let checkedAt = -1;
  const special = new Set();
  function assign() {
    const player = rt.player < 0 ? -1 : rt.i.parent[rt.player];
    const reserve = rt.plans?.[hq]?.reserve;
    const free = new Set(
      roster.filter(
        j =>
          j !== player &&
          j !== reserve &&
          !special.has(j) &&
          rt.i.role[j] !== 1 &&
          rt.i.alive[j] &&
          rt.children[j].some(m => rt.i.alive[m])
      )
    );
    // Preserve claims across later openings. Replace only an unavailable squad.
    for (const job of jobs) {
      if (!free.delete(job.squad)) job.squad = null;
    }
    for (const job of jobs) {
      if (job.squad != null || !job.lane.done || !free.size) continue;
      const j = [...free].sort(
        (a, b) => Math.abs(rt.f.x[a] - job.lane.x) - Math.abs(rt.f.x[b] - job.lane.x) || a - b
      )[0];
      free.delete(j);
      job.squad = j;
      job.lastReport = rt.t;
      job.inland = false;
      job.searchAt = null;
      job.hold = false;
    }
  }
  return (from, to, order) => {
    if (from !== hq) return order;
    // A squad on a special mission or probe is not available for a sector.
    // Record it even before the first lane opens, and release any claim it
    // had so another eligible squad can take the lane.
    if (order.mission || order.probe) {
      if (roster.includes(to)) special.add(to);
      const held = jobs.find(a => a.squad === to);
      if (held) held.squad = null;
      return order;
    }
    special.delete(to);
    if (!lanes.some(l => l.done)) return order;
    if (checkedAt !== rt.t) {
      assign();
      checkedAt = rt.t;
    }
    const job = jobs.find(a => a.squad === to);
    if (!job) return order;
    // Friendly crossing trigger, independent of the tank pair and the
    // squad centroid (a few stragglers can keep that on the beach).
    const across = i => rt.i.alive[i] && rt.f.z[i] < job.lane.z - 3;
    if (!job.inland) job.inland = rt.children[to].some(across);
    const base = { objectiveId: null, shingleSector: job.flag, fromX: rt.f.x[to], fromZ: rt.f.z[to] };
    // Rally just beyond the open gap before turning toward the sector.
    if (!job.inland) return { ...base, x: job.lane.x, z: job.lane.z - 14, r: 6, posture: 'defend' };
    const r = 18;
    if (
      job.searchAt === null &&
      rt.children[to].some(i => across(i) && Math.hypot(rt.f.x[i] - job.x, rt.f.z[i] - job.z) <= r)
    )
      job.searchAt = rt.t;
    // Use only fresh reports from this assignment. A hold is local intent,
    // never proof of completion. A later contact resumes the search.
    const report = rt.reports[hq]?.[rt.ext[to]];
    if (
      job.searchAt !== null &&
      report &&
      report.src >= job.searchAt &&
      report.src > job.lastReport &&
      report.src <= rt.t &&
      rt.t - report.src <= 15
    ) {
      job.lastReport = report.src;
      if (report.contact) job.hold = false;
      else if (report.status === 'clear' && Math.hypot(report.x - job.x, report.z - job.z) < 12)
        job.hold = true;
    }
    return {
      ...base,
      x: job.x,
      z: job.z,
      r,
      posture: job.searchAt !== null && !job.hold ? 'assault' : 'defend'
    };
  };
}

module.exports = function install({ after, replace }) {
  after(
    'const sectors=chapter===1 ? opts.armor?.sectors : null;',
    clearingOrders.toString() +
      `
    if(sectors && opts.armor.routes && opts.beachClearing!==false)
      rt.shingleOrder=clearingOrders(rt,opts.armor.lanes,sectors);`
  );
  after('function sendOrder(rt, from, to, data) {', 'if(rt.shingleOrder)data=rt.shingleOrder(from,to,data);');
  // A sector uses the same search behavior without adding a capture point
  // or enabling the advanced general for either side.
  replace(
    "if (!rt.flags.clearObjective || !o || !o.objectiveId || o.posture !== 'assault' || o.observe) return null;",
    "if (!o || (!o.shingleSector && (!rt.flags.clearObjective || !o.objectiveId)) || o.posture !== 'assault' || o.observe) return null;"
  );
  replace(
    'if (!s || s.id !== o.objectiveId) s = S[c.i] = { id: o.objectiveId, left: [] };',
    "const id = o.shingleSector ? 'shingle-' + o.shingleSector : o.objectiveId; if(!s || s.id!==id) s=S[c.i]={id,left:[]};"
  );
};
