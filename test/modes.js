// Plays every mode through the page's own Game class: node test/modes.js dig 10 3
import { Game } from '../js/game.js'; import { hint, friendlyBag } from '../js/mech.js'; import { advise } from '../js/coach.js';
const [, , mode, start, games = 3, friendly = '1', side = ''] = process.argv, out = [];
for (let i = 0; i < +games; i++) {
  const inbox = [], g = new Game(mode, start, { friendly: friendly === '1', retry: true, opener: 'short', sides: { [mode]: side } }, (d) => inbox.push(d)); let undos = 0, why = '';
  const serve = () => { while (inbox.length) { const d = inbox.shift(); g.receive(d.type === 'stack' ? { ...d, hint: advise(d) } : d.type === 'bag' ? { ...d, bag: friendlyBag(d.run, d.hold, d.queue, d.canHold, Math.random) } : { ...d, hint: hint(d.run, d.hold, d.queue, d.canHold) }); } };
  for (let n = 0; n < 160 && !g.done && !g.over; n++) {
    serve(); if (!g.hint) { why = g.stuck ? 'stuck' : 'NO HINT'; break; }
    if (g.hint.useHold) { g.swap(); continue; }
    for (const k of g.hint.path) { if (k === 'farleft') while (g.move(-1)); else if (k === 'farright') while (g.move(1)); else if (k === 'left') g.move(-1); else if (k === 'right') g.move(1); else if (k === 'soft') g.soft(); else g.rotate({ cw: 1, r180: 2, ccw: 3 }[k]); }
    if (n === 6 && !undos) { const before = g.pieces; g.hard(); g.undo(); undos++; if (g.pieces !== before) why = 'UNDO BROKEN'; continue; }
    if (g.hard() !== 'ok') { why = 'WRONG'; break; }
  }
  serve(); const bag = g.all.slice(0, Math.floor(g.all.length / 7) * 7); if (friendly !== '1' || g.stack) for (let k = 0; k < bag.length; k += 7) if (new Set(bag.slice(k, k + 7)).size !== 7) why += ' BAD BAG';
  out.push([g.done ? 'done' : g.over ? 'over' : why || 'limit', g.pieces + 'p', g.stack ? g.accuracy : '', 'tsd' + g.tspins, 'combo' + g.bestCombo, g.rows[0] ? '' : 'empty board', why].join(' '));
}
console.log(mode, start, '|', out.join(' | '));
