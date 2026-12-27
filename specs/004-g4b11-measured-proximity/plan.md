# Plan

A squad can supply the nearest location before its history is long enough to measure progress. A newly dismounted squad could therefore prevent consolidation even when the squads with measured progress are much farther away.

In axisStats, retain the minimum distance across fresh fixes and take a second minimum immediately after the existing history check. The latter has the same reporting precision. An axis without a qualifying squad still has no measured stats. The existing ledger uses the second minimum only where it decides whether an attack near the objective is gaining ground. Do not change the power calculation, destination selection or order dispatch.

Start with a paired controlled case with only the duration of the near squad’s continuous reports changed. Check default rollback and compare current and accepted histories. Use fixed simulations and local Lab with two HQ briefs. Compare actual capture, loss and adverse-window outcomes against #1209 regardless of the predicted mechanism. No default activation or merge.
