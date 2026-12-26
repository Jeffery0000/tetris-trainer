import { hint, friendlyBag, trial } from './mech.js';
import { advise } from './coach.js';
import { think } from './bot.js';
// Opener finder: the next move first, then keep replaying the rest with random pieces to see how often it works
const TRIES = 40, breathe = () => new Promise((r) => setTimeout(r)); let latest = 0;
async function find(d) {
  latest = d.epoch; await breathe(); if (latest !== d.epoch) return; // skip positions that are already gone
  const h = hint(d.run, d.hold, d.queue, d.canHold), ok = !!h && h.fits, send = (chance) => postMessage({ type: 'find', epoch: d.epoch, op: d.op, hint: ok ? h : null, chance });
  if (!ok) { send(0); return; }
  send(null); let won = 0, shown = performance.now();
  for (let n = 1; n <= TRIES; n++) {
    if (trial(d.run, d.hold, d.queue, d.canHold, d.rest, Math.random)) won++;
    await breathe(); if (latest !== d.epoch) return;
    if (n === TRIES || (n >= 10 && performance.now() - shown > 400)) { shown = performance.now(); send(won / n); }
  }
}
onmessage = ({ data: d }) => {
  if (d.type === 'find') { find(d); return; }
  if (d.type === 'bot') { postMessage({ type: 'bot', epoch: d.epoch, turn: d.turn, move: think(d.pos, d.skill) }); return; }
  if (d.type === 'stack') { postMessage({ type: 'stack', epoch: d.epoch, hint: advise(d) }); return; }
  if (d.type === 'bag') postMessage({ type: 'bag', epoch: d.epoch, bag: friendlyBag(d.run, d.hold, d.queue, d.canHold, Math.random) });
  else postMessage({ type: 'hint', epoch: d.epoch, hint: hint(d.run, d.hold, d.queue, d.canHold) });
};
