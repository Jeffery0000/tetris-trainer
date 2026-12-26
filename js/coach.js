// Coach for free stacking: looks at the pieces you can see and ranks every place the current piece can go.
import { H, SHAPES, reach, rotate, shift, drop, lock, cellsOf, cellKey, fits } from './engine.js';
import { flipPiece } from './openers.js';

// Fast version of reach() without key paths
export function spots(rows, p) {
  let top = 0; while (top < H && rows[top]) top++;
  const y0 = Math.min(H - 4, top + 1), seen = new Set(), q = [], out = new Map(), id = (a) => ((a.y * 14 + a.x + 3) * 4 + a.r) * 3 + (a.spin === 'full' ? 2 : a.spin ? 1 : 0);
  const land = (n) => { if (!n) return; const d = drop(rows, n), i = id(d); if (!seen.has(i)) { seen.add(i); q.push(d); } };
  for (let r = 0; r < (p === 'O' ? 1 : 4); r++) for (let x = -2; x < 10; x++) if (fits(rows, p, x, y0, r)) land({ p, x, y: y0, r, spin: '' });
  for (let i = 0; i < q.length; i++) {
    const a = q[i], cells = cellsOf(a), k = cellKey(cells), had = out.get(k);
    if (!had || (a.spin && !had.spin) || (a.spin === 'full' && had.spin === 'mini')) out.set(k, { k, cells, spin: a.spin });
    if (a.y > top) continue;
    land(shift(rows, a, -1)); land(shift(rows, a, 1)); for (let d = 1; d < 4; d++) land(rotate(rows, a, d));
  }
  return [...out.values()];
}
const bit = (rows, x, y) => x < 0 || x > 9 || y < 0 || ((rows[y] >> x) & 1);
export const COUNT = Array.from({ length: 1024 }, (_, n) => { let c = 0; for (; n; n &= n - 1) c++; return c; });
export function heights(rows) { const h = Array(10).fill(0); for (let y = 0; y < H && rows[y]; y++) for (let x = 0; x < 10; x++) if ((rows[y] >> x) & 1) h[x] = y + 1; return h; }

// Best open T slot: T pointing down, both bottom corners and one top corner filled, sky open on the other side
export function slots(rows, h) {
  let best = 0, at = null;
  for (let x = 1; x < 9; x++) for (let y = Math.max(0, h[x] - 1); y <= h[x]; y++) {
    if (bit(rows, x, y) || bit(rows, x, y + 1) || bit(rows, x - 1, y + 1) || bit(rows, x + 1, y + 1) || !bit(rows, x - 1, y) || !bit(rows, x + 1, y) || h[x] > y) continue;
    const l = bit(rows, x - 1, y + 2), r = bit(rows, x + 1, y + 2); if (!l === !r) continue;
    if (h[l ? x + 1 : x - 1] > y + 1) continue;
    const a = COUNT[rows[y]], b = COUNT[rows[y + 1]], v = (a === 9 ? 1 : 0) + (b === 7 ? 1 : 0) + (a + b) / 32;
    if (v > best) { best = v; at = [x, y, l ? x - 1 : x + 1]; }
  }
  return { best, at };
}

const MODE = {
  // Columns 1-6 and 8-10 go up, column 7 stays open for T-spins
  six: {
    clear: (n, spin, p, b2b) => (p === 'T' ? (spin === 'full' ? [0, 6, 38, 42][n] : -20) : n === 4 ? 14 : n ? (spin ? -1 : -3 - n - (b2b ? 5 : 0)) : 0),
    board(rows) {
      const h = heights(rows), s = slots(rows, h), side = (a, b) => { let t = 0; for (let x = a; x < b; x++) { const d = Math.abs(h[x] - h[x + 1]); t += d + (d > 2 ? (d - 2) * 2 : 0); } return t; };
      let holes = 0, depth = 0; for (let x = 0; x < 10; x++) for (let y = 0; y < h[x]; y++) if (!((rows[y] >> x) & 1)) { if (s.at && x === s.at[2] && y === s.at[1] + 1) continue; holes++; depth += Math.min(4, h[x] - y); }
      const max = Math.max(...h), l = (h[0] + h[1] + h[2] + h[3] + h[4] + h[5]) / 6, r = (h[7] + h[8] + h[9]) / 3, low = Math.min(h[5], h[7]);
      return s.best * 8 - holes * 7 - depth * 1.2 - side(0, 5) * 0.8 - side(7, 9) * 0.8 - Math.abs(l - r) * 1.1 - Math.max(0, h[6] - low + 1) * 2.5 - Math.max(0, max - 9) * 2 - Math.max(0, max - 14) * 8;
    },
  },
  // Dig to the garbage with as few pieces as possible
  dig: {
    clear: (n, spin, p) => n * 1.5 + (spin === 'full' && n > 1 ? 3 : 0),
    board(rows, g) {
      const h = heights(rows); let holes = 0, over = 0, bump = 0; const max = Math.max(...h);
      for (let x = 0; x < 9; x++) bump += Math.min(4, Math.abs(h[x] - h[x + 1]));
      for (let y = g; y < max; y++) for (let x = 0; x < 10; x++) if (h[x] > y && !((rows[y] >> x) & 1)) holes++;
      // cells sitting on top of the next garbage holes
      for (let k = 0; k < Math.min(3, g); k++) { const y = g - 1 - k, x = Math.log2(1023 ^ rows[y]); if (Number.isInteger(x)) for (let j = y + 1; j < h[x]; j++) if ((rows[j] >> x) & 1) over += [3, 1.4, 0.6][k]; }
      return -g * 11 - holes * 4.5 - over - bump * 0.55 - Math.max(0, max - g) * 0.7 - Math.max(0, max - 15) * 8;
    },
  },
  // Columns 1-6 go up; columns 7-10 are for the combo (or cols 1-3 & 8-10 with center well 4-7)
  four: {
    clear: () => 0,
    board(rows, _g, center) {
      const h = heights(rows); let holes = 0, bump = 0, well = 0;
      if (center) {
        for (const x of [0, 1, 2, 7, 8, 9]) for (let y = 0; y < h[x]; y++) if (!((rows[y] >> x) & 1)) holes++;
        for (const [a, b] of [[0, 1], [1, 2], [7, 8], [8, 9]]) { const d = Math.abs(h[a] - h[b]); bump += d + (d > 2 ? d : 0); }
        for (let y = 0; y < 20; y++) well += COUNT[rows[y] & 120];
        const l = (h[0] + h[1] + h[2]) / 3, r = (h[7] + h[8] + h[9]) / 3;
        return -holes * 9 - bump - Math.abs(l - r) * 1.4 - well * 40 + (l + r) * 0.15;
      }
      for (let x = 0; x < 6; x++) for (let y = 0; y < h[x]; y++) if (!((rows[y] >> x) & 1)) holes++;
      for (let x = 0; x < 5; x++) { const d = Math.abs(h[x] - h[x + 1]); bump += d + (d > 2 ? d : 0); }
      for (let y = 0; y < 20; y++) well += COUNT[rows[y] & 960];
      return -holes * 9 - bump - well * 40 + (h[0] + h[1] + h[2] + h[3] + h[4] + h[5]) * 0.05;
    },
  },
};
const topWall = (rows, center) => { const m = center ? 903 : 63; let y = 0; while ((rows[y] & m) === m) y++; return y; };
// Ready to combo once the walls are tall enough (or a combo is already going)
export const comboing = (rows, combo, center = false) => {
  const t = topWall(rows, center), w = center ? 120 : 960;
  return combo > 0 || t >= 14 || (t >= 8 && rows.some((r) => r & w));
};

const REACH = 5;
// Every spot for the current piece and the piece you could swap to, best first
export function rank(pos, { width = 34 } = {}) {
  const { mode, hold, queue, canHold = true, center = false } = pos, combo = mode === 'four' && comboing(pos.rows, pos.combo || 0, center), M = MODE[mode], memo = new Map(), clip = queue.slice(0, REACH + 1);
  const inWell = (x) => (center ? x >= 3 && x <= 6 : x >= 6);
  const look = (rows, p) => { let t = 0; while (t < H && rows[t]) t++; const k = p + rows.slice(0, t).join(); let v = memo.get(k); if (!v) memo.set(k, (v = spots(rows, p))); return v; };
  let layer = [{ rows: pos.rows, i: 0, hold: hold || '', got: 0, b2b: pos.b2b || 0, g: pos.garbage || 0, combo: pos.combo || 0, root: null, dead: false }], best = new Map();
  for (let depth = 0; layer.length; depth++) {
    const next = new Map();
    for (const s of layer) {
      const cur = clip[s.i], can = [];
      if (cur) can.push([cur, s.hold, s.i + 1, false]);
      if (depth || canHold) { if (s.hold) { if (s.hold !== cur) can.push([s.hold, cur || '', s.i + 1, true]); } else if (clip[s.i + 1] && clip[s.i + 1] !== cur) can.push([clip[s.i + 1], cur, s.i + 2, true]); }
      for (const [p, nh, ni, useHold] of can) for (const m of look(s.rows, p)) {
        const res = lock(s.rows, m.cells), n = res.cleared.length, lost = res.cleared.filter((y) => y < s.g).length, g = s.g - lost;
        let got = s.got, cb = s.combo, dead = s.dead;
        const outsideWell = m.cells.some((c) => !inWell(c[0]));
        const touchesWell = m.cells.some((c) => inWell(c[0]));
        if (combo && depth && outsideWell) continue;
        if (combo) { if (outsideWell) got -= 6; if (n) { cb++; if (!dead) got += 10; } else { if (cb) dead = true; cb = 0; got -= 3; } } else got += M.clear(n, m.spin, p, s.b2b) - (mode === 'dig' ? 0.6 : 0) - (mode === 'four' && touchesWell ? 300 : 0);
        if (Math.max(...m.cells.map((c) => c[1])) > 19) got -= 60;
        const b2b = n ? (m.spin || n === 4 ? s.b2b + 1 : 0) : s.b2b, key = ni + nh + (depth ? '' : p) + res.rows.slice(0, 24).join() + (combo ? cb : '');
        const root = s.root || { p, useHold, k: m.k, cells: m.cells, spin: m.spin, clears: n };
        let v = got + (combo ? (dead && s.dead ? -20 : dead ? -10 : wellScore(res.rows, center)) : M.board(res.rows, g, center));
        if (mode === 'dig' && !g) v += 40 - depth * 6;
        const old = next.get(key); if (old && old.v >= v && depth) continue;
        next.set(depth ? key : root.p + root.k, { rows: res.rows, i: ni, hold: nh, got, b2b, g, combo: cb, root, dead, v });
      }
    }
    const all = [...next.values()].sort((a, b) => b.v - a.v); if (!all.length) break;
    // every first move stays in the list, judged by the best thing that can follow it
    const kept = new Map(); layer = [];
    for (const s of all) { const id = s.root.p + s.root.k; if (!depth) { layer.push(s); continue; } const c = kept.get(id) || 0; if (layer.length < width || !c) { kept.set(id, c + 1); if (layer.length < width || (depth < 2 && layer.length < width * 2)) layer.push(s); } }
    if (!depth) layer = layer.slice(0, 48);
    const now = new Map(); for (const s of all) { const id = s.root.p + s.root.k; if (!now.has(id)) now.set(id, { ...s.root, v: s.v, depth }); }
    for (const [id, m] of now) best.set(id, m);
    if (layer.every((s) => s.i >= clip.length)) break;
  }
  const last = Math.max(...[...best.values()].map((m) => m.depth)), list = [...best.values()], alive = list.filter((m) => m.depth === last).sort((a, b) => b.v - a.v);
  const floor = alive.length ? alive[alive.length - 1].v : 0;
  return [...alive, ...list.filter((m) => m.depth < last).sort((a, b) => b.depth - a.depth || b.v - a.v).map((m) => ({ ...m, v: Math.min(floor, m.v) - (last - m.depth) * 3 }))];
}
// How many different pieces can keep the combo going from here
const wells = new Map();
function wellScore(rows, center = false) {
  const t = topWall(rows, center), mask = center ? 120 : 960, shift = center ? 3 : 6;
  let low = 0; while (rows[low] & mask && low < t) low++;
  const w = rows.slice(0, low).map((r) => (r >> shift) & 15), k = (center ? 'c' : 's') + w.join() + (low < t - 3 ? '' : '!' + t); let v = wells.get(k);
  if (v === undefined) {
    let n = 0; for (const p of 'IJLOSTZ') if (spots(rows, p).some((m) => lock(rows, m.cells).cleared.length)) n++;
    const over = w.reduce((a, r) => a + COUNT[r], 0); v = n * 1.5 - Math.abs(over - 3) * 0.8 - Math.max(0, low - t) * 2; if (wells.size > 20000) wells.clear(); wells.set(k, v);
  }
  return v;
}
// The coach only knows one side, so for the other one it looks at the board in a mirror
const flipRow = (r) => { let v = 0; for (let x = 0; x < 10; x++) if ((r >> x) & 1) v |= 512 >> x; return v; };
function rankMirror(pos) {
  const at = {}, can = (m) => (at[m.p] ||= reach(pos.rows, m.p)).has(m.k);
  return rank({ ...pos, rows: pos.rows.map(flipRow), hold: flipPiece(pos.hold), queue: pos.queue.map(flipPiece) })
    .map((m) => { const cells = m.cells.map(([x, y]) => [9 - x, y]); return { ...m, p: flipPiece(m.p), cells, k: cellKey(cells) }; }).filter(can);
}
export function advise(pos) {
  const list = pos.mirror ? rankMirror(pos) : rank(pos), b = list[0]; if (!b) return null;
  const hit = reach(pos.rows, b.p).get(b.k);
  return { p: b.p, useHold: b.useHold, cells: b.cells, spin: b.spin, clears: b.clears, path: hit ? hit.path : [], rest: [], values: list.map((m) => [m.p + m.k, m.v]), phase: pos.mode === 'four' && comboing(pos.rows, pos.combo || 0, !!pos.center) ? 'combo' : pos.mode };
}
// 0 = the best move, bigger = worse
export function grade(loss) { return loss <= 1.5 ? 'Best' : loss <= 5 ? 'Good' : loss <= 12 ? 'OK' : 'Mistake'; }

export function garbage(n, random) { const rows = Array(H).fill(0); let last = -1; for (let y = n - 1; y >= 0; y--) { let x; do x = Math.floor(random() * 10); while (x === last); rows[y] = 1023 ^ (1 << (last = x)); } return rows; }
export function wall(n, random, center = false) {
  const rows = Array(H).fill(0), base = center ? 903 : 63, shift = center ? 3 : 6;
  for (let y = 0; y < n; y++) rows[y] = base;
  const r = [[7], [14], [1 + 2 + 8], [1 + 4 + 8], [3, 1], [12, 8], [3, 2], [12, 4]][Math.floor(random() * 8)];
  r.forEach((v, y) => { rows[y] |= v << shift; });
  return rows;
}
