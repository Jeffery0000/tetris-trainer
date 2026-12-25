// How often each opener works: node test/openers.js ms2 100 0
import { parts } from '../js/openers.js'; import { newRun, opening, plan, advance, friendlyBag, slim, boardFor } from '../js/mech.js'; import { H, bagger, rng, cellKey } from '../js/engine.js';
const [, , op, games = 30, from = 0, friendly = '', side = ''] = process.argv; const res = {}; let slow = 0, slowBag = 0, big = 0;
for (let g = +from; g < +from + +games; g++) {
  const draw = bagger(g * 7919 + 13), rnd = rng(g * 104729 + 7); let drawn = 0, run = newRun(opening(op, side), Array(H).fill(0)), hold = '', q = [], can = true, end = 'ok';
  for (let n = 0; n < 60 && !run.s.end; n++) {
    if (friendly) { if (q.length <= 9 && !run.s.end) { const t = performance.now(); q.push(...friendlyBag(slim(run), hold, q, can, rnd)); slowBag = Math.max(slowBag, performance.now() - t); } } else while (q.length < 6 || (q.length === 6 && drawn % 7 === 6)) { q.push(draw()); drawn++; }
    const t = performance.now(), m = plan(slim(run), hold, q, can); slow = Math.max(slow, performance.now() - t); big = Math.max(big, run.cands.length);
    if (!m) { if (process.env.DEBUG) { console.log(run.rows.slice(0, 9).reverse().map((r) => [...Array(10).keys()].map((x) => ((r >> x) & 1 ? 'X' : '.')).join('')).join('\n')); for (const z of run.cands[0].A.pl) console.log(z.p, z.cells.map(([x, i]) => x + ',' + run.ids.indexOf(i)).join(' '), z.clr); } if (process.env.DEBUG) console.log(run.s.stage + 1, run.s.flip, hold, q.join(''), run.cands.length, run.cands.slice(0, 3).map((c) => c.A.pl.map((z) => z.p).join('')).join(' ')); end = 'part ' + (run.s.stage + 1); break; }
    if (m.useHold) { const c = q.shift(); if (hold) q.unshift(hold); hold = c; can = false; continue; }
    const r = advance(run, m.p, m.cells, m.spin); if (!r) { end = 'BUG'; break; } run = r; q.shift(); can = true;
  }
  res[end] = (res[end] || 0) + 1;
}
console.log(op, friendly || 'random', JSON.stringify(res), 'hint max', Math.round(slow), 'ms, bag max', Math.round(slowBag), 'ms, options', big);
if (+from === 0 && friendly) for (const st of [1, 2]) { const b = boardFor((s) => s.stage === st, op); console.log(op, 'start part', st + 1, b ? 'ok ' + b.run.cands.length + ' options, hold ' + b.hold : 'NONE'); }
