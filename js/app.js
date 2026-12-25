import { SHAPES, cellsOf, fits } from './engine.js';
import { Game, NEXT } from './game.js';
import { MODES, SIDES, FIND } from './lessons.js';
import { play, volume, wake, loadCustomSfx, clearCustomSfx } from './sound.js';
import { BLITZ_MS, blitzGravity, apmScore, vsScore } from './tetrio.js';
import { loadSavedAssets, importFiles, clearSkin, clearSfx } from './assets.js';

const $ = (id) => document.getElementById(id);
const F = 1000 / 60;
const DEFAULTS = {
  das: 10, arr: 0.9, dcd: 1, sdf: 0, cancelDas: false, connected: false, gravity: 'normal', v: 2, guard: true, volume: 0.4, hints: true, pb: 0, bests: {}, sides: {}, mode: 'mech',
  keys: { left: 'ArrowLeft', right: 'ArrowRight', soft: 'ArrowDown', hard: 'Space', cw: 'ArrowUp', cw2: 'KeyX', ccw: 'KeyZ', r180: 'KeyA', hold: 'KeyC', hold2: 'ShiftLeft', undo: 'Backspace', restart: 'KeyR' },
};
const KEYNAMES = { left: 'Left', right: 'Right', soft: 'Soft drop', hard: 'Hard drop', cw: 'Turn right', cw2: 'Turn right (2nd)', ccw: 'Turn left', r180: 'Turn 180', hold: 'Hold', hold2: 'Hold (2nd)', undo: 'Undo', restart: 'Restart' };
let opts = structuredClone(DEFAULTS);
try { const o = JSON.parse(localStorage.tetrisTrainer || '{}'); if (o.das !== undefined && !o.v) { o.gravity = 'normal'; o.v = 2; } opts = { ...opts, ...o, keys: { ...opts.keys, ...o.keys } }; } catch { /* first visit */ }
Object.assign(opts, { friendly: true, retry: true, opener: 'short' }); // these used to be choices on the page
volume(opts.volume);
const store = () => { try { localStorage.tetrisTrainer = JSON.stringify(opts); } catch { /* private window */ } };
const keyName = (c) => ({ ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R Shift' }[c] || c.replace(/^(Key|Digit)/, ''));

// Separate threads, so finding the next bag never holds up the hint or your keys
const workers = ['hint', 'bag'].map(() => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }));
for (const w of workers) {
  w.onmessage = (e) => { game.receive(e.data); panel(); };
  w.onerror = () => { $('tip').textContent = 'The helper could not load. Refresh the page.'; };
}
// The opener finder replays each opener many times, so each one gets its own thread while that mode is open
let finders = null;
function finder(op) {
  finders ||= new Map();
  if (!finders.has(op)) { const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); w.onmessage = workers[0].onmessage; w.onerror = workers[0].onerror; finders.set(op, w); }
  return finders.get(op);
}
const ask = (d) => (d.type === 'find' ? finder(d.op) : workers[d.type === 'bag' ? 1 : 0]).postMessage(d);
let game, epochBase = 0;

// ---------- handling: times are exact, not rounded to screen frames ----------
const held = new Set(), side = { left: 0, right: 0 };
let last = 0, dir = '', arrLeft = 0, softLeft = 0, pauseUntil = 0, guardUntil = 0, fallAt = 0, lockAt = 0, resets = 0, lowest = 99, onWall = 0;
function softDrop(dt) {
  if (!game.live || watching) return;
  if (!opts.sdf) { game.soft(); return; }
  const stepMs = Math.max(4, gravityMs() / opts.sdf);
  softLeft += dt;
  while (softLeft >= stepMs) { softLeft -= stepMs; if (!game.softStep()) { softLeft = 0; break; } }
}
function update(now) {
  const dt = Math.max(0, now - last); last = now;
  if (held.has('soft') && !watching) softDrop(dt); // soft drop goes before sideways movement
  if (dir && game.live) {
    const das = opts.das * F, arr = opts.arr * F, before = side[dir];
    for (const k of ['left', 'right']) if (held.has(k)) side[k] += dt; // both keys keep charging, like TETR.IO
    if (side[dir] >= das && now >= pauseUntil) {
      const dx = dir === 'left' ? -1 : 1;
      if (before < das) arrLeft = side[dir] - das + arr; else arrLeft += dt;
      if (arr <= 0) while (step(dx)); else while (arrLeft >= arr) { arrLeft -= arr; if (!step(dx)) { arrLeft = 0; break; } }
    }
  }
  onWall = dir && game.live && side[dir] >= opts.das * F && !fits(game.rows, game.cur.p, game.cur.x + (dir === 'left' ? -1 : 1), game.cur.y, game.cur.r) ? (dir === 'left' ? -1 : 1) : 0;
  if (game.started && !game.done && !game.over) game.time = Math.max(0, now - startAt);
  gravity(now);
  const ev = !$('settings').open ? game.tick(now) : null;
  if (ev) {
    if (ev.warned) play('warn');
    if (ev.blitzDone) {
      const b = opts.bests.blitz;
      game.newPb = !b || game.scoreVal > b;
      if (game.newPb) { opts.bests.blitz = game.scoreVal; store(); }
      play('done'); panel();
    }
  }
}
function step(dx) { const ok = game.move(dx); if (ok) { play('move'); touched(); if (held.has('soft') && !opts.sdf) game.soft(); } return ok; }
const speed = () => (['sprint', 'blitz', 'versus'].includes(game.lesson.id) ? 'normal' : opts.gravity);
const gravityMs = () => (game.lesson.id === 'blitz' ? blitzGravity(game.level) : speed() === 'slow' ? 2000 : 833);
function touched() { if (lockAt && resets < 15) { lockAt = last + 500; resets++; } }
function newPiece() { fallAt = last; lockAt = 0; resets = 0; lowest = 99; softLeft = 0; }
function gravity(now) {
  if (!game.live || speed() === 'off' || watching || !game.started || game.stuck || $('settings').open) { fallAt = now; lockAt = 0; return; }
  const each = gravityMs(); let n = 0;
  while (now - fallAt >= each && n++ < 40) { fallAt += each; if (game.fall()) lockAt = 0; }
  if (game.cur.y < lowest) { lowest = game.cur.y; resets = 0; } // a new lowest row gives the full time back
  if (game.ghostY === game.cur.y) { if (!lockAt) { lockAt = now + 500; play('land'); } else if (now >= lockAt) { place(); if (opts.guard) guardUntil = now + 120; } } else lockAt = 0;
}
function place() {
  const was = game.cur, floor = was && game.ghostY, wasDanger = game.danger, r = game.hard(last); newPiece(); pauseUntil = last + opts.dcd * F;
  if (r === 'wrong') { wrongAt = last; play('wrong'); push.x += 90; }
  if (r === 'ok') {
    landed(was, floor, wasDanger);
    if (game.done && !watching) { const id = game.lesson.id; if (id === 'dig' || id === 'four') { const k = id + game.start, v = id === 'dig' ? game.pieces : game.bestCombo, b = opts.bests[k]; game.newPb = !b || (id === 'dig' ? v < b : v > b); if (game.newPb) { opts.bests[k] = v; store(); } } }
    if (game.done && game.lesson.id === 'sprint') { const t = game.time; game.newPb = !opts.pb || t < opts.pb; if (game.newPb) { opts.pb = t; store(); } }
    if (game.over && game.lesson.id === 'versus') { const b = opts.bests.versus || 0; game.newPb = game.attack > 0 && game.attack > b; if (game.newPb) { opts.bests.versus = game.attack; store(); } }
  }
  panel();
}
function act(k) {
  if (k === 'left' || k === 'right') { step(k === 'left' ? -1 : 1); return; }
  if (k === 'soft') { if (!opts.sdf) game.soft(); else { game.softStep(); softLeft = 0; } return; }
  if (k === 'hard') { place(); return; }
  if (k === 'hold') { if (game.swap()) { play('hold'); newPiece(); pauseUntil = last + opts.dcd * F; panel(); } return; }
  const d = { cw: 1, r180: 2, ccw: 3 }[k];
  if (d && game.rotate(d)) { play(game.cur.spin ? 'ready' : 'turn'); touched(); pauseUntil = last + opts.dcd * F; if (held.has('soft') && !opts.sdf) game.soft(); }
}
const down = new Set();
function actionFor(code) { const k = Object.keys(opts.keys).find((a) => opts.keys[a] === code); return k && k.replace('2', ''); }
addEventListener('keydown', (e) => {
  if ($('settings').open) return;
  const k = actionFor(e.code); if (!k || e.ctrlKey || e.metaKey) return;
  wake(); e.preventDefault(); if (e.repeat || down.has(e.code)) return; down.add(e.code);
  const now = Math.max(last, e.timeStamp); update(now);
  if (k === 'restart') { restart(); return; }
  if (k === 'undo') { stopWatch(); if (game.undo()) newPiece(); panel(); return; }
  if (watching) return;
  if (!game.started && game.cur) { game.started = true; startAt = now; fallAt = now; }
  if (k === 'hard' && now < guardUntil) return;
  if (game.live) { game.keys++; if (['left', 'right', 'cw', 'ccw', 'r180', 'soft'].includes(k)) game.pieceMoves++; }
  held.add(k); if (k === 'left' || k === 'right') { dir = k; side[k] = 0; if (opts.cancelDas) side[k === 'left' ? 'right' : 'left'] = 0; arrLeft = 0; }
  act(k);
});
addEventListener('keyup', (e) => {
  down.delete(e.code); const k = actionFor(e.code); if (!k) return;
  update(Math.max(last, e.timeStamp)); held.delete(k);
  if (k === 'left' || k === 'right') { side[k] = 0; if (dir === k) { const o = k === 'left' ? 'right' : 'left'; dir = held.has(o) ? o : ''; arrLeft = 0; } }
});
addEventListener('blur', () => { held.clear(); down.clear(); dir = ''; side.left = side.right = 0; });

// ---------- watch mode ----------
let watching = false, script = [], stepAt = 0;
function stopWatch() { watching = false; script = []; $('watch').textContent = 'Watch'; $('watch').classList.remove('on'); }
function watchStep(now) {
  if (!watching || now < stepAt) return;
  if (!script.length) {
    if (!game.hint || !game.live) { if (game.stuck || !game.live) stopWatch(); return; }
    if (game.hint.useHold) { act('hold'); stepAt = now + 350; return; }
    game.next(); script = [...game.hint.path, 'hard'];
  }
  const k = script.shift();
  if (k === 'farleft' || k === 'farright') while (game.move(k === 'farleft' ? -1 : 1)); else act(k);
  stepAt = now + (k === 'hard' ? 420 : 170);
}

// ---------- feedback: the board moves, flashes and names big clears ----------
const push = { x: 0, y: 0 }, at = { x: 0, y: 0 }, calm = matchMedia('(prefers-reduced-motion: reduce)');
let trail = null, rowsAt = -1e9, rowsGone = [], bits = [], pops = [], ring = null, spikeTotal = 0, spikeAt = -1e9;
function landed(was, floor, wasDanger) {
  const { cells, cleared, spin, p, empty, attack, cancelled, surge, broke, surged, chain, ko, rose, leveledUp } = game.fx, n = cleared.length, big = n && (spin || n === 4), fell = was.y - floor;
  trail = { at: last, cells, fell, p }; push.y += 115 + Math.min(fell, 20) * 9 + n * 55; play('drop');
  if (rose) { play('rise'); push.y -= 125 + rose * 24; }
  if (game.danger && !wasDanger && !game.over) play('warn');
  if (n) {
    rowsAt = last; rowsGone = cleared;
    if (surge) play('surgeBlast');
    else if (empty) play('empty');
    else play(big ? 'big' : 'clear', n, game.combo - 1, game.b2b, spin);
    if (broke && !surge) play('b2bBreak');
    if (surged && chain === 4) play('surge');
    if (cancelled) play('cancel');
    if (ko) play('ko');
    if (leveledUp) play('level');
    if (attack > 0) { spikeTotal = last - spikeAt < 1800 ? spikeTotal + attack : attack; spikeAt = last; }
    if (!calm.matches) {
      for (const y of cleared) for (let x = 0; x < 10; x++) for (let i = 0; i < (big || surge ? 3 : 2); i++) {
        bits.push({ x: x + Math.random(), y: y + Math.random(), vx: (Math.random() - 0.5) * 11, vy: 2.5 + Math.random() * 8, at: last, c: surge ? '#ff6b35' : i === 0 ? '#fff' : LIGHT[p] });
      }
      if (surge || empty) ring = { at: last, c: surge ? '#ff6b35' : '#84d4fa', y: cleared[Math.floor(cleared.length / 2)] || 2 };
      if (attack > 0 || ko) {
        const cy = cleared[Math.floor(cleared.length / 2)] ?? 4;
        pops.push({ at: last, y: cy + 0.5, text: ko ? 'KO!' : surge ? `SURGE +${attack}` : `+${attack}`, c: ko ? '#f6d03c' : surge ? '#ff6b35' : '#ffffff' });
      }
    }
    const name = ['', 'Single', 'Double', 'Triple', 'Quad'][n];
    const b2bText = surge ? `<i class="surge">Surge +${surge}</i>` : surged ? `<i class="surge">Surge x${chain}</i>` : game.b2b > 1 ? `<i>B2B x${game.b2b - 1}</i>` : '';
    const extra = [
      b2bText,
      game.combo > 1 ? `<i class="combo">${game.combo - 1} combo</i>` : '',
      empty ? '<i class="pc">All clear</i>' : '',
      ko ? '<i class="surge">KO!</i>' : '',
      attack > 0 && (spikeTotal >= 4 || surge || game.lesson.id === 'versus') ? `<em>${spikeTotal} spike</em>` : '',
    ].filter(Boolean);
    if (big || extra.length || n > 1) shout((spin ? `<span style="color:${LIGHT[p]}">${spin === 'mini' ? 'Mini ' : ''}${p}-spin</span>` : '') + `<b>${name}</b>` + extra.join(''));
  }
  if (game.over) play('over'); else if (game.done && !empty) play('done');
}
function shout(html) { const el = $('shout'); el.innerHTML = html; el.classList.remove('go'); void el.offsetWidth; if (html) el.classList.add('go'); }
// A stiff spring, so the board gives a little and settles in about a fifth of a second
let swayAt = 0;
function sway(now) {
  let t = Math.min(0.05, (now - swayAt) / 1000); swayAt = now;
  if (calm.matches) { push.x = push.y = 0; return; }
  for (; t > 0; t -= 0.004) for (const k of ['x', 'y']) { const goal = k === 'x' ? onWall * 3.5 : 0, h = Math.min(t, 0.004); push[k] += ((goal - at[k]) * 950 - push[k] * 40) * h; at[k] += push[k] * h; }
  const css = Math.abs(at.x) + Math.abs(at.y) < 0.05 ? '' : `translate(${at.x.toFixed(2)}px,${at.y.toFixed(2)}px)`; if (sway.css !== css) $('play').style.transform = sway.css = css;
}

// ---------- drawing: custom loaded TETR.IO skin or sleek flat-matte blocks ----------
const COLOR = { G: '#7d8594', H: '#535866', I: '#3ab88a', J: '#5947a9', L: '#ba6c3c', O: '#b9a13c', S: '#8ab93b', T: '#a947a0', Z: '#bb3c43' };
const LIGHT = { G: '#aeb6c4', H: '#7c8290', I: '#6ee0b6', J: '#8c7be0', L: '#e89d6b', O: '#e8d06b', S: '#b8e36b', T: '#db7ad2', Z: '#eb7178' };
const DARK  = { G: '#515764', H: '#383c47', I: '#217d5b', J: '#392a78', L: '#854620', O: '#85701f', S: '#5d821f', T: '#73296c', Z: '#822026' };
let customSkin = null, skinLabel = '', sfxLabel = '';
const board = $('board'), ctx = board.getContext('2d'), gbar = $('gbar'), gctx = gbar.getContext('2d'), SEE = 23;
let size = 30, startAt = 0, wrongAt = -1e9;
function resize() {
  const css = getComputedStyle(document.documentElement), v = (k) => parseFloat(css.getPropertyValue('--' + k));
  size = Math.max(16, Math.min(42, Math.floor((innerHeight - 2 * v('pad')) / SEE), Math.floor((innerWidth - v('nav') - 2 * v('side') - v('help') - v('gap') - 2 * v('pad')) / 10)));
  document.documentElement.style.setProperty('--cell', size + 'px'); const r = devicePixelRatio || 1;
  board.width = size * 10 * r; board.height = size * SEE * r; board.style.width = size * 10 + 'px'; board.style.height = size * SEE + 'px'; ctx.setTransform(r, 0, 0, r, 0, 0);
  gbar.width = Math.round(10 * r); gbar.height = Math.round(size * 20 * r); gctx.setTransform(r, 0, 0, r, 0, 0);
}
addEventListener('resize', resize);
const X = (x) => x * size, Y = (y) => (SEE - 1 - y) * size;

// Draw a group of cells (uses loaded TETR.IO skin if present, otherwise sleek flat-matte blocks)
function drawGroup(c, cells, p, s, pxOf, pyOf, exposedTop = null) {
  const has = opts.connected ? new Set(cells.map(([x, y]) => x + ',' + y)) : null;
  const tile = customSkin && (customSkin[p] || (p === 'H' && customSkin.G));
  if (tile) {
    for (const [x, y] of cells) {
      const px = pxOf(x), py = pyOf(y);
      let sx = tile.sx, sy = tile.sy;
      if (tile.connected) {
        if (has) {
          const n = has.has(x + ',' + (y + 1)), so = has.has(x + ',' + (y - 1)), w = has.has((x - 1) + ',' + y), e = has.has((x + 1) + ',' + y);
          sx += (w ? (e ? 2 : 3) : (e ? 1 : 0)) * tile.sw;
          sy += (n ? (so ? 1 : 2) : (so ? 0 : 3)) * tile.sh;
        } else {
          // Tile [0, 3] is the standalone individual square TETR.IO mino
          sy += 3 * tile.sh;
        }
      }
      c.drawImage(tile.img, sx, sy, tile.sw, tile.sh, px, py, s, s);
      if (p === 'H' && !customSkin.H) { c.fillStyle = 'rgba(10,12,18,0.55)'; c.fillRect(px, py, s, s); }
      if (exposedTop && exposedTop(x, y)) { c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(px, py, s, Math.max(2, Math.round(s * 0.07))); }
    }
    return;
  }
  const lip = Math.max(2, Math.round(s * 0.12)), topLip = Math.max(2, Math.round(s * 0.07));
  for (const [x, y] of cells) {
    const px = pxOf(x), py = pyOf(y);
    c.fillStyle = COLOR[p]; c.fillRect(px, py, s, s);
    const g = c.createLinearGradient(0, py, 0, py + s);
    g.addColorStop(0, 'rgba(255,255,255,0.08)');
    g.addColorStop(1, 'rgba(0,0,0,0.09)');
    c.fillStyle = g; c.fillRect(px, py, s, s);
    if (!has || !has.has(x + ',' + (y - 1))) { c.fillStyle = DARK[p]; c.fillRect(px, py + s - lip, s, lip); }
    if (!has || !has.has(x + ',' + (y + 1))) {
      c.fillStyle = LIGHT[p]; c.fillRect(px, py, s, topLip);
      if (exposedTop && exposedTop(x, y)) { c.fillStyle = 'rgba(255,255,255,0.34)'; c.fillRect(px, py, s, Math.max(1, topLip - 1)); }
    }
    if (!has || !has.has((x - 1) + ',' + y)) { c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(px, py, 1, s); }
    if (!has || !has.has((x + 1) + ',' + y)) { c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(px + s - 1, py, 1, s); }
  }
}
function drawGhost(cells, p) {
  const has = opts.connected ? new Set(cells.map(([x, y]) => x + ',' + y)) : null;
  ctx.fillStyle = COLOR[p]; ctx.globalAlpha = 0.16;
  for (const [x, y] of cells) ctx.fillRect(X(x), Y(y), size, size);
  ctx.globalAlpha = 0.72; ctx.strokeStyle = LIGHT[p]; ctx.lineWidth = Math.max(1.5, Math.round(size * 0.06));
  ctx.beginPath();
  for (const [x, y] of cells) {
    const px = X(x), py = Y(y);
    if (!has || !has.has(x + ',' + (y + 1))) { ctx.moveTo(px, py + 1); ctx.lineTo(px + size, py + 1); }
    if (!has || !has.has(x + ',' + (y - 1))) { ctx.moveTo(px, py + size - 1); ctx.lineTo(px + size, py + size - 1); }
    if (!has || !has.has((x - 1) + ',' + y)) { ctx.moveTo(px + 1, py); ctx.lineTo(px + 1, py + size); }
    if (!has || !has.has((x + 1) + ',' + y)) { ctx.moveTo(px + size - 1, py); ctx.lineTo(px + size - 1, py + size); }
  }
  ctx.stroke(); ctx.globalAlpha = 1;
}
function drawGarbageBar(now) {
  const show = game.lesson.id === 'versus';
  $('gwrap').hidden = !show;
  if (!show) return;
  const hAll = size * 20;
  gctx.clearRect(0, 0, 10, hAll);
  if (!game.incoming || !game.incoming.length) return;
  let row = 0;
  for (const g of game.incoming) {
    const h = Math.min(g.lines, 20 - row); if (h <= 0) break;
    const ready = g.at <= now, pulse = ready && !calm.matches ? 0.72 + 0.28 * Math.sin(now / 80) : 1;
    const py = hAll - (row + h) * size, ph = h * size - 2;
    gctx.globalAlpha = pulse;
    gctx.fillStyle = ready ? '#ff243c' : '#ef7d22';
    gctx.fillRect(1, py + 1, 7, ph);
    gctx.fillStyle = ready ? '#ff9aa5' : '#ffd28e';
    gctx.fillRect(1, py + 1, 2, ph);
    row += h;
  }
  gctx.globalAlpha = 1;
}
function draw(now) {
  const w = size * 10, top = Y(19);
  ctx.clearRect(0, 0, w, size * SEE);
  ctx.fillStyle = 'rgba(5, 6, 9, 0.94)'; ctx.fillRect(0, top, w, size * 20);
  // Subtle TETR.IO grid + corner crosshairs
  ctx.strokeStyle = '#151822'; ctx.lineWidth = 1; ctx.beginPath();
  for (let x = 1; x < 10; x++) { ctx.moveTo(X(x) + 0.5, top); ctx.lineTo(X(x) + 0.5, size * SEE); }
  for (let y = 0; y < 20; y++) { ctx.moveTo(0, Y(y) + 0.5); ctx.lineTo(w, Y(y) + 0.5); } ctx.stroke();
  ctx.fillStyle = '#252a3a';
  for (let x = 1; x < 10; x++) for (let y = 1; y < 20; y++) ctx.fillRect(X(x) - 0.5, Y(y) - 0.5, 2, 2);
  ctx.fillStyle = 'rgba(226, 231, 242, 0.14)'; ctx.fillRect(0, top, w, 1);

  // Stack grouped by placed piece (so same-piece blocks connect cleanly)
  const groups = new Map(), gCells = [];
  for (let y = 0; y < SEE; y++) for (let x = 0; x < 10; x++) {
    const o = game.owner[y][x];
    if (o === 'G') gCells.push([x, y]);
    else if (o) { if (!groups.has(o)) groups.set(o, []); groups.get(o).push([x, y]); }
  }
  const exposed = (x, y) => !(y + 1 < SEE && game.owner[y + 1][x]);
  if (game.over) ctx.globalAlpha = 0.42;
  if (gCells.length) drawGroup(ctx, gCells, 'G', size, X, Y, exposed);
  for (const [o, cells] of groups) drawGroup(ctx, cells, o[0], size, X, Y, exposed);
  ctx.globalAlpha = 1;

  // TETR.IO danger top-out X markers on next piece spawn zone
  if (game.danger && game.live && game.q[1]) {
    const nextCells = SHAPES[game.q[1]][0].map(([x, y]) => [x + 3, y + 19]);
    ctx.strokeStyle = `rgba(255, 59, 78, ${(calm.matches ? 0.65 : 0.45 + 0.35 * Math.sin(now / 130)).toFixed(2)})`;
    ctx.lineWidth = 2;
    for (const [x, y] of nextCells) if (y < SEE) {
      const px = X(x) + 5, py = Y(y) + 5, d = size - 10;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + d, py + d); ctx.moveTo(px + d, py); ctx.lineTo(px, py + d); ctx.stroke();
    }
  }

  // Ghost piece (TETR.IO connected outline)
  if (game.cur && !game.done) drawGhost(cellsOf({ ...game.cur, y: game.ghostY }), game.cur.p);

  // Hard drop beam tinted in piece color + white lock flash
  const since = trail ? now - trail.at : 1e9;
  if (since < 180 && !calm.matches) {
    const k = 1 - since / 180, tops = new Map(); for (const [x, y] of trail.cells) tops.set(x, Math.max(y, tops.get(x) ?? -1));
    for (const [x, y] of tops) {
      const up = Math.min(trail.fell, 16) * size; if (!up) continue;
      const g = ctx.createLinearGradient(0, Y(y) - up, 0, Y(y));
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.65, COLOR[trail.p]);
      g.addColorStop(1, '#ffffff');
      ctx.globalAlpha = 0.24 * k; ctx.fillStyle = g; ctx.fillRect(X(x), Y(y) - up, size, up);
    }
    if (!game.fx.cleared.length) {
      ctx.globalAlpha = 0.55 * k; ctx.fillStyle = '#fff';
      for (const [x, y] of trail.cells) ctx.fillRect(X(x), Y(y), size, size);
    }
    ctx.globalAlpha = 1;
  }

  // Line clear flash bar
  if (now - rowsAt < 230) {
    const k = 1 - (now - rowsAt) / 230;
    ctx.globalAlpha = k; ctx.fillStyle = '#fff';
    for (const y of rowsGone) { const h = size * k; ctx.fillRect(0, Y(y) + (size - h) / 2, w, h); }
    ctx.globalAlpha = 1;
  }
  // Surge / All Clear shockwave ring
  if (ring) {
    const t = (now - ring.at) / 420;
    if (t >= 1) ring = null;
    else {
      ctx.save(); ctx.strokeStyle = ring.c; ctx.globalAlpha = (1 - t) * 0.7; ctx.lineWidth = Math.max(1, 5 * (1 - t));
      ctx.beginPath(); ctx.arc(w / 2, Y(ring.y), t * w * 0.9, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
  }
  // Clear sparks
  if (bits.length) {
    bits = bits.filter((b) => now - b.at < 520);
    for (const b of bits) {
      const t = (now - b.at) / 1000;
      ctx.globalAlpha = 1 - t / 0.52; ctx.fillStyle = b.c;
      const px = (b.x + b.vx * t) * size, py = (SEE - (b.y + b.vy * t - 16 * t * t)) * size;
      ctx.fillRect(px, py, Math.max(3, size / 6), Math.max(3, size / 6));
    }
    ctx.globalAlpha = 1;
  }

  // Active piece + lock-delay darkening
  if (game.cur && !game.done) {
    const cells = cellsOf(game.cur);
    drawGroup(ctx, cells, game.cur.p, size, X, Y);
    if (game.cur.spin) {
      ctx.strokeStyle = '#fff'; ctx.globalAlpha = 0.55; ctx.lineWidth = 2;
      for (const [x, y] of cells) ctx.strokeRect(X(x) + 1, Y(y) + 1, size - 2, size - 2);
      ctx.globalAlpha = 1;
    }
    if (lockAt) {
      ctx.globalAlpha = 0.45 * Math.max(0, 1 - (lockAt - now) / 500); ctx.fillStyle = '#000';
      for (const [x, y] of cells) ctx.fillRect(X(x), Y(y), size, size);
      ctx.globalAlpha = 1;
    }
  }

  // Wrong placement red flash (pattern modes)
  if (now - wrongAt < 450) { ctx.globalAlpha = 1 - (now - wrongAt) / 450; ctx.fillStyle = '#ff243c'; for (const [x, y] of game.wrong) ctx.fillRect(X(x), Y(y), size, size); ctx.globalAlpha = 1; }

  // Floating attack popups (+4, SURGE +6, KO!)
  if (pops.length) {
    pops = pops.filter((p) => now - p.at < 680);
    ctx.save(); ctx.textAlign = 'center'; ctx.font = `700 ${Math.round(size * 0.72)}px "Bahnschrift Condensed", "Bahnschrift", sans-serif`;
    for (const p of pops) {
      const t = (now - p.at) / 680;
      ctx.globalAlpha = Math.min(1, (1 - t) * 1.6);
      const py = Y(p.y) - t * size * 1.8;
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.strokeText(p.text, w / 2, py);
      ctx.fillStyle = p.c; ctx.fillText(p.text, w / 2, py);
    }
    ctx.restore();
  }

  // TETR.IO lock delay progress bar along the bottom edge
  if (lockAt && game.live && game.cur) {
    const frac = Math.max(0, Math.min(1, (lockAt - now) / 500));
    ctx.fillStyle = frac < 0.3 ? '#e83e54' : frac < 0.6 ? '#f5cc2c' : '#e2e7f2';
    ctx.fillRect(2, size * SEE - 4, (w - 4) * frac, 3);
  }

  // Crisp TETR.IO white U-border (pulses red in danger)
  const dangerGlow = game.danger && game.live;
  ctx.strokeStyle = dangerGlow ? (calm.matches ? '#ff3b4e' : `rgba(255,59,78,${(0.55 + 0.45 * Math.sin(now / 140)).toFixed(2)})`) : '#e2e7f2';
  ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(1, top); ctx.lineTo(1, size * SEE - 1); ctx.lineTo(w - 1, size * SEE - 1); ctx.lineTo(w - 1, top); ctx.stroke();
  drawGarbageBar(now);
}
// The helper: a small copy of the board on the side, with only the next move on it
const guide = $('guide'), gtx = guide.getContext('2d');
function drawGuide() {
  const s = 40, w = s * 10, h = s * 20;
  if (guide.width !== w) { guide.width = w; guide.height = h; }
  gtx.fillStyle = '#06070a'; gtx.fillRect(0, 0, w, h);
  gtx.strokeStyle = '#141720'; gtx.lineWidth = 1; gtx.beginPath();
  for (let x = 1; x < 10; x++) { gtx.moveTo(x * s + 0.5, 0); gtx.lineTo(x * s + 0.5, h); }
  for (let y = 1; y < 20; y++) { gtx.moveTo(0, y * s + 0.5); gtx.lineTo(w, y * s + 0.5); } gtx.stroke();
  for (let y = 0; y < 20; y++) for (let x = 0; x < 10; x++) if (game.owner[y][x]) { gtx.fillStyle = '#485063'; gtx.fillRect(x * s + 1, (19 - y) * s + 1, s - 2, s - 2); }
  const m = shown(); if (m) drawGroup(gtx, m.cells, m.p, s, (x) => x * s, (y) => (19 - y) * s);
  gtx.strokeStyle = '#3a4256'; gtx.lineWidth = 4; gtx.strokeRect(2, 2, w - 4, h - 4);
}
const shown = () => (opts.hints || game.reveal) && game.live && game.hint;
function mini(cv, list, dim) {
  const c = cv.getContext('2d'), s = 38; c.clearRect(0, 0, cv.width, cv.height);
  list.forEach((p, i) => {
    const cells = SHAPES[p][0], xs = cells.map((q) => q[0]), ys = cells.map((q) => q[1]);
    const minX = Math.min(...xs), maxY = Math.max(...ys), w = Math.max(...xs) - minX + 1, h = maxY - Math.min(...ys) + 1;
    const ox = Math.round((200 - w * s) / 2), oy = Math.round(i * 116 + (116 - h * s) / 2);
    drawGroup(c, cells, dim ? 'H' : p, s, (x) => ox + (x - minX) * s, (y) => oy + (maxY - y) * s);
  });
}
const clock = (ms) => { const t = ms / 1000, m = Math.floor(t / 60); return (m ? m + ':' + (t % 60).toFixed(2).padStart(5, '0') : t.toFixed(2)); };
function stats() {
  const t = game.started ? (game.done || game.over ? game.time : last - startAt) : 0; if (!game.done && !game.over) game.time = t;
  const id = game.lesson.id;
  const pps = ['Pieces / sec', game.time > 0 ? (game.pieces / game.time * 1000).toFixed(2) : '0.00'];
  const apm = ['APM', apmScore(game.attack, game.time).toFixed(1)];
  const vs = ['VS', vsScore(game.attack, game.garbageCleared, game.time).toFixed(0)];
  const list = id === 'six' ? [['T-spins', game.tspins], apm, ['Score', game.accuracy], pps]
    : id === 'dig' ? [['Rows left', game.garbage], ['Score', game.accuracy], pps]
    : id === 'four' ? [['Combo', Math.max(0, game.combo - 1)], ['Score', game.accuracy], pps]
    : id === 'sprint' ? [['Lines left', Math.max(0, 40 - game.lines)], ['Faults', game.faults], pps, ['Time', clock(game.time)]]
    : id === 'blitz' ? [['Score', game.scoreVal.toLocaleString()], ['Level', game.level], ['Time', clock(Math.max(0, BLITZ_MS - game.time))], pps]
    : id === 'versus' ? [['KOs', game.kos], apm, vs, pps]
    : id === 'free' ? [['Lines', game.lines], apm, pps]
    : [['Lines', game.lines], pps];
  const html = list.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join(''); if (stats.html !== html) $('stats').innerHTML = stats.html = html;
}
function panel() {
  mini($('hold'), game.hold ? [game.hold] : [], !game.canHold); mini($('next'), game.q.slice(1, NEXT + 1));
  let msg = ''; const key = (k) => keyName(opts.keys[k]);
  if (game.over) {
    if (game.lesson.id === 'versus') {
      const a = apmScore(game.attack, game.time).toFixed(1), v = vsScore(game.attack, game.garbageCleared, game.time).toFixed(0);
      msg = `${game.kos} KO${game.kos === 1 ? '' : 's'}, ${a} APM, ${v} VS${game.newPb ? ', new best' : ''}. ${key('restart')} to go again`;
    } else msg = `Topped out. ${key('restart')} to restart`;
  } else if (game.done) {
    const id = game.lesson.id;
    const kpp = game.pieces ? (game.keys / game.pieces).toFixed(2) : '0.00';
    msg = (game.coached ? 'Done!'
      : game.stack ? (id === 'dig' ? `Clear in ${game.pieces} pieces` : `${game.bestCombo} combo`) + (game.newPb ? ', new best' : '')
      : id === 'blitz' ? `${game.scoreVal.toLocaleString()} pts${game.newPb ? ', new best' : ''}`
      : `${clock(game.time)}${game.newPb ? ', new best' : ''}, ${kpp} KPP, ${game.faults} faults`) + `. ${key('restart')} to go again`;
  }
  else if (game.off) msg = `Off the pattern. ${key('undo')} to undo`;
  else if (game.stuck && game.lesson.id !== 'mech') msg = `No longer possible. ${key('undo')} to undo, ${key('restart')} to restart`;
  else if (game.stuck) msg = `No good move left. ${key('undo')} to undo, ${key('restart')} to restart`;
  $('toast').textContent = msg;
  $('coach').hidden = !game.coached && !game.stack && !game.finder;
  for (const id of ['guide', 'watch', 'hide']) $(id).hidden = game.finder && !game.pick;
  if (game.finder) list();
  const h = shown(), bad = game.last === 'Mistake' || game.last === 'OK';
  const grade = game.stack && !game.reveal ? game.last : ''; $('grade').textContent = $('grade').dataset.g = grade;
  $('tip').textContent = game.finder && !h ? (FIND.every(([op]) => game.status(op) === 'no') ? `Nothing fits. ${key('restart')} for new pieces` : !game.pick ? 'Click one to see how to build it' : game.status(game.pick) === 'no' ? 'This one no longer fits' : '') : [last - wrongAt < 900 ? 'Wrong spot, try again' : h && h.useHold ? 'Hold first' : h && h.spin && h.clears ? 'Spin it in' : '', grade && bad ? `${key('undo')} to redo` : ''].filter(Boolean).join('\n');
}
// Opener finder: how likely each opener is with these pieces
function list() {
  for (const b of $('found').children) {
    const op = b.dataset.op, s = game.status(op), f = game.found[op], pct = typeof s === 'number' ? Math.round(s * 20) * 5 : 0;
    b.setAttribute('aria-pressed', op === game.pick); b.disabled = s === 'no' || s === 'done'; b.dataset.s = s === 'done' ? 'good' : typeof s !== 'number' ? s || 'wait' : pct >= 60 ? 'good' : pct >= 30 ? 'fair' : 'poor';
    b.children[1].textContent = s === 'done' ? 'Done' : s === 'no' ? 'No' : s === null ? '...' : pct < 5 ? 'Under 5%' : Math.min(95, pct) + '%'; b.title = f && f.hint && f.hint.flip ? 'Mirror side' : '';
  }
}
function sides() {
  const id = game.lesson.id, list = SIDES[id], el = $('sides'); el.hidden = !list; el.innerHTML = ''; if (!list) return;
  for (const [v, name] of list) {
    const b = document.createElement('button'); b.textContent = name; b.setAttribute('aria-pressed', game.side === v);
    b.onclick = () => { opts.sides[id] = v; store(); restart(); sides(); }; el.append(b);
  }
}
for (const [op, name] of FIND) {
  const b = document.createElement('button'), a = document.createElement('span'), c = document.createElement('b'); a.textContent = name; b.dataset.op = op; b.append(a, c);
  b.onclick = () => { b.blur(); stopWatch(); game.choose(op); panel(); }; $('found').append(b);
}
function restart() { stopWatch(); game.reset(); clean(); newPiece(); panel(); }
function clean() { trail = null; bits = []; pops = []; ring = null; rowsAt = wrongAt = spikeAt = -1e9; spikeTotal = 0; shout(''); }
function open(id) {
  const m = MODES.find((x) => x.id === id); opts.mode = id; store(); stopWatch();
  if (finders) { for (const w of finders.values()) w.terminate(); finders = null; }
  game = new Game(m.play || id, m.start || 'begin', opts, ask, epochBase += 1e6);
  document.documentElement.style.setProperty('--glow', COLOR[m.color]); clean(); newPiece(); for (const b of $('nav').querySelectorAll('[data-id]')) b.setAttribute('aria-current', b.dataset.id === id);
  $('found').hidden = !game.finder; sides(); panel();
}

// ---------- menus ----------
let group = '';
const art = (g) => `<svg viewBox="0 0 5 5" aria-hidden="true"><path d="${g.split(' ').flatMap((r, y) => [...r].map((c, x) => (c === '#' ? `M${x} ${y}h1v1h-1z` : ''))).join('')}"/></svg>`;
for (const l of MODES) {
  if (l.group !== group) { const h = document.createElement('h2'); h.textContent = group = l.group; $('nav').append(h); }
  const b = document.createElement('button'); b.innerHTML = art(l.icon) + l.name; b.title = l.name; b.style.setProperty('--me', COLOR[l.color]); b.dataset.id = l.id; b.onclick = () => { b.blur(); open(l.id); }; $('nav').append(b);
}
const sb = document.createElement('button'); sb.className = 'set'; sb.innerHTML = art('##### ..... ##### ..... #####') + 'Settings'; sb.title = 'Settings'; sb.onclick = () => { stopWatch(); settings(); $('settings').showModal(); sb.blur(); }; $('nav').append(sb);
$('watch').onclick = (e) => { wake(); e.target.blur(); if (watching) { stopWatch(); return; } watching = true; stepAt = 0; script = []; if (!game.started) { game.started = true; startAt = last; } e.target.textContent = 'Stop'; e.target.classList.add('on'); };
const hideName = () => { $('hide').textContent = opts.hints ? 'Hide' : 'Show'; }; hideName();
$('hide').onclick = (e) => { e.target.blur(); opts.hints = !opts.hints; store(); hideName(); panel(); };
function settings() {
  const hd = $('handling'); hd.innerHTML = '';
  const field = (name, el) => { const l = document.createElement('label'); l.append(name, el); hd.append(l); };
  for (const [k, n, stepBy, max] of [['das', 'DAS (frames)', 0.5, 20], ['arr', 'ARR (frames)', 0.1, 5], ['dcd', 'DCD (frames)', 1, 20]]) {
    const i = Object.assign(document.createElement('input'), { type: 'number', step: stepBy, min: 0, max, value: opts[k] });
    i.onchange = () => { const v = Math.min(max, Math.max(0, +i.value)); i.value = opts[k] = Number.isFinite(v) ? v : DEFAULTS[k]; store(); }; field(n, i);
  }
  const sdf = document.createElement('select'); for (const [v, t] of [[0, 'Instant'], [40, '40x'], [20, '20x'], [10, '10x'], [5, '5x']]) sdf.add(new Option(t, v, false, opts.sdf === v));
  sdf.onchange = () => { opts.sdf = +sdf.value; store(); }; field('SDF', sdf);
  const cd = Object.assign(document.createElement('input'), { type: 'checkbox', checked: opts.cancelDas }); cd.style.width = '18px'; cd.onchange = () => { opts.cancelDas = cd.checked; store(); }; field('Cancel DAS on reverse', cd);
  const g = document.createElement('select'); for (const [v, t] of [['off', 'Off'], ['slow', 'Slow'], ['normal', 'Normal']]) g.add(new Option(t, v, false, opts.gravity === v));
  g.onchange = () => { opts.gravity = g.value; store(); }; field('Gravity', g);
  const vol = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: 1, step: 0.05, value: opts.volume }); vol.oninput = () => { opts.volume = +vol.value; volume(opts.volume); wake(); play('drop'); store(); }; field('Sound', vol);
  const c = Object.assign(document.createElement('input'), { type: 'checkbox', checked: opts.guard }); c.style.width = '18px'; c.onchange = () => { opts.guard = c.checked; store(); }; field('Stop accidental hard drops', c);
  const ks = $('keys'); ks.innerHTML = '';
  for (const k in KEYNAMES) {
    const row = document.createElement('div'), b = document.createElement('button'); row.className = 'key'; b.type = 'button'; b.textContent = keyName(opts.keys[k]) || 'None'; row.append(KEYNAMES[k], b); ks.append(row);
    b.onclick = () => { b.textContent = 'Press a key'; const f = (e) => { e.preventDefault(); e.stopPropagation(); if (e.code !== 'Escape') { for (const o in opts.keys) if (opts.keys[o] === e.code) opts.keys[o] = ''; opts.keys[k] = e.code; store(); } settings(); }; b.addEventListener('keydown', f, { once: true }); };
  }
  renderAssets();
}
async function handleFiles(files) {
  if (!files || !files.length) return;
  try {
    const { skinResult, sfxResult } = await importFiles(files);
    if (skinResult) { customSkin = skinResult.skin; skinLabel = skinResult.name; panel(); }
    if (sfxResult) { loadCustomSfx(sfxResult); sfxLabel = sfxResult.name; wake(); }
    const msg = !skinResult && !sfxResult ? 'No matching skin or TETR.IO sound files found' : '';
    if ($('settings').open) renderAssets(msg);
    else if (skinResult || sfxResult) shout(`<b>Loaded</b><i>${[skinResult && 'Skin', sfxResult && 'Sounds'].filter(Boolean).join(' + ')}</i>`);
  } catch { if ($('settings').open) renderAssets('Could not read those files'); }
}
function renderAssets(status = '') {
  const box = $('assets'); box.innerHTML = '';
  const h = document.createElement('h2'); h.textContent = 'Skin & sounds (saved on this device only)'; box.append(h);
  const bar = document.createElement('div'); bar.className = 'bar';
  const info = document.createElement('div'); info.className = 'info';
  info.textContent = status || `Skin: ${skinLabel || 'Built-in'}  |  Sounds: ${sfxLabel || 'Built-in'}`;
  const btns = document.createElement('div'); btns.className = 'btns';
  const picker = Object.assign(document.createElement('input'), { type: 'file', multiple: true, hidden: true, accept: '.zip,.tpse,.png,.webp,.jpg,.jpeg,.svg,.ogg,.opus,.mp3,.wav,.m4a,.json,.rsd' });
  picker.onchange = () => handleFiles(picker.files);
  const loadBtn = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Load files' });
  loadBtn.onclick = () => picker.click();
  const conn = Object.assign(document.createElement('input'), { type: 'checkbox', checked: !!opts.connected });
  conn.onchange = () => { opts.connected = conn.checked; store(); panel(); };
  const connLbl = document.createElement('label'); connLbl.style.cssText = 'display:flex;align-items:center;gap:5px;font-size:13px;color:var(--dim);margin:0';
  connLbl.append(conn, 'Connected');
  btns.append(connLbl, picker, loadBtn);
  if (customSkin) {
    const cs = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Clear skin' });
    cs.onclick = async () => { await clearSkin(); customSkin = null; skinLabel = ''; panel(); renderAssets(); };
    btns.append(cs);
  }
  if (sfxLabel) {
    const cx = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Clear sounds' });
    cx.onclick = async () => { await clearSfx(); clearCustomSfx(); sfxLabel = ''; renderAssets(); };
    btns.append(cx);
  }
  bar.append(info, btns); box.append(bar);
  const links = document.createElement('div'); links.className = 'links';
  links.innerHTML = 'Drag and drop .zip, .tpse, .png, .svg, or sound files anywhere on the page. <a href="https://tetrio.team2xh.net/?t=skins" target="_blank" rel="noopener">Skins</a> | <a href="https://you.have.fail/tetrioplus/data/content/sfx/" target="_blank" rel="noopener">Sound packs (.zip)</a>';
  box.append(links);
}
let dragDepth = 0;
addEventListener('dragenter', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); dragDepth++; document.body.classList.add('dropping'); } });
addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
addEventListener('dragleave', () => { if (dragDepth > 0 && --dragDepth === 0) document.body.classList.remove('dropping'); });
addEventListener('drop', (e) => { dragDepth = 0; document.body.classList.remove('dropping'); if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); handleFiles(e.dataTransfer.files); } });
$('defaults').onclick = () => { const { das, arr, dcd, sdf, cancelDas, gravity, guard, keys } = structuredClone(DEFAULTS); Object.assign(opts, { das, arr, dcd, sdf, cancelDas, gravity, guard, keys }); store(); settings(); };
$('settings').addEventListener('close', panel);

loadSavedAssets().then(({ skin, skinName, sfx }) => {
  if (skin) { customSkin = skin; skinLabel = skinName; if (game) panel(); }
  if (sfx) { loadCustomSfx(sfx); sfxLabel = sfx.name; }
});

if (location.hostname === "localhost") Object.defineProperty(globalThis, "game", { get: () => game }); // for testing
resize(); open(MODES.some((l) => l.id === opts.mode) ? opts.mode : 'mech');
last = performance.now();
(function frame() { const now = Math.max(last, performance.now()); update(now); watchStep(now); sway(now); draw(now); drawGuide(); stats(); requestAnimationFrame(frame); })();
