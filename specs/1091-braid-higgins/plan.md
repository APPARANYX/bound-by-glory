# Campaign integration

Start from #1253. The old scene stamps six solid shore boats while deploying everyone on dry ground. Those solids and the tide prevent a normal path from sea. Replace only those craft in M1 before compiling terrain. Derive deck and dry endpoints from the authored marks, preserving the rest of the coast. Reuse the hull sheet from #1272. Do not run its local simulation.

Micro movement in the campaign worker owns a passenger only until the ramp ends. Use the existing fixed tick and ordinary body, input, turn, stamina and pose data. Skip ground settling and shoves only while carried. Passengers never occupy truck seats. Render through the field effects recorder. Keep the field mixer and fog, no new perception inputs. Roll back with `?higgins=0`.

Constitution review covers one movement writer, unchanged knowledge, no random draws for transport, deterministic body and boundary checks, stock-worker isolation and independent browser review. No campaign balance or performance claim. Dependencies run in sequence. No unresolved ownership conflicts with the preview.
