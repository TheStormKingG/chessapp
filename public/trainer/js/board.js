// The board. Tap a piece then a square, or drag. Every square is a real button, so a keyboard works too.
import { Chess, NAME, side } from './rules.js';
const FILES = 'abcdefgh', SVG = 'http://www.w3.org/2000/svg';

export function pieceImg(p) {
  const i = document.createElement('img');
  i.src = `set/${p.color}${p.type}.svg`; i.alt = ''; i.draggable = false; i.className = 'pc';
  return i;
}
export function place(el, sq, flip) {
  const f = FILES.indexOf(sq[0]), r = 8 - +sq[1];
  el.style.left = (flip ? 7 - f : f) * 12.5 + '%'; el.style.top = (flip ? 7 - r : r) * 12.5 + '%';
}

export function miniBoard(fen, flip, last = []) {
  const b = document.createElement('span'); b.className = 'mini'; b.setAttribute('aria-hidden', 'true');
  for (const sq of last) { const m = document.createElement('i'); m.className = (FILES.indexOf(sq[0]) + +sq[1]) % 2 ? 'was dk' : 'was lt'; place(m, sq, flip); b.append(m); }
  for (const row of new Chess(fen).board()) for (const p of row) if (p) { const i = pieceImg(p); place(i, p.square, flip); b.append(i); }
  return b;
}

export class Board {
  constructor({ flip = false, onMove = () => {} }) {
    this.flip = flip; this.onMove = onMove; this.locked = true; this.sel = null; this.marks = {};
    this.el = document.createElement('div'); this.el.className = 'board'; this.el.setAttribute('role', 'group'); this.el.setAttribute('aria-label', 'Chess board');
    this.sq = {};
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const name = FILES[flip ? 7 - f : f] + (flip ? r + 1 : 8 - r);
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.sq = name; b.className = 'sq ' + ((r + f) % 2 ? 'dk' : 'lt'); place(b, name, flip);
      if (f === 0) b.append(tag('rk', name[1])); if (r === 7) b.append(tag('fl', name[0]));
      this.sq[name] = b; this.el.append(b);
    }
    this.layer = document.createElement('div'); this.layer.className = 'layer'; this.el.append(this.layer);
    this.air = document.createElementNS(SVG, 'svg'); this.air.setAttribute('class', 'air'); this.air.setAttribute('viewBox', '0 0 80 80'); this.air.setAttribute('aria-hidden', 'true'); this.el.append(this.air);
    this.el.addEventListener('pointerdown', e => this._down(e));
    this.el.addEventListener('click', e => { if (e.detail === 0) { const s = e.target.closest('.sq'); if (s) this._tap(s.dataset.sq); } });
    this.el.addEventListener('keydown', e => this._key(e));
  }
  set(fen, { move = null, last = null } = {}) {
    this.fen = fen; this.chess = new Chess(fen); this.sel = null; this.arrows();
    const hit = move && move.captured && this.at?.[move.to]; this.layer.textContent = ''; this.at = {};
    for (const row of this.chess.board()) for (const p of row) if (p) { const i = pieceImg(p); place(i, p.square, this.flip); this.at[p.square] = i; this.layer.append(i); }
    for (const [n, b] of Object.entries(this.sq)) { const p = this.chess.get(n); b.setAttribute('aria-label', p ? `${n}, ${side(p.color).toLowerCase()} ${NAME[p.type]}` : n); }
    this.last = move ? [move.from, move.to] : last ? [last.from, last.to] : [];
    this.paint();
    const i = move && this.at[move.to];
    if (i && i.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const d = (a, b) => (parseFloat(a) - parseFloat(b)) / 12.5 * 100 + '%';
      const g = document.createElement('i'); place(g, move.from, this.flip);
      i.animate([{ transform: `translate(${d(g.style.left, i.style.left)}, ${d(g.style.top, i.style.top)})` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.23, 1, .32, 1)' });
      if (hit && hit !== i) { this.layer.prepend(hit); hit.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease', fill: 'forwards' }).onfinish = () => hit.remove(); }
    }
  }
  // Arrows over the pieces: [from, to, 'good' or 'bad']. A knight's arrow turns the corner the way the knight goes.
  arrows(list = []) {
    this.air.replaceChildren(...list.map(([a, b, kind]) => {
      const at = q => { const f = FILES.indexOf(q[0]), r = +q[1] - 1; return [(this.flip ? 7 - f : f) * 10 + 5, (this.flip ? r : 7 - r) * 10 + 5]; };
      const [x, y] = at(a), [u, v] = at(b), dx = u - x, dy = v - y, hop = Math.abs(dx) !== Math.abs(dy) && dx && dy;
      const turn = hop && (Math.abs(dx) > Math.abs(dy) ? [u, y] : [x, v]), [sx, sy] = turn || [x, y], n = Math.hypot(u - sx, v - sy), cx = (u - sx) / n, cy = (v - sy) / n;
      const first = turn || [u, v], m = Math.hypot(first[0] - x, first[1] - y), ex = u - cx * 3.4, ey = v - cy * 3.4;
      const g = document.createElementNS(SVG, 'g'), l = document.createElementNS(SVG, 'path'), h = document.createElementNS(SVG, 'path');
      g.setAttribute('class', kind || 'bad');
      l.setAttribute('d', `M${x + (first[0] - x) / m * 3.2} ${y + (first[1] - y) / m * 3.2}${turn ? `L${turn[0]} ${turn[1]}` : ''}L${ex} ${ey}`); l.setAttribute('class', 'shaft'); l.setAttribute('pathLength', '1');
      h.setAttribute('d', `M${u - cx * .4} ${v - cy * .4}L${ex - cy * 2.1} ${ey + cx * 2.1}L${ex + cy * 2.1} ${ey - cx * 2.1}Z`); h.setAttribute('class', 'tip');
      g.append(l, h); return g;
    }));
  }
  mark(marks) { this.marks = marks || {}; this.paint(); }
  paint() {
    this.el.classList.toggle('live', !this.locked);      // a locked board lets the page scroll under a finger
    const to = this.sel ? this.chess.moves({ square: this.sel, verbose: true }) : [];
    for (const [n, b] of Object.entries(this.sq)) {
      const t = to.find(m => m.to === n);
      b.classList.toggle('last', this.last.includes(n)); b.classList.toggle('sel', this.sel === n);
      b.classList.toggle('go', !!t && !t.captured); b.classList.toggle('hit', !!t && !!t.captured);
      for (const k of ['hint', 'good', 'bad']) b.classList.toggle(k, (this.marks[k] || []).includes(n));
    }
  }
  _mine(n) { const p = this.chess.get(n); return p && p.color === this.chess.turn(); }
  _tap(n) {
    if (this.locked) return;
    if (this.sel && this.sel !== n && this._try(this.sel, n)) return;
    this.sel = this.sel === n ? null : this._mine(n) ? n : null; this.paint();
  }
  _try(from, to) {
    const m = this.chess.moves({ square: from, verbose: true }).filter(x => x.to === to);
    if (!m.length) return false;
    this.sel = null;
    if (m.length > 1) this._promo(m); else this.onMove(m[0]);
    this.paint(); return true;
  }
  _promo(ms) {
    this.locked = true;
    const box = document.createElement('div'); box.className = 'promo'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Choose the new piece');
    for (const k of ['q', 'r', 'b', 'n']) {
      const m = ms.find(x => x.promotion === k), b = document.createElement('button');
      b.type = 'button'; b.setAttribute('aria-label', NAME[k]); b.append(pieceImg({ color: m.color, type: k }));
      b.addEventListener('click', e => { e.stopPropagation(); box.remove(); this.locked = false; this.onMove(m); }); box.append(b);
    }
    box.addEventListener('pointerdown', e => e.stopPropagation());
    this.el.append(box); box.firstChild.focus();
  }
  _down(e) {
    const s = e.target.closest && e.target.closest('.sq'); if (!s || this.locked || e.button > 0) return;
    e.preventDefault(); s.focus({ preventScroll: true });
    const n = s.dataset.sq, p = this.at[n];
    if (!this._mine(n)) return this._tap(n);
    const was = this.sel === n; this.sel = n; this.paint();
    const box = this.el.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY; let drag = false;
    const move = ev => {
      if (!drag && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      drag = true; p.classList.add('drag');
      p.style.left = (ev.clientX - box.left) / box.width * 100 - 6.25 + '%'; p.style.top = (ev.clientY - box.top) / box.height * 100 - 6.25 + '%';
    };
    const stop = ev => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop);
      p.classList.remove('drag'); place(p, n, this.flip);
      if (!drag) { if (was) { this.sel = null; this.paint(); } return; }
      if (ev.type === 'pointercancel') return;
      const f = Math.floor((ev.clientX - box.left) / box.width * 8), r = Math.floor((ev.clientY - box.top) / box.height * 8);
      if (f < 0 || f > 7 || r < 0 || r > 7) return;
      const to = FILES[this.flip ? 7 - f : f] + (this.flip ? r + 1 : 8 - r);
      if (to !== n) this._try(n, to);
    };
    addEventListener('pointermove', move); addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
  }
  _key(e) {
    const s = e.target.closest('.sq'); if (!s) return;
    const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (e.key === 'Escape') { this.sel = null; this.paint(); return; }
    if (!d) return; e.preventDefault();
    const all = [...this.el.querySelectorAll('.sq')], i = all.indexOf(s), f = i % 8 + d[0], r = Math.floor(i / 8) + d[1];
    if (f >= 0 && f < 8 && r >= 0 && r < 8) all[r * 8 + f].focus();
  }
}
function tag(c, t) { const s = document.createElement('span'); s.className = c; s.textContent = t; s.setAttribute('aria-hidden', 'true'); return s; }
