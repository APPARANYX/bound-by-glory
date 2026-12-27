// One audio graph per connection. Listening never requests microphone access.
const pcm = Float32Array.from({ length: 256 }, (_, byte) => {
  const u = byte ^ 255;
  const magnitude = (((u & 15) * 8 + 132) << ((u >> 4) & 7)) - 132;
  return (u & 128 ? -magnitude : magnitude) / 32768;
});

export function createVoice({ send, onStatus = () => {}, onSpeaker = () => {} }) {
  let ctx, mix, radio, stream, source, capture, loaded;
  let alive = false,
    closed = false,
    muted = false,
    pending = false;
  let talking = null,
    epoch = 0,
    error = '';
  const controller = new AbortController();
  const events = { signal: controller.signal };
  const next = new Map();
  const active = new Set();

  function status() {
    if (!closed) onStatus({ mic: !!stream, muted, pending, talking, error });
  }

  async function listen() {
    if (closed) return false;
    try {
      if (!ctx) {
        ctx = new AudioContext({ latencyHint: 'interactive' });
        mix = ctx.createDynamicsCompressor();
        mix.connect(ctx.destination);
        radio = ctx.createBiquadFilter();
        radio.type = 'highpass';
        radio.frequency.value = 300;
        const low = ctx.createBiquadFilter();
        low.type = 'lowpass';
        low.frequency.value = 3400;
        radio.connect(low);
        low.connect(mix);
      }
      if (ctx.state !== 'running') await ctx.resume();
      return !closed;
    } catch {
      error = 'Voice playback unavailable';
      status();
      return false;
    }
  }

  function ptt(mode) {
    if (mode !== 'radio' && mode !== 'local') mode = null;
    if (!alive || closed || document.hidden || !stream) mode = null;
    if (talking === mode) return;
    talking = mode;
    if (mode) void listen();
    stream.getAudioTracks()[0].enabled = !!mode;
    // Reject packets queued before release or a switch between open air and squad radio.
    capture.port.postMessage({ epoch: ++epoch, channel: mode === 'radio' ? 2 : mode ? 1 : 0 });
    status();
  }

  function releaseMic() {
    ptt(null);
    if (capture) {
      capture.port.onmessage = null;
      capture.port.close();
      capture.disconnect();
    }
    source?.disconnect();
    stream?.getTracks().forEach(track => track.stop());
    capture = source = stream = null;
    status();
  }

  async function toggleMic() {
    if (closed || pending) return;
    if (stream) return releaseMic();
    error = '';
    pending = true;
    status();
    try {
      if (!(await listen())) return;
      if (!ctx.audioWorklet || !navigator.mediaDevices?.getUserMedia) {
        error = 'Microphone requires HTTPS or localhost and AudioWorklet';
        return;
      }
      if (!loaded) {
        await ctx.audioWorklet.addModule('/capture.js');
        loaded = true;
      }
      if (closed) return;
      const mic = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true }
      });
      if (closed) return mic.getTracks().forEach(track => track.stop());
      stream = mic;
      const track = mic.getAudioTracks()[0];
      track.enabled = false;
      track.onended = () => {
        if (stream === mic) releaseMic();
      };
      source = ctx.createMediaStreamSource(mic);
      capture = new AudioWorkletNode(ctx, 'braid-capture');
      capture.port.onmessage = ({ data }) => {
        if (talking && data.epoch === epoch && !closed && !document.hidden) send(data.packet);
      };
      capture.onprocessorerror = () => {
        if (stream === mic) {
          error = 'Voice capture interrupted';
          releaseMic();
        }
      };
      source.connect(capture);
      capture.connect(ctx.destination); // silent output keeps the worklet in the active graph
    } catch {
      error = 'Microphone unavailable. Check site permission and input device.';
      releaseMic();
    } finally {
      pending = false;
      status();
    }
  }

  function silence() {
    for (const sound of active) sound.stop();
    active.clear();
    next.clear();
  }

  function receive(buffer) {
    if (closed || !alive || muted || ctx?.state !== 'running') return;
    const data = new Uint8Array(buffer);
    if (data.length !== 325 || data[0] !== 0x56 || (data[1] !== 1 && data[1] !== 2)) return;
    const id = data[2] | (data[3] << 8);
    const now = ctx.currentTime;
    // Small per-speaker jitter buffer. Discard stale bursts instead of building latency.
    const start = (next.get(id) || 0) > now ? next.get(id) : now + 0.04;
    if (start > now + 0.12) return;
    const sound = ctx.createBufferSource();
    sound.buffer = ctx.createBuffer(1, 320, 16000);
    const samples = sound.buffer.getChannelData(0);
    const level = data[4] / 255;
    for (let i = 0; i < samples.length; i++) samples[i] = level * pcm[data[5 + i]];
    sound.connect(data[1] === 2 ? radio : mix);
    sound.onended = () => active.delete(sound);
    active.add(sound);
    sound.start(start);
    next.set(id, start + 0.02);
    onSpeaker(id, data[1] === 2 ? 'radio' : 'local');
  }

  function setAlive(value) {
    if (alive === !!value) return;
    alive = !!value;
    if (!alive) {
      ptt(null);
      silence();
    }
  }

  function toggleMute() {
    muted = !muted;
    if (muted) silence();
    else void listen();
    status();
  }

  function close() {
    if (closed) return;
    closed = true;
    controller.abort();
    releaseMic();
    silence();
    if (ctx && ctx.state !== 'closed') void ctx.close();
  }

  const channel = event => (event.code === 'KeyV' ? 'local' : event.code === 'KeyB' ? 'radio' : null);
  window.addEventListener(
    'keydown',
    event => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target.closest?.('input,textarea,select,[contenteditable]')) return;
      if (channel(event)) ptt(channel(event));
    },
    events
  );
  window.addEventListener(
    'keyup',
    event => {
      if (channel(event) === talking) ptt(null);
    },
    events
  );
  window.addEventListener('blur', () => ptt(null), events);
  document.addEventListener('visibilitychange', () => ptt(null), events);
  window.addEventListener('pagehide', close, events);
  return { listen, toggleMic, toggleMute, ptt, receive, setAlive, close };
}
