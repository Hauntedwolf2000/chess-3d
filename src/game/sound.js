// Battle audio: recordings from 0 A.D. (Wildfire Games, CC BY-SA 3.0).
// Each one is trimmed and levelled as it loads, so it starts on the exact frame
// of the action it belongs to.
const FILES = {
  clash: ['sword_attack_01', 'sword_attack_05'],
  hit: ['swordhit_11', 'swordhit_12', 'swordhit_13b', 'swordhit_15', 'swordhit_16'],
  scream: ['male_death_01', 'male_death_02', 'male_death_06', 'male_death_07', 'male_death_09', 'male_death_13'],
  trumpet: ['elephant_attack1', 'elephant_attack2'],
  elephantDie: ['elephant_death1'],
  neigh: ['horse_attack1', 'horse_attack2'],
  horseDie: ['horse_death1'],
  step: ['hstep_dirt_MN_11', 'hstep_dirt_MN_12'],
  runStep: ['hstep_run_dirt_MN_11'],
};

let ctx;
let output;
let wind;
let enabled = true;
const clips = {}; // name -> { buffer, start, peak }

// Browsers only allow audio after a click or key press, so everything is set up then.
function unlock() {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    // A compressor keeps overlapping blows loud without distorting.
    output = ctx.createDynamicsCompressor();
    output.connect(ctx.destination);
    load();
    startWind();
  }
  if (ctx.state === 'suspended') ctx.resume();
}
window.addEventListener('pointerdown', unlock, { capture: true });
window.addEventListener('keydown', unlock, { capture: true });

// Where the sound really begins (many files open with silence) and how loud it gets.
function measure(buffer) {
  const data = buffer.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  const first = data.findIndex((v) => Math.abs(v) > peak * 0.15);
  return { buffer, start: Math.max(0, first / buffer.sampleRate - 0.01), peak: peak || 1 };
}

function load() {
  for (const name of Object.values(FILES).flat()) {
    fetch(`${import.meta.env.BASE_URL}sounds/${name}.ogg`)
      .then((response) => response.arrayBuffer())
      .then((data) => ctx.decodeAudioData(data))
      .then((buffer) => (clips[name] = measure(buffer)))
      .catch(() => console.warn(`Could not load sound ${name}`));
  }
}

// volume: loudest point, 0–1. length: cut off (or loop) to exactly this long.
function sample(kind, { volume = 0.8, delay = 0, rate = 1, length } = {}) {
  unlock();
  const pool = FILES[kind];
  const clip = clips[pool[Math.floor(Math.random() * pool.length)]];
  if (!clip) return;

  const at = ctx.currentTime + delay;
  const source = ctx.createBufferSource();
  source.buffer = clip.buffer;
  source.playbackRate.value = rate * (0.95 + Math.random() * 0.1); // no two blows alike
  const amp = ctx.createGain();
  const level = volume / clip.peak;
  amp.gain.setValueAtTime(level, at);
  source.connect(amp).connect(output);
  source.start(at, clip.start);

  if (length) {
    source.loop = true;
    source.loopStart = clip.start;
    source.loopEnd = clip.buffer.duration;
    amp.gain.setValueAtTime(level, at + Math.max(0, length - 0.07));
    amp.gain.linearRampToValueAtTime(0, at + length);
    source.stop(at + length);
  }
}

function tone(freq, duration, { gain = 0.1, delay = 0 } = {}) {
  unlock();
  const at = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.frequency.value = freq;
  amp.gain.setValueAtTime(gain, at);
  amp.gain.exponentialRampToValueAtTime(0.001, at + duration);
  osc.connect(amp).connect(output);
  osc.start(at);
  osc.stop(at + duration);
}

// A low wind across the battlefield.
function startWind() {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 280;
  const gust = ctx.createOscillator();
  const depth = ctx.createGain();
  gust.frequency.value = 0.13;
  depth.gain.value = 120;
  gust.connect(depth).connect(filter.frequency);
  wind = ctx.createGain();
  wind.gain.value = enabled ? 0.05 : 0;
  source.connect(filter).connect(wind).connect(output);
  source.start();
  gust.start();
}

export function setSoundEnabled(on) {
  enabled = on;
  if (wind) wind.gain.value = on ? 0.05 : 0;
}

export const sounds = {
  select: () => tone(520, 0.05, { gain: 0.04 }),

  // Footfalls last exactly as long as the piece is moving. (seconds)
  march: (seconds) => sample('step', { volume: 0.4, length: seconds }),
  gallop: (seconds) => sample('runStep', { volume: 0.55, rate: 1.35, length: seconds }),
  stomp: (seconds) => sample('step', { volume: 0.75, rate: 0.6, length: seconds }),

  // The first blade strike.
  wound: () => sample('hit', { volume: 0.75 }),
  // The killing blow, then the body reaching the ground.
  capture: () => {
    sample('clash', { volume: 0.85 });
    sample('hit', { volume: 0.55 });
    sample('step', { volume: 0.85, rate: 0.45, length: 0.28, delay: 1.05 });
  },
  scream: () => sample('scream', { volume: 0.8, delay: 0.03 }),
  trumpet: () => sample('trumpet', { volume: 0.7 }),
  elephantDie: () => sample('elephantDie', { volume: 0.85, delay: 0.08 }),
  neigh: () => sample('neigh', { volume: 0.65 }),
  horseDie: () => sample('horseDie', { volume: 0.8, delay: 0.08 }),

  check: () => {
    tone(880, 0.15, { delay: 0.35 });
    tone(1100, 0.2, { delay: 0.5 });
  },
  end: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, { delay: 0.4 + i * 0.14 })),
};
