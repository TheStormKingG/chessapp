// The board. Tap a piece then a square, or drag. Every square is a real button, so a keyboard works too.
import { Chess, NAME, side } from './rules.js';
const FILES = 'abcdefgh', SVG = 'http://www.w3.org/2000/svg', GLIDE = 'cubic-bezier(.22, .7, .2, 1)';
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function pieceImg(p) {
  const i = document.createElement('img');
  i.src = `pieces/${p.color}${p.type}.svg`; i.alt = ''; i.draggable = false; i.className = 'pc';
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
    this._arrange(move);
    for (const [n, b] of Object.entries(this.sq)) { const p = this.chess.get(n); b.setAttribute('aria-label', p ? `${n}, ${side(p.color).toLowerCase()} ${NAME[p.type]}` : n); }
    this.last = move ? [move.from, move.to] : last ? [last.from, last.to] : [];
    this.paint();
  }
  // Every piece glides from where it was: forward, back, or over to another line. One that is already in place stays still.
  _arrange(move) {
    const old = this.at || {}, now = {}, need = [], glide = [];
    this.at = now;
    for (const row of this.chess.board()) for (const p of row) if (p) { const k = p.color + p.type, i = old[p.square]; if (i?.dataset.p === k) { now[p.square] = i; delete old[p.square]; if (i.classList.contains('drag')) glide.push([i, p.square]); } else need.push([p, k]); }
    const spare = Object.keys(old), fresh = !spare.length && !Object.keys(now).length, away = (a, b) => Math.abs(a.charCodeAt(0) - b.charCodeAt(0)) + Math.abs(a[1] - b[1]);
    // The piece that made the move goes first, so of two knights the right one travels.
    need.sort((a, b) => (b[0].square === move?.to) - (a[0].square === move?.to));
    const taken = new Set(), come = [];
    for (const [p, k] of need) {
      const to = p.square, own = move && to === move.to && old[move.from] && !taken.has(move.from) ? move.from : null;
      const from = own || spare.filter(q => !taken.has(q) && old[q].dataset.p === k).sort((a, b) => away(a, to) - away(b, to))[0];
      let i = from && old[from];
      if (i) { taken.add(from); if (i.dataset.p !== k) { i.dataset.p = k; i.src = pieceImg(p).src; } glide.push([i, to]); }
      else { i = pieceImg(p); i.dataset.p = k; place(i, to, this.flip); this.layer.append(i); if (!fresh) come.push(i); }
      now[to] = i;
    }
    const time = Math.max(0, ...glide.map(([i, to]) => this._glide(i, to)));
    for (const q of spare) if (!taken.has(q)) {                        // taken: it goes as the other piece lands on it
      const i = old[q]; if (!i.animate || still() || !time) { i.remove(); continue; }
      this.layer.prepend(i); i.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, delay: time * .45, easing: 'ease', fill: 'both' }).onfinish = () => i.remove();
    }
    if (time && !still()) for (const i of come) i.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 180, delay: time * .3, easing: 'ease', fill: 'backwards' });
  }
  // From wherever it is on the screen now, a finger included, to its square. Further takes a little longer.
  _glide(i, sq) {
    const a = i.getBoundingClientRect(); i.getAnimations?.().forEach(x => x.cancel()); i.classList.remove('drag'); place(i, sq, this.flip);
    const b = i.getBoundingClientRect(); if (!i.animate || still() || !a.width || !b.width) return 0;
    const x = a.left + a.width / 2 - b.left - b.width / 2, y = a.top + a.height / 2 - b.top - b.height / 2, far = Math.hypot(x, y) / b.width; if (far < .02 && Math.abs(a.width - b.width) < 1) return 0;
    const duration = Math.min(330, 150 + far * 34); i.style.zIndex = 2;
    i.animate([{ transform: `translate(${x}px, ${y}px) scale(${a.width / b.width})` }, { transform: 'none' }], { duration, easing: GLIDE }).onfinish = () => { i.style.zIndex = ''; };
    return duration;
  }
  // Arrows over the pieces: [from, to, 'good' or 'bad'].
  arrows(list = []) {
    // Once drawn, an arrow no longer depends on its movement: an iPhone can skip the last step of it and leave the arrow unseen.
    clearTimeout(this.drawn); this.air.classList.remove('still'); if (list.length) this.drawn = setTimeout(() => this.air.classList.add('still'), 450);
    this.air.replaceChildren(...list.map(([a, b, kind]) => {
      const at = q => { const f = FILES.indexOf(q[0]), r = +q[1] - 1; return [(this.flip ? 7 - f : f) * 10 + 5, (this.flip ? r : 7 - r) * 10 + 5]; };
      const [x, y] = at(a), [u, v] = at(b), n = Math.hypot(u - x, v - y), cx = (u - x) / n, cy = (v - y) / n;
      // It stops short of a piece, so the piece stays clear.
      const start = n < 11 ? 3 : 3.8, end = this.at?.[b] ? 3.6 : 1.6, hx = u - cx * end, hy = v - cy * end, ex = hx - cx * 2.7, ey = hy - cy * 2.7;
      const g = document.createElementNS(SVG, 'g'), l = document.createElementNS(SVG, 'path'), h = document.createElementNS(SVG, 'path');
      g.setAttribute('class', kind || 'bad');
      l.setAttribute('d', `M${x + cx * start} ${y + cy * start}L${ex + cx * .3} ${ey + cy * .3}`); l.setAttribute('class', 'shaft'); l.setAttribute('pathLength', '1');
      h.setAttribute('d', `M${hx} ${hy}L${ex - cy * 1.75} ${ey + cx * 1.75}L${ex + cy * 1.75} ${ey - cx * 1.75}Z`); h.setAttribute('class', 'tip');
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
      // A legal move carries on from the finger. Anything else glides home.
      const home = () => { if (p.classList.contains('drag')) this._glide(p, n); };
      if (!drag) { if (was) { this.sel = null; this.paint(); } return; }
      if (ev.type === 'pointercancel') return home();
      const f = Math.floor((ev.clientX - box.left) / box.width * 8), r = Math.floor((ev.clientY - box.top) / box.height * 8);
      if (f < 0 || f > 7 || r < 0 || r > 7) return home();
      const to = FILES[this.flip ? 7 - f : f] + (this.flip ? r + 1 : 8 - r);
      if (to !== n) this._try(n, to); home();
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
