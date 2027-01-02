// Diagnostic only. Keep a sticky failure rather than silently shifting
// paired measurements to a later tick when their scheduled edge is missed.
export function fixedWindow(args, { fixed, personal, wideControl }, seconds) {
  const options = args.filter(arg => arg === '--warmup-ticks' || arg.startsWith('--warmup-ticks='));
  if (!options.length) return null;
  if (options.length !== 1 || !/^--warmup-ticks=\d+$/.test(options[0]))
    throw new Error('Choose one integer --warmup-ticks=N');
  const warmupTicks = Number(options[0].slice(15));
  if (!Number.isSafeInteger(warmupTicks) || warmupTicks < 1 || warmupTicks > 600)
    throw new Error('Warm-up must be 1–600 host ticks');
  if (!fixed || personal === wideControl)
    throw new Error('Fixed tick windows require --fixed and exactly one assigned mode');
  return { warmupTicks, requestedTicks: seconds * 10 };
}

export function tickBoundary() {
  let latest = null,
    failure = null,
    pending = null;
  function finish(error) {
    if (error) failure ??= error;
    if (!pending) return;
    const { timer, resolve, reject } = pending;
    pending = null;
    clearTimeout(timer);
    if (failure) reject(failure);
    else resolve(latest);
  }
  function observe(evidence) {
    if (failure) return;
    const { round, tick } = evidence ?? {};
    if (
      !Number.isSafeInteger(round) ||
      round < 1 ||
      !Number.isSafeInteger(tick) ||
      tick !== (latest?.tick ?? 0) + 1 ||
      (latest && round !== latest.round)
    ) {
      finish(new Error('Non-contiguous host tick or changed round'));
      return;
    }
    latest = { round, tick };
    if (pending && tick === pending.tick) finish();
  }
  function wait(tick, timeoutMs) {
    if (failure) return Promise.reject(failure);
    if (pending) return Promise.reject(new Error('Host boundary already pending'));
    if (!Number.isSafeInteger(tick) || tick < 1 || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1)
      return Promise.reject(new Error('Invalid host boundary or timeout'));
    if (latest?.tick > tick) {
      finish(new Error('Missed host boundary'));
      return Promise.reject(failure);
    }
    if (latest?.tick === tick) return Promise.resolve(latest);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error('Host boundary timed out')), timeoutMs);
      pending = { tick, resolve, reject, timer };
    });
  }
  return { observe, wait };
}
