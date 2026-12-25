// TETR.IO-inspired WebAudio synth engine: crisp tactile clicks, punchy hard drops,
// escalating 16-step combo bells, B2B harmonic chimes, Surge blast, and garbage cues.
let ac, out, noise, level = 0.4;
export function volume(v) { level = v; if (out) out.gain.value = v; }

export function wake() {
  if (!ac) {
    const A = globalThis.AudioContext; if (!A) return;
    ac = new A({ latencyHint: 'interactive' });
    out = ac.createGain(); out.gain.value = level;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -10; comp.knee.value = 12; comp.ratio.value = 6;
    comp.attack.value = 0.002; comp.release.value = 0.12;
    out.connect(comp).connect(ac.destination);
    noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.4), ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
}

function env(vol, at, len, attack = 0.002) {
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(vol, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  g.connect(out);
  return g;
}

function tone(type, from, to, len, vol, wait = 0, attack = 0.002) {
  const at = ac.currentTime + wait, o = ac.createOscillator();
  o.type = type; o.frequency.setValueAtTime(from, at);
  if (to !== from) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + len);
  o.connect(env(vol, at, len, attack));
  o.start(at); o.stop(at + len + 0.01);
}

function filtTone(type, from, to, len, vol, cutoff, wait = 0) {
  const at = ac.currentTime + wait, o = ac.createOscillator(), f = ac.createBiquadFilter();
  o.type = type; o.frequency.setValueAtTime(from, at);
  if (to !== from) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + len);
  f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff, at);
  f.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.25), at + len);
  o.connect(f).connect(env(vol, at, len));
  o.start(at); o.stop(at + len + 0.01);
}

function hiss(freq, len, vol, wait = 0, q = 1.4) {
  const at = ac.currentTime + wait, s = ac.createBufferSource(), f = ac.createBiquadFilter();
  s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  s.connect(f).connect(env(vol, at, len, 0.001));
  s.start(at); s.stop(at + len + 0.01);
}

// TETR.IO-style escalating pitch ladder (16+ combo steps climbing smoothly)
const note = (n) => 261.63 * 2 ** (n / 12); // C4 base
const COMBO = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24, 26, 28];

const SOUNDS = {
  // Dry, snappy tactile micro-click (zero fatigue at high PPS)
  move: () => {
    tone('triangle', 880, 620, 0.022, 0.14, 0, 0.001);
    hiss(4200, 0.014, 0.08, 0, 2.2);
  },
  // Clean percussive rotation snap
  turn: () => {
    tone('triangle', 980, 1280, 0.032, 0.17, 0, 0.001);
    hiss(5400, 0.018, 0.11, 0, 2.0);
  },
  // TETR.IO spin lock-in metallic shimmer
  ready: () => {
    tone('triangle', 1046.5, 1046.5, 0.12, 0.18, 0, 0.002);
    tone('sine', 1568, 1568, 0.16, 0.14, 0.02, 0.002);
    tone('square', 784, 1175, 0.08, 0.06, 0, 0.002);
    hiss(6800, 0.06, 0.12, 0.01, 2.8);
  },
  // Mechanical swish + synth double-lock
  hold: () => {
    hiss(2400, 0.045, 0.14, 0, 1.8);
    tone('triangle', 494, 494, 0.045, 0.18, 0);
    tone('triangle', 740, 740, 0.065, 0.16, 0.032);
  },
  // Iconic punchy TETR.IO hard drop sub-thump + crisp transient snap
  drop: () => {
    tone('sine', 210, 42, 0.115, 0.9, 0, 0.001);
    tone('triangle', 145, 55, 0.075, 0.35, 0, 0.001);
    hiss(1600, 0.03, 0.28, 0, 1.2);
    hiss(5200, 0.014, 0.14, 0, 2.0);
  },
  // Soft damped floor touch
  land: () => {
    tone('sine', 155, 72, 0.045, 0.28, 0, 0.002);
    hiss(900, 0.02, 0.08, 0, 1.5);
  },
  // Standard line clears with TETR.IO combo pitch ladder + power crunch at 8+ combo
  clear: (n, combo = 0) => {
    const step = COMBO[Math.min(Math.max(0, combo), COMBO.length - 1)];
    const chord = n === 1 ? [0, 7] : n === 2 ? [0, 4, 7] : [0, 4, 7, 12];
    chord.forEach((k, i) => {
      tone('triangle', note(step + k + 7), note(step + k + 7), 0.22, 0.22, i * 0.024);
      if (combo >= 4) tone('sine', note(step + k + 19), note(step + k + 19), 0.18, 0.09, i * 0.024);
    });
    if (combo >= 8) {
      filtTone('sawtooth', note(step + 7), note(step + 7), 0.24, 0.12, 3200, 0);
      tone('sine', 160, 58, 0.12, 0.45, 0);
    }
    hiss(5600, 0.09, 0.11, 0, 1.6);
  },
  // Quads, T-Spins, All-Mini+: wide studio synth chord + escalating B2B chime
  big: (n, combo = 0, b2b = 0) => {
    const step = COMBO[Math.min(Math.max(0, combo), COMBO.length - 1)];
    const b2bLift = Math.min(3, Math.max(0, b2b - 1));
    tone('sine', 180, 48, 0.16, 0.65, 0, 0.001);
    [0, 4, 7, 12, 16].forEach((k, i) => {
      const f = note(step + k + 7);
      filtTone('sawtooth', f, f, 0.34, 0.09, 4400, i * 0.022);
      tone('triangle', f, f, 0.38, 0.2, i * 0.022);
    });
    // Escalating TETR.IO B2B shimmer layer (btb_1 / btb_2 / btb_3)
    if (b2bLift > 0) {
      const top = note(step + 19 + b2bLift * 2);
      tone('sine', top, top * 1.005, 0.34, 0.16, 0.04);
      tone('triangle', top * 1.5, top * 1.5, 0.28, 0.09, 0.07);
    }
    hiss(6800, 0.22, 0.17, 0, 1.5);
  },
  // Glassy downward B2B break shatter
  b2bBreak: () => {
    filtTone('sawtooth', 460, 130, 0.24, 0.17, 2600, 0);
    tone('triangle', 340, 98, 0.28, 0.18, 0.03);
    hiss(3200, 0.16, 0.16, 0, 2.4);
  },
  // Surge armed (B2B x4+ crystalline arpeggio)
  surge: () => {
    [12, 16, 19, 24].forEach((k, i) => {
      tone('sine', note(k + 7), note(k + 7), 0.24, 0.16, i * 0.035);
      tone('triangle', note(k + 19), note(k + 19), 0.18, 0.07, i * 0.035);
    });
  },
  // Surge unleashed (thunderous boom + bright layered power chord)
  surgeBlast: () => {
    tone('sine', 190, 38, 0.28, 0.95, 0, 0.001);
    [0, 7, 12, 16, 19, 24].forEach((k, i) => {
      const f = note(k + 7);
      filtTone('sawtooth', f, f, 0.44, 0.11, 5600, i * 0.02);
      tone('triangle', f, f, 0.52, 0.22, i * 0.02);
    });
    hiss(7800, 0.34, 0.24, 0, 1.3);
  },
  // Garbage cancel laser-deflect zip
  cancel: () => {
    tone('triangle', 560, 1320, 0.085, 0.2, 0, 0.001);
    hiss(4800, 0.04, 0.1, 0, 2.5);
  },
  // Incoming garbage dual warning beep
  warn: () => {
    tone('sine', 290, 240, 0.08, 0.17, 0);
    tone('sine', 290, 240, 0.08, 0.15, 0.105);
  },
  // Heavy garbage rise sub-rumble
  rise: () => {
    tone('sine', 135, 38, 0.2, 0.85, 0, 0.001);
    hiss(420, 0.12, 0.3, 0, 1.0);
  },
  // KO impact + bold rising triad
  ko: () => {
    tone('sine', 170, 46, 0.22, 0.75, 0, 0.001);
    [0, 4, 7, 12].forEach((k, i) => {
      filtTone('sawtooth', note(k + 12), note(k + 12), 0.34, 0.1, 4000, i * 0.045);
      tone('triangle', note(k + 12), note(k + 12), 0.38, 0.22, i * 0.045);
    });
  },
  // Blitz level up crisp two-note chime
  level: () => {
    tone('triangle', 784, 784, 0.1, 0.16, 0);
    tone('sine', 1175, 1175, 0.2, 0.18, 0.055);
  },
  // All Clear triumphant 2-octave TETR.IO sparkle fanfare
  empty: () => {
    tone('sine', 160, 54, 0.18, 0.55, 0, 0.001);
    [0, 4, 7, 12, 16, 19, 24].forEach((k, i) => {
      tone('triangle', note(k + 7), note(k + 7), 0.55, 0.22, i * 0.05);
      tone('sine', note(k + 19), note(k + 19), 0.4, 0.1, i * 0.05 + 0.02);
    });
    hiss(8400, 0.32, 0.15, 0.04, 1.8);
  },
  wrong: () => { tone('square', 165, 115, 0.12, 0.12); },
  over: () => {
    filtTone('sawtooth', 320, 52, 0.65, 0.2, 1600, 0);
    tone('triangle', 220, 44, 0.65, 0.2, 0.04);
  },
  done: () => {
    [0, 4, 7, 12].forEach((k, i) => tone('triangle', note(k + 12), note(k + 12), 0.42, 0.24, i * 0.07));
  },
};

export function play(name, ...a) { if (ac && level > 0 && ac.state === 'running') SOUNDS[name](...a); }
