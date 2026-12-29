# G5f reported costs in the combined preview

Macro reads the G1 ledger and G5e evidence at commitment. The Defold option selects G5a–f only when the advanced general and world prerequisites are available.

Omit g5Assessment in Defold to remove the G5 stack. In Lab disable strongpointCosts to recover G5e. No behavior promotion, frozen validation or changes to earlier PRs.

## Ordinary Defold worker check

From the repository root with the Defold dependencies installed, run `node tools/defold/support-play.cjs meeting 360` and repeat for bocage and strongpoint. Use seed 4, one tank and two trucks per side. Check team balances, purchases and confirmed map icons on every tick. The worker does not render the HUD or play audio.

For rollback, repeat Meeting with a mode after the duration. Use `node tools/defold/support-play.cjs meeting 360 off` for explicit zero and `node tools/defold/support-play.cjs meeting 360 omit` for the default. Expect all six G5 switches disabled, no G5 entries in either HQ brief, and identical frame counts, packetSha256 and accounts between these controls. The default test command requests G5 explicitly. A matching packet digest alone cannot verify the internal assessment or establish a bypass rate.
