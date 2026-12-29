-- The battle clock (live.script update): how much of a frame's real time the battle is owed, how many ticks a
-- frame may advance, and what is left owed afterwards.
--
-- ?clockFix=0 (braid.clockFix=0): as before. The engine credited a frame at most 1/30 s (Defold's default
-- engine.max_time_step), so a 67 ms hitch gave the battle 33 ms and lost the rest, and after the frame's
-- ticks all but one tick of the time owed was dropped, so a late tick from the worker lost time too. Both
-- slowed the battle below real time whenever frames got expensive.
--
-- On: game.project raises engine.max_time_step (project.cjs) and a frame is credited its real time up to
-- FRAME_CAP (a stall longer than that, such as a hidden tab, is not caught up). Time owed is kept up to
-- BACKLOG and paid back by advancing ticks as the worker delivers them, at most STEPS in one frame; only
-- beyond BACKLOG is time dropped (counted as "dropped" by ?perf=1), so a slow worker still slows the battle
-- rather than piling up a debt it can never pay.
local M = {}

M.TICK = 0.1
M.FRAME_CAP = 0.25
M.BACKLOG = 0.5
M.STEPS = 3
M.OLD_CAP = 1 / 30

-- A frame's dt as the battle may take it, and the seconds of it lost to the cap. Given the frame's real
-- length by the clock (?perf=1), the loss includes what the engine's own max_time_step cut before Lua saw it.
function M.cap(dt, fix, real)
    local capped = math.min(dt, fix and M.FRAME_CAP or M.OLD_CAP)
    return capped, math.max(0, (real or dt) - capped)
end

-- Scale only the spectator's time credit, after capping wall time. Every
-- worker request still advances exactly one normal TICK. No fast catch-up
-- when the spectator slows down or takes control.
function M.rate(value)
    local n = tonumber(value)
    if n == 0.5 or n == 2 or n == 4 or n == 8 then return n end
    return 1
end

function M.credit(acc, dt, fix, rate)
    return acc + math.min(dt, fix and M.FRAME_CAP or M.OLD_CAP) * (rate or 1)
end

-- Whether the frame may advance another tick, having advanced n already (the worker's readiness is the
-- caller's to check).
function M.may_step(acc, n, fix)
    return acc >= M.TICK and (not fix or n < M.STEPS)
end

-- What stays owed after the frame's ticks, and the seconds dropped.
function M.settle(acc, fix)
    local keep = fix and M.BACKLOG or M.TICK
    if acc <= keep then return acc, 0 end
    return keep, acc - keep
end

-- How far the drawing is between the last tick and the next (owed time beyond a tick draws the next tick).
function M.alpha(acc)
    return math.min(1, acc / M.TICK)
end

return M
