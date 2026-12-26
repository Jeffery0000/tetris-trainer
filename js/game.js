import { H, cellKey, spawn, cellsOf, fits, landing, rotate, shift, drop, lock, bagger } from './engine.js';
import { advance, boardFor, slim, newRun, opening } from './mech.js';
import { ART } from './openers.js';
import { garbage, wall, grade } from './coach.js';
import { MODES, STARTS, SIDES, FINDS } from './lessons.js';
import { Bot } from './bot.js';
import { rankOf } from './ranks.js';
import { BLITZ_MS, GARBAGE_MS, attackFor, blitzLevel, blitzScore, isFinesseFault, cancelGarbage, popReadyGarbage, pushGarbage } from './tetrio.js';

export const NEXT = 5, WINS = 3; // rounds needed to win a Versus match
const starts = new Map(), POINTS = { Best: 100, Good: 80, OK: 50, Mistake: 0 };

const finished = (run) => !!run.s.end || !run.s.op;

// Rules of one game. Knows nothing about the screen or the keyboard.
export class Game {
  constructor(modeId, start, opts, ask, epoch = 0) {
    Object.assign(this, { lesson: MODES.find((l) => l.id === modeId), start, opts, send: ask });
    this.coached = this.lesson.kind === 'pattern'; this.stack = this.lesson.kind === 'stack'; this.op = this.lesson.id === 'mech' ? opts.opener : this.lesson.id; this.finder = this.lesson.kind === 'find'; this.epoch = epoch; this.reset();
  }
  // 'normal', 'mirror', 'center' or '' for either
  get side() {
    const list = SIDES[this.lesson.id];
    if (!list) return '';
    const v = (this.opts.sides || {})[this.lesson.id];
    return list.some(([k]) => k === v) ? v : list[0][0];
  }
  reset() {
    this.epoch++; this.deal = this.epoch;
    if (this.coached) {
      const id = this.start + this.op + this.side;
      if (!starts.has(id)) starts.set(id, boardFor((STARTS.find((x) => x.id === this.start) || STARTS[0]).at, this.op, this.side));
      const b = starts.get(id); this.run = b.run; this.rows = b.run.rows; this.owner = b.owner; this.startHold = b.hold || '';
    } else {
      const id = this.lesson.id; this.startHold = '';
      this.run = null; this.rows = id === 'dig' ? garbage(+this.start || 10, Math.random) : id === 'four' && this.start === 'combo' ? wall(16, Math.random, this.side === 'center') : Array(H).fill(0);
      this.runs = this.finder ? Object.fromEntries(FINDS.map((id) => { const [op, m] = id.split(':'); return [id, newRun(opening(op, m ? 'mirror' : 'normal', true), this.rows)]; })) : null; this.found = {}; this.pick = '';
      this.owner = this.rows.map((r) => Array.from({ length: 10 }, (_, x) => ((r >> x) & 1 ? 'G' : '')));
    }
    Object.assign(this, { q: [], all: [], hold: this.startHold, canHold: true, undoStack: [], hint: null, stuck: false, off: false, rerolls: 0, over: false, done: false, asked: false,
      pieces: 0, lines: 0, keys: 0, mistakes: 0, bags: 0, garbage: this.lesson.id === 'dig' ? +this.start || 10 : 0, combo: 0, bestCombo: 0, tspins: 0, grades: [], last: '', turn: { epoch: this.epoch, values: null }, waiting: new Map(), reveal: false, b2b: 0, label: '', time: 0, started: false,
      attack: 0, sent: 0, cancelled: 0, garbageCleared: 0, scoreVal: 0, level: 1, incoming: [], ended: '', endedAt: 0, faults: 0, pieceMoves: 0, softDist: 0, danger: false });
    if (this.lesson.id === 'versus') {
      const rank = rankOf(this.opts.league); if (!this.match || this.match.winner || this.match.rank !== rank) this.match = { rank, you: 0, bot: 0, winner: '', log: [] };
      this.bot = new Bot(rank); this.askBot();
    }
    this.draw = bagger(Math.floor(Math.random() * 2147483000) + 1);
    if (this.friendly) this.ask('bag'); else { this.fill(); this.next(); this.ask('hint'); }
  }
  get friendly() { return this.coached && this.opts.friendly; }
  fill(n = NEXT + 1) { while (this.q.length < n) { const p = this.draw(); this.q.push(p); this.all.push(p); } }
  // What a player can know: the pieces on screen, plus the last piece of a set once the other 6 are showing
  seen() { this.fill(); const known = (this.all.length - this.q.length + NEXT + 1) % 7 === 6 ? NEXT + 2 : NEXT + 1; this.fill(known); return this.q.slice(0, known); }
  // Pieces of the current set that are still hidden
  hidden(seen) { const n = this.all.length - this.q.length + seen; return n % 7 ? [...'IJLOSTZ'].filter((p) => !this.all.slice(n - (n % 7), n).includes(p)) : []; }
  ask(type) {
    if (this.finder) {
      if (this.over) return; const queue = this.seen(), rest = this.hidden(queue.length);
      for (const [op, run] of Object.entries(this.runs)) if (run && !finished(run)) this.send({ type: 'find', epoch: this.epoch, op, run: slim(run), hold: this.hold, queue, canHold: this.canHold, rest });
      return;
    }
    if (this.stack) { if (!this.over && !this.done) this.send({ type: 'stack', epoch: this.epoch, mode: this.lesson.id, mirror: this.side === 'mirror', center: this.side === 'center', rows: this.rows, hold: this.hold, queue: this.seen(), canHold: this.canHold, b2b: this.b2b, garbage: this.garbage, combo: this.lesson.id === 'four' && this.start === 'combo' ? this.combo + 1 : this.combo }); return; }
    if (!this.coached || this.off || !this.run) return;
    if (type === 'bag') { if (this.asked) return; this.asked = true; }
    this.send({ type, epoch: type === 'bag' ? this.deal : this.epoch, run: slim(this.run), hold: this.hold, queue: this.friendly ? (type === 'bag' || ART[this.op] ? this.q : this.q.slice(0, 13))  : this.seen(), canHold: this.canHold });
  }
  askBot() { this.send({ type: 'bot', epoch: this.deal, turn: this.bot.turn, pos: this.bot.pos, skill: this.bot.skill }); }
  endRound(winner, now) {
    if (this.ended) return; this.ended = winner; this.endedAt = now; this.match[winner]++;
    if (winner === 'you') this.done = true;
    const of = (p) => ({ attack: p.attack, dug: p.garbageCleared, pieces: p.pieces }); this.match.log.push({ winner, time: this.time, you: of(this), bot: of(this.bot) });
    if (this.match[winner] >= WINS) this.match.winner = winner;
  }
  // What the finder says about one opener: 'done', 'no', or a chance from 0 to 1 (null while it is still counting)
  status(op) { const r = this.runs[op], f = this.found[op]; return r && finished(r) ? 'done' : !r || (f && !f.hint) ? 'no' : f ? f.chance : null; }
  choose(op) { this.pick = this.pick === op ? '' : op; const f = this.pick && this.found[op]; this.hint = (f && f.epoch === this.epoch && f.hint) || null; }
  receive(d) {
    if (d.type === 'bot') { if (this.bot && d.epoch === this.deal && d.turn === this.bot.turn) { this.bot.move = d.move; this.bot.ready = true; } return; }
    if (d.type === 'find') {
      if (d.epoch !== this.epoch) return;
      this.found[d.op] = { epoch: d.epoch, hint: d.hint, chance: d.chance ?? (d.hint && this.found[d.op] ? this.found[d.op].chance : null) }; if (d.op === this.pick) this.hint = d.hint; return;
    }
    if (d.type === 'stack') {
      const v = d.hint && new Map(d.hint.values), w = this.waiting.get(d.epoch);
      if (w) { this.waiting.delete(d.epoch); this.score(v, w.key, w.n); }
      if (this.turn && this.turn.epoch === d.epoch) this.turn.values = v;
      if (d.epoch === this.epoch) this.hint = d.hint; return;
    }
    if (d.type === 'bag') {
      if (d.epoch !== this.deal) return;
      this.asked = false; this.q.push(...d.bag); this.all.push(...d.bag); if (!this.cur) this.next();
      this.epoch++; this.ask('hint'); return; // the old hint stays up until the better one arrives
    }
    if (d.epoch !== this.epoch) return;
    // a dead end only counts once the next bag is in
    if (!d.hint && this.asked) return;
    // a legal but different move can spoil the pieces picked ahead: change the ones nobody has seen yet
    if (this.friendly && ART[this.op] && !(d.hint && d.hint.ends) && !this.rerolls) {
      const used = this.all.length - this.q.length, cut = Math.ceil((used + NEXT + 1) / 7) * 7 - used;
      if (cut < this.q.length) { this.rerolls++; this.hint = d.hint; this.q.length = cut; this.all.length = used + cut; this.asked = false; this.ask('bag'); return; }
    }
    this.hint = d.hint; this.stuck = !d.hint;
  }
  // Compare a move with the best one the coach found
  score(values, key, n) {
    if (!values || !values.has(key)) return;
    const g = grade(Math.max(...values.values()) - values.get(key)); this.grades[n] = POINTS[g]; if (n === this.pieces - 1) this.last = g;
  }
  get accuracy() { const g = this.grades.filter((x) => x !== undefined); return g.length ? Math.round(g.reduce((a, b) => a + b, 0) / g.length) + '%' : '-'; }
  // Ask for whatever the current position needs
  sync() {
    this.epoch++; this.hint = null; this.stuck = false; this.rerolls = 0; if (this.canHold || !this.turn) this.turn = { epoch: this.epoch, values: null };
    if (this.friendly && !this.off && this.q.length <= NEXT + 4) this.ask('bag'); else if (!this.friendly || this.off) this.fill();
    if (this.q.length) this.ask('hint');
  }
  next() {
    if (!this.q.length) { this.cur = null; return; }
    this.cur = spawn(this.q[0]); this.lowest = this.cur.y; this.pieceMoves = 0; this.softDist = 0;
    if (!fits(this.rows, this.cur.p, this.cur.x, this.cur.y, 0)) this.over = true;
  }
  get live() { return this.cur && !this.over && !this.done; }
  move(dx) { const n = this.live && shift(this.rows, this.cur, dx); if (n) this.cur = n; return !!n; }
  rotate(d) { const n = this.live && rotate(this.rows, this.cur, d); if (n) this.cur = n; return !!n; }
  soft() { if (!this.live) return; const y = this.cur.y; this.cur = drop(this.rows, this.cur); this.softDist += y - this.cur.y; }
  softStep() { if (this.fall()) { this.softDist++; return true; } return false; }
  fall() { if (this.live && fits(this.rows, this.cur.p, this.cur.x, this.cur.y - 1, this.cur.r)) { this.cur = { ...this.cur, y: this.cur.y - 1, spin: '' }; return true; } return false; }
  get ghostY() { return landing(this.rows, this.cur); }
  // Advance timed modes (Blitz clock and the Versus opponent)
  tick(now, random = Math.random) {
    if (!this.live || !this.started) return null;
    if (this.lesson.id === 'blitz' && this.time >= BLITZ_MS) { this.time = BLITZ_MS; this.done = true; return { blitzDone: true }; }
    if (this.lesson.id === 'versus') {
      const bot = this.bot; if (!bot.nextAt) { bot.nextAt = now + bot.wait(); return null; }
      if (now < bot.nextAt || !bot.ready) return null;
      const sent = bot.place(now);
      if (sent) this.incoming.push({ lines: sent, at: now + GARBAGE_MS, col: Math.floor(random() * 10) });
      if (bot.over) { this.endRound('you', now); return { won: true, sent }; }
      this.askBot(); return { warned: sent >= 4 ? sent : 0, sent };
    }
    return null;
  }
  save() {
    const { rows, owner, runs, q, hold, canHold, run, pieces, lines, bags, b2b, off, garbage, combo, bestCombo, tspins, last, attack, sent, cancelled, garbageCleared, scoreVal, level, faults, danger } = this;
    this.undoStack.push({ rows, owner, runs, q: q.slice(), hold, canHold, run, pieces, lines, bags, b2b, off, garbage, combo, bestCombo, tspins, last, attack, sent, cancelled, garbageCleared, scoreVal, level, faults, danger, grades: this.grades.slice(), all: this.friendly ? this.all.slice() : this.all, count: this.all.length }); if (this.undoStack.length > 200) this.undoStack.shift();
  }
  undo() {
    const u = !['sprint', 'blitz', 'versus'].includes(this.lesson.id) && this.undoStack.pop(); if (!u) return false;
    const later = this.friendly ? [] : this.all.slice(u.count);
    Object.assign(this, u, { over: false, done: false, label: '', reveal: true, turn: null }); this.q = [...u.q, ...later]; this.waiting.clear(); this.deal = this.epoch + 1; this.asked = false; this.next(); this.sync(); return true;
  }
  swap() {
    if (!this.live || !this.canHold || (!this.hold && this.q.length < 2)) return false;
    const c = this.q.shift(); if (this.hold) this.q.unshift(this.hold);
    this.hold = c; this.canHold = false; this.next(); this.sync(); return true;
  }
  // Returns 'ok', 'wrong' (put back on top) or null
  hard(now = 0, random = Math.random) {
    if (!this.live) return null;
    const hardDist = this.cur.y - this.ghostY;
    const a = drop(this.rows, this.cur), cells = cellsOf(a), p = a.p, res = lock(this.rows, cells);
    let run = this.run;
    if (this.coached && !this.off) {
      run = advance(this.run, p, cells, a.spin);
      if (!run) {
        this.mistakes++;
        if (this.opts.retry && !(this.run.s.end)) { this.wrong = cells; this.next(); return 'wrong'; }
      }
    }
    this.save(); this.reveal = false;
    if (this.pieceMoves > 0 && isFinesseFault(this.rows, p, cells, this.pieceMoves)) this.faults++;
    if (this.stack && this.turn) { const key = p + cellKey(cells); this.last = ''; if (!this.turn.values) this.waiting.set(this.turn.epoch, { key, n: this.pieces }); }
    const values = this.turn && this.turn.values; this.turn = null;
    if (this.coached && !this.off && !run) this.off = true;
    if (run && run.finished) this.bags++;
    this.run = run;
    if (this.finder) { this.runs = Object.fromEntries(Object.entries(this.runs).map(([op, r]) => [op, r && !finished(r) ? advance(r, p, cells, a.spin) : r])); }
    const gCleared = res.cleared.filter((y) => this.owner[y].includes('G')).length;
    this.owner = this.owner.map((r) => r.slice()); for (const [x, y] of cells) this.owner[y][x] = p + '#' + this.pieces;
    this.owner = this.owner.filter((_, y) => !res.cleared.includes(y)); while (this.owner.length < H) this.owner.push(Array(10).fill(''));
    const n = res.cleared.length, empty = n > 0 && res.rows.every((r) => !r);
    const prevB2b = this.b2b, prevCombo = this.combo;
    const atk = attackFor({ lines: n, spin: a.spin, b2b: prevB2b, combo: prevCombo, empty });
    this.rows = res.rows; this.pieces++; this.lines += n;
    this.garbage -= res.cleared.filter((y) => y < this.garbage).length; this.garbageCleared += gCleared;
    this.combo = n ? this.combo + 1 : 0; this.bestCombo = Math.max(this.bestCombo, this.combo);
    if (this.stack && values) this.score(values, p + cellKey(cells), this.pieces - 1);
    if (n) {
      if (p === 'T' && a.spin === 'full') this.tspins++;
      this.b2b = atk.b2b;
      this.label = (a.spin ? (a.spin === 'mini' ? 'Mini ' : '') + p + '-spin ' : '') + ['', 'single', 'double', 'triple', 'quad'][n];
    }
    this.scoreVal += blitzScore({ lines: n, spin: a.spin, b2b: prevB2b, combo: prevCombo, empty, level: this.level, hardDist, softDist: this.softDist });
    const prevLevel = this.level;
    if (this.lesson.id === 'blitz') this.level = blitzLevel(this.lines);
    const leveledUp = this.level > prevLevel;
    let cancelled = 0, sent = atk.attack, rose = 0;
    if (this.lesson.id === 'versus') {
      if (atk.attack > 0) {
        const c = cancelGarbage(this.incoming, atk.attack);
        cancelled = c.cancelled; sent = c.sent; this.cancelled += cancelled;
        if (sent) this.bot.hit(sent, now);
      } else if (n === 0) {
        const masks = popReadyGarbage(this.incoming, now, random, 0);
        if (masks.length) {
          const pushed = pushGarbage(this.rows, this.owner, masks);
          this.rows = pushed.rows; this.owner = pushed.owner; rose = masks.length;
          if (pushed.topped) this.over = true;
        }
      }
    }
    this.attack += atk.attack; this.sent += sent;
    this.danger = this.rows.slice(16).some((r) => r !== 0);
    this.fx = { cells, cleared: res.cleared, spin: a.spin, p, empty, attack: atk.attack, sent, cancelled, surge: atk.surge, broke: atk.broke, surged: atk.surged, chain: atk.chain, rose, leveledUp };
    this.q.shift(); this.canHold = true;
    const id = this.lesson.id;
    if ((id === 'sprint' && this.lines >= 40) || (id === 'dig' && !this.garbage) || (id === 'four' && !n && (this.start === 'combo' || this.undoStack[this.undoStack.length - 1].combo)) || (this.run && this.run.s.end)) this.done = true;
    this.next(); if (this.over && this.match) this.endRound('bot', now);
    this.sync(); return 'ok';
  }
}
