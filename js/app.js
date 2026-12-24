import { SHAPES, cellsOf } from './engine.js';
import { Game, NEXT } from './game.js';
import { MODES, STARTS, STACK_STARTS, describe, help } from './lessons.js';

const $ = (id) => document.getElementById(id);
const F = 1000 / 60;
const DEFAULTS = {
  das: 10, arr: 0.9, dcd: 1, gravity: 'normal', v: 2, guard: true, hints: true, friendly: true, retry: true, best: 0, pb: 0, bests: {}, at: {}, mode: 'mech', opener: 'short',
  keys: { left: 'ArrowLeft', right: 'ArrowRight', soft: 'ArrowDown', hard: 'Space', cw: 'ArrowUp', cw2: 'KeyX', ccw: 'KeyZ', r180: 'KeyA', hold: 'KeyC', hold2: 'ShiftLeft', undo: 'Backspace', restart: 'KeyR' },
};
const KEYNAMES = { left: 'Left', right: 'Right', soft: 'Soft drop', hard: 'Hard drop', cw: 'Turn right', cw2: 'Turn right (2nd)', ccw: 'Turn left', r180: 'Turn 180', hold: 'Hold', hold2: 'Hold (2nd)', undo: 'Undo', restart: 'Restart' };
let opts = structuredClone(DEFAULTS);
try { const o = JSON.parse(localStorage.tetrisTrainer || '{}'); if (o.das !== undefined && !o.v) { o.gravity = 'normal'; o.v = 2; } opts = { ...opts, ...o, keys: { ...opts.keys, ...o.keys } }; } catch { /* first visit */ }
const store = () => { try { localStorage.tetrisTrainer = JSON.stringify(opts); } catch { /* private window */ } };
const keyName = (c) => ({ ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R Shift' }[c] || c.replace(/^(Key|Digit)/, ''));

// Separate threads, so finding the next bag never holds up the hint or your keys
const workers = ['hint', 'bag'].map(() => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }));
for (const w of workers) {
  w.onmessage = (e) => { game.receive(e.data); panel(); };
  w.onerror = () => { $('text').textContent = 'The coach could not load. Refresh the page.'; };
}
const ask = (d) => workers[d.type === 'bag' ? 1 : 0].postMessage(d);
let game, epochBase = 0;

// ---------- handling: times are exact, not rounded to screen frames ----------
const held = new Set(), side = { left: 0, right: 0 };
let last = 0, dir = '', arrLeft = 0, pauseUntil = 0, guardUntil = 0, fallAt = 0, lockAt = 0, resets = 0;
function update(now) {
  const dt = Math.max(0, now - last); last = now;
  if (held.has('soft') && !watching) game.soft(); // soft drop goes before sideways movement
  if (dir && game.live) {
    const das = opts.das * F, arr = opts.arr * F, before = side[dir];
    side[dir] += dt;
    if (side[dir] >= das && now >= pauseUntil) {
      const dx = dir === 'left' ? -1 : 1;
      if (before < das) arrLeft = side[dir] - das + arr; else arrLeft += dt;
      if (arr <= 0) while (step(dx)); else while (arrLeft >= arr) { arrLeft -= arr; if (!step(dx)) { arrLeft = 0; break; } }
    }
  }
  gravity(now);
}
function step(dx) { const ok = game.move(dx); if (ok) { touched(); if (held.has('soft')) game.soft(); } return ok; }
const speed = () => (game.lesson.id === 'sprint' ? 'normal' : opts.gravity);
function touched() { if (lockAt && resets < 15) { lockAt = last + 500; resets++; } }
function newPiece() { fallAt = last; lockAt = 0; resets = 0; }
function gravity(now) {
  if (!game.live || speed() === 'off' || watching || !game.started || game.stuck || $('settings').open) { fallAt = now; lockAt = 0; return; }
  const each = speed() === 'slow' ? 2000 : 833; let n = 0;
  while (now - fallAt >= each && n++ < 40) { fallAt += each; if (game.fall()) lockAt = 0; }
  if (game.ghostY === game.cur.y) { if (!lockAt) lockAt = now + 500; else if (now >= lockAt) { place(); if (opts.guard) guardUntil = now + 120; } } else lockAt = 0;
}
function place() {
  const r = game.hard(); newPiece(); pauseUntil = last + opts.dcd * F;
  if (r === 'wrong') wrongAt = last;
  if (r === 'ok') {
    labelAt = last;
    if (game.bags > opts.best && !watching && game.lesson.id === 'mech' && game.start === 'begin') { opts.best = game.bags; store(); }
    if (game.done && !watching) { const id = game.lesson.id; if (id === 'dig' || id === 'four') { const k = id + game.start, v = id === 'dig' ? game.pieces : game.bestCombo, b = opts.bests[k]; game.newPb = !b || (id === 'dig' ? v < b : v > b); if (game.newPb) { opts.bests[k] = v; store(); } } }
    if (game.done && game.lesson.id === 'sprint') { const t = game.time; game.newPb = !opts.pb || t < opts.pb; if (game.newPb) { opts.pb = t; store(); } }
  }
  panel();
}
function act(k) {
  if (k === 'left' || k === 'right') { step(k === 'left' ? -1 : 1); return; }
  if (k === 'soft') { game.soft(); return; }
  if (k === 'hard') { place(); return; }
  if (k === 'hold') { if (game.swap()) { newPiece(); pauseUntil = last + opts.dcd * F; panel(); } return; }
  const d = { cw: 1, r180: 2, ccw: 3 }[k];
  if (d && game.rotate(d)) { touched(); pauseUntil = last + opts.dcd * F; if (held.has('soft')) game.soft(); }
}
const down = new Set();
function actionFor(code) { const k = Object.keys(opts.keys).find((a) => opts.keys[a] === code); return k && k.replace('2', ''); }
addEventListener('keydown', (e) => {
  if ($('settings').open) return;
  const k = actionFor(e.code); if (!k || e.ctrlKey || e.metaKey) return;
  e.preventDefault(); if (e.repeat || down.has(e.code)) return; down.add(e.code);
  const now = Math.max(last, e.timeStamp); update(now);
  if (k === 'restart') { restart(); return; }
  if (k === 'undo') { stopWatch(); if (game.undo()) newPiece(); panel(); return; }
  if (watching) return;
  if (!game.started && game.cur) { game.started = true; startAt = now; fallAt = now; }
  if (k === 'hard' && now < guardUntil) return;
  if (game.live) game.keys++;
  held.add(k); if (k === 'left' || k === 'right') { dir = k; side[k] = 0; arrLeft = 0; }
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

// ---------- drawing ----------
const COLOR = { G: '#5b5f66', I: '#0f9bd7', J: '#2f4fc4', L: '#d65a0c', O: '#d99a08', S: '#58a005', T: '#a32c86', Z: '#c81638' };
const board = $('board'), ctx = board.getContext('2d'), SEE = 23;
let size = 30, startAt = 0, wrongAt = -1e9, labelAt = -1e9;
function resize() {
  size = Math.max(16, Math.min(40, Math.floor((innerHeight - 40) / SEE), Math.floor((innerWidth - (innerWidth <= 1080 ? 132 + 2 * 78 + 214 + 62 : 168 + 2 * 96 + 264 + 104)) / 10))); const r = devicePixelRatio || 1;
  board.width = size * 10 * r; board.height = size * SEE * r; board.style.width = size * 10 + 'px'; board.style.height = size * SEE + 'px'; ctx.setTransform(r, 0, 0, r, 0, 0);
}
addEventListener('resize', resize);
const X = (x) => x * size, Y = (y) => (SEE - 1 - y) * size;
const shade = (hex, k) => '#' + [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)).toString(16).padStart(2, '0'); }).join('');
// One piece reads as one solid shape: dark gaps between pieces, soft lines inside them
function shape(cells, color) {
  const has = new Set(cells.map((c) => c.join())), g = Math.max(1, Math.round(size / 18));
  for (const [x, y] of cells) {
    const n = (a, c) => has.has(a + ',' + c), l = X(x), t = Y(y), up = n(x, y + 1), dn = n(x, y - 1), lf = n(x - 1, y), rt = n(x + 1, y);
    ctx.fillStyle = '#050608'; ctx.fillRect(l, t, size, size);
    const x0 = l + (lf ? 0 : g), x1 = l + size - (rt ? 0 : g), y0 = t + (up ? 0 : g), y1 = t + size - (dn ? 0 : g);
    ctx.fillStyle = color; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.fillStyle = shade(color, -0.2); if (lf) ctx.fillRect(l, y0, 1, y1 - y0); if (up) ctx.fillRect(x0, t, x1 - x0, 1);
  }
}
// Outline around a group of cells, with no lines between them
function outline(cells, color, width) {
  const has = new Set(cells.map((c) => c.join())); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); const i = width / 2;
  for (const [x, y] of cells) {
    const l = X(x) + i, r = X(x + 1) - i, t = Y(y) + i, b = Y(y) + size - i, n = (a, c) => has.has(a + ',' + c);
    if (!n(x - 1, y)) { ctx.moveTo(l, n(x, y + 1) ? t - i : t); ctx.lineTo(l, n(x, y - 1) ? b + i : b); }
    if (!n(x + 1, y)) { ctx.moveTo(r, n(x, y + 1) ? t - i : t); ctx.lineTo(r, n(x, y - 1) ? b + i : b); }
    if (!n(x, y + 1)) { ctx.moveTo(l - i, t); ctx.lineTo(r + i, t); }
    if (!n(x, y - 1)) { ctx.moveTo(l - i, b); ctx.lineTo(r + i, b); }
  }
  ctx.stroke();
}
function draw(now) {
  const w = size * 10, top = Y(19);
  ctx.clearRect(0, 0, w, size * SEE); ctx.fillStyle = '#000'; ctx.fillRect(0, top, w, size * 20);
  ctx.strokeStyle = '#ffffff17'; ctx.lineWidth = 1; ctx.beginPath();
  for (let x = 1; x < 10; x++) { ctx.moveTo(X(x) + 0.5, top); ctx.lineTo(X(x) + 0.5, size * SEE); }
  for (let y = 0; y < 20; y++) { ctx.moveTo(0, Y(y) + 0.5); ctx.lineTo(w, Y(y) + 0.5); } ctx.stroke();
  // the stack
  const groups = new Map();
  for (let y = 0; y < SEE; y++) for (let x = 0; x < 10; x++) { const o = game.owner[y][x]; if (o === 'G') shape([[x, y]], COLOR.G); else if (o) { if (!groups.has(o)) groups.set(o, []); groups.get(o).push([x, y]); } }
  if (game.over) ctx.globalAlpha = 0.4;
  for (const [o, cells] of groups) shape(cells, COLOR[o[0]]);
  ctx.globalAlpha = 1;
  // pieces that come later: thin outline only, so they never look like real blocks
  const h = (opts.hints || game.reveal) && game.hint;
  if (h) for (const q of h.rest) { ctx.globalAlpha = 0.55; outline(q.cells, COLOR[q.p], 1.5); ctx.globalAlpha = 1; }
  if (game.cur && !game.done) {
    // landing shadow: see-through fill
    ctx.globalAlpha = 0.45; ctx.fillStyle = COLOR[game.cur.p];
    for (const [x, y] of cellsOf({ ...game.cur, y: game.ghostY })) ctx.fillRect(X(x) + 1, Y(y) + 1, size - 2, size - 2);
    ctx.globalAlpha = 1;
  }
  if (h) outline(h.cells, '#fff', Math.max(3, size / 8));
  if (game.cur && !game.done) shape(cellsOf(game.cur), COLOR[game.cur.p]);
  if (now - wrongAt < 450) { ctx.globalAlpha = 1 - (now - wrongAt) / 450; ctx.fillStyle = '#ff2338'; for (const [x, y] of game.wrong) ctx.fillRect(X(x), Y(y), size, size); ctx.globalAlpha = 1; }
  ctx.strokeStyle = '#6b6f77'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(1, top); ctx.lineTo(1, size * SEE - 1); ctx.lineTo(w - 1, size * SEE - 1); ctx.lineTo(w - 1, top); ctx.stroke();
}
function mini(cv, list, dim) {
  const c = cv.getContext('2d'), s = 38; c.clearRect(0, 0, cv.width, cv.height); c.globalAlpha = dim ? 0.35 : 1;
  list.forEach((p, i) => {
    const cells = SHAPES[p][0], xs = cells.map((q) => q[0]), ys = cells.map((q) => q[1]), w = Math.max(...xs) - Math.min(...xs) + 1, h = Math.max(...ys) - Math.min(...ys) + 1;
    for (const [x, y] of cells) { c.fillStyle = COLOR[p]; const l = (200 - w * s) / 2 + (x - Math.min(...xs)) * s, t = i * 116 + (116 - h * s) / 2 + (Math.max(...ys) - y) * s;
      c.fillRect(l, t, s - 1, s - 1); }
  });
}
const clock = (ms) => { const t = ms / 1000, m = Math.floor(t / 60); return (m ? m + ':' + (t % 60).toFixed(2).padStart(5, '0') : t.toFixed(2)); };
function stats() {
  const t = game.started ? (game.done ? game.time : last - startAt) : 0; if (!game.done && !game.over) game.time = t;
  const id = game.lesson.id, best = opts.bests[id + game.start] || '-';
  const list = id === 'six' ? [['Score', game.accuracy], ['T-spins', game.tspins], ['Back-to-back', game.b2b], ['Lines', game.lines]]
    : id === 'dig' ? [['Score', game.accuracy], ['Rows left', game.garbage], ['Pieces', game.pieces], ['Fewest', best], ['Time', clock(game.time)]]
    : id === 'four' ? [['Score', game.accuracy], ['Combo', game.combo], ['Best combo', best]]
    : game.coached && id !== 'mech' ? [['Pieces', game.pieces], ['Back-to-back', game.b2b], ['Mistakes', game.mistakes]]
    : game.coached ? [['Sets of 7', game.bags], ['Best', opts.best], ['Back-to-back', game.b2b], ['Mistakes', game.mistakes]]
    : [['Time', clock(game.time)], ['Lines', game.lesson.id === 'sprint' ? Math.max(0, 40 - game.lines) + ' left' : game.lines], ['Pieces / sec', game.time ? (game.pieces / game.time * 1000).toFixed(2) : '0.00'], ['Keys / piece', game.pieces ? (game.keys / game.pieces).toFixed(2) : '0.00'], ['Best time', opts.pb ? clock(opts.pb) : 'None']];
  const html = list.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join(''); if (stats.html !== html) $('stats').innerHTML = stats.html = html;
}
function panel() {
  mini($('hold'), game.hold ? [game.hold] : [], !game.canHold); mini($('next'), game.q.slice(1, NEXT + 1));
  let msg = ''; const key = (k) => keyName(opts.keys[k]);
  if (game.over) msg = `Topped out. ${key('restart')} to restart`;
  else if (game.done) msg = (game.coached ? 'Done!' : game.stack ? (game.lesson.id === 'dig' ? `Clear in ${game.pieces} pieces` : `${game.bestCombo} combo`) + (game.newPb ? ', new best' : '') : `${clock(game.time)}${game.newPb ? ', new best' : ''}`) + `. ${key('restart')} to go again`;
  else if (game.off) msg = `Off the pattern. ${key('undo')} to undo`;
  else if (game.stuck && game.lesson.id !== 'mech') msg = `Not possible with these pieces. ${key('restart')} for new ones`;
  else if (game.stuck) msg = `No good move left. ${key('undo')} to undo, ${key('restart')} to restart`;
  $('toast').textContent = msg;
  for (const el of [document.querySelector('.now'), $('toggles'), $('watch')]) el.hidden = !game.coached && !game.stack;
  for (const k of ['friendly', 'retry']) $('o-' + k).parentElement.hidden = !game.coached;
  const h = game.hint; if (!game.stack && (!game.coached || !game.run)) return;
  if (game.stack) {
    const d = help(h ? h.phase : game.lesson.id === 'four' && game.start === 'combo' ? 'combo' : game.lesson.id); if (h || !$('title').textContent) { $('title').textContent = d[0]; $('text').textContent = d[1]; }
    $('tag').textContent = game.last ? `Last move: ${game.last}${game.last === 'Mistake' || game.last === 'OK' ? `. ${key('undo')} to see a better one` : ''}` : game.pieces ? 'Last move' : 'Each move gets a score';
  } else if (h || (game.stuck && game.run.s.op)) { const d = describe(game.run.s, h && h.phase); if (d) for (const k of ['tag', 'title', 'text']) $(k).textContent = d[k]; }
  const chip = (k) => (k.startsWith('far') ? `<kbd>${key(k.slice(3))} to wall</kbd>` : `<kbd>${key(k)}</kbd>`);
  $('move').innerHTML = h && (opts.hints || game.reveal) ? `${h.p} piece${h.spin && h.clears ? ', spin it in' : ''}<div class="chips">${h.useHold ? chip('hold') : ''}${h.path.map(chip).join('')}${chip('hard')}</div>` : '';
}
function restart() { stopWatch(); game.reset(); newPiece(); panel(); }
function open(id) {
  opts.mode = id; store(); stopWatch();
  for (const k of ['tag', 'title', 'text', 'move']) $(k).textContent = '';
  $('name').textContent = MODES.find((m) => m.id === id).name; picks();
  game = new Game(id, opts.at[id] || (STACK_STARTS[id] ? STACK_STARTS[id][0].id : 'begin'), opts, ask, epochBase += 1e6);
  newPiece(); for (const b of $('nav').querySelectorAll('[data-id]')) b.setAttribute('aria-current', b.dataset.id === id);
  panel();
}
function picks() {
  const box = $('picks'); box.innerHTML = ''; const id = opts.mode, kind = MODES.find((m) => m.id === id).kind;
  const add = (name, k, list, o = opts) => {
    const l = document.createElement('label'), c = document.createElement('select'); if (!list.some((x) => x.id === o[k])) o[k] = list[0].id;
    for (const x of list) c.add(new Option(x.name, x.id, false, x.id === o[k])); c.onchange = () => { o[k] = c.value; c.blur(); open(id); }; l.append(name, c); box.append(l);
  };
  if (STACK_STARTS[id]) add(id === 'dig' ? 'Garbage' : 'Start at', id, STACK_STARTS[id], opts.at);
  if (kind !== 'pattern') return;
  if (id !== 'mech') { add('Start at', id, STARTS.slice(0, 2).concat(STARTS.find((x) => x.id === 'o3')).map((x, i) => ({ ...x, name: ['The beginning', 'Part 2', 'Part 3'][i] })), opts.at); return; }
  add('Opener', 'opener', [{ id: 'short', name: 'Short (2 parts)' }, { id: 'long', name: 'Long (6 parts)' }]);
  add('Start at', 'mech', STARTS.filter((x) => !x.op || x.op === opts.opener), opts.at);
}

// ---------- menus ----------
let group = '';
for (const l of MODES) {
  if (l.group !== group) { const h = document.createElement('h2'); h.textContent = group = l.group; $('nav').append(h); }
  const b = document.createElement('button'); b.textContent = l.name; b.dataset.id = l.id; b.onclick = () => { b.blur(); open(l.id); }; $('nav').append(b);
}
const sb = document.createElement('button'); sb.className = 'set'; sb.textContent = 'Settings'; sb.onclick = () => { stopWatch(); settings(); $('settings').showModal(); sb.blur(); }; $('nav').append(sb);
$('undo').onclick = (e) => { e.target.blur(); stopWatch(); if (game.undo()) newPiece(); panel(); };
$('restart').onclick = (e) => { e.target.blur(); restart(); };
$('watch').onclick = (e) => { e.target.blur(); if (watching) { stopWatch(); return; } watching = true; stepAt = 0; script = []; e.target.textContent = 'Stop'; e.target.classList.add('on'); };
for (const k of ['hints', 'friendly', 'retry']) {
  const c = $('o-' + k); c.checked = opts[k];
  c.onchange = () => { opts[k] = c.checked; store(); c.blur(); if (k === 'friendly') restart(); panel(); };
}
function settings() {
  const hd = $('handling'); hd.innerHTML = '';
  const field = (name, el) => { const l = document.createElement('label'); l.append(name, el); hd.append(l); };
  for (const [k, n, stepBy, max] of [['das', 'DAS (frames)', 0.5, 20], ['arr', 'ARR (frames)', 0.1, 5], ['dcd', 'DCD (frames)', 1, 20]]) {
    const i = Object.assign(document.createElement('input'), { type: 'number', step: stepBy, min: 0, max, value: opts[k] });
    i.onchange = () => { const v = Math.min(max, Math.max(0, +i.value)); i.value = opts[k] = Number.isFinite(v) ? v : DEFAULTS[k]; store(); }; field(n, i);
  }
  const g = document.createElement('select'); for (const [v, t] of [['off', 'Off'], ['slow', 'Slow'], ['normal', 'Normal']]) g.add(new Option(t, v, false, opts.gravity === v));
  g.onchange = () => { opts.gravity = g.value; store(); }; field('Gravity', g);
  const c = Object.assign(document.createElement('input'), { type: 'checkbox', checked: opts.guard }); c.style.width = '18px'; c.onchange = () => { opts.guard = c.checked; store(); }; field('Stop accidental hard drops', c);
  const ks = $('keys'); ks.innerHTML = '';
  for (const k in KEYNAMES) {
    const row = document.createElement('div'), b = document.createElement('button'); row.className = 'key'; b.type = 'button'; b.textContent = keyName(opts.keys[k]) || 'None'; row.append(KEYNAMES[k], b); ks.append(row);
    b.onclick = () => { b.textContent = 'Press a key'; const f = (e) => { e.preventDefault(); e.stopPropagation(); if (e.code !== 'Escape') { for (const o in opts.keys) if (opts.keys[o] === e.code) opts.keys[o] = ''; opts.keys[k] = e.code; store(); } settings(); }; b.addEventListener('keydown', f, { once: true }); };
  }
}
$('defaults').onclick = () => { const { das, arr, dcd, gravity, guard, keys } = structuredClone(DEFAULTS); Object.assign(opts, { das, arr, dcd, gravity, guard, keys }); store(); settings(); };
$('settings').addEventListener('close', panel);

if (location.hostname === "localhost") Object.defineProperty(globalThis, "game", { get: () => game }); // for testing
resize(); open(MODES.some((l) => l.id === opts.mode) ? opts.mode : 'mech');
last = performance.now();
(function frame() { const now = Math.max(last, performance.now()); update(now); watchStep(now); draw(now); stats(); requestAnimationFrame(frame); })();
