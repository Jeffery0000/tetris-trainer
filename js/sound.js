// Audio engine: plays user-loaded TETR.IO sound files (individual .ogg/.mp3/.wav or sprite atlas/.tpse)
// and falls back to clean acoustic clicks + warm FM bells (no retro chiptune oscillators).
let ac, out, noise, level = 0.4;
let custom = null; // { buf, atlas, map }: single files in map win over the sprite pack (buf + atlas)
let pendingSfx = null;

export function volume(v) { level = v; if (out) out.gain.value = v; }

export function wake() {
  if (!ac) {
    const A = globalThis.AudioContext; if (!A) return;
    ac = new A({ latencyHint: 'interactive' });
    out = ac.createGain(); out.gain.value = level;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -10; comp.knee.value = 14; comp.ratio.value = 5;
    comp.attack.value = 0.002; comp.release.value = 0.1;
    out.connect(comp).connect(ac.destination);
    noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.4), ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
  if (pendingSfx) { const r = pendingSfx; pendingSfx = null; decodeSfx(r); }
}

async function decodeSfx(rec) {
  if (!rec || !ac) { pendingSfx = rec; return; }
  try {
    const map = new Map();
    for (const [k, ab] of Object.entries(rec.map || {})) {
      try { map.set(k, await ac.decodeAudioData(ab.slice(0))); } catch { /* skip unreadable clip */ }
    }
    let buf = null;
    if (rec.buffer && rec.atlas) try { buf = await ac.decodeAudioData(rec.buffer.slice(0)); } catch { /* unreadable pack */ }
    custom = buf || map.size ? { buf, atlas: buf ? rec.atlas : {}, map } : null;
  } catch { custom = null; }
}

export function loadCustomSfx(rec) {
  custom = null;
  pendingSfx = rec || null;
  if (rec && ac) { pendingSfx = null; decodeSfx(rec); }
}
export function clearCustomSfx() { custom = null; pendingSfx = null; }

function playClip(key, gain = 1) {
  if (!custom || !ac || ac.state !== 'running') return false;
  const buf = custom.map.get(key), span = custom.atlas[key];
  if (!buf && !span) return false;
  const src = ac.createBufferSource(), g = ac.createGain();
  src.buffer = buf || custom.buf; g.gain.value = gain;
  src.connect(g).connect(out);
  if (buf) src.start(ac.currentTime); else src.start(ac.currentTime, span[0], span[1]);
  return true;
}

// ---------- Clean acoustic + FM bell fallback synth ----------
function env(vol, at, len, attack = 0.002) {
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(vol, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  g.connect(out);
  return g;
}

function sine(from, to, len, vol, wait = 0, attack = 0.0015) {
  const at = ac.currentTime + wait, o = ac.createOscillator();
  o.type = 'sine'; o.frequency.setValueAtTime(from, at);
  if (to !== from) o.frequency.exponentialRampToValueAtTime(Math.max(24, to), at + len);
  o.connect(env(vol, at, len, attack));
  o.start(at); o.stop(at + len + 0.01);
}

// Warm FM bell / electric-piano pluck (pure sine carrier + decaying sine modulator)
function bell(freq, len, vol, wait = 0, ratio = 2, index = 1.6) {
  const at = ac.currentTime + wait;
  const car = ac.createOscillator(), mod = ac.createOscillator(), modGain = ac.createGain();
  car.type = 'sine'; mod.type = 'sine';
  car.frequency.setValueAtTime(freq, at);
  mod.frequency.setValueAtTime(freq * ratio, at);
  modGain.gain.setValueAtTime(freq * index, at);
  modGain.gain.exponentialRampToValueAtTime(0.01, at + Math.min(len, 0.14));
  mod.connect(modGain).connect(car.frequency);
  car.connect(env(vol, at, len, 0.002));
  car.start(at); mod.start(at);
  car.stop(at + len + 0.01); mod.stop(at + len + 0.01);
}

function tap(freq, len, vol, wait = 0, q = 2.0) {
  const at = ac.currentTime + wait, s = ac.createBufferSource(), f = ac.createBiquadFilter();
  s.buffer = noise; f.type = 'bandpass'; f.frequency.setValueAtTime(freq, at); f.Q.value = q;
  s.connect(f).connect(env(vol, at, len, 0.001));
  s.start(at); s.stop(at + len + 0.01);
}

const note = (n) => 261.63 * 2 ** (n / 12);
const COMBO = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24, 26, 28];

const SYNTH = {
  // Whisper-clean soft wooden/plastic tick
  move: () => {
    sine(245, 165, 0.018, 0.13, 0, 0.001);
    tap(1150, 0.011, 0.09, 0, 2.2);
  },
  // Crisp dry mid-pitched mechanical tok
  turn: () => {
    sine(390, 245, 0.022, 0.15, 0, 0.001);
    tap(1650, 0.014, 0.12, 0, 2.4);
  },
  // Clean glassy FM crystal shimmer when locking a spin
  ready: () => {
    bell(1046.5, 0.2, 0.2, 0, 3, 1.4);
    bell(1568, 0.24, 0.13, 0.018, 2, 1.1);
    tap(4200, 0.03, 0.06, 0, 3.0);
  },
  // Soft quick air-swoosh + muted tap
  hold: () => {
    tap(1800, 0.035, 0.14, 0, 1.4);
    sine(440, 340, 0.038, 0.13, 0.006, 0.002);
  },
  // Tight punchy dry thock (zero sci-fi boom)
  drop: () => {
    sine(155, 42, 0.072, 0.85, 0, 0.001);
    tap(1350, 0.016, 0.22, 0, 1.5);
    tap(480, 0.028, 0.18, 0, 1.2);
  },
  // Quiet soft damped floor touch
  land: () => {
    sine(115, 58, 0.035, 0.22, 0, 0.002);
    tap(720, 0.014, 0.06, 0, 1.6);
  },
  // Warm marimba/FM-bell note climbing TETR.IO's combo ladder
  clear: (n, combo = 0) => {
    const step = COMBO[Math.min(Math.max(0, combo), COMBO.length - 1)];
    const root = note(step + 7);
    bell(root, 0.24, 0.28, 0, 2, 1.3);
    if (n >= 2) bell(note(step + 14), 0.24, 0.16, 0.01, 2, 1.0);
    if (n >= 3) bell(note(step + 19), 0.26, 0.13, 0.02, 2, 1.0);
    if (combo >= 6) {
      sine(140, 52, 0.09, 0.38, 0, 0.001);
      bell(note(step + 19), 0.26, 0.14, 0, 3, 1.6);
    }
    tap(3400, 0.04, 0.06, 0, 1.8);
  },
  // Simultaneous warm electric-piano chord + crisp sub + escalating B2B shimmer
  big: (n, combo = 0, b2b = 0) => {
    const step = COMBO[Math.min(Math.max(0, combo), COMBO.length - 1)];
    const b2bLift = Math.min(3, Math.max(0, b2b - 1));
    sine(150, 44, 0.11, 0.6, 0, 0.001);
    [0, 7, 12, 16].forEach((k) => bell(note(step + k + 7), 0.34, 0.18, 0, 2, 1.5));
    if (b2bLift > 0) bell(note(step + 19 + b2bLift * 2), 0.38, 0.16, 0.025, 3, 1.8);
    tap(4400, 0.07, 0.08, 0, 1.6);
  },
  // Muted downward dull clunk (zero buzzy sawtooth)
  b2bBreak: () => {
    sine(230, 88, 0.18, 0.32, 0, 0.002);
    bell(196, 0.18, 0.14, 0, 1.41, 2.2);
    tap(900, 0.07, 0.14, 0, 1.4);
  },
  // Crystalline Surge charge chime
  surge: () => {
    [12, 19, 24].forEach((k, i) => bell(note(k + 7), 0.3, 0.16, i * 0.032, 3, 1.5));
  },
  // Wide sparkling Surge release blast
  surgeBlast: () => {
    sine(165, 36, 0.22, 0.9, 0, 0.001);
    [0, 7, 12, 16, 24].forEach((k) => bell(note(k + 7), 0.48, 0.18, 0, 3, 2.0));
    tap(5200, 0.16, 0.14, 0, 1.2);
  },
  cancel: () => {
    bell(880, 0.1, 0.16, 0, 2, 1.0);
    tap(3600, 0.03, 0.08, 0, 2.4);
  },
  warn: () => {
    sine(280, 240, 0.075, 0.16, 0);
    sine(280, 240, 0.075, 0.14, 0.1);
  },
  rise: () => {
    sine(125, 38, 0.16, 0.8, 0, 0.001);
    tap(420, 0.08, 0.24, 0, 1.1);
  },
  count: () => {
    bell(note(7), 0.2, 0.3, 0, 2, 1.2);
    tap(1500, 0.02, 0.12, 0, 2);
  },
  go: () => {
    [0, 7, 12].forEach((k) => bell(note(k + 19), 0.42, 0.18, 0, 2, 1.4));
    sine(150, 48, 0.12, 0.5, 0, 0.001);
  },
  ko: () => {
    sine(155, 42, 0.18, 0.72, 0, 0.001);
    [0, 7, 12, 16].forEach((k, i) => bell(note(k + 12), 0.36, 0.2, i * 0.04, 2, 1.5));
  },
  level: () => {
    bell(784, 0.14, 0.15, 0, 2, 1.0);
    bell(1175, 0.22, 0.16, 0.055, 2, 1.0);
  },
  empty: () => {
    sine(150, 50, 0.14, 0.45, 0, 0.001);
    [0, 4, 7, 12, 16, 19, 24].forEach((k, i) => bell(note(k + 7), 0.5, 0.18, i * 0.045, 3, 1.3));
  },
  wrong: () => { sine(165, 118, 0.11, 0.22, 0, 0.002); },
  over: () => {
    sine(240, 52, 0.55, 0.35, 0, 0.004);
    bell(220, 0.5, 0.16, 0.03, 1.5, 1.8);
  },
  done: () => {
    [0, 4, 7, 12].forEach((k, i) => bell(note(k + 12), 0.38, 0.2, i * 0.06, 2, 1.2));
  },
};

export function play(name, ...a) {
  if (!ac || level <= 0 || ac.state !== 'running') return;
  if (custom) {
    // Voices play over the effect; T-spin lines only for full T-spins with that many lines
    if (name === 'big') { const [n, , , spin, p] = a; if (n === 4) playClip('vo_quad'); else if (p === 'T' && spin === 'full') playClip(`vo_tspin${n}`); }
    else playClip(`vo_${name}`);
    if (name === 'clear') {
      const [, combo = 0] = a;
      let hit = playClip('clearline');
      if (combo >= 1) hit = playClip(`combo_${Math.min(16, combo)}`) || hit;
      if (hit) return;
    } else if (name === 'big') {
      const [n = 0, combo = 0, b2b = 0, spin = ''] = a;
      let hit = false;
      if (spin) hit = playClip('clearspin') || hit;
      else if (n === 4) hit = playClip('clearquad') || hit;
      else hit = playClip('clearline') || hit;
      if (b2b > 1) {
        const tier = Math.min(3, b2b - 1);
        hit = playClip(`btb_${tier}`) || playClip('clearbtb') || hit;
      }
      if (combo >= 1) {
        const c = Math.min(16, combo);
        hit = playClip(`combo_${c}_power`) || playClip(`combo_${c}`) || hit;
      }
      if (hit) return;
    } else if (name === 'surgeBlast') {
      if (playClip('clearbtb') || playClip('btb_3') || playClip('clearquad')) return;
    } else if (playClip(name === 'count' ? `count${a[0]}` : name)) {
      return;
    }
  }
  if (SYNTH[name]) SYNTH[name](...a);
}
