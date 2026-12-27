# Validation guide (planned, not yet runnable)
1. Run new offline manifest and lifecycle checks when introduced by each slice. Assert flags off, rejected request, both sides, single execution, epoch reset, map boundary, budget, and disabled comparison. Drop tests include blocked placement, abort and one squad.
2. Export Defold assets using existing pack path; run the export/adapter/payload guards. Compare manifest sizes and screenshot artifacts at pinned head.
3. Kit: exact-head Defold + Lab preview, both factions, each mission, smoke/terrain/fog/zoom and three parachute layers; check ground activation only at landing and successful reset. Record screenshots/video and raw metrics. Kit alone launches browser checks and sanctioned paired benchmarks.
4. No merge/default-on unless exact-head CI, Kit gates and Ivan's specific PR approval.
