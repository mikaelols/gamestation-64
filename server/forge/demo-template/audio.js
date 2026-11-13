// Tiny WebAudio synth. Nothing loads from the network.
export function createAudio(enabled) {
  let ctx = null;

  function unlock() {
    if (!enabled) return;
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  function tone(freq, dur, type = 'square', vol = 0.07, slide = 0, delay = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  return {
    unlock,
    start: () => [440, 554, 659, 880].forEach((f, i) => tone(f, 0.12, 'square', 0.06, 0, i * 0.07)),
    collect: (combo = 1) => tone(480 + combo * 55, 0.12, 'square', 0.06, 280),
    hit: () => tone(180, 0.35, 'sawtooth', 0.1, -120),
    power: () => [392, 523, 784].forEach((f, i) => tone(f, 0.14, 'triangle', 0.09, 0, i * 0.08)),
    level: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.1, 'square', 0.06, 0, i * 0.06)),
    over: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.22, 'triangle', 0.09, 0, i * 0.16)),
  };
}
