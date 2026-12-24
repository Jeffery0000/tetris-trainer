import { options } from './mech.js';
export const MODES = [
  { id: 'mech', kind: 'pattern', group: 'Practice', name: 'Mech Heart' },
  { id: 'loop', play: 'mech', start: 'loop', kind: 'pattern', group: 'Practice', name: 'Mech Heart loop' },
  { id: 'six', kind: 'stack', group: 'Practice', name: '6-3 stacking' },
  { id: 'dig', start: '10', kind: 'stack', group: 'Practice', name: 'Downstacking' },
  { id: 'four', start: 'empty', kind: 'stack', group: 'Practice', name: '4-wide' },
  { id: 'ms2', kind: 'pattern', group: 'Openers', name: 'MS2' },
  { id: 'sdpc', kind: 'pattern', group: 'Openers', name: 'SDPC' },
  { id: 'stick', kind: 'pattern', group: 'Openers', name: 'Stickspin' },
  { id: 'ndt', kind: 'pattern', group: 'Openers', name: 'New DT Cannon' },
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
