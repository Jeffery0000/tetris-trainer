// TETRA LEAGUE averages per rank (A and up), from TETR.IO's public API (ch.tetr.io/api/labs/league_ranks, 2026-12-26).
// The last part is how the bot plays: aggro (how much it goes for attack), width (how many options it follows),
// see (pieces it plans with) and slip (how often it misses the best move). node test/versus.js s checks the result.
const COLOR = {'a': '#46ad51', 'a+': '#2fc46b', 's-': '#c9a227', 's': '#e0a71b', 's+': '#f2c511', 'ss': '#f08a24', 'u': '#ff4a2b', 'x': '#ff5cff', 'x+': '#b06bff'};
export const RANKS = [
  ['a', 29.3, 1.29, 63, 0.8, 8, 3, 0.28], ['a+', 34.5, 1.38, 74, 0.8, 8, 3, 0.25],
  ['s-', 40.9, 1.5, 87, 0.8, 8, 3, 0.21], ['s', 48.2, 1.62, 102, 0.8, 8, 3, 0.16], ['s+', 58.5, 1.78, 123, 0.9, 12, 4, 0.28], ['ss', 74.6, 2, 155, 0.9, 12, 4, 0.18],
  ['u', 101, 2.39, 207, 1, 14, 5, 0.14], ['x', 141.6, 2.94, 286, 1.3, 20, 6, 0.08], ['x+', 184.1, 3.46, 365, 1.6, 24, 6, 0.05],
].map(([id, apm, pps, vs, aggro, width, see, slip]) => ({ id, name: id.toUpperCase(), color: COLOR[id], apm, pps, vs, skill: { aggro, width, see, slip, off: 80 } }));
export const rankOf = (id) => RANKS.find((r) => r.id === id) || RANKS[0];
// The rank whose average VS score is closest to this one; 55 is halfway between B+ and A
export const playedLike = (vs) => (vs < 55 ? null : RANKS.reduce((a, b) => (Math.abs(b.vs - vs) < Math.abs(a.vs - vs) ? b : a)));
