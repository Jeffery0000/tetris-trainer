import { boardFor } from '../js/mech.js'; import { LESSONS } from '../js/lessons.js'; import { show } from './sim.js';
for (const l of LESSONS) if (l.start) { const t = performance.now(), b = boardFor(l.start); console.log(l.id, b ? JSON.stringify(b.run.s) : 'NONE', Math.round(performance.now() - t) + 'ms'); if (b && b.run.s.bag > 5) console.log(show(b.run.rows)); }
