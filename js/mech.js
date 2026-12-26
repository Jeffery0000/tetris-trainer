// Mech Heart: every bag as data, plus a planner that only looks at the pieces you can see.
// Placements come from the tutorial by int-asterisk-p (one of the pattern's developers).
import { H, reach, lock, cellKey, SHAPES } from './engine.js';
import { ART, parts, flipPiece } from './openers.js';

const LONG = [
  { pl: { J: '00 10 11 12', T: '20 21 31 22', S: '30 40 41 51', L: '60 70 80 81', I: '90 91 92 93', Z: '71 72 82 83', O: '84 94 85 95' } },
  { pl: { I: '01 02 03 04', Z: '13 14 24 25', J: '23 33 34 35', S: '32 42 43 53', T: '61 62 63 52', L: '73 74 75 65', O: '86 96 87 97' }, clr: { T: [1, 2, 3] } },
  { pl: { T: '50 41 51 61', J: '02 03 04 14', L: '12 13 23 33', Z: '24 25 35 36', S: '73 74 64 65', O: '75 85 76 86', I: '95 96 97 98' }, clr: { T: [0, 1] } },
  { pl: { S: '40 50 51 61', T: '41 32 42 52', I: '03 04 05 06', Z: '13 14 24 25', J: '65 75 85 66', L: '76 86 77 78', O: '87 97 88 98' },
    alt: [{ L: '65 75 85 86', J: '66 76 77 78' }], clr: { S: [0], T: [1, 2] } },
  { pl: { S: '40 50 51 61', T: '41 32 42 52', J: '12 13 14 24', L: '04 05 15 25', Z: '53 54 64 65', O: '76 86 77 87', I: '96 97 98 99' },
    alt: [{ L: '12 13 14 04', J: '24 05 15 25' }], clr: { S: [0], T: [1, 2] } },
  { pl: { S: '20 30 31 41', T: '40 32 42 52', J: '03 04 05 15', Z: '13 14 24 25', O: '53 63 54 64', I: '85 86 87 88', L: '97 98 99 89' }, clr: { S: [1], T: [0, 2] } },
];
// The opener from Naru's video guide: ready for the loop after 2 sets of pieces
const SHORT = [
  { pl: { S: '00 10 11 21', L: '01 02 12 22', J: '60 70 71 72', O: '80 90 81 91', Z: '50 51 61 62', I: '92 93 94 95', T: '20 30 40 31' }, clr: { T: [0] }, loose: true },
  { pl: { S: '81 82 72 73', O: '52 62 53 63', J: '02 03 04 14', Z: '12 13 23 24', I: '83 84 85 86', L: '95 96 97 87', T: '40 31 41 51' }, clr: { T: [0, 1] } },
];
export const OPENERS = { short: { sets: SHORT, then: { u: false, h: 1, r: 12, d: 0, uneven: false } }, long: { sets: LONG, then: { u: false, h: 1, r: 14, d: 0, uneven: false } } };
// side: 'normal', 'mirror' or '' for whichever fits. stop: Mech Heart ends after its opener instead of going into the loop
// (Mech Heart can only be mirrored with stop, because the loop is only written for the normal side)
export const opening = (op, side = '', stop = false) => (ART[op] ? { op, stage: 0, bag: 0, flip: side === 'mirror', side, from: '' } : { op, stage: 0, bag: 0, ...(stop && { stop, flip: side === 'mirror', side }) });
export const lengthOf = (op) => (ART[op] || OPENERS[op]).sets.length;
const parse = (s) => s.split(' ').map((c) => [+c[0], +c.slice(1)]);

const shiftUp = (cells, y) => cells.map(([x, r]) => [x, r + y]);

// Every way to fill a shape using each listed piece once
const tileCache = new Map();
export function tilings(cells, pieces) {
  const id = cellKey(cells) + pieces; if (tileCache.has(id)) return tileCache.get(id);
  const out = [], has = new Set(cells.map(([x, y]) => y * 10 + x));
  const go = (left, ps, acc) => {
    if (!ps.length) { out.push(acc); return; }
    const low = Math.min(...left), seen = new Set();
    for (const p of ps) for (const s of SHAPES[p]) for (const [ax, ay] of s) {
      const dx = (low % 10) - ax, dy = Math.floor(low / 10) - ay, c = s.map(([x, y]) => [x + dx, y + dy]);
      if (!c.every(([x, y]) => x >= 0 && x < 10 && left.has(y * 10 + x))) continue;
      const k = p + cellKey(c); if (seen.has(k)) continue; seen.add(k);
      const l2 = new Set(left); c.forEach(([x, y]) => l2.delete(y * 10 + x));
      go(l2, ps.filter((q) => q !== p), { ...acc, [p]: c });
    }
  };
  go(has, pieces, {}); tileCache.set(id, out); return out;
}

// Heart halves and drain shapes. Rows are relative to the open top row of the tower.
const LEFT = parse('01 02 03 13 11 12 22 23'), RIGHT = parse('60 70 61 71 51 52 62 72'), RIGHT_WIDE = parse('51 52 62 63 72 73 74 64');
const hearts = (four) => {
  const out = [];
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
    const l = [four[i], four[j]], r = four.filter((p) => !l.includes(p));
    for (const a of tilings(LEFT, l)) for (const b of tilings(RIGHT, r)) out.push({ ...a, ...b });
  }
  return out;
};

// Tower state: { u: T slot already open at the bottom, h: full heart levels, r: cells in columns 9-10, d: drain step }
// Returns the bag types that work from here, favourite first.
export function options(s) {
  if (s.end) return [];
  if (s.op) return ['opener'];
  if (s.d) return ['drain'];
  const solidRight = s.uneven ? (s.r - 4) / 2 : s.r / 2;
  if (!s.u) return s.h >= 2 && solidRight >= 5 ? ['refill', 'standard'] : ['refill'];
  const out = [];
  if (s.h >= 2 && s.r <= 16) out.push('drain');
  if (solidRight >= 4) out.push('standard');
  if (s.h >= 2 && s.r > 16 && s.r <= 22) out.push('drain');
  if (s.h < 2 && s.r <= 20) out.push('refill');
  return out.length ? out : ['refill'];
}
export function after(s, phase, v) {
  if (ART[s.op]) return { ...s, stage: s.stage + 1, bag: s.bag + 1, from: v.to, end: s.stage + 1 >= ART[s.op].sets.length };
  const n = { ...s, bag: s.bag + 1, uneven: !s.uneven };
  if (phase === 'opener') return s.stage + 1 < OPENERS[s.op].sets.length ? { ...s, stage: s.stage + 1, bag: s.bag + 1 } : s.stop ? { ...s, stage: s.stage + 1, bag: s.bag + 1, end: true } : { ...OPENERS[s.op].then, bag: s.bag + 1 };
  if (phase === 'standard') n.r -= 2;
  if (phase === 'refill') { n.r += 8 - (s.u ? 4 : 2); if (s.u) n.h++; n.u = !s.u; }
  if (phase === 'drain') { n.d = (s.d + 1) % 3; n.r += (s.d ? 8 : 12) - 6; if (!s.d) n.h--; }
  return n;
}

// All the ways to build a bag. Rows are indexes into the board at the start of the bag.
const layoutCache = new Map();
function layouts(s, phase) {
  const id = [phase, s.op ? [s.op, s.stage, s.flip, s.from].join('/') : '', s.u, s.h, s.d].join(); if (layoutCache.has(id)) return layoutCache.get(id);
  const out = [], add = (pl, clr, right) => out.push({ pl, clr, right });
  layoutCache.set(id, out);
  if (ART[s.op]) {
    for (const v of parts(s.op, s.stage, s.flip, s.from)) out.push({ pl: v.pl, clr: v.clr.length ? { T: v.clr } : {}, right: [], any: v.any, to: v.to });
    return out;
  }
  if (phase === 'opener') {
    const o = OPENERS[s.op].sets[s.stage], clr = o.clr || {}, fixed = {}, free = {};
    for (const [p, c] of Object.entries(o.pl)) (clr[p] ? fixed : free)[p] = parse(c);
    const all = tilings(Object.values(free).flat(), Object.keys(free));
    const same = (t) => Object.keys(free).every((p) => cellKey(t[p]) === cellKey(free[p]));
    const turn = (pl) => (s.flip ? Object.fromEntries(Object.entries(pl).map(([p, c]) => [flipPiece(p), c.map(([x, y]) => [9 - x, y])])) : pl);
    const turnClr = s.flip ? Object.fromEntries(Object.entries(clr).map(([p, r]) => [flipPiece(p), r])) : clr;
    for (const t of [...all.filter(same), ...all.filter((t) => !same(t))]) out.push({ pl: turn({ ...fixed, ...t }), clr: turnClr, right: [], loose: o.loose });
    return out;
  }
  const top = s.u ? 1 + 3 * s.h : 3 * s.h - 1;
  const lift = (o, y) => Object.fromEntries(Object.entries(o).map(([p, c]) => [p, shiftUp(c, y)]));
  if (phase === 'refill') {
    for (const b of hearts(['J', 'Z', 'S', 'L'])) add({ ...lift(b, top), T: parse(s.u ? '40 31 41 51' : '20 30 40 31') }, { T: s.u ? [0, 1] : [0] }, ['I', 'O']);
    return out;
  }
  // S and T down the middle
  const spins = [];
  if (s.u) {
    spins.push([{ T: parse('40 31 41 51'), S: parse('22 32 33 43') }, { T: [0, 1], S: [3] }]);
    spins.push([{ S: parse('22 32 33 43'), T: parse('42 34 44 54') }, { S: [3], T: [2, 4] }]);
  } else for (let k = 0; k < Math.min(s.h, 2); k++) spins.push([lift({ S: parse('20 30 31 41'), T: parse('40 32 42 52') }, 3 * k), { S: [3 * k + 1], T: [3 * k, 3 * k + 2] }]);
  const builds = phase === 'standard' ? hearts(['J', 'Z', 'O', 'L']).map((b) => [b, ['I']])
    : s.d === 0 ? [[{ Z: parse('11 12 22 23'), O: parse('60 70 61 71') }, ['I', 'J', 'L']]]
    : s.d === 1 ? tilings(RIGHT_WIDE, ['Z', 'L']).map((t) => [{ J: parse('01 02 03 13'), ...t }, ['I', 'O']])
    : ['JZL', 'LZJ', 'JLZ'].flatMap((o) => tilings(LEFT, [o[0], o[1]]).flatMap((a) => tilings(parse('51 52 62 72'), [o[2]]).map((b) => [{ ...a, ...b }, ['I', 'O']])));
  for (const [b, right] of builds) for (const [sp, clr] of spins) add({ ...lift(b, top), ...sp }, clr, right);
  return out;
}

// Cleared rows are replaced by new ones at the top, numbered in order
const refill = (f) => { while (f.length < H) f.push(f[f.length - 1] + 1); return f; };
function expand(s, frame) {
  return options(s).flatMap((phase) => layouts(s, phase).map((v) => {
    const all = new Set(Object.values(v.clr).flat().map((y) => frame[y]));
    return {
      phase, drawn: !!ART[s.op], right: v.right, s2: after(s, phase, v), f2: refill(frame.filter((i) => !all.has(i))),
      pl: (Array.isArray(v.pl) ? v.pl : Object.entries(v.pl)).map(([p, c]) => ({ p, loose: v.loose, cells: c.map(([x, y]) => [x, frame[y]]), clr: v.any ? 'any' : (v.clr[p] || []).map((y) => frame[y]).sort((a, b) => a - b).join() })),
    };
  }));
}
// A plan is the bag being built (A) and, once a piece of it is down, the bag after it (B)
const fresh = (s, frame) => expand(s, frame).map((A) => ({ A, B: null }));

export function newRun(s, rows, ids) {
  ids = ids || rows.map((_, i) => i);
  return { s, rows, ids, nextId: Math.max(...ids) + 1, cands: ART[s.op] && !s.stage && !s.side ? [...fresh(s, ids), ...fresh({ ...s, flip: true }, ids)] : fresh(s, ids) };
}

// Gap-free spots for a piece in columns 9-10, given the two column heights
const tall = (rows) => [8, 9].map((x) => { for (let i = H - 1; i >= 0; i--) if ((rows[i] >> x) & 1) return i + 1; return 0; });
const lean = (rows) => { const h = tall(rows); return Math.abs(h[0] - h[1]); };
function rightSpots(h, p) {
  const out = [], seen = new Set();
  for (const s of SHAPES[p]) {
    const minX = Math.min(...s.map((c) => c[0])), wide = Math.max(...s.map((c) => c[0])) - minX + 1;
    for (let x = 8 - minX; x + minX + wide <= 10; x++) {
      const low = [8, 9].map((col) => Math.min(...s.filter((c) => c[0] + x === col).map((c) => c[1])));
      const y = Math.max(h[0] - low[0], h[1] - low[1]);
      if (low.some((l, i) => l < 9 && l + y !== h[i])) continue;
      const c = s.map(([a, b]) => [a + x, b + y]), k = cellKey(c);
      if (!seen.has(k)) { seen.add(k); out.push(c); }
    }
  }
  return out;
}
// Can these pieces still end level (or one I piece apart)?
const endCache = new Map();
function canEnd(h, set) {
  const m = Math.min(...h), a = h[0] - m, b = h[1] - m;
  if (!set.length) return a + b === 0 || a + b === 4;
  const k = a + ',' + b + set.join(''); if (endCache.has(k)) return endCache.get(k);
  const ok = set.some((p, i) => rightSpots([a, b], p).some((c) => canEnd([8, 9].map((x, j) => Math.max([a, b][j], ...c.filter((q) => q[0] === x).map((q) => q[1] + 1))), set.filter((_, j) => j !== i))));
  endCache.set(k, ok); return ok;
}

const cached = (cache, rows, p) => {
  let top = H; while (top && !rows[top - 1]) top--;
  const k = p + rows.slice(0, top).join();
  let v = cache.get(k); if (!v) cache.set(k, (v = reach(rows, p))); return v;
};

// A piece of the next part must not close the way for what this part still needs
function open(run, m, need, cache) {
  const at = need.map((q) => [q, q.cells.map(([x, id]) => [x, run.ids.indexOf(id)])]), rows = lock(run.rows, m.cells).cleared.length ? null : lock(run.rows, m.cells).rows.slice(); if (!rows) return false;
  for (const [q, cells] of at) if (!q.clr) { if (cells.some(([x, y]) => m.cells.some((c) => c[0] === x && c[1] > y))) return false; for (const [x, y] of cells) rows[y] |= 1 << x; }
  return at.every(([q, cells]) => !q.clr || cached(cache, rows, q.p).has(cellKey(cells)));
}
// Legal pattern moves for piece p in one plan
function moves(run, c, p, cache) {
  const out = [], uses = (side) => side.pl.some((q) => q.p === p) || side.right.includes(p);
  const tryCells = (cells, clr, side, rest, part, base, loose) => {
    const hit = cached(cache, run.rows, p).get(cellKey(cells));
    if (!hit) return null;
    const res = lock(run.rows, cells), got = res.cleared.map((y) => run.ids[y]).sort((a, b) => a - b).join();
    if (clr !== 'any' && (got !== clr || (clr && !hit.spin && !loose))) return null;
    const m = { p, cells, path: hit.path, spin: hit.spin, end: hit.end, res, c: { ...base, [part]: rest } };
    out.push(m); return m;
  };
  const from = (side, part, base) => {
    for (const q of side.pl) if (q.p === p) {
      const cells = q.cells.map(([x, id]) => [x, run.ids.indexOf(id)]);
      if (cells.every(([, y]) => y >= 0)) tryCells(cells, q.clr, side, { ...side, pl: side.pl.filter((z) => z !== q) }, part, base, q.loose);
    }
    if (side.right.includes(p)) {
      const right = side.right.slice(); right.splice(right.indexOf(p), 1);
      for (const cells of rightSpots(tall(run.rows), p)) {
        const m = tryCells(cells, '', side, { ...side, right }, part, base);
        // an O still owed from this bag needs a level floor before the next I covers it
        if (m && part === 'B' && c.A.right.includes('O') && lean(m.res.rows)) { out.pop(); continue; }
        if (m && (!right.length || right.includes('J') || right.includes('L')) && !canEnd(tall(m.res.rows), right)) out.pop();
      }
    }
  };
  if (uses(c.A)) from(c.A, 'A', c);
  if (out.length) return out;
  if (c.A.s2.end) return out;
  if (c.B) from(c.B, 'B', c);
  else for (const B of (c.next ??= expand(c.A.s2, c.A.f2))) if (uses(B)) from(B, 'B', { A: c.A, B });
  return c.A.drawn ? out.filter((m) => open(run, m, c.A.pl, cache.real || cache)) : out;
}
function step(run, m) {
  const gone = new Set(m.res.cleared), ids = run.ids.filter((_, y) => !gone.has(y));
  let nextId = run.nextId; while (ids.length < H) ids.push(nextId++);
  return { ...run, rows: m.res.rows, ids, nextId };
}

const left = (side) => (side ? side.phase + side.pl.map((q) => q.p + q.cells.map(([x, i]) => i * 10 + x)).join(';') + side.right.join('') : '-');

// queue[0] is the current piece. Returns the best next move, or null if the pattern can't continue.
export function plan(run, hold, queue, canHold = true, { budget = 2500, keep = 10 } = {}) {
  const cache = new Map(), goal = queue.length + (hold ? 1 : 0) - 1, dead = new Set();
  let best = { n: 0, score: -1e9, line: [] }, nodes = 0, found = 0, limit = budget;
  const dfs = (r, c, i, held, line, rank) => {
    if (c.A.s2.end && empty(c.A)) { best = { n: goal + 1, score: 1e9, line: line.slice() }; found = keep; return; }
    if (line.length >= best.n) {
      // what is still missing from this bag decides how safe the next few pieces are
      const miss = c.A.pl.length + c.A.right.length, blocked = line.length >= goal && held !== '' && !moves(r, c, held, cache).length;
      const score = (blocked ? -12 : 0) - rank * 0.02 - miss * 2 - (held === 'T' ? 3 : 0) - (c.A.pl.some((q) => q.p === 'S' && q.clr) ? 3 : 0) - (c.A.right.includes('O') && !c.A.right.includes('I') && lean(r.rows) ? 4 : 0) - (held && !c.A.right.includes(held) && !c.A.pl.some((q) => q.p === held) ? 0 : 1);
      if (line.length > best.n || score > best.score) best = { n: line.length, score, blocked, line: line.slice() };
      if (line.length >= goal) { found++; return; }
    }
    if (found >= keep || nodes++ > limit) return;
    const key = i + held + '|' + left(c.A) + '|' + left(c.B) + '|' + r.rows.slice(0, 26).join();
    if (dead.has(key)) return; dead.add(key);
    const cur = queue[i], opts = [];
    if (cur) opts.push([cur, held, i + 1, false]);
    if (line.length || canHold) {
      if (held) { if (held !== cur) opts.push([held, cur || '', i + 1, true]); }
      else if (queue[i + 1] && queue[i + 1] !== cur) opts.push([queue[i + 1], cur, i + 2, true]);
    }
    for (const [p, nh, ni, useHold] of opts) for (const m of moves(r, c, p, cache)) {
      line.push({ ...m, useHold }); dfs(roll(step(r, m), m.c), rolled(m.c), ni, nh, line, rank); line.pop();
      if (found >= keep) return;
    }
  };
  run.cands.forEach((c, i) => { if (found < keep) { nodes = 0; limit = best.n >= goal ? 150 : budget; dfs(run, c, 0, hold || '', [], i); } });
  return best.line.length ? { ...best.line[0], line: best.line, fits: best.n >= goal, ends: best.n > goal, sure: best.n >= goal && !best.blocked, phase: (best.line[0].c.A || {}).phase } : null;
}
const roll = (r) => r;
const empty = (side) => !side.pl.length && !side.right.length;
// When a bag is finished, the next one takes its place
function rolled(c) { return empty(c.A) && c.B ? { A: c.B, B: null } : c; }

// Apply what the player actually placed. Returns the new run, or null when it is not part of the pattern.
export function advance(run, p, cells, spin) {
  // the piece is already there, so any way of getting it there counts (including waiting for gravity)
  const key = cellKey(cells), here = new Map([[key, { spin, path: [] }]]), cache = { get: () => here, real: new Map() }, kept = new Map(); let next = null;
  for (const c of run.cands) for (const m of moves(run, c, p, cache)) {
    if (cellKey(m.cells) !== key) continue;
    next = next || step(run, m); kept.set(left(m.c.A) + left(m.c.B), m.c);
  }
  if (!next) return null;
  const all = [...kept.values()], done = all.filter((c) => empty(c.A));
  if (!done.length) return { ...next, cands: all, finished: false };
  const cands = done.flatMap((c) => (c.B ? [{ A: c.B, B: null }] : fresh(c.A.s2, c.A.f2)));
  return { ...next, s: done[0].A.s2, cands, finished: true };
}

// Board at the start of a bag, for jumping straight into any lesson
export function boardFor(target, op = 'short', side = '') {
  let at = { run: newRun(opening(op, side), new Array(H).fill(0)), owner: new Array(H).fill(0).map(() => Array(10).fill('')) };
  const finish = (st, rest, goal) => {
    if (!rest.length) return st.run.s.bag === goal ? st : null;
    for (const [n, p] of rest.entries()) {
      const seen = new Set();
      for (const m of st.run.cands.flatMap((c) => moves(st.run, c, p, new Map()))) {
        const k = cellKey(m.cells); if (seen.has(k)) continue; seen.add(k);
        let owner = st.owner.map((r) => r.slice()); for (const [x, y] of m.cells) owner[y][x] = p + st.run.s.bag;
        owner = owner.filter((_, y) => !m.res.cleared.includes(y)); while (owner.length < H) owner.push(Array(10).fill(''));
        const done = finish({ run: advance(st.run, p, m.cells, m.spin), owner }, rest.filter((_, k) => k !== n), goal); if (done) return done;
      }
    }
    return null;
  };
  for (let n = 0; n < 60; n++) {
    const s = at.run.s, drawn = ART[s.op], held = (drawn && drawn.hold && drawn.hold[s.stage]) || '';
    if (target(s)) return { run: newRun(s, at.run.rows), owner: at.owner, hold: s.flip ? flipPiece(held) : held };
    let next = null;
    for (const c of drawn ? at.run.cands : [0]) { next = finish(c ? { ...at, run: { ...at.run, cands: [c] } } : at, c ? c.A.pl.map((q) => q.p) : ['T', 'S', 'I', 'O', 'L', 'J', 'Z'], s.bag + 1); if (next) break; }
    if (!next) return null;
    at = next;
  }
  return null;
}

const shuffle = (a, random) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const newBag = (random) => shuffle([...'IJLOSTZ'], random);
// Pieces for the whole rest of a drawn opener, checked to work from here to the end
function wholeOpener(run, hold, queue, canHold, random) {
  const sets = lengthOf(run.s.op) - run.s.stage, stop = performance.now() + 2500; let bag = null;
  if (queue.length) { const m = plan(run, hold, queue, canHold); if (!m || !m.fits) return null; } // the pieces already dealt can't work, so new ones won't help
  do {
    bag = []; while (queue.length + bag.length < sets * 7 + 6) bag.push(...newBag(random));
    const m = plan(run, hold, queue.concat(bag), canHold, { budget: 400, keep: 1 }); if (m && m.ends) return bag;
  } while (performance.now() < stop);
  return null;
}
// One try at an opener with random pieces, seeing only what a player sees. rest = pieces still to come in this set
export function trial(run, hold, queue, canHold, rest, random) {
  let next = shuffle(rest.slice(), random), q = queue.slice(), h = hold, can = canHold;
  for (let n = 0; n < 80; n++) {
    if (run.s.end || !run.s.op) return true;
    while (q.length < 6 || (q.length === 6 && next.length === 1)) { if (!next.length) next = newBag(random); q.push(next.shift()); }
    const m = plan(run, h, q, can, { budget: 300, keep: 3 }); if (!m || !m.fits) return false;
    if (m.useHold) { const c = q.shift(); if (h) q.unshift(h); h = c; can = false; continue; }
    run = advance(run, m.p, m.cells, m.spin); if (!run) return false; q.shift(); can = true;
  }
  return false;
}

// Friendly pieces: a normal shuffled 7-bag, picked so the pattern can go on
export function friendlyBag(run, hold, queue, canHold, random, tries = 20) {
  if (ART[run.s.op] && !run.s.end) { const all = wholeOpener(run, hold, queue, canHold, random); if (all) return all; }
  let best = null, bestN = -1; const stop = performance.now() + 700;
  for (let t = 0; t < tries; t++) {
    const bag = newBag(random), m = plan(run, hold, queue.concat(bag), canHold, { budget: 400, keep: 5 }), n = m ? m.line.length + (m.sure ? 1 : 0) : 0;
    if (n > bestN) { best = bag; bestN = n; }
    if ((m && m.sure) || performance.now() > stop) break;
  }
  return best;
}
export const slim = (run) => ({ ...run, cands: run.cands.map(({ A, B }) => ({ A, B })) });
export function hint(run, hold, queue, canHold) {
  const m = plan(run, hold, queue, canHold); if (!m) return null;
  const A = m.c.A, rows = (cells) => cells.map(([x, id]) => [x, run.ids.indexOf(id)]);
  return { p: m.p, useHold: m.useHold, cells: m.cells, path: m.path, spin: m.spin, clears: m.res.cleared.length, fits: m.fits, ends: m.ends, flip: !!A.s2.flip, phase: A.phase,
    rest: A.pl.map((q) => ({ p: q.p, cells: rows(q.cells) })).filter((q) => q.cells.every((c) => c[1] >= 0)) };
}
