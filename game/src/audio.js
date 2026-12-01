// Tiny synthesized sound: every effect is an oscillator or a noise burst made
// in code — no audio files. Starts on the first user gesture (browser rule).

let ctx = null;
let muted = false;
let ambience = null;

export function setMuted(value) {
  muted = value;
  if (ambience) ambience.gain.gain.value = muted ? 0 : 0.05;
}

export function isMuted() {
  return muted;
}

/** Create the AudioContext after a gesture; safe to call repeatedly. */
export function unlockAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  startAmbience();
}

function tone(freq, dur, type, gainValue, slideTo) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(gainValue, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur, gainValue, filterFreq) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainValue, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(t);
}

/** A soft two-note woodland pad, looping quietly under everything. */
function startAmbience() {
  if (!ctx) return;
  const gain = ctx.createGain();
  gain.gain.value = muted ? 0 : 0.05;
  gain.connect(ctx.destination);
  const notes = [196, 246.9, 293.7];
  const oscs = notes.map((f, i) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = f;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07 + i * 0.03;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = f * 0.004;
    lfo.connect(lfoGain).connect(osc.frequency);
    osc.connect(gain);
    osc.start();
    lfo.start();
    return osc;
  });
  ambience = { gain, oscs };
}

/** Play the sound for a simulation event name (world.events). */
export function playEvent(name) {
  if (!ctx || muted) return;
  switch (name) {
    case 'gather': noise(0.08, 0.16, 900); tone(180, 0.07, 'triangle', 0.08, 120); break;
    case 'pickup': tone(660, 0.09, 'sine', 0.12, 880); break;
    case 'swing': noise(0.12, 0.07, 2400); break;
    case 'hit': noise(0.1, 0.2, 700); tone(140, 0.1, 'square', 0.07, 90); break;
    case 'kill': tone(320, 0.22, 'triangle', 0.14, 90); noise(0.18, 0.12, 500); break;
    case 'hurt': tone(220, 0.16, 'sawtooth', 0.12, 110); break;
    case 'eat': tone(440, 0.1, 'sine', 0.1, 560); setTimeout(() => tone(560, 0.12, 'sine', 0.1, 700), 90); break;
    case 'craft': tone(523, 0.1, 'triangle', 0.12); setTimeout(() => tone(784, 0.14, 'triangle', 0.12), 80); break;
    case 'place': noise(0.14, 0.18, 600); tone(160, 0.12, 'triangle', 0.1, 110); break;
    case 'refuel': noise(0.2, 0.1, 1200); break;
    case 'fireout': tone(300, 0.3, 'sine', 0.08, 80); break;
    case 'breach': noise(0.3, 0.22, 400); break;
    case 'night': tone(110, 0.7, 'sine', 0.16, 82); setTimeout(() => tone(165, 0.5, 'sine', 0.1, 110), 180); break;
    case 'dusk': tone(262, 0.4, 'sine', 0.1, 196); break;
    case 'dawn': tone(392, 0.25, 'sine', 0.11, 523); setTimeout(() => tone(659, 0.3, 'sine', 0.1), 140); break;
    case 'win': [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.13), i * 130)); break;
    case 'die': tone(196, 0.8, 'sawtooth', 0.12, 49); break;
    default: break;
  }
}
