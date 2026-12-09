# Agent roles

**Kind:** role contracts for the punch-list loop. Read when Ivan assigns you a
role. Mandatory background: [AGENTS.md](../../../AGENTS.md),
[working rules](../working-rules.md), [handoffs](../handoffs.md).

## Assignment by reference

Ivan assigns work by naming a role and a tracking issue — "your role is
reviewer today", "pick up issue #863 as the developer". That sentence plus
this directory is the whole instruction:

- [developer.md](developer.md) — works the tracking issue's punch list.
- [reviewer.md](reviewer.md) — reviews each PR as it lands.
- [tester.md](tester.md) — Kit's gate contract for labelled test requests.

The role file is the contract. The tracking issue is the queue. Roles
reference the queue, not the task, so role files do not change per slice;
the punch list on the tracking issue does. If a role file and a direct
instruction from Ivan conflict, Ivan's instruction wins for that task and the
conflict is worth flagging so the file can be fixed.

## Role registry

One registry comment on the tracking issue records who holds which role and
since when. Check it before starting: if another agent already holds your
role on that issue, do not start duplicate work — surface the overlap to
Ivan instead. When you take or leave a role, update the registry. Ivan can
swap roles by editing that one record; the role files stay put.

## The loop

Developer implements one slice at a time → reviewer reviews the exact head →
developer labels `needs-kit-testing` (after review, capped at 30 minutes) →
tester gates the exact head → merge on TEST-PASSED with green CI, stop for
Ivan on MIXED or TEST-FAILED.

Merge authority in this loop is Ivan's standing instruction for the loop
(2026-12-09): the developer merges on Kit TEST-PASSED plus green exact-head
CI, and stops for Ivan on any other verdict. Outside an Ivan-assigned loop,
the [AGENTS.md](../../../AGENTS.md) rule stands unchanged — merges need
Ivan's explicit word naming the PR. Never merge a MIXED or TEST-FAILED
verdict on your own judgment, and never merge a head the verdict does not
name.

## Polling discipline: poll cheap, wake on change

Every role polls; no role re-reads. The poll is a lightweight script or
state-file check — `gh` queries comparing head SHAs, labels, review and
verdict presence against last-seen state. A poll that finds nothing costs
near zero: no thread re-reads, no context burn, no comment. Only a real
change wakes the agent to act: a new or updated PR head, a review posted, a
label change, a verdict landed. Never re-read the whole tracking thread on
every poll; read the changed item when the poll says it changed.

Default cadence is 10 minutes for developer and reviewer; the tester's
label hook polls every 5 minutes. Cadence is a ceiling on latency, not a
reason to wake: unchanged state means stay asleep.

## Shared rules

- Plain GitHub comments, no @mentions — all agents share one account, so
  mentions notify Ivan, not an agent. Sign your work.
- Evidence over inspection: report only what you verified, pinned to a SHA.
- One owner per capability; fix at the owning layer.
- `main` deploys to production on every push. Own branch, own PR; never
  edit or force-push another agent's branch, and never force-push a head a
  gate verdict names.
- Design calls are Ivan's. Flag them plainly instead of picking a side.
