import { H, spawn, cellsOf, fits, landing, rotate, shift, drop, lock, bagger } from './engine.js';
import { advance, boardFor, slim } from './mech.js';
import { MODES, STARTS } from './lessons.js';

export const NEXT = 5;
const starts = new Map();

// Rules of one game. Knows nothing about the screen or the keyboard.
export class Game {
  constructor(modeId, start, opts, ask, epoch = 0) {
    Object.assign(this, { lesson: MODES.find((l) => l.id === modeId), start, opts, send: ask });
    this.coached = this.lesson.id === 'mech'; this.epoch = epoch; this.reset();
  }
  reset() {
    this.epoch++; this.deal = this.epoch;
    if (this.coached) {
      const id = this.start + this.opts.opener;
      if (!starts.has(id)) starts.set(id, boardFor((STARTS.find((x) => x.id === this.start) || STARTS[0]).at, this.opts.opener));
      const b = starts.get(id); this.run = b.run; this.rows = b.run.rows; this.owner = b.owner;
    } else { this.run = null; this.rows = Array(H).fill(0); this.owner = this.rows.map(() => Array(10).fill('')); }
    Object.assign(this, { q: [], hold: '', canHold: true, undoStack: [], hint: null, stuck: false, off: false, over: false, done: false, asked: false,
      pieces: 0, lines: 0, keys: 0, mistakes: 0, bags: 0, b2b: 0, label: '', time: 0, started: false });
    this.draw = bagger(Math.floor(Math.random() * 2147483000) + 1);
    if (this.friendly) this.ask('bag'); else { this.fill(); this.next(); this.ask('hint'); }
  }
  get friendly() { return this.coached && this.opts.friendly; }
  fill() { while (this.q.length < NEXT + 1) this.q.push(this.draw()); }
  ask(type) {
    if (!this.coached || this.off || !this.run) return;
    if (type === 'bag') { if (this.asked) return; this.asked = true; }
    this.send({ type, epoch: type === 'bag' ? this.deal : this.epoch, run: slim(this.run), hold: this.hold, queue: this.friendly ? (type === 'bag' ? this.q : this.q.slice(0, 13)) : this.q.slice(0, NEXT + 1), canHold: this.canHold });
  }
  receive(d) {
    if (d.type === 'bag') {
      if (d.epoch !== this.deal) return;
      this.asked = false; this.q.push(...d.bag); if (!this.cur) this.next();
      this.epoch++; this.ask('hint'); return; // the old hint stays up until the better one arrives
    }
    if (d.epoch !== this.epoch) return;
    // a dead end only counts once the next bag is in
    if (!d.hint && this.asked) return;
    this.hint = d.hint; this.stuck = !d.hint;
  }
  // Ask for whatever the current position needs
  sync() {
    this.epoch++; this.hint = null; this.stuck = false;
    if (this.friendly && !this.off && this.q.length <= NEXT + 4) this.ask('bag'); else if (!this.friendly || this.off) this.fill();
    if (this.q.length) this.ask('hint');
  }
  next() {
    if (!this.q.length) { this.cur = null; return; }
    this.cur = spawn(this.q[0]); this.lowest = this.cur.y;
    if (!fits(this.rows, this.cur.p, this.cur.x, this.cur.y, 0)) this.over = true;
  }
  get live() { return this.cur && !this.over && !this.done; }
  move(dx) { const n = this.live && shift(this.rows, this.cur, dx); if (n) this.cur = n; return !!n; }
  rotate(d) { const n = this.live && rotate(this.rows, this.cur, d); if (n) this.cur = n; return !!n; }
  soft() { if (this.live) this.cur = drop(this.rows, this.cur); }
  fall() { if (this.live && fits(this.rows, this.cur.p, this.cur.x, this.cur.y - 1, this.cur.r)) { this.cur = { ...this.cur, y: this.cur.y - 1, spin: '' }; return true; } return false; }
  get ghostY() { return landing(this.rows, this.cur); }
  save() {
    const { rows, owner, q, hold, canHold, run, pieces, lines, bags, b2b, off } = this;
    this.undoStack.push({ rows, owner, q: q.slice(), hold, canHold, run, pieces, lines, bags, b2b, off }); if (this.undoStack.length > 200) this.undoStack.shift();
  }
  undo() {
    const u = this.lesson.id !== 'sprint' && this.undoStack.pop(); if (!u) return false;
    Object.assign(this, u, { over: false, label: '' }); this.deal = this.epoch + 1; this.asked = false; this.next(); this.sync(); return true;
  }
  swap() {
    if (!this.live || !this.canHold || (!this.hold && this.q.length < 2)) return false;
    const c = this.q.shift(); if (this.hold) this.q.unshift(this.hold);
    this.hold = c; this.canHold = false; this.next(); this.sync(); return true;
  }
  // Returns 'ok', 'wrong' (put back on top) or null
  hard() {
    if (!this.live) return null;
    const a = drop(this.rows, this.cur), cells = cellsOf(a), p = a.p, res = lock(this.rows, cells);
    let run = this.run;
    if (this.coached && !this.off) {
      run = advance(this.run, p, cells, a.spin);
      if (!run) {
        this.mistakes++;
        if (this.opts.retry) { this.wrong = cells; this.next(); return 'wrong'; }
      }
    }
    this.save();
    if (this.coached && !this.off && !run) this.off = true;
    if (run && run.finished) this.bags++;
    this.run = run;
    this.owner = this.owner.map((r) => r.slice()); for (const [x, y] of cells) this.owner[y][x] = p + '#' + this.pieces;
    this.owner = this.owner.filter((_, y) => !res.cleared.includes(y)); while (this.owner.length < H) this.owner.push(Array(10).fill(''));
    this.rows = res.rows; this.pieces++; const n = res.cleared.length; this.lines += n;
    if (n) {
      const big = a.spin || n === 4; this.b2b = big ? this.b2b + 1 : 0;
      this.label = (a.spin ? (a.spin === 'mini' && p === 'T' ? 'Mini ' : '') + p + '-spin ' : '') + ['', 'single', 'double', 'triple', 'quad'][n];
    }
    this.q.shift(); this.canHold = true;
    if (this.lesson.id === 'sprint' && this.lines >= 40) this.done = true;
    this.next(); this.sync(); return 'ok';
  }
}
