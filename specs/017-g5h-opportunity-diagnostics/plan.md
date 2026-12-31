# Diagnostics plan

`commitPlan` already calls the G5g review with the arbiter's own candidates. With `g5Diagnostics` a second function reads the same inputs right after it and notes the result. The review itself is untouched, so its text and its numbers are what they were.

**Two views of one rejection.** The review stops at the first condition that fails, so its reason depends on the order of its tests. The audit tests each condition by itself. The first answers "why did this one stop", the second "what would have to change".

**Where the record lives.** `rt.opportunityLogs`, one entry per HQ and epoch: counters for the battle, the newest 16 traces, each eligible one up to 16, and the attempt that came nearest. The HQ brief carries it as `opportunityLog`. One decision can commit two or three plans in a row (a plan done, then the next objective), and the brief shows only the last. The record keeps all of them.

**Between commitments.** `opportunityEvidence` answers what the reports in hand could support at any moment. Only the offline census asks. It goes through the same report view as a decision.

**Offline.** `braid/opportunity-census.cjs` runs one development battle, prints both sides, and merges several results. It refuses the seeds in `census-sets.json`. It also measures the map: whether three walks short enough to count can exist.

**Switches.** `g5Diagnostics=1` needs `g5Opportunity=1` in the Lab's address and in Defold also `g5Assessment=1`. No drawing or HUD is added.

Constitution review: one owner, reported knowledge only, no new order path, deterministic, off by default, independent QA.

## Reproduction

```
node braid/opportunity-check.cjs --observe                      # G5g's own count, as Kit ran it
node braid/opportunity-census.cjs twin-valleys:4 --until=360    # the same battle, explained
node braid/opportunity-census.cjs urban-village:132 --trace     # a map where the walks fit, with every kept trace
node braid/opportunity-census.cjs --merge a.json b.json         # several --json results together
node braid/opportunity-diagnostics-check.cjs --parity=on        # and off, omit: compare the three digests
```

Defold: `?menus=0&scenario=twin-valleys&seed=4&g5Assessment=1&g5Opportunity=1&g5Diagnostics=1`.
