// Opener finder: is a "no" really a no, and do the chances match what happens? node test/find.js sdpc 40, or sdpc:m for the mirror side
import { newRun, opening, plan, trial, slim } from '../js/mech.js'; import { flipPiece } from '../js/openers.js'; import { H, bagger } from '../js/engine.js'; import { Game } from '../js/game.js';
const [, , only = 'sdpc', games = 40] = process.argv, t0 = performance.now(); const [op, side] = only.split(':'), start = (id) => { const [o, m] = id.split(':'); return newRun(opening(o, m ? 'mirror' : 'normal', true), Array(H).fill(0)); };
let uneven = 0, no = 0, wrongNo = 0, sum = 0, tries = 0, won = 0;
for (let g = 0; g < +games; g++) {
  const draw = bagger(g * 7919 + 13), q = Array.from({ length: 7 }, draw), run = start(only), m = plan(slim(run), '', q);
  // the mirrored pieces on the other side have to give the same answer
  const other = plan(slim(start(op + (side ? '' : ':m'))), '', q.map(flipPiece)); if (!!(m && m.fits) !== !!(other && other.fits)) uneven++;
  if (!m || !m.fits) { no++; const deep = plan(run, '', q, true, { budget: 100000, keep: 1 }); if (deep && deep.fits) wrongNo++; continue; }
  for (let i = 0; i < 10; i++) { const t = performance.now(); if (trial(run, '', q, true, [], Math.random)) won++; sum += performance.now() - t; tries++; }
}
console.log(only, 'no', no + '/' + games, 'wrong no', wrongNo, 'sides disagree', uneven, 'finishes when possible', Math.round(won / tries * 100) + '%', 'overall', Math.round(won / 10 / games * 100) + '%', 'ms per try', Math.round(sum / tries), 'total s', Math.round((performance.now() - t0) / 1000));
// play through the page's Game class: place, undo, and compare hidden pieces with the real bag
const g = new Game('find', '', { friendly: true, opener: 'short' }, () => {}); let bad = 0;
for (let i = 0; i < 12; i++) { const s = g.seen(), h = g.hidden(s.length), n = g.all.length - g.q.length + s.length; g.fill(16); const real = g.all.slice(n, Math.ceil(n / 7) * 7); if (h.slice().sort().join() !== real.sort().join()) bad++; g.move(i % 2 ? -3 : 3); g.hard(); if (i === 5) { const r = JSON.stringify(g.runs); g.hard(); g.undo(); if (JSON.stringify(g.runs) !== r) bad++; } if (i === 7) g.swap(); }
console.log('game checks', bad ? 'FAILED ' + bad : 'ok');
