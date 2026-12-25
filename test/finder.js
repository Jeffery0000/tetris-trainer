// Follows one opener in the finder from start to end, taking back a move on the way: node test/finder.js sdpc 12
import { Game } from '../js/game.js'; import { hint } from '../js/mech.js';
const [, , op = 'sdpc', games = 12] = process.argv, res = {};
for (let i = 0; i < +games; i++) {
  const inbox = [], g = new Game('find', '', { friendly: true, opener: 'short' }, (d) => inbox.push(d)); let end = 'limit';
  const serve = () => { while (inbox.length) { const d = inbox.shift(); if (d.epoch !== g.epoch || d.op !== op) continue; const h = hint(d.run, d.hold, d.queue, d.canHold), ok = h && h.fits; g.receive({ type: 'find', epoch: d.epoch, op, hint: ok ? h : null, chance: ok ? 0.5 : 0 }); } };
  serve(); if (g.status(op) !== 'no') g.choose(op);
  for (let n = 0; n < 80; n++) {
    serve(); const s = g.status(op); if (s === 'done' || s === 'no') { end = s + (s === 'no' ? (g.pieces ? ' later' : ' at start') : ''); break; } if (!g.hint) { end = 'NO HINT'; break; }
    if (g.hint.useHold) { g.swap(); continue; }
    for (const k of g.hint.path) { if (k === 'farleft') while (g.move(-1)); else if (k === 'farright') while (g.move(1)); else if (k === 'left') g.move(-1); else if (k === 'right') g.move(1); else if (k === 'soft') g.soft(); else g.rotate({ cw: 1, r180: 2, ccw: 3 }[k]); }
    if (g.hard() !== 'ok') { end = 'WRONG'; break; } if (n === 4) { g.undo(); }
  }
  res[end] = (res[end] || 0) + 1;
}
console.log(op, JSON.stringify(res));
