// The coach playing itself: node test/coach.js six 100 1
import { rank, garbage, wall } from '../js/coach.js'; import { H, bagger, rng, lock } from '../js/engine.js';
const [, , mode, count = 60, seed = 1, start = ''] = process.argv; const draw = bagger(+seed * 7919), rnd = rng(+seed * 104729 + 3);
let rows = mode === 'dig' ? garbage(10, rnd) : start === 'combo' ? wall(16, rnd) : Array(H).fill(0), g = mode === 'dig' ? 10 : 0, hold = '', q = [], b2b = 0, combo = start === 'combo' ? 1 : 0, can = true, slow = 0, sum = 0, n = 0, best = 0; const c = {};
for (; n < +count;) {
  while (q.length < 6) q.push(draw());
  const t = performance.now(), l = rank({ mode, rows, hold, queue: q, canHold: can, b2b, garbage: g, combo }), dt = performance.now() - t; slow = Math.max(slow, dt); sum += dt; if (!l.length) { c.dead = n; break; }
  const m = l[0]; if (m.useHold) { const p = q.shift(); if (hold) q.unshift(hold); hold = p; }
  const r = lock(rows, m.cells); if (process.env.DEBUG) console.log(m.p, m.spin, r.cleared.length, '\n' + r.rows.slice(0, 12).reverse().map((v) => [...Array(10).keys()].map((x) => ((v >> x) & 1 ? 'X' : '.')).join('')).join('\n'));
  const k = r.cleared.length; if (k || m.p === 'T') { const id = (m.spin === 'full' ? 'T-spin ' : m.spin ? 'mini ' + m.p + ' ' : m.p === 'T' ? 'plain T ' : 'plain ') + k; c[id] = (c[id] || 0) + 1; }
  if (k) { combo++; b2b = m.spin || k === 4 ? b2b + 1 : 0; } else { if (start === 'combo') { c.combo = combo - 1; break; } combo = 0; } best = Math.max(best, combo);
  g -= r.cleared.filter((y) => y < g).length; rows = r.rows; q.shift(); n++; if (mode === 'dig' && !g) break;
  if (rows[19]) { c.top = n; break; }
}
console.log(mode, start, 'seed', seed, 'pieces', n, JSON.stringify(c), 'left', g, 'b2b', b2b, 'ms avg', Math.round(sum / n), 'max', Math.round(slow));
