// Openers drawn as boards, bottom row last. X = already there. Full rows are cleared by the T-spin.
// Boards from four.lol (SDPC, Stickspin, New DT Cannon) and harddrop.com (MS2).
import { SHAPES } from './engine.js';

const SD1 = '.Z........ ZZ.......I ZTTT...LLI OOTSSJJJLI OOSS...JLI', ST1 = '.Z........ ZZT......I ZTT....LLI OOTSSJJJLI OOSS...JLI';
const MS = ' XXXPXXXXXX XXXX.XXXXX';
export const ART = {
  ms2: { sets: [
    ['IS........ ISS....T.. IJS.ZZTTOO IJJJ.ZZTOO'],
    ['LL.......I LL.......I LLJJ.....I LLJ....SSI XXJPZZSSOO XXXPPZZXOO', 'IIII...... LLLL...... LLJJ...... LLJ....SS. XXJPZZSSOO XXXPPZZXOO',
      'JJOO...... JSOO..L..I JSS...LLLI XXSPZZLLLI XXXPPZZXLI', '........SS IIII..LSSL JJJ...LLLL XXJPZZLLOO XXXPPZZXOO',
      '........SS OOJJ..LSSI OOJ...LLLI XXJPZZLLLI XXXPPZZXLI', '.SS....... SS........ OOJJ..L..I OOJ...LLLI XXJPZZLLLI XXXPPZZXLI'].map((a) => a + MS),
    'pc'], hold: ['', 'L', ''] },
  sdpc: { sets: [[SD1], ['I......... IOO....... IOOZ...JJJ IXZZ....LJ XXZTTTLLLX XXXXTSSXXX XXXXSS.XXX'], 'pc'] },
  stick: { sets: [[ST1],
    ['I......... IOO....... IOO......Z IXTTTJJJZZ XXXTSLLJZX XXX.SSLXXX XXXX.SLXXX', 'I......... IOO....... IOO......Z IXTTTLLLZZ XXXTSLJJZX XXX.SSJXXX XXXX.SJXXX'],
    { base: 'XXX....... XXX......X XXX.XXXXXX XXXX.XXXXX', top: 'X.........', fixed: { S: [[1, 4], [2, 4], [2, 5], [3, 5]], Z: [[4, 3], [5, 3], [5, 2], [6, 2]], T: [[3, 1], [3, 2], [3, 3], [4, 2]] }, need: [[7, 2], [8, 2], [6, 3], [7, 3], [8, 3], [9, 3]], free: ['O', 'I', 'J', 'L'] }] },
  ndt: { sets: [
    ['....T..... ...TTTI... ....SSIZZ. OO.SSLIJZZ OO.LLLIJJJ', '....T..... ...TTTI... ....ZJILS. OO.ZZJILSS OO.ZJJILLS'],
    ['..LLS..Z.. ...LSSZZ.I JJ.LXSZOOI J..XXXXOOI JTTTXXXXXI XXTXXXXXXX XX.XXXXXXX'],
    ['...LLI.... ..OOLIJJSS ..OOLIJSSZ ..XXXIJXZZ ...XXXXXZX XXTXXXXXXX XTTXXXXXXX XXTXXXXXXX']] },
};
const SWAP = { J: 'L', L: 'J', S: 'Z', Z: 'S' };
const flipArt = (a) => a.split(' ').map((r) => [...r].reverse().map((c) => SWAP[c] || c).join('')).join(' ');
export const flipPiece = (p) => SWAP[p] || p;
const flipCells = (c) => c.map(([x, y]) => [9 - x, y]);

// Split a region into copies of one piece
function split(cells, p) {
  if (!cells.length) return [];
  const has = new Set(cells.map(([x, y]) => y * 10 + x)), low = Math.min(...has);
  for (const s of SHAPES[p]) for (const [ax, ay] of s) {
    const c = s.map(([x, y]) => [x + (low % 10) - ax, y + Math.floor(low / 10) - ay]);
    if (!c.every(([x, y]) => x >= 0 && x < 10 && has.has(y * 10 + x))) continue;
    const rest = split(cells.filter(([x, y]) => !c.some((q) => q[0] === x && q[1] === y)), p); if (rest) return [c, ...rest];
  }
  return null;
}
const mask = (cells) => { const m = []; for (const [x, y] of cells) m[y] = (m[y] || 0) | (1 << x); return Array.from(m, (v) => v || 0); };
const trim = (m) => { m = m.slice(); while (m.length && !m[m.length - 1]) m.pop(); return m; };
// { pl: [[piece, cells]], from: rows before, clr, to: rows after }
function finish(pl, base) {
  const all = mask([...base, ...pl.flatMap((q) => q[1])]), full = all.flatMap((r, y) => (r === 1023 ? [y] : []));
  return { pl, from: trim(mask(base)).join(), clr: full, to: trim(all.filter((r) => r !== 1023)).join() };
}
function read(art) {
  const rows = art.split(' ').reverse(), by = {};
  rows.forEach((r, y) => [...r].forEach((c, x) => { if (c !== '.') (by[c === 'P' ? 'T' : c] ||= []).push([x, y]); }));
  const base = by.X || []; delete by.X;
  return finish(Object.entries(by).flatMap(([p, cells]) => { const s = split(cells, p); if (!s) throw Error('bad drawing ' + p + ' ' + art); return s.map((c) => [p, c]); }), base);
}
// Any gap-free way to cover the cells that have to be filled
function cover(o) {
  const art = [o.top, o.base].join(' ').split(' ').reverse(), base = []; art.forEach((r, y) => [...r].forEach((c, x) => { if (c === 'X') base.push([x, y]); }));
  const fixed = Object.entries(o.fixed), out = new Map(), start = new Set([...base, ...fixed.flatMap((f) => f[1])].map(([x, y]) => y * 10 + x));
  const go = (full, left, acc) => {
    if (!left.length) { if (o.need.every(([x, y]) => full.has(y * 10 + x))) { const v = finish([...fixed, ...acc], base); out.set(acc.map((a) => a[0] + a[1].map(([x, y]) => y * 10 + x).sort((a, b) => a - b)).sort().join(), v); } return; }
    for (const p of left) for (const s of SHAPES[p]) for (let dx = -2; dx < 10; dx++) for (let dy = 0; dy < 7; dy++) {
      const c = s.map(([x, y]) => [x + dx, y + dy]); if (!c.every(([x, y]) => x >= 5 && x < 10 && !full.has(y * 10 + x))) continue;
      const f2 = new Set(full); for (const [x, y] of c) f2.add(y * 10 + x);
      if (c.every(([x, y]) => f2.has(y * 10 - 10 + x))) go(f2, left.filter((q) => q !== p), [...acc, [p, c]]);
    }
  };
  go(start, o.free, []);
  const bumps = (v) => { const h = Array(10).fill(0); v.to.split(',').forEach((r, y) => { for (let x = 0; x < 10; x++) if ((r >> x) & 1) h[x] = y + 1; }); let b = 0; for (let x = 6; x < 10; x++) b += Math.abs(h[x] - h[x - 1]); return b; };
  return [...out.values()].sort((a, b) => bumps(a) - bumps(b)).slice(0, 40);
}
// Every way to fill the board flat with 5 to 7 different pieces
function solve(from) {
  const rows = from ? from.split(',').map(Number) : [], empty = (h) => { let n = 0; for (let y = 0; y < h; y++) for (let x = 0; x < 10; x++) if (!((rows[y] >> x) & 1)) n++; return n; };
  let h = rows.length; while (empty(h) % 4) h++;
  const count = empty(h) / 4, left = new Set(), out = []; if (count > 7) return out;
  for (let y = 0; y < h; y++) for (let x = 0; x < 10; x++) if (!((rows[y] >> x) & 1)) left.add(y * 10 + x);
  const base = []; rows.forEach((r, y) => { for (let x = 0; x < 10; x++) if ((r >> x) & 1) base.push([x, y]); });
  // a piece may also span rows that clear before it lands: it then shows up stretched here
  const stretch = (s) => {
    const n = Math.max(...s.map((c) => c[1])) - Math.min(...s.map((c) => c[1])) + 1, lo = Math.min(...s.map((c) => c[1])), list = [];
    const pick = (rows, from) => { if (rows.length === n) { list.push(s.map(([x, y]) => [x, rows[y - lo]])); return; } for (let y = from; y < h; y++) pick([...rows, y], y + 1); };
    pick([], 0); return list;
  };
  const at = new Map(); // lowest cell -> pieces that fit there
  for (const p of 'IJLOSTZ') { const seen = new Set(); for (const s of SHAPES[p]) for (const flat of stretch(s)) for (let dx = -2; dx < 10; dx++) {
    const c = flat.map(([x, y]) => [x + dx, y]); if (!c.every(([x, y]) => x >= 0 && x < 10 && left.has(y * 10 + x))) continue;
    const ks = c.map(([x, y]) => y * 10 + x).sort((a, b) => a - b), k = ks.join(); if (seen.has(k)) continue; seen.add(k);
    const ys = [...new Set(c.map((q) => q[1]))].sort((a, b) => a - b), gaps = []; for (let y = ys[0]; y < ys[ys.length - 1]; y++) if (!ys.includes(y)) gaps.push(y);
    if (!at.has(ks[0])) at.set(ks[0], []); at.get(ks[0]).push({ p, c, ks, ys, gaps });
  } }
  const go = (cells, used, acc) => {
    if (!cells.size) {
      // a stretched piece has to wait for the rows inside it, so two pieces can't wait for each other
      const n = acc.length, waits = acc.map((a) => acc.flatMap((b, i) => (b.ys.some((y) => a.gaps.includes(y)) ? [i] : []))), done = new Set();
      for (let more = true; more;) { more = false; for (let i = 0; i < n; i++) if (!done.has(i) && waits[i].every((j) => done.has(j))) { done.add(i); more = true; } }
      if (done.size === n) out.push({ pl: acc.map((a) => [a.p, a.c]), clr: [], any: true, to: '', split: acc.reduce((t, a) => t + a.gaps.length, 0) }); return;
    }
    const low = Math.min(...cells);
    for (const a of at.get(low) || []) if (!used.includes(a.p) && a.ks.every((k) => cells.has(k))) {
      const next = new Set(cells); for (const k of a.ks) next.delete(k); go(next, used + a.p, [...acc, a]);
    }
  };
  go(left, '', []); return out.sort((a, b) => a.split - b.split);
}
const cache = new Map();
// All the ways to build this part from this exact board
export function parts(op, stage, flip, from) {
  const id = [op, stage, flip, from].join('|'); if (cache.has(id)) return cache.get(id);
  const set = ART[op].sets[stage]; let out;
  if (set === 'pc') out = solve(from);
  else {
    out = (Array.isArray(set) ? set.map((a) => read(flip ? flipArt(a) : a)) : cover(set).map((v) => (flip ? finish(v.pl.map(([p, c]) => [flipPiece(p), flipCells(c)]), v.from.split(',').flatMap((r, y) => Array.from({ length: 10 }, (_, x) => x).filter((x) => (r >> x) & 1).map((x) => [9 - x, y]))) : v)))
      .filter((v) => v.from === from);
  }
  cache.set(id, out); return out;
}
