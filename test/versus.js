// Bot against an equal bot, on a simulated clock: node test/versus.js s 4   (or: node test/versus.js s 4 a+ for two ranks)
import { Bot, think } from '../js/bot.js'; import { RANKS } from '../js/ranks.js'; import { rng } from '../js/engine.js';
const [, , a = 's', games = 4, b = a, extra = '{}'] = process.argv, R = (id) => { const r = RANKS.find((x) => x.id === id); return id === a ? { ...r, skill: { ...r.skill, ...JSON.parse(extra) } } : r; };
const sum = [0, 1].map(() => ({ atk: 0, dig: 0, ps: 0, win: 0 })); let time = 0, ms = 0, max = 0, n = 0; const lens = [];
for (let g = 0; g < +games && performance.now() < +(process.env.MS || 60000); g++) {
  const rnd = rng((g + +(process.env.SEED || 0)) * 7919 + 11), p = [new Bot(R(a), rnd), new Bot(R(b), rnd)]; p.forEach((x) => { x.nextAt = x.wait(); }); let now = 0;
  while (!p[0].over && !p[1].over && now < 180000) {
    const i = p[0].nextAt <= p[1].nextAt ? 0 : 1, me = p[i]; now = me.nextAt;
    const t = performance.now(); me.move = think(me.pos, me.skill, rnd); const d = performance.now() - t; ms += d; max = Math.max(max, d); n++;
    const sent = me.place(now); if (sent) p[1 - i].hit(sent, now);
  }
  time += now; lens.push(Math.round(now / 1000)); p.forEach((x, i) => { sum[i].atk += x.attack; sum[i].dig += x.garbageCleared; sum[i].ps += x.pieces; if (p[1 - i].over) sum[i].win++; });
}
const line = (s) => ({ apm: +(s.atk / time * 60000).toFixed(1), pps: +(s.ps / time * 1000).toFixed(2), vs: Math.round((s.atk + s.dig) / time * 1e5), app: +(s.atk / s.ps).toFixed(3), wins: s.win });
console.log(a, JSON.stringify(a === b ? line({ atk: (sum[0].atk + sum[1].atk) / 2, dig: (sum[0].dig + sum[1].dig) / 2, ps: (sum[0].ps + sum[1].ps) / 2, win: sum[0].win }) : sum.map(line)), 'real', JSON.stringify((({ apm, pps, vs }) => ({ apm, pps, vs }))(R(a))), 'ms', Math.round(ms / n), 'max', Math.round(max), 'rounds s', lens.join(' '));
