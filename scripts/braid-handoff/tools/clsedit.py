p='/projects/sandbox/bound-by-glory/scripts/probes/braid-stuck-classify.js'; s=open(p).read()
def rep(a,b):
    global s
    assert s.count(a)==1, (s.count(a), a[:80])
    s=s.replace(a,b)
i=s.index(" *   stall    he barely moved"); j=s.index(" *   other    none of these\n")+len(" *   other    none of these\n")
s=s[:i]+""" *   nerve    the window includes his break action (his nerve went): he ran
 *            or crawled back, then on. Tested first.
 *   stall    under 2 m of travel in the window though he meant to move
 *   flip     back to an earlier goal (within 3 m) or an earlier action at
 *            least twice (A B A B): a decision that cannot settle
 *   detour   one action and one goal (within 3 m) throughout: the way there
 *            went round and came back past where he was
 *   react    the first change of goal or action within 1.5 s of an event
 *            that explains it: shot at, first contact, a grenade, a
 *            casualty, a new task from his squad
 *   other    none of these
 *
 * The labels are tested in that order; the first that applies is his.
"""+s[j:]
i=s.index(" *   node scripts/probes/braid-stuck-classify.js [--seconds 600]"); j=s.index(" */", i)
s=s[:i]+""" * The 13 battles are the audit's. The sweep is 20 more: the meeting 3,
 * defense, village and strongpoint cases on seeds 1, 2, 4 and 5, and the
 * countryside case on seeds 2, 4, 5 and 6 (seed 1 is countryside-1 above).
 *
 *   node scripts/probes/braid-stuck-classify.js [--seconds 600] [--case id] [--seed n] [--json]
 *   node scripts/probes/braid-stuck-classify.js --sweep-jobs   (the 20 as --case/--seed lines)
 *   node scripts/probes/braid-stuck-classify.js --sum <dir>    (totals of saved --json runs)
 *   node scripts/probes/braid-stuck-classify.js --self-test
"""+s[j:]
rep("""// Count switches between members of the sequence that return to an earlier value.
function returns(seq) {
  var n = 0;
  for (var k = 2; k < seq.length; k++) if (seq[k] === seq[k - 2] && seq[k] !== seq[k - 1]) n++;
  return n;
}""","""// How often a sequence (no two neighbours equal) comes back to the value two before: A B A B is 2.
function returns(seq) {
  var n = 0;
  for (var k = 2; k < seq.length; k++) if (seq[k] === seq[k - 2]) n++;
  return n;
}""")
rep("""var results = CASES.filter(function (c) {""",open('/projects/sandbox/bound-by-glory/.pto/clsextra.js').read()+"""
var results = CASES.filter(function (c) {""")
open(p,'w').write(s)
