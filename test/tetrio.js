// Tests TETR.IO Season 2 attack, Surge, Blitz levels/scoring, finesse, and Versus garbage: node test/tetrio.js
import assert from 'node:assert/strict';
import { H, rng } from '../js/engine.js';
import { Game } from '../js/game.js';
import { BLITZ_MS, attackFor, vsScore, apmScore, blitzLevel, blitzGravity, blitzScore, isFinesseFault, cancelGarbage, popReadyGarbage, pushGarbage } from '../js/tetrio.js';
import { wall, comboing, advise } from '../js/coach.js';
import { sliceSkin, normalizeSoundName, parseAtlas, unzip } from '../js/assets.js';
import { think } from '../js/bot.js';
import { deflateRawSync } from 'node:zlib';

// 1. TETR.IO Season 2 base attack, multiplier combo, B2B chaining, Surge, and All Clear
assert.equal(attackFor({ lines: 1, spin: '', b2b: 0, combo: 0 }).attack, 0);
assert.equal(attackFor({ lines: 2, spin: '', b2b: 0, combo: 0 }).attack, 1);
assert.equal(attackFor({ lines: 3, spin: '', b2b: 0, combo: 0 }).attack, 2);
assert.equal(attackFor({ lines: 4, spin: '', b2b: 0, combo: 0 }).attack, 4);
assert.equal(attackFor({ lines: 1, spin: 'full', b2b: 0, combo: 0 }).attack, 2);
assert.equal(attackFor({ lines: 2, spin: 'full', b2b: 0, combo: 0 }).attack, 4);
assert.equal(attackFor({ lines: 3, spin: 'full', b2b: 0, combo: 0 }).attack, 6);

// Multiplier combo on singles (logarithmic) vs heavy clears (1 + 0.25 * combo)
assert.equal(attackFor({ lines: 1, spin: '', b2b: 0, combo: 1 }).attack, 0);
assert.equal(attackFor({ lines: 1, spin: '', b2b: 0, combo: 2 }).attack, 1);
assert.equal(attackFor({ lines: 1, spin: '', b2b: 0, combo: 6 }).attack, 2);
assert.equal(attackFor({ lines: 2, spin: 'full', b2b: 1, combo: 4 }).attack, 10); // (4 + 1) * 2.0

// B2B x4 Surge charge and Surge release on break
let b2b = 0;
for (let i = 0; i < 5; i++) {
  const r = attackFor({ lines: 4, spin: '', b2b, combo: 0 });
  b2b = r.b2b;
  if (i < 4) assert.equal(r.surged, false);
  else { assert.equal(r.chain, 4); assert.equal(r.surged, true); }
}
// All-Mini+ keeps Surge charging
const mini = attackFor({ lines: 1, spin: 'mini', b2b, combo: 0 });
assert.equal(mini.attack, 1);
assert.equal(mini.chain, 5);
assert.equal(mini.surged, true);
b2b = mini.b2b;
// Breaking B2B x5 with a plain single unleashes Surge +5
const rel = attackFor({ lines: 1, spin: '', b2b, combo: 0 });
assert.equal(rel.surge, 5);
assert.equal(rel.attack, 5);
assert.equal(rel.broke, true);
assert.equal(rel.b2b, 0);

// All Clear (+5 bonus and keeps B2B)
const pc = attackFor({ lines: 4, spin: '', b2b: 1, combo: 0, empty: true });
assert.equal(pc.attack, 10);
assert.equal(pc.b2b, 2);

// 2. Blitz level curve (including L11 -> L12 needing 24 lines) and scoring
assert.equal(blitzLevel(0), 1);
assert.equal(blitzLevel(3), 2);
assert.equal(blitzLevel(8), 3);
assert.equal(blitzLevel(15), 4);
assert.equal(blitzLevel(120), 11);
assert.equal(blitzLevel(143), 11);
assert.equal(blitzLevel(144), 12);
assert.ok(blitzGravity(10) < blitzGravity(5) && blitzGravity(5) < blitzGravity(1));
assert.equal(blitzScore({ lines: 4, spin: '', b2b: 1, combo: 0, level: 2 }), 2400);
assert.equal(blitzScore({ lines: 2, spin: 'full', b2b: 0, combo: 0, level: 1, empty: true }), 4700);

// 3. APM & VS score
assert.equal(Math.round(apmScore(30, 60000)), 30);
assert.equal(Math.round(vsScore(30, 10, 60000)), 67);

// 4. Finesse fault detection
const empty = Array(H).fill(0);
assert.equal(isFinesseFault(empty, 'I', [[0, 0], [1, 0], [2, 0], [3, 0]], 1), false); // farleft = 1 move
assert.equal(isFinesseFault(empty, 'I', [[0, 0], [1, 0], [2, 0], [3, 0]], 4), true); // 4 taps = fault

// 5. Garbage queue cancelling, capping, and rising
const q = [{ lines: 4, at: 1000, col: 3 }, { lines: 6, at: 1500, col: 7 }];
const c = cancelGarbage(q, 5);
assert.equal(c.cancelled, 5);
assert.equal(c.sent, 0);
assert.equal(q.length, 1);
assert.equal(q[0].lines, 5);

const q2 = [{ lines: 6, at: 1000, col: 2 }, { lines: 5, at: 1200, col: 8 }, { lines: 4, at: 5000, col: 1 }];
const masks = popReadyGarbage(q2, 2000, rng(42));
assert.equal(masks.length, 8); // capped at 8 rows per placement
assert.equal(q2.length, 2); // 3 left from second + 4 warning from third
const pushed = pushGarbage(Array(H).fill(0), Array.from({ length: H }, () => Array(10).fill('')), masks);
assert.equal(pushed.topped, false);
assert.equal(pushed.rows[7] > 0, true);
assert.equal(pushed.rows[8], 0);

// 6. End-to-end Blitz and Versus Game instances
const blitz = new Game('blitz', '', { friendly: true, retry: true, opener: 'short' }, () => {});
blitz.started = true;
assert.equal(blitz.hard(100), 'ok');
assert.equal(blitz.undo(), false); // undo disabled in Blitz
blitz.time = BLITZ_MS;
const doneEv = blitz.tick(BLITZ_MS);
assert.equal(doneEv.blitzDone, true);
assert.equal(blitz.done, true);

const asked = [], versus = new Game('versus', '', { friendly: true, retry: true, opener: 'short', league: 's-' }, (d) => asked.push(d));
versus.started = true;
versus.incoming.push({ lines: 3, at: 500, col: 4 });
assert.equal(versus.hard(1000, rng(7)), 'ok');
assert.equal(versus.fx.rose, 3);
assert.equal(versus.rows[0] > 0, true);
assert.equal(versus.undo(), false); // undo disabled in Versus
// The bot plays, a stale answer is ignored, garbage goes both ways, and rounds add up to a match
const answer = () => { const d = asked.pop(); versus.receive({ type: 'bot', epoch: d.epoch, turn: d.turn, move: think(d.pos, d.skill, rng(5)) }); };
assert.equal(versus.match.rank.id, 's-'); versus.receive({ type: 'bot', epoch: -1, turn: 0, move: null }); assert.equal(versus.bot.ready, false);
answer(); versus.tick(1000); versus.tick(9000); assert.equal(versus.bot.pieces, 1);
versus.bot.hit(4, 0); versus.bot.combo = 0; answer(); versus.tick(20000); assert.ok(versus.bot.owner[0].includes('G'));
for (let i = 0; i < 3; i++) { assert.equal(versus.match.winner, ''); versus.started = true; versus.bot.ready = true; versus.bot.move = null; versus.bot.nextAt = 1; assert.equal(versus.tick(30000).won, true); assert.equal(versus.match.you, i + 1); assert.equal(versus.done, true); if (i < 2) versus.reset(); }
assert.equal(versus.match.winner, 'you'); assert.equal(versus.match.log.length, 3); assert.equal(versus.match.log[2].winner, 'you'); assert.equal(versus.match.log[2].bot.pieces, versus.bot.pieces); versus.reset(); assert.equal(versus.match.you, 0);
while (!versus.over) versus.hard(1000); assert.equal(versus.match.bot, 1);

// 7. Center 4-wide coach & wall
const cw = wall(16, rng(11), true);
assert.equal((cw[15] & 903), 903); // 3 left + 3 right columns filled
assert.equal((cw[15] & 120), 0); // center 4 columns open
assert.equal(comboing(cw, 0, true), true);
const cHint = advise({ mode: 'four', center: true, mirror: false, rows: Array(H).fill(0), hold: '', queue: ['I', 'O', 'T', 'L', 'J', 'S'], canHold: true, b2b: 0, garbage: 0, combo: 0 });
assert.ok(cHint && cHint.cells.every(([x]) => x < 3 || x > 6)); // stays out of center 4-wide well while stacking

// 8. Local TETR.IO skin slicing and sound atlas parsing
const s372 = sliceSkin({ width: 372, height: 30 });
assert.equal(s372.Z.sx, 0);
assert.equal(s372.L.sx, 31);
assert.equal(s372.T.sx, 186);
assert.equal(s372.Z.sw, 30);

const sJstris = sliceSkin({ width: 270, height: 30 });
assert.equal(sJstris.G.sx, 0);
assert.equal(sJstris.Z.sx, 60);
assert.equal(sJstris.T.sx, 240);

const sGrid = sliceSkin({ width: 256, height: 256 });
assert.equal(sGrid.Z.sx, 0);
assert.equal(sGrid.I.sx, 192);
assert.equal(sGrid.J.sy, 48);
assert.equal(sGrid.T.sx, 48);

const sConn = sliceSkin({ width: 2048, height: 2048 });
assert.equal(sConn.Z.connected, true);
assert.equal(sConn.Z.sw, 96);
assert.equal(sConn.L.sx, 384);
assert.equal(sConn.I.sx, 0);
assert.equal(sConn.I.sy, 576);
assert.equal(sConn.T.sx, 768);
assert.equal(sConn.T.sy, 576);

assert.equal(normalizeSoundName('harddrop.ogg'), 'drop');
assert.equal(normalizeSoundName('rotate.wav'), 'turn');
assert.equal(normalizeSoundName('spin.ogg'), 'ready');
assert.equal(normalizeSoundName('combo_12_power.ogg'), 'combo_12_power');
assert.equal(normalizeSoundName('btb_break.ogg'), 'b2bBreak');
const atlas = parseAtlas({ sprites: { harddrop: [1200, 350], combo_3: [5000, 400] } });
assert.deepEqual(atlas.drop, [1.2, 0.35]);
assert.deepEqual(atlas.combo_3, [5, 0.4]);

// 9. Built-in ZIP reader (deflate-raw entry)
const payload = Buffer.from('hello tetrio soundpack');
const comp = deflateRawSync(payload), name = Buffer.from('sfx/harddrop.ogg');
const lfh = Buffer.alloc(30 + name.length);
lfh.writeUInt32LE(0x04034b50, 0); lfh.writeUInt16LE(8, 8); lfh.writeUInt32LE(comp.length, 18); lfh.writeUInt32LE(payload.length, 22); lfh.writeUInt16LE(name.length, 26); name.copy(lfh, 30);
const cd = Buffer.alloc(46 + name.length);
cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(8, 10); cd.writeUInt32LE(comp.length, 20); cd.writeUInt32LE(payload.length, 24); cd.writeUInt16LE(name.length, 28); cd.writeUInt32LE(0, 42); name.copy(cd, 46);
const cdOff = lfh.length + comp.length;
const eocd = Buffer.alloc(22);
eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(1, 8); eocd.writeUInt16LE(1, 10); eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(cdOff, 16);
const zipBuf = Buffer.concat([lfh, comp, cd, eocd]);
const entries = await unzip(zipBuf.buffer.slice(zipBuf.byteOffset, zipBuf.byteOffset + zipBuf.byteLength));
assert.equal(entries.length, 1);
assert.equal(entries[0].name, 'harddrop.ogg');
assert.equal(await entries[0].text(), 'hello tetrio soundpack');

console.log('tetrio ok');
