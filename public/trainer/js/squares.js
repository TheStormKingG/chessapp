// Find the square and name the square: as practice, and as a morning alarm that sounds until enough answers are right (off for now, see round.js).
import { ALARM, FILES, ALL, NEED, USUAL, Round, clean, alarmLink, where } from './round.js';
import { Noise } from './noise.js';
const KEEP = 'chesstrainer.squares';
const ASK = [['both', 'Both'], ['find', 'Find it'], ['name', 'Name it']], SIDE = [['w', 'White'], ['b', 'Black'], ['both', 'Both']];

// An empty board. Its letters and numbers stay hidden until `el` has the class `told`.
export function emptyBoard(flip, onTap, named = false) {
  const el = document.createElement('div'), sq = {}; el.className = 'board empty'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Empty chess board');
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const name = FILES[flip ? 7 - f : f] + (flip ? r + 1 : 8 - r), b = document.createElement('button');
    b.type = 'button'; b.dataset.sq = name; b.className = 'sq ' + ((r + f) % 2 ? 'dk' : 'lt'); b.style.left = f * 12.5 + '%'; b.style.top = r * 12.5 + '%'; b.tabIndex = r === 7 && f === 0 ? 0 : -1;
    b.setAttribute('aria-label', named ? name : `Column ${f + 1} from the left, row ${8 - r} from the bottom`);
    for (const [c, t, on] of [['rk', name[1], f === 0], ['fl', name[0], r === 7]]) if (on) { const s = document.createElement('span'); s.className = c; s.textContent = t; s.setAttribute('aria-hidden', 'true'); b.append(s); }
    sq[name] = b; el.append(b);
  }
  el.addEventListener('click', e => { const s = e.target.closest('.sq'); if (s) onTap?.(s.dataset.sq); });
  el.addEventListener('keydown', e => {
    const d = { ArrowUp: -8, ArrowDown: 8, ArrowLeft: -1, ArrowRight: 1 }[e.key], s = e.target.closest('.sq'); if (!d || !s) return; e.preventDefault();
    const all = Object.values(sq), i = all.indexOf(s), to = all[i + d]; if (to && (Math.abs(d) === 8 || Math.floor(i / 8) === Math.floor((i + d) / 8))) to.focus();
  });
  const mark = (name, kind, label) => { const b = sq[name]; b.classList.add(kind); if (label) { const s = document.createElement('b'); s.className = 'nm'; s.textContent = name; b.append(s); } };
  const wipe = () => { el.classList.remove('told'); for (const b of Object.values(sq)) { b.classList.remove('good', 'bad', 'hint', 'line'); b.querySelector('.nm')?.remove(); } };
  return { el, sq, mark, wipe };
}

export class Squares {
  // finished(o, round, ms) hears about each round without the alarm and draws what comes after it. weak() lists the squares he misses.
  // h, btn and icon draw; root is where; page is the address the alarm link opens; shut goes back to the app; copied shows a short message.
  constructor(o) { Object.assign(this, o); this.noise = new Noise(); this.round = null; }
  get ringing() { return this.noise.on; }
  saved() { try { return clean(JSON.parse(localStorage.getItem(KEEP)) || {}); } catch { return { ...USUAL }; } }
  save(o) { try { localStorage.setItem(KEEP, JSON.stringify(o)); } catch { /* it holds until he leaves */ } }
  draw(...kids) { this.root.replaceChildren(...kids); scrollTo(0, 0); }

  // ---------- the first page: what a square's name is, the choices, and the alarm ----------
  home() {
    const { h, btn, icon } = this, o = this.saved(), cap = h('p.cap', { role: 'status' });
    this.round = null;
    const tell = s => { b.wipe(); b.el.classList.add('told'); for (const q of ALL) if (q !== s && (q[0] === s[0] || q[1] === s[1])) b.mark(q, 'line'); b.mark(s, 'hint', true); cap.replaceChildren(h('b', {}, s), `: column ${s[0]}, row ${s[1]}. Tap any square to see its name.`); };
    const b = emptyBoard(false, tell); tell('e4');
    const choose = (key, title, list) => h('fieldset.opts', {}, h('legend', {}, title), h('div', {}, list.map(([v, label]) => h('label', {}, h('input', { type: 'radio', name: 'sq-' + key, value: String(v), checked: o[key] === v, onchange: () => { o[key] = v; this.save(o); } }), h('span', {}, label)))));
    const copy = async e => {
      const link = alarmLink(this.page, o), box = document.getElementById('alarmlink'); box.hidden = false; box.value = link;
      try { await navigator.clipboard.writeText(link); this.copied('Copied. Paste it in the Shortcuts app.'); } catch { box.select(); this.copied('Select the link below and copy it.'); }
      e.target.blur();
    };
    const step = (...t) => h('li', {}, h('span', {}, ...t)), B = t => h('b', {}, t);
    this.draw(h('main.drill.lesson.squares', {}, h('header.dtop', {}, h('button.quit', { type: 'button', onclick: () => this.shut() }, icon('back'), 'Your drills'), h('span', {}, 'Squares')),
      h('h1.ask', { tabindex: '-1' }, 'Know every square by name'),
      h('div.dcols', {}, h('div.bcol', {}, b.el, h('div.view', {}, cap)), h('div.pcol', {}, h('div.panel', {},
        h('p', {}, "Every chess move is written with these names. The letter is the column, a to h from White's left. The number is the row, 1 to 8 from White's side."),
        h('section.set', {}, choose('ask', 'Drill', ASK), choose('side', 'Board seen from the side of', SIDE), choose('need', 'Right answers to finish', NEED.map(n => [n, String(n)])), btn('Start', () => this.play(o), 'main')),
        ALARM && [h('section.why', { id: 'alarm' }, h('h2', {}, icon('bell'), 'Use it as your morning alarm'),
          h('p', {}, 'Your iPhone alarm wakes you. When you stop it, this drill opens. One tap starts a new noise, and only your right answers end it.'),
          h('div.btns', {}, btn('Copy the alarm link', copy, 'second'), btn('Try it now, with sound', () => { this.alarm(o, () => this.home(), true); }, 'second')),
          h('input', { id: 'alarmlink', type: 'text', readonly: true, hidden: true, 'aria-label': 'Your alarm link' }),
          h('p.small', {}, 'The link holds the choices above. If you change them, copy the link again.')),
        h('section', {}, h('h2', {}, 'Set it up once on your iPhone'), h('p', {}, B('Keep a second alarm 10 minutes later. '), 'If the drill does not open one morning, that alarm still wakes you.'),
          h('ol.setup', {},
            step('Set your normal alarm in the ', B('Clock'), ' app.'),
            step('Press ', B('Copy the alarm link'), ' above.'),
            step('Open the ', B('Shortcuts'), ' app and add an automation. On iOS 26 or older: tap ', B('Automation'), ', then the plus sign. On iOS 27: make a new shortcut, tap ', B('Edit'), ', then ', B('Automation'), '.'),
            step('Choose ', B('Alarm'), ', then ', B('Is Stopped'), ', then your alarm.'),
            step('Choose ', B('Run Immediately'), ', or turn off any setting that asks before it runs.'),
            step('Add the action ', B('Set Volume'), ' and put it at 80%.'),
            step('Add the action ', B('Open URLs'), ' and paste the link.'),
            step('On iOS 27 only: tap the information sign, then ', B('Privacy'), ', and turn on ', B('Allow Running When Locked'), '.'),
            step('Test it. Set an alarm two minutes from now, lock the phone, and stop the alarm when it rings.'))),
        h('section', {}, h('h2', {}, 'What it cannot do'), h('p', {}, 'It cannot lock you in. Closing the page or turning the volume down makes it quiet. Your phone may also ask you to unlock it before the drill opens.'))])))));
  }

  // ---------- the alarm ----------
  // `tapped`: he pressed a button to get here, so the sound may start at once.
  async alarm(o, after, tapped = false) {
    const { h, btn } = this; this.after = after;
    const time = h('h1', {}), now = () => { const [t, half] = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).split(/\s/); time.replaceChildren(t, h('small', {}, half)); if (time.isConnected) setTimeout(now, 5000); };
    const begin = async () => { if (begin.done) return; begin.done = true; this.noise.start('Chess alarm'); this.play(o, true); };
    if (tapped) return begin();
    this.draw(h('main.wake', { onclick: begin }, h('div', {}, time, h('p.lead', {}, `${o.need} right answers stop the noise.`)), h('div', {}, btn('Start', begin, 'main'), h('p.small', {}, 'If you hear nothing after you press Start, turn the volume up.'))));
    now();
    if (await this.noise.start('Chess alarm')) { if (!begin.done) { begin.done = true; this.play(o, true); } }
    else if (begin.done) this.noise.again();                                   // he tapped while the browser was still saying no
    else this.noise.on = false;                                                // it waits for his tap
  }

  // ---------- the drill, the same with or without the noise ----------
  play(o, alarm = false) {
    const { h, btn, icon } = this, r = this.round = new Round(o, Math.random, this.weak?.() || []), t0 = Date.now(), first = {};
    const ask = h('h1.ask', { tabindex: '-1', 'aria-live': 'assertive' }), count = h('span', {}), fill = h('span.fill'), bcol = h('div.bcol'), from = h('p.from'), panel = h('div.panel');
    let b, open = false, typed = {};
    const say = (text, mood) => { ask.className = 'ask' + (mood ? ' ' + mood : ''); ask.replaceChildren(...(mood ? [icon(mood)] : []), text); };
    const far = () => { count.textContent = `${r.got} of ${r.need}`; fill.style.transform = `scaleX(${r.got / r.need})`; };
    const keys = {}, key = c => keys[c] = h('button.key', { type: 'button', 'aria-label': /\d/.test(c) ? `Row ${c}` : `Column ${c}`, onclick: () => press(c) }, c);
    // Two blocks, so no letter stands under its own column and gives it away.
    const pad = h('div.keys', {}, h('div', { role: 'group', 'aria-label': 'Letter' }, [...FILES].map(key)), h('div', { role: 'group', 'aria-label': 'Number' }, [...'12345678'].map(key)));
    const press = c => {
      if (!open || r.q.kind !== 'name') return;
      const k = /\d/.test(c) ? 'n' : 'l'; typed[k] = c;
      for (const [x, e] of Object.entries(keys)) e.setAttribute('aria-pressed', String(x === typed.l || x === typed.n));
      if (typed.l && typed.n) answer(typed.l + typed.n);
    };
    const seat = q => {
      if (!b || b.flip !== q.flip) { b = emptyBoard(q.flip, s => { if (open && r.q.kind === 'find') answer(s); }); b.flip = q.flip; from.replaceChildren(h('img', { src: `pieces/${q.flip ? 'b' : 'w'}k.svg`, alt: '', width: '26', height: '26' }), `${q.flip ? 'Black' : 'White'}'s side is at the bottom`); bcol.replaceChildren(b.el, from); }
    };
    const show = () => {
      const q = r.q; open = true; typed = {}; for (const e of Object.values(keys)) e.setAttribute('aria-pressed', 'false'); seat(q);
      b.wipe(); b.el.classList.toggle('find', q.kind === 'find');
      if (q.kind === 'find') { say(`Find ${q.sq}`); panel.replaceChildren(h('p.quiet', {}, `Tap the square ${q.sq} on the board.`)); }
      else { say('Name this square'); b.mark(q.sq, 'hint'); panel.replaceChildren(pad); }
      far();
    };
    const go = () => {
      if (r.over) return end();
      r.next(); if (!r.q.turned) return show();
      open = false; seat(r.q); b.el.classList.add('told'); say('Now from the other side'); panel.replaceChildren(h('p', {}, "Black's side is at the bottom now, so the letters run h to a. They hide when you go on."), btn('Go on', show, 'main')); panel.lastChild.focus({ preventScroll: true });
    };
    const answer = s => {
      open = false; const q = r.q, ok = r.answer(s); far();
      if (ok) { b.wipe(); b.mark(q.sq, 'good', true); say(`Yes, ${q.sq}`, 'good'); setTimeout(() => { if (this.round === r) go(); }, 650); return; }
      first[q.sq] = 1; b.wipe(); b.el.classList.add('told'); b.mark(q.sq, 'good', true); if (q.kind === 'find') b.mark(s, 'bad', true);
      say(q.kind === 'find' ? `That was ${s}` : `It is ${q.sq}, not ${s}`, 'bad');
      panel.replaceChildren(h('p', {}, h('b', {}, `${q.sq} is the green square. `), where(q.sq, q.flip)), btn('Go on', go, 'main')); panel.lastChild.focus({ preventScroll: true });
    };
    const end = () => {
      const sec = Math.max(1, Math.round((Date.now() - t0) / 1000)), missed = Object.keys(first), took = sec < 60 ? `${sec} second${sec === 1 ? '' : 's'}` : `${Math.floor(sec / 60)} min ${sec % 60} sec`;
      if (alarm) this.noise.stop();
      if (!alarm && this.finished) { this.round = null; return this.finished(o, r, Date.now() - t0); }
      this.round = null; const back = () => { const f = alarm && this.after; if (f) f(); else this.home(); };
      this.draw(h('main.wake.over', {}, h('div', {}, h('p.tick', {}, icon('good')), h('h1', { tabindex: '-1' }, alarm ? `The alarm is off${new Date().getHours() < 12 ? '. Good morning' : ''}` : 'All done'),
        h('p.lead', {}, `${r.need} right in ${took}${r.wrong.length ? `, with ${r.wrong.length} wrong` : ', and none wrong'}.`), missed.length > 0 && h('p.lead', {}, `Look at ${missed.length === 1 ? 'this one' : 'these'} again: ${missed.join(', ')}.`)),
      h('div', {}, alarm ? [btn('Open Chess Trainer', back, 'main'), h('p.small', {}, 'Or close this page. Nothing more is needed.')] : [btn('Go again', () => this.play(o), 'main'), btn('Done', back, 'link')])));
      if (alarm) this.ended?.();
      this.root.querySelector('h1').focus({ preventScroll: true });
    };
    const page = h('main.drill.squares' + (alarm ? '.alarm' : ''), { onclick: () => { if (alarm) this.noise.again(); } },
      h('header.dtop', {}, alarm ? h('span.ringing', {}, icon('bell'), 'Alarm on') : h('button.quit', { type: 'button', onclick: () => this.home() }, icon('back'), 'Close'), count), h('span.track', { 'aria-hidden': 'true' }, fill),
      ask, h('div.dcols', {}, bcol, h('div.pcol', {}, panel)));
    // On a computer he can type the name.
    const type = e => { if (this.round !== r) return document.removeEventListener('keydown', type); if (!e.metaKey && !e.ctrlKey && !e.altKey && keys[e.key.toLowerCase()]) press(e.key.toLowerCase()); };
    document.addEventListener('keydown', type);
    this.draw(page); go(); ask.focus({ preventScroll: true });
  }
}
