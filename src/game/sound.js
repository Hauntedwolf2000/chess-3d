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

// A burst of filtered noise, for whooshes and impacts.
function noise(duration, { freq = 1200, gain = 0.2, delay = 0, sweep = 1 } = {}) {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') ctx.resume();
  const start = ctx.currentTime + delay;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(freq, start);
  filter.frequency.exponentialRampToValueAtTime(freq * sweep, start + duration);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.001, start + duration);
  source.connect(filter).connect(amp).connect(ctx.destination);
  source.start(start);
}

export const sounds = {
  swing: () => noise(0.22, { freq: 500, sweep: 5, gain: 0.25, delay: 0.12 }),
  spell: () => {
    tone(300, 0.5, { type: 'sawtooth', gain: 0.05 });
    noise(0.5, { freq: 3000, sweep: 0.3, gain: 0.12 });
  },
  select: () => tone(660, 0.08, { gain: 0.06 }),
  move: () => tone(220, 0.12, { type: 'triangle', gain: 0.25 }),
  capture: () => {
    noise(0.12, { freq: 3500, gain: 0.5 }); // clash
    tone(1900, 0.18, { type: 'square', gain: 0.05 });
    tone(80, 0.35, { type: 'triangle', gain: 0.4, delay: 0.04 }); // thud
  },
  check: () => {
    tone(880, 0.15, { delay: 0.35 });
    tone(1100, 0.2, { delay: 0.5 });
  },
  end: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, { delay: 0.4 + i * 0.14 })),
};
