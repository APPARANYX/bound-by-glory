# Plan and ownership

Stack three drafts above #1308. First restore title access and v1 files on the shared compiler. Next add bounded order data, trigger evaluation and constraints in the derived worker, including an editable crossings example. Finally add canvas overlays, inspector controls and direct playtesting. Roll back with `?missions=0`, disable v2 launch with `?scenarioOrders=0`, or revert in reverse order.

## Constitution check

Keep stock simulation sources and ordinary tactical decisions independent of the editor. The worker resolves the same authored data on both paint and simulation paths. Only template data supplies vehicle starts and stops. No second clock, position writer, controller or live enemy feed. Use existing engineer completion and obstacle state. Keep trigger facts separate from actor perception. Reuse the current tests and run additional deterministic offline regressions. Kit owns browser evidence. No merge or publication to production.
