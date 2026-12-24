import { options } from './mech.js';
export const LESSONS = [
  { id: 'full', group: 'Mech Heart', name: 'Full run', start: (s) => s.bag === 0 },
  ...[1, 2, 3, 4, 5, 6].map((n) => ({ id: 'bag' + n, group: 'Opener', name: 'Bag ' + n, start: (s) => s.bag === n - 1 })),
  { id: 'refill', group: 'Infinite loop', name: 'Refill', start: (s) => s.bag === 6 },
  { id: 'loop', group: 'Infinite loop', name: 'Main loop', start: (s) => s.bag >= 6 && options(s)[0] === 'standard' },
  { id: 'drain', group: 'Infinite loop', name: 'Drain', start: (s) => s.bag >= 6 && options(s)[0] === 'drain' && !s.d },
  { id: 'free', group: 'Play', name: 'Free play' },
  { id: 'sprint', group: 'Play', name: '40 lines' },
];
const OPEN = [
  ['Build the base', 'L goes down before Z. I goes down before O.'],
  ['T-spin triple', 'Build around the slot, then spin T in.'],
  ['T-spin double', 'Spin T in at the bottom. Rebuild both sides.'],
  ['S spin, then T-spin double', 'S clears 1 line and opens the slot for T.'],
  ['S spin, then T-spin double', 'Same spins. Keep the middle open.'],
  ['S spin, then T-spin double', 'After this bag you are in the loop.'],
];
export function describe(s, phase) {
  if (s.bag < 6) return { tag: 'Opener, bag ' + (s.bag + 1), title: OPEN[s.bag][0], text: OPEN[s.bag][1] };
  if (phase === 'standard') return { tag: 'Main loop', title: 'Spin S and T', text: 'J, Z, O, L make two hearts. I goes far right.' };
  if (phase === 'refill') return { tag: 'Refill', title: 'Spin T only', text: 'J, Z, S, L make two hearts. O and I go far right.' };
  return { tag: 'Drain, bag ' + (s.d + 1) + ' of 3', title: 'Spin S and T', text: ['Z starts the left heart. J, L, I go far right.', 'J finishes the left heart. O and I go far right.', 'Close both hearts. O and I go far right.'][s.d] };
}
