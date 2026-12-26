import { options } from './mech.js';
export const MODES = [
  { id: 'mech', color: 'T', icon: '.#.#. ##### ##### .###. ..#..', kind: 'pattern', group: 'Practice', name: 'Mech Heart' },
  { id: 'loop', color: 'Z', icon: '##### #...# #.#.# #...# #####', play: 'mech', start: 'loop', kind: 'pattern', group: 'Practice', name: 'Mech Heart loop' },
  { id: 'six', color: 'J', icon: '..... ##.#. ##.## ##.## ##.##', kind: 'stack', group: 'Practice', name: '6-3 stacking' },
  { id: 'dig', color: 'L', icon: '..#.. ..#.. #.### ##.## #.###', start: '10', kind: 'stack', group: 'Practice', name: 'Downstacking' },
  { id: 'four', color: 'S', icon: '#.... #.... #...# #...# #####', start: 'empty', kind: 'stack', group: 'Practice', name: '4-wide' },
  { id: 'ms2', color: 'I', icon: '..... ##... .###. ..### .....', kind: 'pattern', group: 'Openers', name: 'MS2' },
  { id: 'sdpc', color: 'S', icon: '..... ..##. .##.. ..... #####', kind: 'pattern', group: 'Openers', name: 'SDPC' },
  { id: 'stick', color: 'T', icon: '..#.. ..#.. .###. ..#.. ..#..', kind: 'pattern', group: 'Openers', name: 'Stickspin' },
  { id: 'ndt', color: 'J', icon: '###.. ..#.. .##.. ..#.. #####', kind: 'pattern', group: 'Openers', name: 'New DT Cannon' },
  { id: 'find', color: 'I', icon: '.##.. #..#. #..#. .##.. ....#', kind: 'find', group: 'Play', name: 'Opener finder' },
  { id: 'free', color: 'O', icon: '..... .##.. .##.. ..... .....', group: 'Play', name: 'Free play' },
  { id: 'sprint', color: 'L', icon: '#.... ##... ###.. ####. #####', group: 'Play', name: '40 lines' },
  { id: 'blitz', color: 'Z', icon: '..##. .##.. ####. ..##. .##..', group: 'Play', name: 'Blitz' },
  { id: 'versus', color: 'T', icon: '#...# .#.#. ..#.. .#.#. #...#', group: 'Play', name: 'Versus' },
];
// Modes with side/layout switches in the helper
const OPENER_SIDES = [['', 'Either'], ['normal', 'Normal'], ['mirror', 'Mirror']];
export const SIDES = {
  ms2: OPENER_SIDES, sdpc: OPENER_SIDES, stick: OPENER_SIDES, ndt: OPENER_SIDES,
  six: [['normal', 'Normal'], ['mirror', 'Mirror']],
  four: [['normal', 'Normal'], ['center', 'Center'], ['mirror', 'Mirror']],
};
// What the opener finder looks for
export const FIND = [['short', 'Mech Heart'], ['ms2', 'MS2'], ['sdpc', 'SDPC'], ['stick', 'Stickspin'], ['ndt', 'New DT Cannon']];
// Each one is looked for on both sides: 'ms2' is the normal side, 'ms2:m' the mirrored one
export const FINDS = FIND.flatMap(([op]) => [op, op + ':m']);
const loop = (s) => !s.op;
export const STARTS = [
  { id: 'begin', name: 'The beginning', at: (s) => s.op && !s.stage },
  { id: 'o2', name: 'Opener, part 2', at: (s) => s.op && s.stage === 1 },
  ...[3, 4, 5, 6].map((n) => ({ id: 'o' + n, op: 'long', name: 'Opener, part ' + n, at: (s) => s.op && s.stage === n - 1 })),
  { id: 'loop', name: 'The loop', at: loop },
  { id: 'drain', name: 'Tall stack', at: (s) => loop(s) && options(s)[0] === 'drain' && !s.d },
];
