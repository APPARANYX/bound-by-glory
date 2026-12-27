// AudioWorklet. The graph's output stays silent. Only complete packets captured
// inside a single continuous push-to-talk gesture leave this thread.
function muLaw(value) {
  const sample = Math.min(32635, Math.round(Math.abs(value) * 32768)) + 132;
  const exponent = 24 - Math.clz32(sample);
  const mantissa = (sample >> (exponent + 3)) & 15;
  return ((value < 0 ? 128 : 0) | (exponent << 4) | mantissa) ^ 255;
}

class BraidCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.port.onmessage = ({ data }) => {
      this.channel = data.channel;
      this.epoch = data.epoch;
      this.phase = this.sum = this.n = 0;
      this.packet = null;
    };
  }

  process(inputs) {
    const input = inputs[0][0];
    if (!this.channel || !input) return true;
    // Area average to exactly 16 kHz, including fractional ratios such as 44.1 kHz.
    for (let i = 0; i < input.length; i++) {
      let remaining = 16000;
      while (remaining > 0) {
        const weight = Math.min(remaining, sampleRate - this.phase);
        this.sum += weight * input[i];
        this.phase += weight;
        remaining -= weight;
        if (this.phase !== sampleRate) continue;
        if (!this.packet) {
          this.packet = new Uint8Array(321);
          this.packet[0] = this.channel;
        }
        this.packet[++this.n] = muLaw(this.sum / sampleRate);
        this.phase = this.sum = 0;
        if (this.n === 320) {
          this.port.postMessage({ epoch: this.epoch, packet: this.packet }, [this.packet.buffer]);
          this.packet = null;
          this.n = 0;
        }
      }
    }
    return true;
  }
}

registerProcessor('braid-capture', BraidCapture);
