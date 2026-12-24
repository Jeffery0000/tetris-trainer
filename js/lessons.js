import { options, lengthOf } from './mech.js';
export const MODES = [
  { id: 'mech', kind: 'pattern', group: 'Practice', name: 'Mech Heart' },
  { id: 'six', kind: 'stack', group: 'Practice', name: '6-3 stacking' },
  { id: 'dig', kind: 'stack', group: 'Practice', name: 'Downstacking' },
  { id: 'four', kind: 'stack', group: 'Practice', name: '4-wide' },
  { id: 'ms2', kind: 'pattern', group: 'Openers', name: 'MS2' },
  { id: 'sdpc', kind: 'pattern', group: 'Openers', name: 'SDPC' },
  { id: 'stick', kind: 'pattern', group: 'Openers', name: 'Stickspin' },
  { id: 'ndt', kind: 'pattern', group: 'Openers', name: 'New DT Cannon' },
  { id: 'free', group: 'Play', name: 'Free play' },
  { id: 'sprint', group: 'Play', name: '40 lines' },
];
const loop = (s) => !s.op;
export const STACK_STARTS = { dig: [{ id: '10', name: '10 rows' }, { id: '5', name: '5 rows' }, { id: '16', name: '16 rows' }], four: [{ id: 'empty', name: 'Empty board' }, { id: 'combo', name: 'The combo' }] };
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
const STEPS = {
  ms2: [['Build the base', 'Keep L in hold (J if it is mirrored).'], ['T-spin triple', 'Build over the gap, then spin T in.'], ['Perfect clear', 'Fill the rest to empty the board.']],
  sdpc: [['T-spin single', 'Hang Z over the gap, then slide T under it.'], ['T-spin double', 'Build both sides, then spin T in.'], ['Perfect clear', 'Fill the rest to empty the board.']],
  stick: [['T-spin single', 'Hang Z over the gap, then spin T in.'], ['T-spin double', 'This leaves a gap for the triple.'], ['T-spin triple', 'S and Z make the roof. O, I, J, L fill the right.']],
  ndt: [['Build the base', 'Keep column 3 open. T sits on top.'], ['T-spin double', 'Build the roof, then spin T in on the left.'], ['T-spin triple', 'Fill the right side, then spin T in.']],
};
const HELP = {
  six: ['Keep column 7 open', '6 columns on the left, 3 on the right. Spin T into the gap.'],
  dig: ['Dig down', 'Get to the next hole in the garbage with as few pieces as you can.'],
  four: ['Build the left side', 'Fill columns 1 to 6. Keep the 4 on the right empty.'],
  combo: ['Keep the combo going', 'Every piece on the right has to clear a line.'],
};
export const help = (phase) => HELP[phase];
export function describe(s, phase) {
  if (STEPS[s.op]) { if (s.end) return null; const [a, b] = STEPS[s.op][s.stage]; return { tag: `Part ${s.stage + 1} of ${lengthOf(s.op)}`, title: a, text: b }; }
  if (s.op) { const [a, b] = TEXT[s.op][s.stage]; return { tag: `Opener, part ${s.stage + 1} of ${TEXT[s.op].length}`, title: a, text: b }; }
  if (phase === 'standard') return { tag: 'Loop', title: 'Spin S and T', text: 'J, Z, O, L build the two hearts. I goes far right.' };
  if (phase === 'refill') return { tag: 'Loop, right side is low', title: 'Spin T only', text: 'J, Z, S, L build the two hearts. O and I go far right.' };
  return { tag: `Loop, stack is tall (${s.d + 1} of 3)`, title: 'Spin S and T', text: ['Z starts the left heart. J, L, I go far right.', 'J finishes the left heart. O and I go far right.', 'Close both hearts. O and I go far right.'][s.d] };
}
