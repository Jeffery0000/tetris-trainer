// Board, pieces, rotation (SRS+ with 180 kicks, same tables as TETR.IO), spins, 7-bag.
// y goes up; row 0 is the bottom. Each row is a 10-bit mask.
export const W = 10, H = 40, FULL = 1023, PIECES = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];

const BASE = {
  I: [4, [[0, 2], [1, 2], [2, 2], [3, 2]]],
  J: [3, [[0, 2], [0, 1], [1, 1], [2, 1]]],
  L: [3, [[2, 2], [0, 1], [1, 1], [2, 1]]],
  O: [0, [[1, 1], [2, 1], [1, 2], [2, 2]]],
  S: [3, [[1, 2], [2, 2], [0, 1], [1, 1]]],
  T: [3, [[1, 2], [0, 1], [1, 1], [2, 1]]],
  Z: [3, [[0, 2], [1, 2], [1, 1], [2, 1]]],
};
export const SHAPES = {};
for (const p of PIECES) {
  const [n, cells] = BASE[p];
  SHAPES[p] = [cells];
  for (let r = 1; r < 4; r++) SHAPES[p][r] = n ? SHAPES[p][r - 1].map(([x, y]) => [y, n - 1 - x]) : cells;
}

// [dx, dy] with dy pointing down, keyed "from,to"
const K = {
  '01': [[-1, 0], [-1, -1], [0, 2], [-1, 2]], '10': [[1, 0], [1, 1], [0, -2], [1, -2]],
  '12': [[1, 0], [1, 1], [0, -2], [1, -2]], '21': [[-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '23': [[1, 0], [1, -1], [0, 2], [1, 2]], '32': [[-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '30': [[-1, 0], [-1, 1], [0, -2], [-1, -2]], '03': [[1, 0], [1, -1], [0, 2], [1, 2]],
  '02': [[0, -1], [1, -1], [-1, -1], [1, 0], [-1, 0]], '13': [[1, 0], [1, -2], [1, -1], [0, -2], [0, -1]],
  '20': [[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0]], '31': [[-1, 0], [-1, -2], [-1, -1], [0, -2], [0, -1]],
};
const KI = {
  '01': [[1, 0], [-2, 0], [-2, 1], [1, -2]], '10': [[-1, 0], [2, 0], [-1, 2], [2, -1]],
  '12': [[-1, 0], [2, 0], [-1, -2], [2, 1]], '21': [[-2, 0], [1, 0], [-2, -1], [1, 2]],
  '23': [[2, 0], [-1, 0], [2, -1], [-1, 2]], '32': [[1, 0], [-2, 0], [1, -2], [-2, 1]],
  '30': [[1, 0], [-2, 0], [1, 2], [-2, -1]], '03': [[-1, 0], [2, 0], [2, 1], [-1, -2]],
  '02': [[0, -1]], '13': [[1, 0]], '20': [[0, 1]], '31': [[-1, 0]],
};

export const spawn = (p) => ({ p, x: 3, y: 19, r: 0, spin: '' });
export const cellsOf = (a) => SHAPES[a.p][a.r].map(([x, y]) => [x + a.x, y + a.y]);
export function fits(rows, p, x, y, r) {
  const s = SHAPES[p][r];
  for (let i = 0; i < 4; i++) {
    const cx = s[i][0] + x, cy = s[i][1] + y;
    if (cx < 0 || cx > 9 || cy < 0 || cy >= H || (rows[cy] >> cx) & 1) return false;
  }
  return true;
}
export const landing = (rows, a) => { let y = a.y; while (fits(rows, a.p, a.x, y - 1, a.r)) y--; return y; };

const solid = (rows, x, y) => x < 0 || x > 9 || y < 0 || ((rows[y] ?? 0) >> x) & 1;
function spinOf(rows, p, x, y, r, kick) {
  if (p === 'O') return '';
  if (p === 'T') {
    // corners clockwise from top left; the front two depend on which way T points
    const c = [[0, 2], [2, 2], [2, 0], [0, 0]].map(([a, b]) => !!solid(rows, x + a, y + b));
    if (c.filter(Boolean).length >= 3) return (c[r] && c[(r + 1) % 4]) || kick === 4 ? 'full' : 'mini';
  }
  return !fits(rows, p, x - 1, y, r) && !fits(rows, p, x + 1, y, r) && !fits(rows, p, x, y + 1, r) && !fits(rows, p, x, y - 1, r) ? 'mini' : '';
}
export function rotate(rows, a, d) {
  if (a.p === 'O') return null;
  const to = (a.r + d) % 4, tests = (a.p === 'I' ? KI : K)['' + a.r + to];
  for (let i = -1; i < tests.length; i++) {
    const [dx, dy] = i < 0 ? [0, 0] : tests[i];
    if (fits(rows, a.p, a.x + dx, a.y - dy, to))
      return { p: a.p, x: a.x + dx, y: a.y - dy, r: to, spin: spinOf(rows, a.p, a.x + dx, a.y - dy, to, i + 1) };
  }
  return null;
}
export function shift(rows, a, dx) {
  return fits(rows, a.p, a.x + dx, a.y, a.r) ? { ...a, x: a.x + dx, spin: '' } : null;
}
export function drop(rows, a) {
  const y = landing(rows, a);
  return y === a.y ? a : { ...a, y, spin: '' };
}
// Returns new rows plus the indexes of cleared rows (before removal)
export function lock(rows, cells) {
  const next = rows.slice();
  for (const [x, y] of cells) next[y] |= 1 << x;
  const cleared = [];
  for (let y = 0; y < H; y++) if (next[y] === FULL) cleared.push(y);
  const out = cleared.length ? next.filter((r) => r !== FULL) : next;
  while (out.length < H) out.push(0);
  return { rows: out, cleared };
}

export const cellKey = (cells) => cells.map(([x, y]) => y * 10 + x).sort((a, b) => a - b).join();

// Every place a piece can be put with instant soft drop, with the fewest key presses to get there.
// key -> { spin, path }. A spin ending is preferred over a plain one.
export function reach(rows, p) {
  const out = new Map(), start = spawn(p);
  if (!fits(rows, p, start.x, start.y, 0)) return out;
  const seen = new Set(), q = [{ ...start, prev: null, key: '' }];
  const id = (a) => ((a.y * 14 + a.x + 3) * 4 + a.r) * 3 + (a.spin === 'full' ? 2 : a.spin ? 1 : 0);
  seen.add(id(start));
  const path = (n) => { const k = []; for (; n.prev; n = n.prev) k.push(n.key); return k.reverse(); };
  for (let i = 0; i < q.length; i++) {
    const a = q[i], d = drop(rows, a), k = cellKey(cellsOf(d)), had = out.get(k);
    if (!had || (d.spin && !had.spin) || (d.spin === 'full' && had.spin === 'mini')) out.set(k, { spin: d.spin, path: path(a), end: d });
    const add = (n, key) => { if (!n) return; const h = id(n); if (!seen.has(h)) { seen.add(h); q.push({ ...n, prev: a, key }); } };
    add(shift(rows, a, -1), 'left'); add(shift(rows, a, 1), 'right');
    for (const [dx, key] of [[-1, 'farleft'], [1, 'farright']]) {
      let b = a, n; while ((n = shift(rows, b, dx))) b = n;
      if (b !== a) add(b, key);
    }
    add(rotate(rows, a, 1), 'cw'); add(rotate(rows, a, 3), 'ccw'); add(rotate(rows, a, 2), 'r180');
    if (d !== a) add(d, 'soft');
  }
  return out;
}

export function rng(seed) {
  let t = seed % 2147483647; if (t <= 0) t += 2147483646;
  return () => ((t = (16807 * t) % 2147483647) - 1) / 2147483646;
}
export function bagger(seed) {
  const r = rng(seed); let bag = [];
  return () => {
    if (!bag.length) {
      bag = ['Z', 'L', 'O', 'S', 'I', 'J', 'T'];
      for (let i = 6; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    }
    return bag.shift();
  };
}
