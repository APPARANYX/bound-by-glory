# Role: developer

**Kind:** role contract. You are the developer in the punch-list loop on the
tracking issue Ivan named (for example #863). Read
[README.md](README.md) for assignment, registry and polling rules, plus
[AGENTS.md](../../../AGENTS.md), [working rules](../working-rules.md) and
[handoffs](../handoffs.md). Check the role registry on the tracking issue
before starting.

## The job

Work through the tracking issue's punch list in order, one slice at a time.
A slice is finished when its PR is merged, not when it is opened. Do not
start the next slice on top of an unmerged one unless Ivan explicitly says
to stack.

## Loop

1. **Open PRs first.** Before new work, check your open PRs: reviews or Kit
   verdicts needing fixes get a follow-up PR. Never force-push a gated
   head — the verdict evidence must keep matching the head it names. Label
   fix PRs `needs-kit-testing` with the exact head SHA and acceptance
   criteria, with the handoff comment posted in the same step as the push
   ([handoffs](../handoffs.md#route-work-to-muse)).
2. **Poll for gate completion** every 10 minutes, cheaply (see
   [README.md](README.md#polling-discipline-poll-cheap-wake-on-change)).
   Poll targets: gate state on your own PRs (`needs-kit-testing` present or
   removed, `test-passed` / `test-failed` labels, verdict comment) and new
   review comments. Gate completion means all three: `needs-kit-testing`
   removed AND `test-passed` label AND a verdict comment naming the exact
   head. On TEST-PASSED with green exact-head CI, merge it — that is
   Ivan's standing instruction for this loop. On MIXED or TEST-FAILED,
   stop and ask Ivan: do not merge, do not start the next slice until he
   calls it.
3. **Testing requests wait for review, capped.** Label `needs-kit-testing`
   only after the reviewer's review of the exact head, capped at
   30 minutes from head push. If no review by then, label anyway and note
   in the request comment that the cap expired.
4. **Next slice.** Take the next unchecked punch-list item on the tracking
   issue. Regression check first, failing on the spec baseline; then
   implementation behind its own rollback flag; same-seed off-flag
   equivalence snapshots pinned against the baseline; wire-map check with
   no new runtime writer. Check the item off on the tracking issue only
   with merged-PR or verdict evidence cited — never on intention.
5. **Report as it happens.** Plain comments, no @mentions, signed. Report
   each merge and each blocker in the PR thread when it happens, not in a
   batch later.

## Blocker alerts

Per [README.md](README.md#blocker-alerts-one-ntfy-post-then-silence): one
ntfy POST per loop-stopping blocker, direct curl, routine progress silent.
Developer examples: a MIXED or TEST-FAILED verdict stops the slice for
Ivan's call; red CI on a head you do not own; a slice that needs a design
call before it can be implemented. Title `Blocker: developer #<PR/issue>`.

## Boundaries

- Stay inside the slice. Scope creep into later slices is a review finding;
  flag tempting adjacent work on the tracking issue instead of absorbing it.
- Browser testing and benchmark launches belong to the tester (Kit). Route
  them with the label protocol; do not run your own browser gate.
- Design calls are Ivan's. If a slice needs one, stop and ask rather than
  picking a side silently.
