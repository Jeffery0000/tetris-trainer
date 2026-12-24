import { options } from './mech.js';
export const MODES = [
  { id: 'mech', group: 'Learn', name: 'Mech Heart' },
  { id: 'free', group: 'Play', name: 'Free play' },
  { id: 'sprint', group: 'Play', name: '40 lines' },
];
const loop = (s) => !s.op;
export const STARTS = [
  { id: 'begin', name: 'The beginning', at: (s) => s.op && !s.stage },
  { id: 'o2', name: 'Opener, part 2', at: (s) => s.op && s.stage === 1 },
  ...[3, 4, 5, 6].map((n) => ({ id: 'o' + n, op: 'long', name: 'Opener, part ' + n, at: (s) => s.op && s.stage === n - 1 })),
  { id: 'loop', name: 'The loop', at: loop },
  { id: 'drain', name: 'Tall stack', at: (s) => loop(s) && options(s)[0] === 'drain' && !s.d },
];
const TEXT = {
  short: [['Build the base', 'Leave a gap in the middle for T.'], ['First T-spin double', 'Build both sides, then spin T into the gap.']],
  long: [['Build the base', 'L before Z. I before O.'], ['T-spin triple', 'Build around the gap, then spin T in.'], ['T-spin double', 'Spin T in at the bottom. Rebuild both sides.'],
    ['Spin S, then T', 'S clears 1 line, T clears 2.'], ['Spin S, then T', 'Keep the middle open.'], ['Spin S, then T', 'After this you are in the loop.']],
};
export function describe(s, phase) {
  if (s.op) { const [a, b] = TEXT[s.op][s.stage]; return { tag: `Opener, part ${s.stage + 1} of ${TEXT[s.op].length}`, title: a, text: b }; }
  if (phase === 'standard') return { tag: 'Loop', title: 'Spin S and T', text: 'J, Z, O, L build the two hearts. I goes far right.' };
  if (phase === 'refill') return { tag: 'Loop, right side is low', title: 'Spin T only', text: 'J, Z, S, L build the two hearts. O and I go far right.' };
  return { tag: `Loop, stack is tall (${s.d + 1} of 3)`, title: 'Spin S and T', text: ['Z starts the left heart. J, L, I go far right.', 'J finishes the left heart. O and I go far right.', 'Close both hearts. O and I go far right.'][s.d] };
}
