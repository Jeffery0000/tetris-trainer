// Plays full games through the same Game class the page uses, with friendly pieces.
import { Game } from '../js/game.js';
import { LESSONS } from '../js/lessons.js';
import { hint, friendlyBag } from '../js/mech.js';
import { show } from './sim.js';
import { rng } from '../js/engine.js';
const [, , lesson, bags, seeds, from = 1] = process.argv; const out = [];
for (let i = +from; i < +from + +seeds; i++) {
  const r = rng(i * 104729), inbox = [], w = (d) => inbox.push(d); let slow = 0, wrong = 0;
  const g = new Game(lesson, { friendly: true, retry: true }, w);
  while (g.bags < +bags && !g.over) {
    while (inbox.length) { const d = inbox.shift(), t = performance.now(); g.receive(d.type === 'bag' ? { ...d, bag: friendlyBag(d.run, d.hold, d.queue, d.canHold, r) } : { ...d, hint: hint(d.run, d.hold, d.queue, d.canHold) }); slow = Math.max(slow, performance.now() - t); }
    if (g.stuck || !g.hint) {
      if (!g.stuck && inbox.length) continue;
      if (process.env.DEBUG) { console.log(show(g.rows)); const ys = (d) => d && d.phase + ' ' + d.pl.map((q) => q.p + ':' + q.cells.map(([x, id]) => x + ',' + g.run.ids.indexOf(id)).join(' ') + (q.clr ? '*' : '')).join(' | ') + ' R:' + d.right; for (const c of g.run.cands.slice(0, 4)) console.log(' A', ys(c.A), '| B', ys(c.B)); }
      break;
    }
    if (g.hint.useHold) { g.swap(); continue; }
    for (const k of g.hint.path) { if (k === 'farleft') while (g.move(-1)); else if (k === 'farright') while (g.move(1)); else if (k === 'left') g.move(-1); else if (k === 'right') g.move(1); else if (k === 'soft') g.soft(); else g.rotate({ cw: 1, r180: 2, ccw: 3 }[k]); }
    if (g.hard() !== 'ok') { wrong++; break; }
  }
  out.push(g.bags + (g.bags >= +bags ? '' : g.over ? ' over' : wrong ? ' WRONG' : ' stuck@' + JSON.stringify(g.run.s) + g.hold + '|' + g.q.join('')) + ' ' + Math.round(slow) + 'ms b2b' + g.b2b);
}
console.log(lesson, out.join('\n  '));
