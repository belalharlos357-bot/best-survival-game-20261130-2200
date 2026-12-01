// Synthesized sound: surf, gulls, splashes and stings, all generated with
// WebAudio oscillators and noise. No audio files, no network.

let ctx = null;
let master = null;
let muted = false;
let surfGain = null;

export function initAudio() {
  if (ctx || typeof window === 'undefined' || !window.AudioContext) return;
  try {
    ctx = new window.AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    startSurf();
  } catch {
    ctx = null;
  }
}

function noiseBuffer() {
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function startSurf() {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer();
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  surfGain = ctx.createGain();
  surfGain.gain.value = 0.05;
  src.connect(filter);
  filter.connect(surfGain);
  surfGain.connect(master);
  src.start();
  // Slow swell, like waves deciding.
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.09;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.025;
  lfo.connect(lfoGain);
  lfoGain.connect(surfGain.gain);
  lfo.start();
}

function tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null) {
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
  gain.gain.setValueAtTime(vol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start();
  osc.stop(ctx.currentTime + dur);
}

function splash(vol = 0.12, freq = 900) {
  if (!ctx || muted) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer();
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start();
  src.stop(ctx.currentTime + 0.25);
}

export const sfx = {
  gather() { splash(0.08, 700); tone(320, 0.09, 'triangle', 0.08, 240); },
  pickup() { tone(660, 0.1, 'sine', 0.12, 880); },
  swing() { splash(0.05, 1600); },
  hit() { tone(140, 0.12, 'square', 0.1, 70); splash(0.1, 500); },
  hurt() { tone(220, 0.2, 'sawtooth', 0.14, 110); },
  craft() { tone(440, 0.1, 'triangle', 0.12); setTimeout(() => tone(660, 0.14, 'triangle', 0.12), 70); },
  build() { tone(180, 0.12, 'square', 0.1, 120); setTimeout(() => tone(240, 0.12, 'square', 0.1, 160), 90); },
  eat() { tone(300, 0.08, 'sine', 0.1, 200); setTimeout(() => tone(260, 0.08, 'sine', 0.1, 180), 90); },
  sting() { tone(900, 0.18, 'sawtooth', 0.12, 300); },
  gull() { tone(1200, 0.16, 'sine', 0.05, 800); },
  thunder() { splash(0.3, 120); tone(55, 0.7, 'sine', 0.2, 35); },
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.14), i * 130)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.12), i * 160)); },
};

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function setSurfLevel(level) {
  if (surfGain) surfGain.gain.value = 0.03 + level * 0.07;
}
