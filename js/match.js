// How a Versus match looks and flows: round intro, countdown, garbage flying across, the KO, and the results screen.
import { RANKS, playedLike } from './ranks.js';
import { WINS } from './game.js';
import { apmScore, vsScore } from './tetrio.js';
import { play } from './sound.js';

const $ = (id) => document.getElementById(id);
const COUNT = [[900, 3], [1500, 2], [2100, 1]], GO = 2700, KO_MS = 2700;
const YOU = '#84d4fa';
let phase = { name: 'wait', at: 0, step: 0 }, blocks = [], shots = [], anims = [], hidden = '', calm = false, drawBlock = null, fx = null, dpr = 1;

export function setup(options) { drawBlock = options.drawBlock; fx = $('fx').getContext('2d'); calm = options.calm; }
export const phaseName = () => phase.name;
export const blown = (who) => hidden === who; // this player's blocks are flying around right now
export const pause = (dt) => { phase.at += dt; for (const b of blocks) b.at += dt; for (const s of shots) s.at += dt; };
const go = (name, now) => { phase = { name, at: now, step: 0 }; };

// ---------- words over the boards ----------
function call(title, sub, color, kind) {
  const el = $('call'); el.className = ''; el.innerHTML = `<b>${title}</b>${sub ? `<span>${sub}</span>` : ''}`; el.style.setProperty('--c', color); void el.offsetWidth; el.className = 'on ' + kind; clearTimeout(call.off); if (kind === 'round') call.off = setTimeout(() => { el.className = ''; }, 950); // timed, since with reduced motion there is no fade to hide it
}
function count(text) { clearTimeout(count.off); count.off = setTimeout(() => { for (const id of ['count1', 'count2']) $(id).className = ''; }, 580); for (const id of ['count1', 'count2']) { const el = $(id); el.textContent = text; el.className = ''; void el.offsetWidth; el.className = text === 'GO' ? 'go' : 'on'; } }
export function clear() {
  $('call').className = ''; $('results').hidden = true; for (const id of ['count1', 'count2']) { $(id).className = ''; $(id).textContent = ''; }
  for (const a of anims) a.cancel(); anims = []; blocks = []; shots = []; hidden = '';
}
const move = (el, frames, options) => { if (!calm.matches) anims.push(el.animate(frames, options)); };

export function wait(now) { clear(); go('wait', now); }
export function intro(match, now) {
  clear(); go('intro', now);
  const n = match.you + match.bot + 1, point = Math.max(match.you, match.bot) === WINS - 1;
  call(n === WINS * 2 - 1 ? 'Final round' : `Round ${n}`, n === 1 ? `First to ${WINS}` : point && n < WINS * 2 - 1 ? 'Match point' : `${match.you} - ${match.bot}`, match.rank.color, 'round');
  if (n === 1) for (const [id, x] of [['play', -60], ['rival', 60]]) move($(id), [{ transform: `translateX(${x}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
}
// Moves the show along. Returns 'go' when play starts, 'next' when a new round should be dealt, 'end' when the results are up
export function step(now, match) {
  const t = now - phase.at;
  if (phase.name === 'intro') {
    while (phase.step < COUNT.length && t >= COUNT[phase.step][0]) { const n = COUNT[phase.step++][1]; count(n); play('count', n); }
    if (t >= GO) { count('GO'); play('go'); go('play', now); return 'go'; }
  }
  if (phase.name === 'ko' && t >= KO_MS) { if (match.winner) { go('results', now); return 'end'; } return 'next'; }
  return '';
}
export const skip = () => { if (phase.name === 'ko') phase.at -= KO_MS; };

// ---------- effects ----------
function sizeFx() { const c = $('fx'); dpr = devicePixelRatio || 1; const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } }
// A streak of light from one board to the other; it lands when the garbage does
export function shoot(from, to, lines, mine, color, now) { if (!calm.matches) shots.push({ from, to, lines, color: mine ? YOU : color, at: now }); }
// cells: [{ x, y, p }] in screen pixels
export function ko(winner, match, cells, size, now) {
  go('ko', now); const lost = winner === 'you' ? 'rival' : 'play', won = winner === 'you' ? 'play' : 'rival', color = winner === 'you' ? YOU : match.rank.color;
  for (const id of ['count1', 'count2']) $(id).className = '';
  if (!calm.matches) {
    hidden = winner === 'you' ? 'bot' : 'you'; const top = Math.min(...cells.map((c) => c.y)), mid = cells.reduce((t, c) => t + c.x, 0) / (cells.length || 1);
    blocks = cells.map((c) => ({ ...c, size, at: now + 120 + (c.y - top) * 0.55 + Math.random() * 60, vx: (c.x - mid) * 1.7 + (Math.random() - 0.5) * 260, vy: -260 - Math.random() * 420, spin: (Math.random() - 0.5) * 11 }));
    move($(lost), [{ transform: 'none' }, { transform: 'translate(-7px, 3px)' }, { transform: 'translate(8px, -4px)' }, { transform: 'translate(-6px, -2px)' }, { transform: 'translate(4px, 2px)' }, { transform: 'none' }], { duration: 360 });
    move($(lost), [{ transform: 'none', opacity: 1 }, { transform: `translateY(70px) rotate(${winner === 'you' ? 5 : -5}deg)`, opacity: 0.22 }], { duration: 950, delay: 520, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)', fill: 'forwards' });
    move($(won), [{ transform: 'none', filter: 'brightness(1)' }, { transform: 'scale(1.025)', filter: 'brightness(1.35)' }, { transform: 'none', filter: 'brightness(1)' }], { duration: 620, delay: 380, easing: 'ease-out' });
    move($('flash'), [{ opacity: 0.75 }, { opacity: 0 }], { duration: 380, easing: 'ease-out' });
  }
  call('KO', `<i class="${winner === 'you' ? 'new' : ''}">${match.you}</i> - <i class="${winner === 'bot' ? 'new' : ''}">${match.bot}</i>`, color, 'ko');
}
export function draw(now) {
  if (!blocks.length && !shots.length) { if (draw.dirty) { fx.setTransform(1, 0, 0, 1, 0, 0); fx.clearRect(0, 0, $('fx').width, $('fx').height); draw.dirty = false; } return; }
  sizeFx(); fx.setTransform(dpr, 0, 0, dpr, 0, 0); fx.clearRect(0, 0, innerWidth, innerHeight); draw.dirty = true;
  shots = shots.filter((s) => now - s.at < 460);
  for (const s of shots) {
    const at = (t) => { const k = t * t * (3 - 2 * t); return [s.from[0] + (s.to[0] - s.from[0]) * k, s.from[1] + (s.to[1] - s.from[1]) * k - Math.sin(Math.PI * k) * 70]; }, t = (now - s.at) / 333, big = 3 + Math.min(12, s.lines) * 0.9;
    fx.globalCompositeOperation = 'lighter'; fx.fillStyle = s.color;
    if (t <= 1) for (let i = 0; i < 14; i++) { const [x, y] = at(Math.max(0, t - i * 0.022)); fx.globalAlpha = 0.6 * (1 - i / 14); fx.beginPath(); fx.arc(x, y, big * (1 - i / 18), 0, 7); fx.fill(); }
    else { const k = (now - s.at - 333) / 127; fx.globalAlpha = 0.8 * (1 - k); fx.strokeStyle = s.color; fx.lineWidth = 3; fx.beginPath(); fx.arc(s.to[0], s.to[1], big + k * 26, 0, 7); fx.stroke(); }
    fx.globalCompositeOperation = 'source-over';
  }
  blocks = blocks.filter((b) => now - b.at < 1500);
  for (const b of blocks) {
    const t = Math.max(0, now - b.at) / 1000, s = b.size; fx.save(); fx.globalAlpha = Math.max(0, Math.min(1, (1.5 - t) * 1.6));
    fx.translate(b.x + s / 2 + b.vx * t, b.y + s / 2 + b.vy * t + 1150 * t * t); fx.rotate(b.spin * t); drawBlock(fx, b.p, s, -s / 2, -s / 2); fx.restore();
  }
  fx.globalAlpha = 1;
}

// ---------- results ----------
const total = (log, who) => log.reduce((t, r) => { for (const k in r[who]) t[k] = (t[k] || 0) + r[who][k]; return t; }, {});
const numbers = (p, time) => ({ apm: apmScore(p.attack, time), pps: time ? p.pieces / time * 1000 : 0, vs: vsScore(p.attack, p.dug, time) });
// The whole set as one long round, so a short round doesn't count as much as a long one
export function setStats(log) { const time = log.reduce((t, r) => t + r.time, 0); return { time, you: numbers(total(log, 'you'), time), bot: numbers(total(log, 'bot'), time) }; }
const secs = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export function results(match, { next, again, key, picker }) {
  const won = match.winner === 'you', all = setStats(match.log), up = RANKS[RANKS.indexOf(match.rank) + 1], like = playedLike(all.you.vs), el = $('results');
  const bar = (name, k, d) => { const top = Math.max(all.you[k], all.bot[k]) || 1; return `<div class="stat"><b data-to="${all.you[k]}" data-d="${d}">0</b><span>${name}</span><b data-to="${all.bot[k]}" data-d="${d}">0</b><i class="l" style="--w:${all.you[k] / top}"></i><i class="r" style="--w:${all.bot[k] / top}"></i></div>`; };
  const rows = match.log.map((r, i) => { const y = numbers(r.you, r.time), b = numbers(r.bot, r.time); return `<tr class="${r.winner}"><td>${y.apm.toFixed(0)}</td><td>${y.pps.toFixed(2)}</td><td>${y.vs.toFixed(0)}</td><th>Round ${i + 1}<small>${secs(r.time)}</small></th><td>${b.apm.toFixed(0)}</td><td>${b.pps.toFixed(2)}</td><td>${b.vs.toFixed(0)}</td></tr>`; }).join('');
  el.style.setProperty('--rank', match.rank.color); el.style.setProperty('--like', like ? like.color : '#8c95ab'); el.className = won ? 'won' : 'lost';
  el.innerHTML = `<div class="card" role="dialog" aria-label="Match results"><h1>${won ? 'Victory' : 'Defeat'}</h1>
    <div class="final"><span>You</span><b>${match.you}</b><em>-</em><b>${match.bot}</b><span class="r">${match.rank.name} bot</span></div>
    <h2>Set average</h2>${bar('APM', 'apm', 1)}${bar('Pieces / sec', 'pps', 2)}${bar('VS', 'vs', 1)}
    <table><tr><td>APM</td><td>PPS</td><td>VS</td><th></th><td>APM</td><td>PPS</td><td>VS</td></tr>${rows}</table>
    <div class="like"><span>You played like</span><b>${like ? like.name : 'Under A'}</b></div>
    <div class="go"></div><div class="ranks"></div></div>`;
  const add = (text, main, run) => { const b = document.createElement('button'); b.textContent = text; if (main) b.className = 'main'; b.onclick = run; el.querySelector('.go').append(b); };
  if (won && up) { add(`Next: ${up.name} (${key})`, true, next); add('Play again', false, again); } else add(`${won ? 'Play again' : 'Rematch'} (${key})`, true, again);
  picker(el.querySelector('.ranks')); $('call').className = ''; el.hidden = false; play(won ? 'done' : 'over');
  const from = performance.now(), tick = () => {
    const k = calm.matches ? 1 : Math.min(1, Math.max(0, performance.now() - from - 350) / 800), e = 1 - (1 - k) ** 3;
    for (const b of el.querySelectorAll('[data-to]')) b.textContent = (b.dataset.to * e).toFixed(b.dataset.d); if (k < 1 && !el.hidden) requestAnimationFrame(tick);
  }; tick();
}
