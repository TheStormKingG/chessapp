// The four short drills: squares, written moves, positions to remember and opening lines. Rules live in practice.js, notation.js, recall.js and openings.js.
import { Board, miniBoard, pieceImg } from './board.js';
import { Chess, NAME, side, tryPlay } from './rules.js';
import { CLEAN, HELPED, SHOWN } from './store.js';
import { Squares, emptyBoard } from './squares.js';
import { SKILLS, DAILY, STEPS, skillRow, todaysShare, itemState, dueItems, weakSquares, moveStep, memorySize } from './practice.js';
import { STEP, findMove, bankMove, parts, judgeMove } from './notation.js';
import { findRecall, bankRecall, recallAt, groups, slipped, compareBoards, worthSeeing } from './recall.js';
import { OPENINGS, LINES } from './openings.js';
import { whyBad } from './facts.js';

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, SETTLE = 650;
const NAMES = { square: 'Squares', move: 'Written moves', memory: 'Positions', opening: 'Openings' };
const WHAT = { square: 'Find e4 on a board with no letters, or name the square that lights up.', move: 'Read a move like Nxe5 and play it. Then see a move and write it down.', memory: 'Look at a position from one of your own games, then build it again from memory.', opening: 'Play the first moves of your own openings, and know the reason for each one.' };
const pairs = sans => sans.map((s, i) => (i % 2 ? s : `${i / 2 + 1}. ${s}`)).join(' ');
const shuffle = l => l.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

export class Skills {
  // h, btn and icon draw; root is where; store keeps results; games() brings his finished games; bank() is the free positions; shut goes back to the app.
  constructor(o) {
    Object.assign(this, o); this.list = null; this.book = null; this.token = 0;
    this.squares = new Squares({ h: o.h, btn: o.btn, icon: o.icon, root: o.root, copied: o.copied, page: o.page, ended: o.ended, shut: () => this.leave(), weak: () => weakSquares(this.rows), finished: (c, r, ms) => this.roundOver(c, r, ms) });
  }
  get rows() { return this.store.d.skills; }
  draw(...kids) { this.token++; this.root.replaceChildren(...kids); scrollTo(0, 0); }
  leave() { this.token++; this.shut(); }
  // His games and the engine's notes on the openings, fetched once. Without a connection the drills use what is already here.
  async ready() {
    const [g, b] = await Promise.all([this.list?.length ? this.list : Promise.resolve(this.games()).catch(() => []), this.book || fetch('book-1.json').then(r => (r.ok ? r.json() : null)).catch(() => null)]);
    this.list = g || []; this.book = b; return this.list;
  }
  pool() { const l = this.list || []; return l.length > 4 ? l : null; }

  // ---------- on the Drills page and on Today ----------
  marks() { const { h } = this, s = todaysShare(this.rows), n = SKILLS.filter(k => s[k].done).length; return h('p.marks', { role: 'img', 'aria-label': `${n} of 4 short drills done today` }, SKILLS.map(k => h('i' + (s[k].done ? '.yes' : '')))); }
  next() { const s = todaysShare(this.rows); return SKILLS.find(k => !s[k].done) || null; }
  picture(k) {
    const { h } = this, was = (f, r) => { const i = h('i.' + ((f + r) % 2 ? 'was lt' : 'was dk')); i.style.left = f * 12.5 + '%'; i.style.top = (8 - r) * 12.5 + '%'; return i; };
    if (k === 'square') return h('span.mini', { 'aria-hidden': 'true' }, was(4, 4));
    if (k === 'move') return miniBoard('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 2 2', false, ['g1', 'f3']);
    if (k === 'memory') return miniBoard('6k1/5ppp/8/3n4/8/2B5/5PPP/6K1 w - - 0 1', false);
    return miniBoard(OPENINGS[0].fen, false);
  }
  status(k) {
    const s = todaysShare(this.rows)[k]; if (s.done) return ['ok', 'Done today'];
    if (k === 'memory' || k === 'opening') { const n = dueItems(this.rows, k).length; if (n) return ['new', `${n} back today`]; }
    const left = s.need - s.n, w = { square: 'square', move: 'move', memory: 'position', opening: 'line' }[k]; return ['', s.n ? `${plural(left, w)} to go today` : `${plural(left, w)} a day`];
  }
  section() {
    const { h, btn } = this, on = this.next(), some = SKILLS.some(k => todaysShare(this.rows)[k].n);
    return h('section.four', {}, h('h2', {}, 'Four short drills'), h('p', {}, 'About 10 minutes a day for all four. Do your losses and the drills above first, because they win you more games.'), this.marks(),
      h('ul.list', {}, SKILLS.map(k => { const [c, t] = this.status(k); return h('li', {}, h('button.row', { type: 'button', onclick: () => this.open(k) }, this.picture(k), h('span.txt', {}, h('b', {}, NAMES[k]), h('span', {}, WHAT[k]), h('span.tag' + (c ? '.' + c : ''), {}, t)))); })),
      h('div.btns', {}, btn(on ? (some ? `Go on: ${NAMES[on].toLowerCase()}` : 'Start the four drills') : 'All four are done today', () => this.start(on || 'square'), 'second', on ? {} : { disabled: true })));
  }
  card() { const { h, btn } = this, on = this.next(), s = todaysShare(this.rows), n = SKILLS.filter(k => s[k].done).length; return h('section.dcard', {}, h('h2', {}, 'Four short drills'), this.marks(), h('p', {}, on ? `${n ? `${plural(4 - n, 'drill')} to go: ` : 'About 10 minutes: '}${SKILLS.filter(k => !s[k].done).map(k => NAMES[k].toLowerCase()).join(', ')}.` : 'All four are done today.'), on && btn(n ? 'Go on' : 'Start', () => this.start(on), 'second')); }

  open(k) { this.begin?.(); this.flow = false; ({ square: () => this.squares.home(), move: () => this.moveHome(), memory: () => this.memoryHome(), opening: () => this.openingHome() })[k](); }
  // Straight into the first exercise, and from one drill to the next.
  start(k) { this.begin?.(); this.flow = true; ({ square: () => this.squares.play({ ...this.squares.saved(), need: DAILY.square }), move: () => this.playMoves(), memory: () => this.nextPosition(), opening: () => this.nextLine() })[k](); }

  // ---------- pieces every screen shares ----------
  bar(back, right, onBack) { const { h, icon } = this; return h('header.dtop', {}, h('button.quit', { type: 'button', onclick: onBack || (() => this.leave()) }, icon('back'), back), right || h('span', {})); }
  ask(cls = '') { const { h, icon } = this, e = h('h1.ask', { tabindex: '-1', 'aria-live': 'polite' }); return [e, (text, mood) => { e.className = 'ask' + (mood ? ' ' + mood : ''); e.replaceChildren(...(mood ? [icon(mood)] : []), text); }]; }
  wait(what, back) { const { h } = this; this.draw(h('main.drill.skill', {}, this.bar('Close', null, back), h('h1.ask', {}, what), h('div.dcols', {}, h('div.bcol', {}, h('div.board.blank', { 'aria-hidden': 'true' }))))); return this.token; }
  // The end of an exercise: how it went, what to look at again, and one clear next step.
  over({ title, lead, lines = [], again, againText, home, good = true, extra = [] }) {
    const { h, btn, icon } = this, on = this.next(), all = !on, to = this.flow && on;
    this.draw(h('main.wake.over.skillover', {}, h('div', {}, good && h('p.tick', {}, icon('good')), h('h1', { tabindex: '-1' }, title), lead && h('p.lead', {}, lead), lines.filter(Boolean).map(t => h('p', {}, t)), extra),
      h('div', {}, this.flow && [this.marks(), h('p.small', {}, all ? 'All four short drills are done today.' : `Next: ${NAMES[on].toLowerCase()}.`)],
        to ? btn(`Go on: ${NAMES[on].toLowerCase()}`, () => this.start(on), 'main') : this.flow ? btn('Done for today', () => this.leave(), 'main') : again && btn(againText || 'Go again', again, 'main'),
        this.flow ? !all && btn('Stop here', () => this.leave(), 'link') : btn('Done', home || (() => this.leave()), again ? 'link' : 'main'))));
    this.root.querySelector('h1').focus({ preventScroll: true });
  }
  save(row) { this.store.drilled(row); return row; }
  // "Back on Saturday", from the results so far.
  back(drill, item) { const s = itemState(this.rows, drill, item); return s.fixed ? 'You got it right four times in a row, days apart. It is yours now.' : `It comes back ${this.due(s.due)}.`; }
  choice(name, title, list, value, on) { const { h } = this; return h('fieldset.opts', {}, h('legend', {}, title), h('div', {}, list.map(([v, label]) => h('label', {}, h('input', { type: 'radio', name, value: String(v), checked: value === v, onchange: () => on(v) }), h('span', {}, label))))); }
  keep(k, v) { const K = 'chesstrainer.skills'; let o = {}; try { o = JSON.parse(localStorage.getItem(K)) || {}; } catch { /* the usual choices */ } if (v === undefined) return o[k]; o[k] = v; try { localStorage.setItem(K, JSON.stringify(o)); } catch { /* it holds for this visit */ } return v; }

  // ---------- squares ----------
  roundOver(o, r, ms) {
    const miss = [...new Set(r.wrong)], got = Math.max(0, r.need - r.wrong.length), sec = Math.max(1, Math.round(ms / 1000 / (r.need + r.wrong.length)));
    this.save(skillRow('square', o.side, o.ask, r.need, !r.wrong.length ? CLEAN : got / r.need >= .7 ? HELPED : SHOWN, got, r.need, ms, miss));
    this.over({ title: `${got} of ${r.need} right first time`, lead: `About ${plural(sec, 'second')} for each square.`, lines: [miss.length ? `These come up more often from now on: ${miss.join(', ')}.` : 'Next, try to answer without counting.'], again: () => this.squares.play(o), home: () => this.squares.home() });
  }

  // ---------- written moves ----------
  moveHome() {
    const { h, btn } = this, step = moveStep(this.rows), last = this.rows.filter(t => t[0] === 'move').slice(-1)[0]; let how = this.keep('move') || 'both';
    const c = new Chess('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3'), b = new Board({}), cap = h('p.cap', {}, h('b', {}, 'Bb5'), ': the bishop goes to b5.'); b.set(c.fen()); b.arrows([['f1', 'b5', 'ask']]);
    const row = (s, t) => h('li', {}, h('b', {}, s), h('span', {}, t));
    this.draw(h('main.drill.lesson.skill.front', {}, this.bar('Your drills', h('span', {}, NAMES.move)), h('h1.ask', { tabindex: '-1' }, 'Read and write every move'),
      h('div.dcols', {}, h('div.bcol', {}, b.el, h('div.view', {}, cap)), h('div.pcol', {}, h('div.panel', {},
        h('p', {}, 'Books, lessons and your own game records all use these short names. Once you read them without effort, you can study any game.'),
        h('section.set', {}, this.choice('how', 'Drill', [['both', 'Both'], ['read', 'Read it'], ['write', 'Write it']], how, v => { how = this.keep('move', v); }), btn(`Start ${DAILY.move} moves`, () => this.playMoves(how), 'main')),
        h('section', {}, h('h2', {}, `Step ${step} of ${STEPS}: ${STEP[step].name.toLowerCase()}`), h('p', {}, `${STEP[step].text} ${step < STEPS ? 'Two good rounds in a row bring the next step.' : 'This is the last step.'}${last ? ` Last time: ${last[6]} of ${last[7]} right first time.` : ''}`)),
        h('section', {}, h('h2', {}, 'What the signs mean'), h('ul.signs', {}, row('K Q R B N', 'King, queen, rook, bishop, knight. N is the knight, because K is the king.'), row('e4', 'A pawn goes to e4. A pawn has no letter.'), row('Nxe5', 'x: the knight takes on e5.'), row('exd5', 'The pawn from the e column takes on d5.'), row('Nbd2', 'Two knights could go there. The one from the b column does.'), row('+ and #', 'Check, and checkmate.'), row('O-O', 'Castling on the king’s side. O-O-O is the queen’s side.'), row('e8=Q', 'The pawn reaches the last row and becomes a queen.'), row('! and ?', 'Notes from a writer, not part of the move. ! is a good move, ? is a mistake. !! and ?? are stronger.'))))))));
  }
  async playMoves(how = this.keep('move') || 'both') {
    const t = this.wait('Getting positions from your games…'); await this.ready(); if (t !== this.token) return;
    const { h, btn } = this, step = moveStep(this.rows), need = DAILY.move, t0 = Date.now(), recent = [], owed = [], missed = []; let asked = 0, turns = 0, good = 0, q = null, open = false, b = null, text = '', slips = 0;
    const [ask, say] = this.ask(), count = h('span', {}), fill = h('span.fill'), bcol = h('div.bcol'), whose = h('p.from'), panel = h('div.panel'), G = this.pool(), rows = this.bank?.()?.raw || [];
    const far = () => { count.textContent = asked >= need ? 'Once more' : `${asked + (q && !q.again && open ? 1 : 0) || 1} of ${need}`; fill.style.transform = `scaleX(${asked / need})`; };
    const make = () => {
      const back = asked >= need ? 0 : owed.findIndex(o => o.at <= turns); turns++; if (back >= 0 && owed.length) { const o = owed.splice(back, 1)[0]; return { ...o.q, again: true }; }
      const s = step > 1 && Math.random() < .35 ? 1 + Math.floor(Math.random() * (step - 1)) : step, no = new Set(recent), m = (G && findMove(G, s, no)) || (rows.length && bankMove(rows, s, no)) || (G && findMove(G, 1, no)); if (!m) return null;
      recent.push(m.san); if (recent.length > 14) recent.shift(); return { ...m, kind: how === 'both' ? (asked % 2 ? 'write' : 'read') : how };
    };
    this._q = () => q?.san; this._fen = () => q?.fen;                      // for the tests
    const go = () => { if (asked >= need && !owed.length) return end(); q = make(); if (!q) return this.over({ title: 'No positions yet', lead: 'I could not load your games. Check your connection and try again.', good: false }); slips = 0; text = ''; show(); };
    const show = () => {
      open = true; const w = q.m.color; far();
      if (!b || b.flip !== (w === 'b')) { b = new Board({ flip: w === 'b', onMove: m => played(m) }); bcol.replaceChildren(b.el, whose); }
      whose.replaceChildren(h('img', { src: `pieces/${w}k.svg`, alt: '', width: '26', height: '26' }), `${side(w)} moves, from the bottom of the board`);
      b.set(q.fen); b.mark({});
      if (q.kind === 'read') { b.locked = false; b.paint(); say(`Play ${q.san}`); panel.replaceChildren(h('p.quiet', {}, 'Tap the piece, then its new square.'), h('div.btns.mid', {}, btn('Show me', () => told('', true), 'link'))); }
      else { b.locked = true; b.paint(); b.arrows([[q.m.from, q.m.to, 'ask']]); write(); }
    };
    // The typed move stands in the heading, so the eyes stay near the board.
    const write = note => { say(h('span.typed', {}, h('small', {}, 'Write this move'), h('b' + (text ? '' : '.none'), { role: 'status' }, text || '\u00a0'))); panel.replaceChildren(note ? h('p.note', { role: 'status' }, note) : q.m.promotion ? h('p.note', {}, `The pawn becomes a ${NAME[q.m.promotion]}.`) : '', pad); mark(); };
    const mark = () => { done.disabled = !text; del.disabled = !text; };
    const add = s => { if (!open || q.kind !== 'write') return; if (s === 'del') text = text.startsWith('O') && !/[+#]$/.test(text) ? '' : text.slice(0, -1); else if (text.length < 9) text += s; const e = ask.querySelector('b'); e.textContent = text || '\u00a0'; e.className = text ? '' : 'none'; mark(); };
    const key = (s, name = s, v = s) => h('button.key', { type: 'button', 'aria-label': name, onclick: () => add(v) }, s), del = h('button.key.wide', { type: 'button', 'aria-label': 'Take back the last sign', onclick: () => add('del') }, this.icon('back')), done = h('button.key.wide.enter', { type: 'button', onclick: () => check() }, 'Check');
    const pad = h('div.pad', {}, [...'KQRBN'].map(p => key(p, NAME[p.toLowerCase()][0].toUpperCase() + NAME[p.toLowerCase()].slice(1))), key('x', 'takes'), key('+', 'check sign'), key('#', 'checkmate sign'), [...'abcdefgh'].map(f => key(f, `column ${f}`)), [...'12345678'].map(r => key(r, `row ${r}`)), h('button.key.wide', { type: 'button', 'aria-label': 'Castling on the king’s side', onclick: () => { text = ''; add('O-O'); } }, 'O-O'), h('button.key.wide', { type: 'button', 'aria-label': 'Castling on the queen’s side', onclick: () => { text = ''; add('O-O-O'); } }, 'O-O-O'), key('=', 'becomes'), del, done);
    const explain = () => h('ul.signs', {}, parts(q.m).map(([s, t]) => h('li', {}, h('b', {}, s), h('span', {}, t))));
    const right = () => { open = false; if (!q.again) { asked++; if (!slips) good++; } far(); b.locked = true; b.set(q.m.after, { move: q.m }); b.mark({ good: [q.m.to] }); say(`Yes, ${q.san}`, 'good'); panel.replaceChildren(explain()); const k = this.token; setTimeout(() => { if (k === this.token) go(); }, slips ? 1500 : 1100); };
    const miss = () => { if (!slips && !q.again) { missed.push(q.san); owed.push({ q, at: turns + 2 }); } slips++; };
    const told = (why, shown) => { open = false; miss(); if (!q.again) asked++; far(); b.locked = true; b.set(q.m.after, { move: q.m }); b.mark({ good: [q.m.to] }); say(`It is ${q.san}`, shown ? '' : 'bad'); const on = btn('Go on', go, 'main'); panel.replaceChildren(...[why && h('p', {}, why), explain(), on].filter(Boolean)); on.focus({ preventScroll: true }); };
    const played = m => { if (!open) return; if (m.san === q.san) return right(); open = false; miss(); b.locked = true; b.set(m.after, { move: m }); b.mark({ bad: [m.to] }); say(`That was ${m.san}`, 'bad'); const again = btn('Try again', show, 'main'); panel.replaceChildren(h('p', {}, 'Read it sign by sign:'), explain(), h('div.btns', {}, again, btn('Show me', () => { if (!q.again) asked++; far(); open = false; b.set(q.m.after, { move: q.m }); b.mark({ good: [q.m.to] }); say(`It is ${q.san}`); const on = btn('Go on', go, 'main'); panel.replaceChildren(explain(), on); }, 'link'))); again.focus({ preventScroll: true }); };
    const check = () => { if (!open || !text) return; const r = judgeMove(text, q); if (r.ok) return right(); if (r.near && slips < 2) { miss(); return write(`Almost. ${r.say}`); } if (!slips) { miss(); const was = text; text = ''; return write(`Not ${was}. ${r.say}`); } told(r.say); };
    const end = () => {
      const l = [...new Set(missed)], n = need, row = this.save(skillRow('move', `step${step}`, how, step, !l.length ? CLEAN : good / n >= .7 ? HELPED : SHOWN, good, n, Date.now() - t0, l)), now = moveStep(this.rows);
      this.over({ title: `${good} of ${n} right first time`, lead: now > step ? `Next time, a new step: ${STEP[now].name.toLowerCase()}.` : now < step ? 'Next time goes back one step, to make it firm.' : `Step ${step} of ${STEPS}: ${STEP[step].name.toLowerCase()}.`, lines: [l.length ? `Look at these again: ${l.join(', ')}.` : 'You read and wrote every one of them.'], again: () => this.playMoves(how), home: () => this.moveHome() }); return row;
    };
    // The last tap leaves the focus on a square or a key, and Enter still has to check the typed move.
    const type = e => { if (k0 !== this.token) return document.removeEventListener('keydown', type); if (e.metaKey || e.ctrlKey || e.altKey || !open || q?.kind !== 'write') return; if (e.key === 'Enter') { if (e.target.closest?.('button') && !e.target.closest('.board, .pad')) return; e.preventDefault(); check(); } else if (e.key === 'Backspace') { e.preventDefault(); add('del'); } else if (/^[a-hKQRBNxO0+#=1-8-]$/.test(e.key)) { e.preventDefault(); add(e.key === '0' ? 'O' : e.key); } };
    this.draw(h('main.drill.skill.moves', {}, this.bar('Close', count, () => (this.flow ? this.leave() : this.moveHome())), h('span.track', { 'aria-hidden': 'true' }, fill), ask, h('div.dcols', {}, bcol, h('div.pcol', {}, panel)))); const k0 = this.token; document.addEventListener('keydown', type); go(); ask.focus({ preventScroll: true });
  }

  // ---------- positions to remember ----------
  memoryHome() {
    const { h, btn } = this, size = memorySize(this.rows), l = this.rows.filter(t => t[0] === 'memory'), due = dueItems(this.rows, 'memory').length, full = l.filter(t => t[5] === CLEAN).length, best = Math.max(0, ...l.filter(t => t[5] === CLEAN).map(t => t[7]));
    const fen = '5rk1/5ppp/8/3n4/8/2B5/5PPP/5RK1 w - - 0 1', g = groups(fen), b = new Board({}), cap = h('p.cap', { role: 'status' }), show = i => { b.mark({ hint: g[i].squares }); cap.textContent = g[i].text + '.'; at.forEach((e, k) => e.setAttribute('aria-pressed', String(k === i))); };
    b.set(fen); const at = g.map((x, i) => btn(String(i + 1), () => show(i), 'key', { 'aria-label': `Group ${i + 1}` }));
    this.draw(h('main.drill.lesson.skill.front', {}, this.bar('Your drills', h('span', {}, NAMES.memory)), h('h1.ask', { tabindex: '-1' }, 'Remember whole positions'),
      h('div.dcols', {}, h('div.bcol', {}, b.el, h('div.view', {}, cap, h('div.groupkeys', { role: 'group', 'aria-label': 'Groups in this example' }, at))), h('div.pcol', {}, h('div.panel', {},
        h('section.set', {}, h('p', {}, due ? `${plural(due, 'position')} ${due === 1 ? 'is' : 'are'} back today. After that, a new one with about ${size} pieces.` : `Your next position has about ${size} pieces, from one of your own finished games.`), btn(due ? 'Start with an old one' : 'Start', () => this.nextPosition(), 'main')),
        h('section', {}, h('h2', {}, 'How memory works in chess'), h('p', {}, `Strong players don’t remember piece by piece. They see a few groups they know well, like a king behind three pawns. This example has ${g.map(x => x.squares.length).reduce((a, c) => a + c, 0)} pieces, but only ${g.length} groups. Tap the numbers under the board to see them.`)),
        h('section', {}, h('h2', {}, 'How to do it'), h('ol.setup', {}, ['Look at the board as long as you like. Say each group to yourself.', 'Hide it. Then put every piece back on the empty board.', 'Check it. A full board brings a bigger one next time.'].map(t => h('li', {}, h('span', {}, t))))),
        l.length > 0 && h('section', {}, h('h2', {}, 'So far'), h('p', {}, `${plural(full, 'full board')} out of ${plural(l.length, 'try').replace('trys', 'tries')}.${best ? ` Your biggest had ${best} pieces.` : ''}`)))))));
    show(0);
  }
  async nextPosition() {
    const t = this.wait('Getting a position from your games…'); await this.ready(); if (t !== this.token) return;
    const G = this.pool(), rows = this.bank?.()?.raw || [], seen = new Set(this.rows.filter(x => x[0] === 'memory').map(x => x[2])), size = memorySize(this.rows), day = todaysShare(this.rows).memory.n;
    let x = null, how = 'new'; const due = dueItems(this.rows, 'memory');
    // Old ones first, but one new one a day as well.
    if (due.length && (day % DAILY.memory === 0 || due.length > 3)) for (const d of due) { x = d.item.includes(':') ? recallAt(this.list, d.item) : (r => r && { id: r[0], fen: r[4], last: null, game: null, n: r[4].split(' ')[0].match(/[a-z]/gi).length })(rows.find(r => r[0] === d.item)); if (x) { how = 'back'; break; } }
    x ||= (G && findRecall(G, size, seen)) || (rows.length ? bankRecall(rows, size, seen) : null);
    if (!x) return this.over({ title: 'No positions yet', lead: 'I could not load your games. Check your connection and try again.', good: false });
    this.look(x, how);
  }
  look(x, how, first = null) {
    const { h, btn, icon } = this, g = groups(x.fen), flip = x.game ? x.game.color === 'b' : x.fen.includes(' b '), b = new Board({ flip }), [ask, say] = this.ask(), t0 = Date.now(); b.set(x.fen); b.locked = true; b.paint();
    say(first ? 'Look at it once more' : how === 'back' ? 'You know this one. Look again' : `Remember these ${x.n} pieces`);
    const keys = g.map((q, i) => h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => { const on = keys[i].getAttribute('aria-pressed') === 'true'; keys.forEach(k => k.setAttribute('aria-pressed', 'false')); keys[i].setAttribute('aria-pressed', String(!on)); b.mark(on ? {} : { hint: q.squares }); b.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }, q.text));
    this.draw(h('main.drill.skill.look', {}, this.bar('Close', h('span', {}, plural(x.n, 'piece')), () => (this.flow ? this.leave() : this.memoryHome())), ask, h('div.dcols', {}, h('div.bcol', {}, b.el, h('div.view', {}, btn('Hide it and build it', () => this.build(x, how, first, Date.now() - t0), 'main'))),
      h('div.pcol', {}, h('div.panel', {}, h('section', {}, h('h2', {}, `See ${plural(g.length, 'group')}, not ${plural(x.n, 'piece')}`), h('p.quiet', {}, 'Tap a group to light it up. Take as long as you need.'), h('ol.groups', {}, keys.map(k => h('li', {}, k)))))))));
    ask.focus({ preventScroll: true });
  }
  build(x, how, first, looked) {
    const { h, btn, icon } = this, flip = x.game ? x.game.color === 'b' : x.fen.includes(' b '), built = {}, imgs = {}, t0 = Date.now(), [ask, say] = this.ask(); let hand = 'wk';
    const b = emptyBoard(flip, tap, true); b.el.classList.add('told', 'find'); const layer = h('div.layer'); b.el.append(layer);
    const seat = (i, q) => { const f = 'abcdefgh'.indexOf(q[0]), r = 8 - +q[1]; i.style.left = (flip ? 7 - f : f) * 12.5 + '%'; i.style.top = (flip ? 7 - r : r) * 12.5 + '%'; };
    const put = (q, p) => { imgs[q]?.remove(); delete imgs[q]; delete built[q]; if (p) { built[q] = p; const i = imgs[q] = pieceImg({ color: p[0], type: p[1] }); seat(i, q); layer.append(i); } b.sq[q].setAttribute('aria-label', p ? `${q}, ${side(p[0]).toLowerCase()} ${NAME[p[1]]}` : q); };
    function tap(q) { if (over) return; if (hand === 'off' || built[q] === hand) put(q, null); else { if (hand[1] === 'k') for (const [k, p] of Object.entries(built)) if (p === hand) put(k, null); put(q, hand); } far(); }
    let over = false; const n = h('span', { role: 'status' }), far = () => { const c = Object.keys(built).length; n.textContent = `${c} of ${x.n}`; ok.disabled = !c; };
    const keys = {}, take = k => { hand = k; for (const [i, e] of Object.entries(keys)) e.setAttribute('aria-pressed', String(i === k)); };
    const key = k => keys[k] = h('button.key', { type: 'button', 'aria-label': k === 'off' ? 'Take a piece off' : `${side(k[0])} ${NAME[k[1]]}`, 'aria-pressed': 'false', onclick: () => take(k) }, k === 'off' ? icon('bad') : pieceImg({ color: k[0], type: k[1] }));
    const tray = h('div.tray', { role: 'group', 'aria-label': 'Pieces to put on the board' }, [...'kqrbnp'].map(t => key('w' + t)), key('off'), [...'kqrbnp'].map(t => key('b' + t))), ok = btn('Check', () => check(), 'main'), pcol = h('div.pcol', {}, h('div.panel', {}, tray, ok));
    say('Put every piece back'); this.draw(h('main.drill.skill.build', {}, this.bar('Close', n, () => (this.flow ? this.leave() : this.memoryHome())), ask, h('div.dcols', {}, h('div.bcol', {}, b.el), pcol))); take('wk'); far(); ask.focus({ preventScroll: true });
    const check = () => {
      over = true; const r = compareBoards(x.fen, built), clean = r.clean, lost = [...new Set([...r.wrong, ...r.missing])], hurt = slipped(x.fen, lost), see = worthSeeing(x.fen);
      for (const q of r.right) b.sq[q].classList.add('good'); for (const q of r.wrong) b.sq[q].classList.add('bad'); for (const q of r.missing) if (!r.wrong.includes(q)) { b.sq[q].classList.add('hint'); const i = pieceImg({ color: r.want[q][0], type: r.want[q][1] }); i.classList.add('ghost'); seat(i, q); layer.append(i); }
      if (!first) this.save(skillRow('memory', x.id, how, x.n, clean ? CLEAN : r.got / r.n >= .8 ? HELPED : SHOWN, r.got, r.n, looked + Date.now() - t0, lost.sort()));
      const now = memorySize(this.rows), from = x.game && `${x.game.result === 'win' ? 'Your win' : x.game.result === 'loss' ? 'Your loss' : 'Your draw'} against ${x.game.opp}, ${this.day(x.game.end)}, after move ${Math.ceil(x.ply / 2)}.`;
      say(clean ? (first ? 'Now you have it' : `All ${r.n} right`) : `${r.got} of ${r.n} right`, clean ? 'good' : 'bad');
      n.textContent = plural(r.n, 'piece'); const seeBtn = see.squares.length > 0 && btn('Show me on the board', () => { layer.replaceChildren(); for (const [q, p] of Object.entries(r.want)) { const i = pieceImg({ color: p[0], type: p[1] }); seat(i, q); layer.append(i); } b.wipe(); b.el.classList.add('told'); for (const q of see.squares) b.sq[q].classList.add('hint'); b.el.scrollIntoView?.({ block: 'nearest' }); }, 'link');
      const on = this.flow && todaysShare(this.rows).memory.done ? () => { const k = this.next(); k ? this.start(k) : this.done4(); } : () => this.nextPosition(), name = this.flow && todaysShare(this.rows).memory.done ? (this.next() ? `Go on: ${NAMES[this.next()].toLowerCase()}` : 'Finish') : 'Next position', goOn = btn(name, on, clean ? 'main' : 'second');
      pcol.replaceChildren(h('div.panel.deal', {},
        !clean && h('p', {}, [r.wrong.length && 'Red is wrong.', r.missing.some(q => !r.wrong.includes(q)) && 'Yellow is what was missing.'].filter(Boolean).join(' ')),
        !clean && hurt.length > 0 && h('section.why', {}, h('h2', {}, 'What slipped'), h('ul.plainlist', {}, hurt.slice(0, 5).map(t => h('li', {}, t + '.'))), h('p', {}, 'When you look again, say each of these to yourself as one picture.')),
        clean && h('p', {}, first ? 'The second look did it.' : how === 'back' ? this.back('memory', x.id) : `Your next new one has about ${now} pieces. ${this.back('memory', x.id)}`),
        !clean && !first && h('p.back', {}, this.back('memory', x.id)),
        h('section.why.see', {}, h('h2', {}, icon('eye'), 'Worth seeing here'), h('p', {}, see.text), seeBtn), from && h('p.small', {}, from),
        h('div.btns', {}, !clean && btn('Look again', () => this.look(x, how, true), 'main'), goOn)));
      ask.focus({ preventScroll: true }); scrollTo(0, 0);
    };
  }
  done4() { this.flow = true; this.over({ title: 'All four are done', lead: 'That is your practice for today.' }); }

  // ---------- opening lines ----------
  // His games that went into a line, and how they ended.
  record(l) { const G = (this.list || []).filter(g => g.color === l.side), k = l.key + ' ', in_ = G.filter(g => (g.moves + ' ').startsWith(k)); return { n: in_.length, of: G.length, won: in_.filter(g => g.result === 'win').length, lost: in_.filter(g => g.result === 'loss').length }; }
  // What he usually plays at this point of a line, when it is something else.
  habit(l, i) {
    const pre = l.moves.slice(0, i).map(m => m[0]).join(' '), G = (this.list || []).filter(g => g.color === l.side && (i === 0 || (g.moves + ' ').startsWith(pre + ' '))), n = {}; for (const g of G) { const s = g.moves.split(' ')[i]; if (s) n[s] = (n[s] || 0) + 1; }
    const [san, k] = Object.entries(n).sort((a, b) => b[1] - a[1])[0] || []; return k >= 3 && san !== l.moves[i][0] && k / G.length >= .4 ? { san, k, of: G.length } : null;
  }
  habitText(l, i) {
    const a = this.habit(l, i); if (!a) return ''; const c = new Chess(); for (const [s] of l.moves.slice(0, i)) c.move(s); const j = this.judge(c.fen(), c.move(a.san), l, i);
    return `In your own games you played ${a.san} here ${a.k === a.of ? `every time, ${a.k} times` : `${a.k} times out of ${a.of}`}. ${j.ok ? 'That is a sound move too.' : j.text}`;
  }
  // The engine's word on a move that is not in the line, looked up in the book made before release.
  judge(fen, m, l, i) {
    const at = this.book?.at?.[fen.split(' ').slice(0, 4).join(' ')], u = m.from + m.to + (m.promotion || ''), alt = l.moves[i][3]?.[m.san], foe = side(m.color === 'w' ? 'b' : 'w'); if (!at) return { ok: false, text: alt || '', line: [] };
    if (at.ok.includes(u)) return { ok: true, text: alt || '', line: [] };
    const [cost, line, mate] = at.bad[u] || [0, '', 0], L = line ? line.split(' ') : [], w = whyBad(fen, u, L, mate || null), plain = w.kind === 'slow' || w.kind === 'missed' || w.kind === 'pawn', r = L[0] && tryPlay(new Chess(m.after), L[0]);
    return { ok: false, cost, line: L, text: alt || (plain ? `${m.san} does less here${r ? `, and ${foe} has a good answer in ${r.san}` : ''}. This is what the right move does: ${l.moves[i][1]}` : w.text) };
  }
  lineTag(l) { const s = itemState(this.rows, 'opening', l.id); return !s.reviewed ? ['new', 'New'] : s.fixed ? ['ok', 'You know it'] : s.due <= Date.now() ? ['new', 'Back today'] : ['', `Back ${this.due(s.due)}`]; }
  async openingHome() {
    const t = this.wait('Counting your openings…'); await this.ready(); if (t !== this.token) return;
    const { h, btn } = this, due = dueItems(this.rows, 'opening').length, G = this.list, w = G.filter(g => g.color === 'w').length, next = this.pickLine();
    this.draw(h('main.drill.lesson.skill.openings', {}, this.bar('Your drills', h('span', {}, NAMES.opening)), h('h1.ask', { tabindex: '-1' }, 'Your openings, with reasons'),
      h('div.intro', {}, h('p.lead', {}, G.length ? `Picked from your last ${G.length} rapid games, ${w} as White and ${G.length - w} as Black. The ones you meet most come first.` : 'Short lines for the openings you play most.'),
        h('p', {}, due ? `${plural(due, 'line')} ${due === 1 ? 'is' : 'are'} back today.` : `Next: ${next.name}, in ${next.opening.name.replace(/^The /, 'the ')}.`), h('div.btns', {}, btn(due ? 'Start with what is back' : 'Start the next line', () => this.nextLine(), 'main'))),
      h('div.side', {}, OPENINGS.map(o => h('section', {}, h('div.ohead', {}, miniBoard(o.fen, o.side === 'b'), h('div', {}, h('h2', {}, o.name), h('p.quiet', {}, `${o.when}.`))), h('p', {}, o.idea),
        h('ul.list', {}, o.lines.map(x => { const l = LINES.find(q => q.id === x.id), r = this.record(l), [c, tag] = this.lineTag(l); return h('li', {}, h('button.row.slimrow', { type: 'button', onclick: () => this.learn(l) }, h('span.txt', {}, h('b.wrap', {}, l.name), h('span', {}, r.n ? `In ${r.n} of your ${r.of} games as ${side(l.side)}: ${r.won} won, ${r.lost} lost.` : `Not in your last ${r.of} games as ${side(l.side)}.`), h('span.tag' + (c ? '.' + c : ''), {}, tag)))); })))))));
  }
  // What is back comes first, then the new line he meets most. White and Black take turns.
  pickLine() {
    const due = dueItems(this.rows, 'opening').map(d => LINES.find(l => l.id === d.item)).filter(Boolean); if (due.length) return due[0];
    const done = this.rows.filter(t => t[0] === 'opening'), last = LINES.find(l => l.id === done.slice(-1)[0]?.[2]), fresh = LINES.filter(l => !done.some(t => t[2] === l.id)).map(l => { const r = this.record(l); return { l, w: r.n + r.lost }; }).sort((a, b) => b.w - a.w);
    return (fresh.find(x => !last || x.l.side !== last.side) || fresh[0])?.l || LINES.map(l => ({ l, at: Math.max(...done.filter(t => t[2] === l.id).map(t => t[1])) })).sort((a, b) => a.at - b.at)[0].l;
  }
  async nextLine() { const t = this.wait('Getting your openings…'); await this.ready(); if (t !== this.token) return; const l = this.pickLine(); if (this.rows.some(x => x[0] === 'opening' && x[2] === l.id)) this.playLine(l); else this.learn(l); }
  arrowsOf(l, i) { return (l.moves[i]?.[2] || '').split(' ').filter(Boolean).map(a => [a.slice(0, 2), a.slice(2), (i % 2 ? 'b' : 'w') === l.side ? 'good' : 'bad']); }
  // The line move by move, each with its reason.
  learn(l) {
    const { h, btn, icon } = this, b = new Board({ flip: l.side === 'b' }), cap = h('p.cap', { role: 'status' }), now = h('span.now', { role: 'status' }), more = h('div.panel'), all = l.moves.map(m => m[0]), r = this.record(l); let at = 0; b.locked = true;
    const prev = h('button.second', { type: 'button', onclick: () => { at--; draw(); } }, icon('back'), h('span.t', {}, 'Back')), fwd = h('button.second', { type: 'button', onclick: () => { if (at === all.length) this.playLine(l); else { at++; draw(); } } }, h('span.t', {}, 'Next'), icon('next'));
    const draw = () => {
      const c = new Chess(); let m = null; for (const s of all.slice(0, at)) m = c.move(s); const mine = m && m.color === l.side;
      b.set(c.fen(), m ? { move: m } : {}); b.mark(m ? { [mine ? 'good' : 'hint']: [m.to] } : {}); b.arrows(m ? this.arrowsOf(l, at - 1) : []);
      now.replaceChildren(h('small', {}, m ? (mine ? 'You' : side(m.color)) : 'Start'), ' ', h('b', {}, m ? m.san : 'position')); cap.textContent = m ? l.moves[at - 1][1] : `${l.opening.idea}`; prev.disabled = !at; fwd.disabled = at === all.length;
      const hab = mine && this.habitText(l, at - 1), end = at === all.length;
      more.replaceChildren(...[hab && h('p.habit', {}, hab), end && h('section.why.good', {}, h('h2', {}, icon('good'), 'Where this leaves you'), h('p', {}, l.end)), btn('Now play it yourself', () => this.playLine(l), end ? 'main' : 'second'), h('p.score', {}, all.map((s, i) => h('button' + (i === at - 1 ? '.on' : ''), { type: 'button', onclick: () => { at = i + 1; draw(); }, 'aria-label': `Go to ${s}` }, i % 2 ? s : `${i / 2 + 1}. ${s}`))), r.n > 0 && h('p.small', {}, `This came up in ${r.n} of your last ${r.of} games as ${side(l.side)}. You won ${r.won} and lost ${r.lost}.`)].filter(Boolean));
    };
    const type = e => { if (k0 !== this.token) return document.removeEventListener('keydown', type); if (e.target.closest?.('.board')) return; if (e.key === 'ArrowRight' && at < all.length) { at++; draw(); } if (e.key === 'ArrowLeft' && at) { at--; draw(); } };
    this.draw(h('main.drill.lesson.skill.learn', {}, this.bar('Openings', h('span', {}, l.side === 'w' ? 'You are White' : 'You are Black'), () => (this.flow ? this.leave() : this.openingHome())), h('h1.ask', { tabindex: '-1' }, l.name), h('div.dcols', {}, h('div.bcol', {}, b.el, h('div.view', {}, h('div.steps', {}, prev, now, fwd))), h('div.pcol', {}, cap, more)))); const k0 = this.token;
    document.addEventListener('keydown', type); draw(); this.root.querySelector('.ask').focus({ preventScroll: true });
  }
  // He plays his side. The other side answers by itself.
  playLine(l) {
    const { h, btn, icon } = this, all = l.moves.map(m => m[0]), mine = i => (i % 2 ? 'b' : 'w') === l.side, own = all.filter((_, i) => mine(i)).length, missed = [], t0 = Date.now(), c = new Chess(); let i = 0, right = 0, slip = false, hints = 0;
    const b = new Board({ flip: l.side === 'b', onMove: m => played(m) }), [ask, say] = this.ask(), panel = h('div.panel', { 'aria-live': 'polite' }), count = h('span', {}), fill = h('span.fill');
    this.draw(h('main.drill.skill.playline', {}, this.bar('Close', count, () => (this.flow ? this.leave() : this.openingHome())), h('span.track', { 'aria-hidden': 'true' }, fill), ask, h('div.dcols', {}, h('div.bcol', {}, b.el), h('div.pcol', {}, panel, h('p.about', {}, `${l.opening.name}: ${l.name}`))))); const k0 = this.token, live = () => k0 === this.token, later = (f, ms) => setTimeout(() => { if (live()) f(); }, ms);
    const far = () => { const d = all.slice(0, i).filter((_, k) => mine(k)).length; count.textContent = `${d} of ${own}`; fill.style.transform = `scaleX(${d / own})`; };
    const note = k => k >= 0 && h('div.said' + (mine(k) ? '.mine' : ''), {}, h('b', {}, `${mine(k) ? 'You' : side(k % 2 ? 'b' : 'w')}: ${all[k]}`), h('p', {}, l.moves[k][1]));
    const turn = () => {
      far(); if (i >= all.length) return later(quiz, 900);
      if (!mine(i)) { b.locked = true; b.paint(); return later(() => { const m = c.move(all[i]); i++; b.set(c.fen(), { move: m }); b.arrows(this.arrowsOf(l, i - 1)); turn(); }, i ? 750 : 500); }
      slip = false; hints = 0; mineNow();
    };
    const mineNow = () => {
      const last = c.history({ verbose: true }).slice(-1)[0]; b.set(c.fen(), last ? { last } : {}); b.arrows(this.arrowsOf(l, i - 1)); b.locked = false; b.mark(hints ? { hint: [this.fromOf(c, all[i])] } : {}); say(i ? `${side(l.side === 'w' ? 'b' : 'w')} played ${all[i - 1]}. Your move` : 'Your move');
      panel.replaceChildren(...[hints ? h('p.tip', {}, h('b', {}, 'Hint. '), l.moves[i][1]) : note(i - 1), !hints && note(i - 2), h('div.btns', {}, !hints && btn('Give me a hint', () => { hints = 1; mineNow(); }, 'second'), btn('Show me', () => { slip = true; if (!missed.includes(all[i])) missed.push(all[i]); accept(c.move(all[i]), true); }, 'link'))].filter(Boolean));
    };
    const accept = (m, shown) => { if (!slip && !hints) right++; i++; b.locked = true; b.set(c.fen(), { move: m }); b.mark({ good: [m.to] }); b.arrows(this.arrowsOf(l, i - 1)); say(shown ? `It is ${m.san}` : `Yes, ${m.san}`, shown ? '' : 'good'); panel.replaceChildren(note(i - 1)); far(); later(turn, shown ? 2200 : 1200); };
    const played = m => {
      if (m.san === all[i]) return accept(c.move(m.san));
      b.locked = true; const j = this.judge(c.fen(), m, l, i), again = btn('Try again', mineNow, 'main'), show = btn('Show me', () => { slip = true; if (!missed.includes(all[i])) missed.push(all[i]); accept(c.move(all[i]), true); }, 'link'); b.set(m.after, { move: m });
      if (j.ok) { b.mark({ hint: [m.to] }); say(`${m.san} is sound too`); panel.replaceChildren(h('p', {}, `${j.text ? j.text + ' ' : ''}This line uses another move. It does not count as a miss.`), h('div.btns', {}, again, show)); return again.focus({ preventScroll: true }); }
      slip = true; if (!missed.includes(all[i])) missed.push(all[i]); b.mark({ bad: [m.to] }); say(`Not ${m.san}`, 'bad'); panel.replaceChildren(h('p', {}, j.text), h('div.btns', {}, again, show)); again.focus({ preventScroll: true });
      if (j.line[0]) later(() => { if (!b.locked || b.fen !== m.after) return; const d = new Chess(m.after), a = tryPlay(d, j.line[0]); if (a) { b.set(d.fen(), { move: a }); b.mark({ bad: [a.to] }); b.arrows([[a.from, a.to, 'bad']]); } }, SETTLE);
    };
    // One question about the reason, on the board where it matters.
    const quiz = () => {
      const q = l.ask, d = new Chess(); let m = null; for (const s of all.slice(0, q.at)) m = d.move(s); b.set(d.fen(), { move: m }); b.mark({}); b.arrows([]); say(q.q); count.textContent = 'One question';
      const pick = (t, e) => { const ok = t === q.yes; for (const k of opts) { k.disabled = true; if (k.dataset.t === q.yes) k.classList.add('yes'); } if (!ok) e.classList.add('no'); say(ok ? 'Yes, that is the reason' : 'Not quite', ok ? 'good' : 'bad'); b.arrows(this.arrowsOf(l, q.at - 1)); const on = btn('Go on', () => end(ok), 'main'); panel.append(h('p', {}, l.moves[q.at - 1][1]), on); on.focus({ preventScroll: true }); };
      const opts = shuffle([q.yes, ...q.no]).map(t => h('button.answer', { type: 'button', 'data-t': t, onclick: e => pick(t, e.currentTarget) }, t)); panel.replaceChildren(h('div.answers', { role: 'group', 'aria-label': q.q }, opts)); ask.focus({ preventScroll: true }); scrollTo(0, 0);
    };
    const end = ok => {
      const code = right === own && ok ? CLEAN : right / own >= .6 ? HELPED : SHOWN; this.save(skillRow('opening', l.id, 'play', own, code, right, own, Date.now() - t0, [...missed, ...(ok ? [] : ['question'])]));
      const full = this.flow && todaysShare(this.rows).opening.done, more = !this.flow || !full;
      this.over({ title: right === own ? `All ${own} moves right` : `${right} of ${own} right first time`, lead: this.back('opening', l.id), good: code !== SHOWN, extra: [h('div.endnote', {}, h('b', {}, 'Where this leaves you'), h('p', {}, l.end), h('p.score', {}, pairs(all)))], lines: [missed.length ? `Look at ${missed.length === 1 ? 'this move' : 'these moves'} again: ${missed.join(', ')}.` : ''], again: () => this.nextLine(), againText: 'Next line', home: () => this.openingHome() });
      void more;
    };
    b.set(c.fen()); turn(); ask.focus({ preventScroll: true });
  }
  fromOf(c, san) { return c.moves({ verbose: true }).find(m => m.san === san)?.from; }
}
