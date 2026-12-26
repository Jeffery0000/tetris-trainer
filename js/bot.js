// The Versus opponent: a real player with its own board, pieces and garbage.
import { H, spawn, fits, lock, bagger } from './engine.js';
import { spots, heights, slots, COUNT } from './coach.js';
import { attackFor, cancelGarbage, popReadyGarbage, pushGarbage, GARBAGE_MS } from './tetrio.js';

// ---------- choosing a move ----------
const W = { atk: 10, b2b: 5, hole: 13, deep: 1.6, rows: 5, bump: 1.6, slot: 10, wasteT: 10, clear: [0, -7, -6, -5, 0], high: 1.2 };
// How good a board is to keep playing on. inc = garbage still on its way
function value(rows, inc, aggro, w) {
  const h = heights(rows), s = slots(rows, h), max = Math.max(...h);
  let cover = 0, holes = 0, bad = 0, deep = 0;
  for (let y = max - 1; y >= 0; y--) {
    const open = cover & ~rows[y];
    if (open) { holes += COUNT[open]; bad++; if (bad <= 3) for (let x = 0; x < 10; x++) if ((open >> x) & 1) deep += Math.min(5, h[x] - y); }
    cover |= rows[y];
  }
  if (s.at && s.best >= 1) holes--;
  // one column may stay open for I pieces; the rest should be level
  let low = 0; for (let x = 1; x < 10; x++) if (h[x] < h[low]) low = x;
  let bump = 0, prev = -1;
  for (let x = 0; x < 10; x++) { if (x === low) continue; if (prev >= 0) { const d = Math.abs(h[x] - h[prev]); bump += d + (d > 2 ? (d - 2) * 1.5 : 0); } prev = x; }
  let well = 0; for (let y = h[low]; y < h[low] + 4 && y < H; y++) { if (COUNT[rows[y]] === 9) well++; else break; }
  const tall = max + inc;
  return -holes * w.hole - bad * w.rows - deep * w.deep - bump * w.bump + aggro * (s.best * w.slot + well * 3) - tall * w.high - Math.max(0, tall - 10) * 4 - Math.max(0, tall - 14) * 14;
}
// skill: width (how many lines of play it follows), see (pieces it plans with), aggro (0 = just clears lines, 1 = plays for attack), slip (how often it misses the best move), lazy (how much it avoids digging through garbage)
export function think(pos, skill, random = Math.random, w = W) {
  const { aggro, width, slip = 0, off = 30, lazy = 0 } = skill, queue = pos.queue.slice(0, skill.see), memo = new Map();
  const look = (rows, p) => { let t = 0; while (t < H && rows[t]) t++; const k = p + rows.slice(0, t).join(); let v = memo.get(k); if (!v) memo.set(k, (v = spots(rows, p))); return v; };
  let layer = [{ rows: pos.rows, i: 0, hold: pos.hold || '', got: 0, b2b: pos.b2b, combo: pos.combo, inc: pos.inc || 0, g: pos.garbage || 0, root: null }], roots = null;
  for (let depth = 0; ; depth++) {
    const next = new Map();
    for (const s of layer) {
      const cur = queue[s.i], can = [];
      if (cur) can.push([cur, s.hold, s.i + 1, false]);
      if (s.hold) { if (s.hold !== cur) can.push([s.hold, cur || '', s.i + 1, true]); } else if (queue[s.i + 1] && queue[s.i + 1] !== cur) can.push([queue[s.i + 1], cur, s.i + 2, true]);
      for (const [p, hold, i, useHold] of can) for (const m of look(s.rows, p)) {
        const res = lock(s.rows, m.cells), n = res.cleared.length, empty = n > 0 && !res.rows[0], a = attackFor({ lines: n, spin: m.spin, b2b: s.b2b, combo: s.combo, empty });
        let got = s.got + a.attack * w.atk * aggro + (n && !m.spin && !empty ? w.clear[n] * aggro + (1 - aggro) * (n * 5) : 0);
        const dug = s.g && n ? res.cleared.filter((y) => y < s.g).length : 0; got -= dug * lazy;
        if (p === 'T' && !(m.spin === 'full' && n)) got -= w.wasteT * aggro;
        if (Math.min(...m.cells.map((c) => c[1])) > 19 || !fits(res.rows, 'O', 3, 19, 0)) got -= 5000;
        const inc = Math.max(0, s.inc - a.attack), combo = n ? s.combo + 1 : 0;
        const st = { rows: res.rows, i, hold, got, b2b: a.b2b, combo, inc, g: s.g - dug, root: s.root || { p, useHold, cells: m.cells, spin: m.spin } };
        st.v = got + value(res.rows, inc, aggro, w) + aggro * w.b2b * Math.min(a.b2b, 8);
        const key = i + hold + (depth ? '' : p + m.k) + '|' + a.b2b + '|' + combo + '|' + res.rows.slice(0, 24).join(), old = next.get(key);
        if (!old || old.v < st.v) next.set(key, st);
      }
    }
    if (!next.size) break;
    const all = [...next.values()].sort((a, b) => b.v - a.v); layer = all.slice(0, width);
    const best = new Map(); for (const s of all) if (!best.has(s.root)) best.set(s.root, s.v);
    roots = best;
    if (layer.every((s) => s.i >= queue.length)) break;
  }
  if (!roots) return null;
  const list = [...roots], top = list[0][1];
  // a slip: take a move that is a bit worse than the best one
  if (slip && random() < slip) { const near = list.slice(1).filter(([, v]) => v > top - off); if (near.length) return near[Math.floor(random() * Math.min(12, near.length))][0]; }
  return list[0][0];
}

// ---------- the player ----------
export class Bot {
  constructor(rank, random = Math.random) {
    this.rank = rank; this.random = random; this.draw = bagger(Math.floor(random() * 2147483000) + 1);
    Object.assign(this, { rows: Array(H).fill(0), owner: Array.from({ length: H }, () => Array(10).fill('')), hold: '', q: [], b2b: 0, combo: 0, incoming: [], over: false, pieces: 0, attack: 0, garbageCleared: 0, lines: 0, move: null, ready: false, turn: 0, nextAt: 0, gap: 1000, fx: null });
    this.fill();
  }
  fill() { while (this.q.length < 6) this.q.push(this.draw()); }
  get pos() { return { rows: this.rows, hold: this.hold, queue: this.q.slice(), b2b: this.b2b, combo: this.combo, garbage: this.owner.filter((r) => r.includes('G')).length, inc: this.incoming.reduce((t, g) => t + g.lines, 0) }; }
  // Keeps it at its rank: it slips more often when it attacks more than usual, and digs less when it has cleared more garbage than usual
  get skill() {
    const { apm, vs, pps, skill: k } = this.rank, n = this.pieces + 20, atk = apm / 60 / pps, dig = vs / 100 / pps - atk;
    const a = (this.attack + atk * 20) / n / atk, d = (this.garbageCleared + dig * 20) / n / dig;
    return { ...k, slip: Math.min(0.6, k.slip * Math.min(2.5, Math.max(0.2, a ** 3))), lazy: k.lazy * Math.min(3, d ** 2) };
  }
  // Time until its next piece lands; people don't place at an even beat
  wait() { return (this.gap = (1000 / this.rank.pps) * (0.65 + this.random() * 0.7)); }
  hit(lines, now) { this.incoming.push({ lines, at: now + GARBAGE_MS, col: Math.floor(this.random() * 10) }); }
  // Puts its chosen move on the board. Returns the attack that gets through to you
  place(now) {
    const m = this.move; this.move = null; this.ready = false; this.turn++;
    if (!m) { this.over = true; return 0; }
    if (m.useHold) { const c = this.q.shift(); if (this.hold) this.q.unshift(this.hold); this.hold = c; }
    this.q.shift(); this.fill();
    const res = lock(this.rows, m.cells), n = res.cleared.length, empty = n > 0 && !res.rows[0];
    this.garbageCleared += res.cleared.filter((y) => this.owner[y].includes('G')).length;
    const owner = this.owner.map((r) => r.slice()); for (const [x, y] of m.cells) owner[y][x] = m.p + '#' + this.pieces;
    this.owner = owner.filter((_, y) => !res.cleared.includes(y)); while (this.owner.length < H) this.owner.push(Array(10).fill(''));
    const a = attackFor({ lines: n, spin: m.spin, b2b: this.b2b, combo: this.combo, empty });
    this.rows = res.rows; this.b2b = a.b2b; this.combo = n ? this.combo + 1 : 0; this.pieces++; this.lines += n; this.attack += a.attack;
    let sent = 0;
    if (n) sent = a.attack ? cancelGarbage(this.incoming, a.attack).sent : 0;
    else {
      const masks = popReadyGarbage(this.incoming, now, this.random, 0);
      if (masks.length) { const up = pushGarbage(this.rows, this.owner, masks); this.rows = up.rows; this.owner = up.owner; if (up.topped) this.over = true; }
    }
    this.fx = { at: now, cells: n ? [] : m.cells, n, p: m.p, spin: m.spin, attack: a.attack, empty };
    const s = spawn(this.q[0]); if (!fits(this.rows, s.p, s.x, s.y, 0)) this.over = true;
    this.nextAt = Math.max(now - 100, this.nextAt) + this.wait();
    return sent;
  }
}
