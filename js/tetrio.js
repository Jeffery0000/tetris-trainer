// TETR.IO Season 2 rules: attack table, multiplier combos, B2B Surge, Blitz scoring/levels, VS score, garbage.
import { H, reach, cellKey } from './engine.js';

export const BLITZ_MS = 120000;
export const SURGE_AT = 4; // B2B x4 starts charging Surge
export const GARBAGE_CAP = 8; // max garbage rows that can rise on one placement
export const KO_LINES = 25; // net attack needed for a KO in Versus

const BASE_PLAIN = [0, 0, 1, 2, 4];
const BASE_FULL = [0, 2, 4, 6, 8];
const BASE_MINI = [0, 0, 1, 2, 4];

// Exact TETR.IO Season 2 attack calculation with All-Mini+, multiplier combo, and B2B Surge.
// b2b is the streak count before this clear (0 = none, 1 = primed, 2 = B2B x1, 5 = B2B x4 / Surge 4).
// combo is the combo index for this clear (0 = first clear, 1 = 1 combo, etc.).
export function attackFor({ lines, spin, b2b = 0, combo = 0, empty = false }) {
  if (!lines) return { attack: 0, surge: 0, broke: false, b2b, chain: Math.max(0, b2b - 1), surged: Math.max(0, b2b - 1) >= SURGE_AT };
  const difficult = !!(spin || lines === 4 || empty);
  const prevChain = Math.max(0, b2b - 1);
  const nextB2b = difficult ? b2b + 1 : 0;
  const chain = Math.max(0, nextB2b - 1);
  const base = spin === 'full' ? (BASE_FULL[lines] || 0) : spin === 'mini' ? (BASE_MINI[lines] || 0) : (BASE_PLAIN[lines] || 0);
  const b2bBonus = difficult && b2b >= 1 ? 1 : 0;
  const raw = base + b2bBonus;
  const scaled = raw > 0 ? Math.floor(raw * (1 + 0.25 * combo)) : combo >= 1 ? Math.floor(Math.log(1 + 1.25 * combo)) : 0;
  const surge = !difficult && prevChain >= SURGE_AT ? prevChain : 0;
  const broke = !difficult && prevChain >= 1;
  const attack = scaled + (empty ? 5 : 0) + surge;
  return { attack, surge, broke, b2b: nextB2b, chain, surged: chain >= SURGE_AT };
}

// TETR.IO VS score: ((attack + garbageCleared) / pieces) * pps * 100
export function vsScore(attack, garbageCleared, timeMs) {
  if (timeMs <= 0) return 0;
  return ((attack + garbageCleared) / (timeMs / 1000)) * 100;
}

export function apmScore(attack, timeMs) {
  if (timeMs <= 0) return 0;
  return attack / (timeMs / 60000);
}

// TETR.IO Blitz level progression: 3, 5, 7, 9, ..., 21, 24 (L11 exception), 26, 28...
export function blitzLevel(lines) {
  let level = 1, left = lines;
  while (true) {
    const need = 3 + (level - 1) * 2 + (level >= 11 ? 1 : 0);
    if (left < need) return level;
    left -= need;
    level++;
  }
}

// Gravity interval (ms per row) for a given Blitz level
export function blitzGravity(level) {
  const sec = Math.pow(Math.max(0.01, 0.8 - (level - 1) * 0.007), level - 1);
  return Math.max(16, Math.round(sec * 1000));
}

const SCORE_PLAIN = [0, 100, 300, 500, 800];
const SCORE_FULL = [400, 800, 1200, 1600, 2000];
const SCORE_MINI = [100, 200, 400, 800, 1200];

export function blitzScore({ lines, spin, b2b = 0, combo = 0, empty = false, level = 1, hardDist = 0, softDist = 0 }) {
  const difficult = !!(spin || lines === 4 || empty);
  const base = spin === 'full' ? (SCORE_FULL[lines] || 0) : spin === 'mini' ? (SCORE_MINI[lines] || 0) : (SCORE_PLAIN[lines] || 0);
  const mult = lines > 0 && difficult && b2b >= 1 ? 1.5 : 1;
  let pts = Math.round(base * mult) * level;
  if (lines > 0 && combo >= 1) pts += 50 * combo * level;
  if (empty) pts += 3500 * level;
  pts += hardDist * 2 + softDist;
  return pts;
}

// Check if a placement used more movement key presses than the shortest SRS+ path.
export function isFinesseFault(rows, p, cells, moves) {
  if (moves <= 0) return false;
  const hit = reach(rows, p).get(cellKey(cells));
  return !!hit && moves > hit.path.length;
}

// Cancel incoming garbage FIFO. Returns leftover attack sent to the opponent and how many lines were cancelled.
export function cancelGarbage(queue, attack) {
  let left = attack, cancelled = 0;
  while (left > 0 && queue.length) {
    const take = Math.min(left, queue[0].lines);
    queue[0].lines -= take;
    left -= take;
    cancelled += take;
    if (queue[0].lines <= 0) queue.shift();
  }
  return { sent: left, cancelled };
}

// Pop up to GARBAGE_CAP ready garbage rows and return the bitmask rows to insert at the bottom.
export function popReadyGarbage(queue, now, random, messiness = 0.3) {
  const masks = [];
  let left = GARBAGE_CAP;
  while (left > 0 && queue.length && queue[0].at <= now) {
    const item = queue[0];
    const take = Math.min(left, item.lines);
    for (let i = 0; i < take; i++) {
      if (i > 0 && random() < messiness) {
        let next;
        do next = Math.floor(random() * 10); while (next === item.col);
        item.col = next;
      }
      masks.push(1023 ^ (1 << item.col));
    }
    item.lines -= take;
    left -= take;
    if (item.lines <= 0) queue.shift();
  }
  return masks;
}

// Push garbage rows onto the bottom of rows and owner arrays. Returns { rows, owner, topped }.
export function pushGarbage(rows, owner, masks) {
  if (!masks.length) return { rows, owner, topped: false };
  const n = masks.length;
  const topped = rows.slice(H - n).some((r) => r !== 0);
  const nextRows = [...masks, ...rows.slice(0, H - n)];
  const gOwners = masks.map((m) => Array.from({ length: 10 }, (_, x) => ((m >> x) & 1 ? 'G' : '')));
  const nextOwner = [...gOwners, ...owner.slice(0, H - n)];
  return { rows: nextRows, owner: nextOwner, topped };
}

// Generate the next simulated opponent spike for Versus mode.
// Scales smoothly from ~24 APM upward as KOs increase.
export function nextWave(kos, random) {
  const apm = Math.min(72, 24 + kos * 4);
  const roll = random();
  const lines = roll < 0.25 ? 2 : roll < 0.55 ? 3 : roll < 0.85 ? 4 : roll < 0.96 ? 5 : 6;
  const avgMs = (lines / apm) * 60000;
  const waitMs = Math.round(avgMs * (0.75 + random() * 0.5));
  return { lines, waitMs, col: Math.floor(random() * 10) };
}
