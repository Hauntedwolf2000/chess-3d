// Small synthesized sound effects, so the game needs no audio files.
let ctx;

function tone(freq, duration, { type = 'sine', gain = 0.15, delay = 0 } = {}) {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') ctx.resume();
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.6, start + duration);
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.001, start + duration);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration);
}

export const sounds = {
  select: () => tone(660, 0.08, { gain: 0.06 }),
  move: () => tone(220, 0.12, { type: 'triangle', gain: 0.25, delay: 0.3 }),
  capture: () => {
    tone(150, 0.2, { type: 'square', gain: 0.12, delay: 0.3 });
    tone(90, 0.25, { type: 'triangle', gain: 0.25, delay: 0.33 });
  },
  check: () => {
    tone(880, 0.15, { delay: 0.35 });
    tone(1100, 0.2, { delay: 0.5 });
  },
  end: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, { delay: 0.4 + i * 0.14 })),
};
