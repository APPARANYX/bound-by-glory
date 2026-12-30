// Client: channel byte, then exactly 20 ms of mono 16 kHz µ-law. No address, sender,
// position or gain is accepted from the mic. Recheck eligibility on every frame.
'use strict';

const LOCAL = 1,
  RADIO = 2,
  RANGE = 35;
const senders = new WeakMap();
const listeners = new WeakMap();

function takeFrame(peer, now) {
  let budget = senders.get(peer);
  if (!budget) {
    budget = { at: now, credit: 5 };
    senders.set(peer, budget);
  }
  budget.credit = Math.min(5, budget.credit + (now - budget.at) / 20);
  budget.at = now;
  if (budget.credit < 1) return null;
  budget.credit--;
  return budget;
}

// Limit decoding and fan-out even at a crowded spawn. Keep the admitted voices
// stable between packets. Reserve at least one of the four slots for radio.
function admit(listener, token, channel, now) {
  let slots = listeners.get(listener);
  if (!slots) listeners.set(listener, (slots = Array.from({ length: 4 }, () => ({ until: 0 }))));
  let local = 0,
    active = -1,
    free = -1;
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    if (slot.until <= now) free = i;
    else if (slot.token === token) active = i;
    else if (slot.channel === LOCAL) local++;
  }
  const index = active < 0 ? free : active;
  if (index < 0 || (channel === LOCAL && local >= 3)) return -1;
  const slot = slots[index];
  slot.token = token; // just the sender's rate bucket, never retain a disconnected socket
  slot.channel = channel;
  slot.until = now + 120;
  return index;
}

function routeVoice(sender, bytes, peers, now = performance.now()) {
  if (!(bytes instanceof Uint8Array) || bytes.length !== 321) return false;
  const channel = bytes[0];
  if (channel !== LOCAL && channel !== RADIO) return false;
  const token = sender.alive && takeFrame(sender, now);
  if (!token) return true;
  if (
    channel === RADIO &&
    (!Number.isInteger(sender.team) || !Number.isInteger(sender.squad) || sender.squad < 1)
  ) {
    return true;
  }
  for (const peer of peers) {
    if (peer === sender || !peer.alive) continue;
    let gain = 255;
    if (channel === RADIO) {
      if (sender.team !== peer.team || sender.squad !== peer.squad) continue;
    } else {
      const dx = sender.x - peer.x,
        dz = sender.z - peer.z;
      const d2 = dx * dx + dz * dz;
      if (!(d2 < RANGE * RANGE)) continue;
      gain = Math.max(1, Math.round(255 * (1 - Math.sqrt(d2) / RANGE)));
    }
    const slot = admit(peer, token, channel, now);
    if (slot < 0) continue;
    const out = Buffer.allocUnsafe(325);
    out[0] = 0x56;
    out[1] = channel;
    // Never reveal a hidden opponent's soldier index through the voice header.
    out.writeUInt16LE(sender.team === peer.team ? sender.id : 65532 + slot, 2);
    out[4] = gain;
    out.set(bytes.subarray(1), 5);
    peer.sendVoice(out);
  }
  return true;
}

module.exports = { routeVoice };
