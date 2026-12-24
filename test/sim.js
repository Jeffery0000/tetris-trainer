// Plays many random games through the coach to check that the lessons really work.
import { bagger, H } from '../js/engine.js';
import { opening, newRun, plan, advance, options } from '../js/mech.js';
const N = +process.argv[2] || 60, BAGS = +process.argv[3] || 36, FROM = +(process.env.FROM || 0), SEEN = 6;
export function play(seed, start, bags) {
  const next = bagger(seed), q = []; while (q.length < SEEN) q.push(next());
  let run = start || newRun(opening(process.env.OP || 'short'), new Array(H).fill(0)), hold = '', first = run.s.bag, slow = 0; const log = [];
  while (run.s.bag < first + bags) {
    const t = performance.now(), m = plan(run, hold, q); slow = Math.max(slow, performance.now() - t);
    if (!m) return { ok: false, s: run.s, phase: options(run.s).join('/'), q: q.join(''), hold, run, slow, log };
    log.push(m.p + (m.useHold ? '(h)' : '') + (m.spin && m.res.cleared.length ? '*' : ''));
    if (m.useHold) { const c = q.shift(); if (!hold) q.shift(); hold = c; } else q.shift();
    while (q.length < SEEN) q.push(next());
    run = advance(run, m.p, m.cells, m.spin); if (!run) throw Error('coach move rejected');
    if (Math.max(...run.rows.map((r, i) => (r ? i : 0))) > 19) return { ok: false, phase: 'too tall ' + options(run.s).join('/'), s: run.s, run, slow, hold, q: q.join(''), log };
  }
  return { ok: true, slow };
}
export const show = (rows) => { let t = 24; while (t && !rows[t]) t--; const o = []; for (; t >= 0; t--) o.push([...Array(10)].map((_, x) => ((rows[t] >> x) & 1 ? '#' : '.')).join('')); return o.join('\n'); };
if (process.argv[1].endsWith('sim.js')) {
  const fails = {}, mech = []; let ok = 0, slow = 0, ex = {};
  for (let i = 1 + FROM; i <= N + FROM; i++) { const r = play(i * 7919, null, BAGS); slow = Math.max(slow, r.slow); if (r.ok) { ok++; mech.push(BAGS); } else { if (!r.s.op) mech.push(r.s.bag); const k = (r.s.op ? 'opener ' + (r.s.stage + 1) : r.phase + (r.s.d || '') + (r.s.u ? 'u' : '') + 'h' + r.s.h); fails[k] = (fails[k] || 0) + 1; ex[k] ??= r; } }
  console.log(JSON.stringify({ games: N, reachedLoop: mech.length, finished: ok, bagsReached: mech.sort((a, b) => a - b), slow: Math.round(slow), fails }));
  if (process.argv[4]) for (const k in ex) console.log(k, 'hold', ex[k].hold, 'q', ex[k].q, JSON.stringify(ex[k].s), '\n' + show(ex[k].run.rows));
}
