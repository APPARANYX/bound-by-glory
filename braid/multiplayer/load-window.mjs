// The server publishes a tick before the socket can deliver its packets.
// Count exactly (begin, end] for each fixed seat, including silent seats.
import assert from 'node:assert/strict';

export function deliveryWindow(begin, count) {
  const gaps = [];
  const seats = Array.from({ length: count }, () => ({
    tick: begin,
    frames: 0,
    bytes: 0,
    maxGapMs: null
  }));
  let end;
  function receive(index, tick, now, bytes) {
    if (tick <= begin || (end !== undefined && tick > end)) return;
    const seat = seats[index];
    assert.ok(tick > seat.tick, 'Duplicate or out-of-order snapshot');
    if (seat.frames) {
      const gap = now - seat.last;
      gaps.push(gap);
      seat.maxGapMs = Math.max(seat.maxGapMs ?? 0, gap);
    }
    seat.last = now;
    seat.tick = tick;
    seat.frames++;
    seat.bytes += bytes;
  }
  function close(tick) {
    assert.ok(tick > begin, 'Measurement window is empty');
    assert.ok(
      seats.every(s => s.tick <= tick),
      'Snapshot outside host measurement window'
    );
    end = tick;
  }
  function summary() {
    assert.ok(end !== undefined);
    const framesExpected = (end - begin) * count;
    const framesReceived = seats.reduce((sum, s) => sum + s.frames, 0);
    return {
      firstTick: begin + 1,
      lastTick: end,
      framesExpected,
      framesReceived,
      missingTicks: framesExpected - framesReceived,
      frameBytesReceived: seats.reduce((sum, s) => sum + s.bytes, 0),
      byClient: seats.map(({ frames, bytes, maxGapMs }) => ({
        frames,
        missing: end - begin - frames,
        bytes,
        maxGapMs
      }))
    };
  }
  return { receive, close, pending: () => seats.some(s => s.tick < end), summary, gaps };
}
