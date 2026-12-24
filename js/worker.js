import { hint, friendlyBag } from './mech.js';
import { advise } from './coach.js';
onmessage = ({ data: d }) => {
  if (d.type === 'stack') { postMessage({ type: 'stack', epoch: d.epoch, hint: advise(d) }); return; }
  if (d.type === 'bag') postMessage({ type: 'bag', epoch: d.epoch, bag: friendlyBag(d.run, d.hold, d.queue, d.canHold, Math.random) });
  else postMessage({ type: 'hint', epoch: d.epoch, hint: hint(d.run, d.hold, d.queue, d.canHold) });
};
