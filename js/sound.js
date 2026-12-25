// Every sound is made here with the browser's own synth, so there are no files to load
let ac, out, noise, level = 0.4;
export function volume(v) { level = v; if (out) out.gain.value = v; }
// Browsers only allow sound after a key or click
export function wake() {
  if (!ac) {
    const A = globalThis.AudioContext; if (!A) return;
    ac = new A({ latencyHint: 'interactive' }); out = ac.createGain(); out.gain.value = level;
    const soft = ac.createDynamicsCompressor(); out.connect(soft).connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * 0.3, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
}
function fade(vol, at, len) { const g = ac.createGain(); g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len); g.connect(out); return g; }
function tone(type, from, to, len, vol, wait = 0) {
  const at = ac.currentTime + wait, o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(from, at); if (to !== from) o.frequency.exponentialRampToValueAtTime(to, at + len);
  o.connect(fade(vol, at, len)); o.start(at); o.stop(at + len);
}
function hiss(freq, len, vol, wait = 0) {
  const at = ac.currentTime + wait, s = ac.createBufferSource(), f = ac.createBiquadFilter(); s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq;
  s.connect(f).connect(fade(vol, at, len)); s.start(at); s.stop(at + len);
}
const note = (n) => 392 * 2 ** (n / 12), UP = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const SOUNDS = {
  move: () => tone('triangle', 620, 520, 0.03, 0.16),
  turn: () => { tone('triangle', 780, 980, 0.045, 0.2); hiss(3500, 0.02, 0.1); },
  ready: () => { tone('square', 660, 990, 0.09, 0.09); tone('triangle', 1320, 1320, 0.14, 0.16, 0.04); }, // a spin is lined up
  hold: () => { tone('triangle', 440, 440, 0.05, 0.22); tone('triangle', 660, 660, 0.07, 0.2, 0.04); },
  drop: () => { tone('sine', 170, 48, 0.11, 0.85); hiss(900, 0.05, 0.35); },
  land: () => tone('sine', 150, 80, 0.05, 0.3),
  clear: (n, combo) => { const b = UP[Math.min(combo, UP.length - 1)]; for (let i = 0; i <= n; i++) tone('triangle', note(b + [0, 4, 7, 12, 16][i]), note(b + [0, 4, 7, 12, 16][i]), 0.2, 0.24, i * 0.035); hiss(5000, 0.12, 0.12); },
  big: (n, combo) => { const b = UP[Math.min(combo, UP.length - 1)]; [0, 7, 12, 16, 19].forEach((k, i) => { tone('sawtooth', note(b + k), note(b + k), 0.3, 0.07, i * 0.03); tone('triangle', note(b + k), note(b + k), 0.38, 0.2, i * 0.03); }); hiss(6500, 0.25, 0.18); },
  empty: () => [0, 4, 7, 12, 16, 19, 24].forEach((k, i) => tone('triangle', note(k), note(k), 0.55, 0.22, i * 0.06)),
  wrong: () => { tone('square', 170, 120, 0.13, 0.12); },
  over: () => tone('sawtooth', 300, 60, 0.6, 0.16),
  done: () => [0, 7, 12].forEach((k, i) => tone('triangle', note(k), note(k), 0.4, 0.26, i * 0.09)),
};
export function play(name, ...a) { if (ac && level > 0 && ac.state === 'running') SOUNDS[name](...a); }
