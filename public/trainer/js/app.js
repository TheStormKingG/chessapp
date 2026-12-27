import { Cloud } from './cloud.js';
import { Store, CLEAN, HELPED, SHOWN, READ, GAPS } from './store.js';
import { months, month, NetError } from './games.js';
import { analyse, judge, lookMore } from './analyse.js';
import { KINDS } from './facts.js';
import { Engine } from './engine.js';
import { Board, miniBoard } from './board.js';
import { Chess, tryPlay, say, side } from './rules.js';
import { notice, wrong, right, also, captions, hints } from './coach.js';
import { standing, plainNote, ideaOf, think, compare } from './teach.js';
import { IDEAS, GROUPS, QUESTIONS } from './ideas.js';
import { watchPull } from './pull.js';

const store = new Store(), D = () => store.d;
const root = document.getElementById('app');
let tab = 'today', drill = null, reading = null, filter = null, newer = false, pulling = false;
const PLACE = 'chesstrainer.place', NO_SIGNAL = 'No connection. Your saved mistakes still work.';
const live = { busy: false, error: null, game: null, part: 0, left: 0, engine: null };

// ---------- signed-in copy ----------
const cloud = new Cloud(store, joined => { if (joined) { tab = 'today'; paint(); sync(); } else if (!drill && !document.activeElement?.matches?.('input,textarea')) paint(); });
store.onRecord = () => { cloud.sync(); };
async function cloudSync() { const s = D().start; await cloud.sync(); if (D().user && D().start < s) sync(); }
const googleBtn = cls => btn('Sign in with Google', async e => { e.target.disabled = true; e.target.textContent = 'Opening Google…'; try { await cloud.signIn(); } catch { e.target.disabled = false; e.target.textContent = 'Sign in with Google'; toast('This browser blocked the sign-in. Try another one.'); } }, cls);

// ---------- saved as an app ----------
let installer = null;
const asApp = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; if (!drill) paint(); });
addEventListener('appinstalled', () => { installer = null; toast('Saved. Open Chess Trainer from its own icon.'); if (!drill) paint(); });
async function install() { const e = installer; if (!e) return; installer = null; e.prompt(); await e.userChoice.catch(() => {}); if (!drill) paint(); }
function appBox() {
  if (asApp()) return h('p', {}, 'You are using the app now. To get the newest version, pull down from the top of any screen.');
  const mine = /iPhone|iPad/.test(navigator.userAgent || '') ? 'phone' : 'mac';
  const phone = h('li', {}, h('b', {}, 'iPhone: '), 'open this page in Safari, tap Share, then Add to Home Screen.');
  const mac = h('li', {}, h('b', {}, 'Mac: '), installer ? 'press the button above.' : 'in Safari, open the File menu and choose Add to Dock. In Chrome, press the install icon at the right end of the address bar.');
  return [h('p', {}, 'It gets its own icon and window, and opens like any other app.'),
    installer && h('div.btns', {}, btn('Install Chess Trainer', install, 'main')),
    h('ul.how', {}, mine === 'phone' ? [phone, mac] : [mac, phone]),
    h('p.small', {}, 'If the app opens without your results, sign in once there. After that they match by themselves.')];
}

// ---------- small helpers ----------
export function h(tagName, props = {}, ...kids) {
  const [t, ...cls] = tagName.split('.'); const e = document.createElement(t);
  if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter(x => x != null && x !== false)); return e;
}
const fill = (el, ...kids) => el.replaceChildren(...kids.flat(9).filter(x => x != null && x !== false));
const btn = (label, onclick, cls = '', p = {}) => h('button' + (cls ? '.' + cls : ''), { type: 'button', onclick, ...p }, label);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : w.endsWith('s') ? 'es' : 's'}`;
const HOW = { resigned: 'you resigned', checkmated: 'you were checkmated', timeout: 'you ran out of time', abandoned: 'you left or lost connection' };
const dayName = t => new Date(t).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const clockTime = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
function when(t) {
  const n = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5);
  return n === 0 ? 'today, ' + clockTime(t) : n === 1 ? 'yesterday, ' + clockTime(t) : dayName(t);
}
function due(t) {
  const n = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5);
  return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : 'on ' + dayName(t);
}
function span(sec) {
  if (sec < 60) return plural(Math.max(1, Math.round(sec)), 'second');
  const m = Math.floor(sec / 60); return plural(m, 'minute');
}

// Line drawings, one weight throughout.
const ICON = {
  today: ['M4 4h16v16H4z', 'M12 4v16', 'M4 12h16'], mistakes: ['M5 20V12', 'M12 20V5', 'M19 20v-5'], settings: ['M4 8h9', 'M19 8h1', 'M4 16h1', 'M11 16h9', 'M16 5.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 1 0 0-5.2', 'M8 13.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 1 0 0-5.2'],
  lessons: ['M12 7v13', 'M12 7C10 5 7 4.5 3.5 4.7v13C7 17.5 10 18 12 20', 'M12 7c2-2 5-2.5 8.5-2.3v13C17 17.5 14 18 12 20'],
  back: ['M14.5 6 8.5 12l6 6'], next: ['M9.5 6l6 6-6 6'], eye: ['M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12', 'M12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 1 0 0-5.6'], good: ['M5 12.8 9.8 17.5 19 7'], bad: ['M7 7l10 10', 'M17 7 7 17'],
};
function icon(name) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'icon i-' + name); svg.setAttribute('aria-hidden', 'true');
  for (const d of ICON[name]) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('pathLength', '1'); svg.append(p); }
  return svg;
}

// ---------- moving between screens ----------
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const OUT = 'cubic-bezier(.23, 1, .32, 1)';
let entered = -1e9, lastTab = null;
const enter = () => { entered = performance.now(); };
// Changes the screen. The small board he pressed (`from`) grows into the big one (`to`), and goes back to its place on closing.
function swap(change, from, to) {
  const a = from?.isConnected && !still() && from.getBoundingClientRect();
  change();
  const el = a && a.width && to(); if (!el || !el.animate) return;
  const b = el.getBoundingClientRect(); if (!b.width || b.top > innerHeight || b.bottom < 0) return;
  el.classList.add('flying');
  el.animate([{ transformOrigin: '0 0', transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.32, .72, 0, 1)' }).onfinish = () => el.classList.remove('flying');
}

// ---------- engine ----------
function engine() {
  if (!live.engine || live.engine.dead) {
    const w = new Worker('engine/stockfish-19-lite-single.js');
    live.engine = new Engine(w); live.engine.worker = w;
  }
  return live.engine;
}
function stopEngine() { const e = live.engine; live.engine = null; if (e) { e.worker.terminate(); if (!e.dead) e._fail(new Error('stopped')); } }
// Phones sometimes stop background work without a word, so every wait has a limit and one retry.
async function withEngine(job, limit) {
  for (let go = 0; ; go++) {
    let timer; const mine = engine();       // two jobs can share an engine, and only the first to fail restarts it
    try { return await Promise.race([job(mine), new Promise((_, no) => { timer = setTimeout(() => no(new Error('slow')), limit); })]); }
    catch (e) { if (live.engine === mine) stopEngine(); if (go) throw e; } finally { clearTimeout(timer); }
  }
}

// ---------- loading games ----------
export async function sync() {
  if (!D().user || live.busy) return;
  live.busy = true; live.error = null; paint();
  try {
    const list = await months(D().user), first = !D().start; let found = 0;
    for (const url of list) {
      const [y, mo] = url.split('/').slice(-2).map(Number), ends = Date.UTC(y, mo, 1);
      if (!first && ends < D().start) break;
      if (D().months[url] && D().months[url] > ends + 864e5) continue;       // that month is over and already read
      const games = await month(url, D().user);
      if (first) {
        // Start with his ten newest losses, however far back they go.
        const lost = games.filter(g => g.result === 'loss'), take = lost.slice(0, 10 - found);
        found += take.length;
        const from = take.length ? take[take.length - 1].end : null;
        if (from && (!pending.start || from < pending.start)) pending.start = from;
        pending.games.push(...games);
        if (found >= 10) break;
        if (pending.games.length > 400) break;
      } else { games.forEach(g => store.addGame(g)); }
      D().months[url] = Date.now();
    }
    if (first) { D().start = pending.start || Date.now(); pending.games.filter(g => g.end >= D().start).forEach(g => store.addGame(g)); pending.games = []; pending.start = 0; }
    D().checked = Date.now(); store.save();
  } catch (e) { live.error = e instanceof NetError ? e.kind : 'other'; pending.games = []; pending.start = 0; }
  paint();
  try { await work(); } catch { live.error = live.error || 'engine'; }
  live.busy = false; live.game = null; paint(); deepen();
  cloud.sync();
}
const pending = { start: 0, games: [] };

async function work() {
  for (;;) {
    const todo = Object.values(D().todo).sort((a, b) => b.end - a.end); live.left = todo.length;
    if (!todo.length) return;
    const g = todo[0]; live.game = g; live.part = 0; paintStatus();
    const x = await withEngine(e => analyse(e, g, p => { live.part = p; paintStatus(); }), 240000);
    if (x.fen) try { x.more = await withEngine(e => lookMore(e, x), 60000); } catch { /* it is tried again later */ }
    store.addDrill(x); store.save(); if (!drill) paint();
  }
}
// Losses checked before the explanations grew get their extra look now, quietly, the ones waiting first.
async function deepen() {
  const w = waiting(), l = [...w.fresh, ...w.back, ...w.later].map(q => q.x).filter(x => x.fen && !x.more).slice(0, 40);
  try { for (const x of l) { if (live.busy) return; const m = await withEngine(e => lookMore(e, x), 60000); if (D().drills[x.id] !== x) return; x.more = m; store.save(); } } catch { /* it is tried again the next time games are checked */ }
}
export async function more(n = 10) {
  // Reach back for older losses.
  live.busy = true; live.error = null; paint();
  try {
    let found = [];
    for (const url of await months(D().user)) {
      const [y, mo] = url.split('/').slice(-2).map(Number); if (Date.UTC(y, mo - 1, 1) > D().start) continue;
      const games = await month(url, D().user); found.push(...games.filter(g => g.result === 'loss' && g.end < D().start));
      if (found.length >= n) break;
    }
    found = found.slice(0, n);
    if (found.length) { D().start = found[found.length - 1].end; found.forEach(g => store.addGame(g)); store.save(); }
    await work();
  } catch (e) { live.error = e instanceof NetError ? e.kind : 'engine'; }
  live.busy = false; live.game = null; paint(); deepen();
  cloud.sync();
}

// ---------- what is waiting ----------
function waiting() {
  const all = store.losses(), now = Date.now();
  return {
    all, fresh: all.filter(l => !l.s.reviewed), back: all.filter(l => l.s.due !== null && l.s.due <= now && l.x.fen).sort((a, b) => a.s.due - b.s.due),
    later: all.filter(l => l.s.due !== null && l.s.due > now).sort((a, b) => a.s.due - b.s.due), fixed: all.filter(l => l.s.fixed),
  };
}

// ---------- screens ----------
const ERR = {
  offline: 'I could not reach Chess.com. Check your connection. Your saved mistakes still work.',
  busy: 'Chess.com is not answering right now. Try again in a minute.',
  name: 'Chess.com has no player with that name. Check the spelling in Settings.',
  engine: 'The chess engine stopped before it finished checking. Close other tabs, then check again.',
  other: 'Something went wrong while loading your games. Try again.',
};
export function paint() {
  if (drill || reading) return;
  const y = scrollY, age = performance.now() - entered, page = D().user ? shell() : welcome();
  if (age < 900) { page.classList.add('enter'); page.style.setProperty('--age', -Math.round(age) + 'ms'); }   // a repaint picks the entrance up where it was
  root.replaceChildren(page);
  scrollTo(0, y);
}
const TABS = [['today', 'Today'], ['mistakes', 'Mistakes'], ['lessons', 'Lessons'], ['settings', 'Settings']];
function go(k) { tab = k; filter = null; enter(); paint(); scrollTo(0, 0); }
function shell() {
  const page = { today, mistakes, lessons, settings }[tab](), at = TABS.findIndex(t => t[0] === tab), was = lastTab ?? at; lastTab = at;
  const knob = h('span.knob', { 'aria-hidden': 'true' }); knob.style.transform = `translateX(${at * 100}%)`;
  if (was !== at && knob.animate && !still()) knob.animate([{ transform: `translateX(${was * 100}%)` }, { transform: `translateX(${at * 100}%)` }], { duration: 320, easing: OUT });
  return h('div.shell', {},
    h('header.top', {}, h('strong.brand', {}, 'Chess Trainer'),
      h('nav.tabs', { 'aria-label': 'Main' }, knob, TABS.map(([k, l]) => h('button', { type: 'button', onclick: () => go(k), 'aria-current': tab === k ? 'page' : null }, icon(k), l)))),
    store.full && h('p.warn', { role: 'alert' }, 'This browser has no room left to save your progress. Copy your progress out in Settings.'),
    page);
}

// A roll-up club board lying on the table, with one more underneath for each loss still waiting (three at most).
function table(l, under, onclick, label) {
  const x = l?.x, b = miniBoard(x ? x.fen || x.finalFen || START : START, x?.color === 'b', x?.fen && x.last ? [x.last.from, x.last.to] : []);
  if (l) b.dataset.id = x.id;
  const ring = h('i.ring', { 'aria-hidden': 'true' }), cls = 'table.under' + Math.min(2, Math.max(0, under - 1));
  return onclick ? h('button.' + cls, { type: 'button', 'aria-label': label, onclick: () => onclick(b) }, ring, b) : h('div.' + cls, {}, ring, b);
}

function welcome(msg) {
  const input = h('input', { id: 'user', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', maxlength: '40', required: true });
  const note = h('p.err', { role: 'alert' }, msg || '');
  const go = async e => {
    e.preventDefault(); const u = input.value.trim().replace(/^@/, '');
    if (!/^[\w-]{1,40}$/.test(u)) { note.textContent = 'Type your Chess.com username, with no spaces.'; return; }
    b.disabled = true; b.textContent = 'Looking for you on Chess.com…'; note.textContent = '';
    try { await months(u); D().user = u; store.save(); try { navigator.storage?.persist?.(); } catch { /* not offered here */ } paint(); sync(); }
    catch (x) { note.textContent = x.kind === 'name' ? 'Chess.com has no player with that name. Check the spelling.' : ERR[x.kind] || ERR.other; b.disabled = false; b.textContent = 'Load my games'; }
  };
  const b = h('button.' + (cloud.ready && !cloud.on ? 'second' : 'main'), { type: 'submit' }, 'Load my games');
  const el = h('main.welcome', {}, table(null, 1),
    h('h1', {}, 'Your losses are the lesson.'),
    h('p.lead', {}, 'Each game you lose becomes one position. You find the better move, and the same mistake comes back days later until you stop making it.'),
    cloud.on ? h('p.signed', {}, `Signed in as ${cloud.email}. `, btn('Sign out', () => cloud.signOut(), 'link')) : cloud.ready && h('div.google', {}, googleBtn('main'), h('p.small', {}, 'Your results are then the same on your phone and computer.'), h('p.or', {}, 'or start without signing in')),
    cloud.on && cloud.error === 'net' && h('p.warn', {}, 'I could not reach your saved results. ', btn('Try again', () => cloudSync(), 'link')),
    h('form', { onsubmit: go, novalidate: true }, h('label', { for: 'user' }, 'Your Chess.com username'), input, note, b),
    h('p.small', {}, `This page never asks for a password. Your finished games are already public on Chess.com, and ${cloud.on ? 'your results are saved under your Google account.' : 'without signing in, your results stay on this device.'}`),
    !cloud.on && h('details', {}, h('summary', {}, 'I already use this on another device'), pasteBox()));
  return el;
}

function statusBox() {
  const box = h('div.status', { id: 'status', role: 'status' });
  fillStatus(box); return box;
}
function fillStatus(box) {
  box.replaceChildren();
  if (live.error) box.append(h('p.warn', {}, ERR[live.error]), btn('Check again', () => sync(), 'link'));
  else if (live.game) {
    box.append(h('p', {}, `Checking your loss to ${live.game.opp}. ${live.left > 1 ? `${live.left - 1} more after this.` : 'Last one.'}`), h('progress', { max: 1, value: live.part, 'aria-label': 'Checking this game' }));
  } else if (live.busy) box.append(h('p', {}, 'Looking for new games on Chess.com…'));
  else if (D().checked) box.append(h('p.quiet', {}, `Games checked at ${clockTime(D().checked)}. `, btn('Check again', () => sync(), 'link')));
}
function paintStatus() { const b = document.getElementById('status'); if (b) { if (live.game && b.querySelector('progress') && b.dataset.g === live.game.id) b.querySelector('progress').value = live.part; else { fillStatus(b); b.dataset.g = live.game ? live.game.id : ''; } } }

function today() {
  const w = waiting(), n = w.fresh.length, m = w.back.length, played = store.today(), plan = D().plan;
  let title, text, action;
  if (n) { title = n === 1 ? 'Review 1 loss before you play again' : `Review ${n} losses before you play again`; text = 'Newest first. Each one takes a minute or two.'; action = btn(`Review your ${n === 1 ? '' : 'newest '}loss`, () => start('fresh', root.querySelector('.table .mini')), 'main'); }
  else if (m) { title = m === 1 ? 'An old mistake is back' : `${m} old mistakes are back`; text = 'See if you still find the better move.'; action = btn(m === 1 ? 'Try it again' : `Try the first one`, () => start('back', root.querySelector('.table .mini')), 'main'); }
  else if (live.busy && !w.all.length) { title = 'Getting your games'; text = 'Your first loss will be ready in under a minute. Keep this open.'; }
  else if (!w.all.length) { title = 'No losses to review yet'; text = 'When you lose a rapid game on Chess.com, it shows up here.'; }
  else if (played.length >= plan) { title = 'Nothing is waiting'; text = `You have played ${plural(played.length, 'game')} today, and your plan is ${plan}. A good place to stop.`; }
  else { title = "Nothing is waiting. You're clear to play"; text = w.later.length ? `Your next mistake comes back ${due(w.later[0].s.due)}.` : ''; action = h('a.main', { href: 'https://www.chess.com/play/online', target: '_blank', rel: 'noopener noreferrer' }, 'Play on Chess.com'); }

  const top = w.fresh[0] || w.back[0], which = n ? 'fresh' : 'back';
  return h('main.today', {},
    h('section.hero', {},
      table(top, n || m || 1, top && (b => start(which, b)), top && `Look at your loss to ${top.x.opp}`),
      h('div.say', {}, top && h('p.whose', {}, `Against ${top.x.opp}, ${when(top.x.end)}`), h('h1', {}, title), text && h('p.lead', {}, text), action, statusBox())),
    h('div.side', {},
      h('section.day', {}, h('h2', {}, 'Today'), slots(played, plan), h('p.quiet', {}, played.length ? `${plural(played.length, 'game')} played, your plan is ${plan}` : `No games yet today. Your plan is ${plan}.`)),
      n > 0 && h('section', {}, h('h2', {}, 'Waiting for you'), h('ul.list', {}, w.fresh.slice(0, 5).map(l => row(l)))),
      m > 0 && h('section', {}, h('h2', {}, 'Back today'), h('ul.list', {}, w.back.slice(0, 5).map(l => row(l)))),
      w.later.length > 0 && h('section', {}, h('h2', {}, 'Coming back'), h('ul.list', {}, w.later.slice(0, 4).map(l => row(l)))),
      !asApp() && h('p.hint', {}, btn('Save this as an app', () => { tab = 'settings'; enter(); paint(); document.getElementById('asapp').scrollIntoView?.(); }, 'link'))));
}

// One disc for each game he played today, and an empty one for each still in his plan.
function slots(played, plan) {
  return h('p.slots', {}, played.map(g => h('span.res.' + g.result, { title: `${g.result} against ${g.opp}` }, { win: 'Won', loss: 'Lost', draw: 'Drew' }[g.result])), Array.from({ length: Math.max(0, plan - played.length) }, () => h('span.res.open', { 'aria-hidden': 'true' })));
}

function stateText({ x, s }) {
  if (!s.reviewed) return 'Not reviewed yet';
  if (s.fixed) return 'Fixed';
  if (s.read) return 'Read';
  return s.due <= Date.now() ? 'Back today' : `Back ${due(s.due)}`;
}
function row(l, showKind) {
  const { x, s } = l, mini = miniBoard(x.fen || x.finalFen || START, x.color === 'b'); mini.dataset.id = x.id;
  return h('li', {}, h('button.row', { type: 'button', onclick: e => open([l], 'one', e.currentTarget.querySelector('.mini')) },
    mini,
    h('span.txt', {}, h('b', {}, `Against ${x.opp}`), h('span', {}, `${cap(when(x.end))}. ${cap(HOW[x.how] || 'you lost')} on move\u00a0${x.moves}.`), showKind && s.reviewed && h('span', {}, KINDS[x.kind].name + '.'), h('span.tag' + (s.fixed ? '.ok' : !s.reviewed ? '.new' : ''), {}, stateText(l)))));
}
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const cap = s => s[0].toUpperCase() + s.slice(1);

function mistakes() {
  const all = store.losses(), seen = all.filter(l => l.s.reviewed), counts = {};
  for (const l of seen) counts[l.x.kind] = (counts[l.x.kind] || 0) + 1;
  const kinds = Object.entries(counts).sort((a, b) => b[1] - a[1]), max = Math.max(1, ...kinds.map(k => k[1]));
  const drills = seen.filter(l => l.x.fen), firstTry = drills.filter(l => l.s.first === CLEAN).length, fixed = all.filter(l => l.s.fixed).length;
  const shown = filter ? seen.filter(l => l.x.kind === filter) : all;
  return h('main.mistakes', {},
    h('section.hero', {}, h('h1', {}, 'What costs you games'),
      seen.length ? h('p.lead', {}, `From the ${plural(seen.length, 'loss')} you have reviewed.`) : h('p.lead', {}, 'Review a loss and its cause is counted here. Causes stay hidden until then, so they give nothing away.'),
      kinds.length > 0 && h('ul.bars', {}, kinds.map(([k, n]) => h('li', {}, h('button', { type: 'button', 'aria-pressed': String(filter === k), onclick: () => { filter = filter === k ? null : k; paint(); } }, h('span.name', {}, KINDS[k].name), h('span.n', {}, String(n)), h('span.track', {}, bar(n / max)))))),
      drills.length > 0 && h('dl.facts', {}, h('div', {}, h('dt', {}, 'Right on the first try'), h('dd', {}, `${firstTry} of ${drills.length}`)), h('div', {}, h('dt', {}, 'Fixed for good'), h('dd', {}, String(fixed)))),
      drills.length > 0 && h('p.small', {}, `A mistake counts as fixed after you find the better move ${GAPS.length + 1} times in a row, with ${GAPS.join(', ').replace(/, (\d+)$/, ' and $1')} days between tries.`)),
    h('div.side', {}, h('section', {}, h('h2', {}, filter ? KINDS[filter].name : `All ${plural(all.length, 'loss')}`), filter && btn('Show all', () => { filter = null; paint(); }, 'link'),
      h('ul.list', {}, shown.map(l => row(l, true))), statusBox(),
      !filter && !live.busy && all.length > 0 && btn('Add 10 older losses', () => more(10), 'second'))));
}
function bar(f) { const b = h('span.fill'); b.style.width = Math.round(f * 100) + '%'; return b; }

function pasteBox() {
  const note = h('p.err', { role: 'alert' }), area = h('textarea', { id: 'paste', rows: '3', spellcheck: 'false', autocapitalize: 'none' });
  const use = t => {
    const r = store.bringIn(t);
    if (!r) note.textContent = 'That is not a progress code. On the other device, open Settings and press "Copy my progress".';
    else if (r.wrongUser) note.textContent = `That code belongs to ${r.wrongUser}, not ${D().user}.`;
    else { tab = 'today'; paint(); sync(); toast(r.added ? `Brought in ${plural(r.added, 'result')}.` : 'Already up to date.'); }
  };
  return h('div.paste', {}, h('label', { for: 'paste' }, 'Paste the progress code from your other device'), area, note,
    h('div.btns', {}, btn('Bring it in', async () => { let t = area.value; if (!t.trim()) { try { t = await navigator.clipboard.readText(); } catch { /* he can paste by hand */ } } use(t); }, 'second')));
}

function settings() {
  const code = store.copyOut();
  const plan = h('select', { id: 'plan', onchange: e => { D().plan = +e.target.value; D().planAt = Date.now(); store.save(); cloud.sync(); } }, [1, 2, 3, 4, 5].map(n => h('option', { value: String(n), selected: n === D().plan }, String(n))));
  return h('main.settings', {}, h('div', {},
    h('h1', {}, 'Settings'),
    h('section', {}, h('h2', {}, 'Your plan'), h('p.line', {}, h('label', { for: 'plan' }, 'Games a day'), plan)),
    h('section', {}, h('h2', {}, 'Phone and computer'), cloud.on ? signedIn() : [
      cloud.ready && h('div.google', {}, h('p', {}, 'Sign in and your results are the same on every device.'), h('div.btns', {}, googleBtn('main')), h('p.or', {}, 'or move them by hand')),
      h('p', {}, 'Your results are kept on each device. To match them up, copy your progress here, then bring it in on the other one. Nothing is lost if both have new results.'),
      h('div.btns', {}, btn('Copy my progress', async e => { try { await navigator.clipboard.writeText(code); toast('Copied. Now paste it on your other device.'); } catch { const t = document.getElementById('code'); t.hidden = false; t.select(); toast('Select the code and copy it.'); } }, 'second')),
      h('textarea', { id: 'code', hidden: true, readonly: true, rows: '3', 'aria-label': 'Your progress code' }, code), pasteBox()]),
    h('section', { id: 'asapp' }, h('h2', {}, 'Save it as an app'), appBox()),
    h('section', {}, h('h2', {}, 'Account'), h('p', {}, `Chess.com username: ${D().user}`), btn('Erase everything on this device', () => confirmErase(), 'link danger')),
    h('section.credits', {}, h('h2', {}, 'Credits'),
      h('p.small', {}, 'Chess engine: Stockfish 19, free software under the GPL version 3. ', h('a', { href: 'https://github.com/nmrugg/stockfish.js/tree/v19.0.2', target: '_blank', rel: 'noopener noreferrer' }, 'Source code'), ' and ', h('a', { href: 'engine/Copying.txt', target: '_blank' }, 'licence'), '. Pieces by Colin M. L. Burnett, with shading added here, CC BY-SA 3.0. Chess rules: chess.js by Jeff Hlywa. Letters: Mona Sans by GitHub. Games come from Chess.com\'s public records. This app is not made by Chess.com.'))));
}
function signedIn() {
  const e = cloud.error;
  return [h('p', {}, `Signed in as ${cloud.email}. `, btn('Sign out', () => { cloud.signOut(); toast('Signed out. Your results are still on this device.'); }, 'link')),
    e && e.user ? h('p.warn', {}, `This Google account holds the results of ${e.user}, not ${D().user}. Sign out, or erase this device and sign in again.`)
      : e ? h('p.warn', { role: 'alert' }, 'I could not reach your saved results. New ones are kept on this device and sent later. ', btn('Try again', () => cloudSync(), 'link'))
      : h('p.quiet', {}, cloud.busy || !cloud.synced ? 'Matching your results…' : `Matched with your other devices at ${clockTime(cloud.synced)}.`)];
}
function confirmErase() {
  const d = h('dialog', {}, h('h2', {}, 'Erase everything on this device?'), h('p', {}, 'Your username, results and dates will go. ' + (cloud.on ? 'You will be signed out, and the results saved under your Google account stay there.' : 'Your games on Chess.com are not touched. This can\'t be undone.')),
    h('div.btns', {}, btn('Keep it', () => d.remove(), 'second'), btn('Erase', () => { d.remove(); stopEngine(); if (cloud.on) cloud.signOut(); store.clear(); tab = 'today'; paint(); }, 'danger solid')));
  root.append(d); if (d.showModal) d.showModal(); else d.setAttribute('open', '');
}
function toast(t) { const e = h('p.toast', { role: 'status' }, t); document.body.append(e); setTimeout(() => { e.classList.add('gone'); setTimeout(() => e.remove(), 200); }, 3500); }

// ---------- the drill ----------
function start(which, from) { const w = waiting(); open(which === 'fresh' ? w.fresh : w.back, which, from); }
export function open(list, mode, from) {
  drill = { list, i: 0, mode, total: list.length }; swap(() => { show(); root.firstChild.classList.add('opened'); }, from, () => root.querySelector('.board'));
}
function close() {
  const id = drill.list[drill.i].x.id; drill = null;
  if (newer) { paint(); fresh(); return; }
  enter(); swap(() => { paint(); scrollTo(0, 0); }, root.querySelector('.board'), () => [...root.querySelectorAll('.mini')].find(b => b.dataset.id === id));
}

// `was` is the place he had reached before the app reloaded.
function show(was) {
  const { x, s } = drill.list[drill.i]; const st = drill.st = { misses: was?.misses || 0, hints: was?.hints || 0, phase: 'ask', done: null };
  const again = s.reviewed, who = side(x.color), flip = x.color === 'b';
  const board = new Board({ flip, onMove: m => moved(m) });
  const ask = h('h1.ask', { tabindex: '-1' }), panel = h('div.panel', { 'aria-live': 'polite' }), view = h('div.view', { hidden: true });
  // The heading, with a mark drawn beside it when there is a verdict.
  const say_ = (text, mood) => { ask.className = 'ask' + (mood ? ' ' + mood : ''); fill(ask, mood && icon(mood), text); };
  const deal = (...kids) => { fill(panel, ...kids); panel.classList.remove('deal'); void panel.offsetWidth; panel.classList.add('deal'); };
  const head = h('header.dtop', {}, h('button.quit', { type: 'button', onclick: close }, icon('back'), 'Close'), h('span', {}, drill.total > 1 ? `${drill.i + 1} of ${drill.total}` : again ? 'Again' : 'Review'));
  const about = h('p.about', {}, `Against ${x.opp}, ${when(x.end)}`);
  const bcol = h('div.bcol', {}, board.el, view);
  root.replaceChildren(h('main.drill', {}, head, ask, h('div.dcols', {}, bcol, h('div.pcol', {}, panel, about))));
  scrollTo(0, 0);
  const next = drill.i + 1 < drill.list.length;
  const nextBtn = () => btn(next ? (drill.mode === 'back' ? 'Next mistake' : 'Next loss') : 'Done', () => { if (next) { drill.i++; show(); root.firstChild.classList.add('next'); } else close(); }, 'main');

  if (!x.fen) {
    board.set(x.finalFen || START); say_('No single mistake to drill');
    deal(h('p', {}, plainNote(x.note)), h('p.small', {}, 'This is how the board looked at the end.'), h('p', {}, link(x)), nextBtn());
    if (!s.reviewed) store.record(x.id, READ);
    return;
  }
  const pick = u => { const c = new Chess(x.fen); return tryPlay(c, u); };
  const help = hints(x), foe = side(x.color === 'w' ? 'b' : 'w');
  const reset = () => {
    const tip = help[st.hints - 1];
    st.phase = 'ask'; board.set(x.fen, { last: x.last }); board.locked = false; board.mark(tip?.squares ? { hint: tip.squares } : {}); board.arrows(tip?.arrows);
    say_(`${who} to move. Find the better move.`);
    fill(panel,
      tip ? h('p.tip', {}, h('b', {}, `Hint ${st.hints} of ${help.length}. `), tip.text)
        : h('p', {}, again ? 'You have seen this one before. What did you miss last time?' : `This is where the game turned. ${x.last ? `${foe} just played ${x.last.san}.` : ''}`),
      !tip && h('ol.ways', { 'aria-label': 'Ask yourself, in this order' }, QUESTIONS.map(q => h('li', {}, q))),
      h('div.btns', {}, st.hints < help.length && btn(st.hints ? 'Another hint' : 'Give me a hint', () => { st.hints++; reset(); scrollTo({ top: 0, behavior: still() ? 'auto' : 'smooth' }); }, 'second'), btn('Show me', () => done('shown'), 'link')));
  };
  async function moved(m) {
    if (st.phase !== 'ask') return;
    st.phase = 'wait'; board.locked = true; board.mark({}); board.set(m.after, { move: m });
    const u = m.from + m.to + (m.promotion || '');
    let r; const slow = setTimeout(() => { fill(panel, h('p', {}, 'Checking your move…')); }, 250);
    try { r = await withEngine(e => judge(e, x, u), 30000); } catch { r = { verdict: 'unknown' }; }
    clearTimeout(slow);
    if (!drill || drill.list[drill.i].x !== x || !board.el.isConnected) return;
    if (r.verdict === 'best' || r.verdict === 'good') return done(r.verdict, m.san, false, u);
    st.phase = 'wrong'; const try2 = btn('Try again', reset, 'main');
    if (r.verdict === 'unknown') { say_("I couldn't check that move"); deal( h('p', {}, 'The chess engine did not answer. Try it once more, or press Show me.'), h('div.btns', {}, try2, btn('Show me', () => done('shown'), 'link'))); return; }
    if (r.verdict === 'close') { say_('Close, but there is better'); board.mark({ hint: [m.to] }); deal( h('p', {}, `${m.san} is better than what you played in the game, but it gives something away. Keep looking.`), h('div.btns', {}, try2)); return; }
    st.misses++; say_(r.verdict === 'same' ? 'That is what you played in the game' : 'Not that one', 'bad');
    board.mark({ bad: [m.to] });
    deal(h('p', {}, wrong(x.fen, u, r.why.line, r.why.mate ?? null, r.why.kind, r.why.text, x.best.u, r.verdict === 'same' ? compare(x) : null)), h('div.btns', {}, try2, btn('Show me', () => done('shown'), st.misses > 1 ? 'second' : 'link')));
    if (r.why.line.length) setTimeout(() => { if (st.phase !== 'wrong' || !board.el.isConnected) return; const c = new Chess(m.after), a = tryPlay(c, r.why.line[0]); if (a) { board.set(c.fen(), { move: a }); board.mark({ bad: [a.to] }); board.arrows([[a.from, a.to, 'bad']]); } }, 700);
  }
  function done(how, san, before = false, u = '') {
    const shown = how === 'shown', clean = !shown && !st.misses && !st.hints;
    st.phase = 'done'; st.done = { how, san, u }; board.locked = true;
    if (!before) store.record(x.id, shown ? SHOWN : clean ? CLEAN : HELPED);
    const after = store.state(x.id), bm = pick(x.best.u), pm = pick(x.played.u);
    say_(shown ? `The better move is ${bm.san}` : how === 'best' ? `Yes, ${bm.san}` : `Yes, ${san} works`, shown ? '' : 'good');
    const see = notice(x), five = think(x), id = ideaFor(x), idea = IDEAS[id], stood = standing(x), cap_ = h('p.cap', { role: 'status' });
    const lines = { better: { fen: x.fen, line: x.good.line }, game: { fen: x.fen, line: [x.played.u, ...x.bad.line] } }; let mode = 'better', at = 1;
    const tabs = h('div.seg', { role: 'group', 'aria-label': 'Which line to look at' }, h('span.knob', { 'aria-hidden': 'true' })), now = h('span.now', { role: 'status' });
    const look = m => btn(m === 'better' ? 'Better move' : 'Your game', () => { mode = m; at = 1; draw(); }), better = look('better'), game = look('game');
    const back = h('button.second', { type: 'button', onclick: () => { at--; draw(); } }, icon('back'), 'Back'), fwd = h('button.second', { type: 'button', onclick: () => { at++; draw(); } }, 'Next', icon('next'));
    tabs.append(better, game);
    const draw = () => {
      const { fen, line } = lines[mode], c = new Chess(fen), ms = []; for (const u of line) { const q = tryPlay(c, u); if (!q) break; ms.push(q); }
      at = Math.max(0, Math.min(at, ms.length)); const cur = ms[at - 1];
      board.set(cur ? cur.after : fen, cur ? { move: cur } : { last: x.last }); board.mark(cur ? { [mode === 'better' ? 'good' : 'bad']: [cur.to] } : {});
      tabs.dataset.on = mode; better.setAttribute('aria-pressed', String(mode === 'better')); game.setAttribute('aria-pressed', String(mode === 'game'));
      fill(now, h('small', {}, cur ? side(cur.color) : 'Before'), ' ', h('b', {}, cur ? cur.san : 'the move')); back.disabled = at === 0; fwd.disabled = at === ms.length;
      const c1 = cur ? captions(x, line[0], line.slice(1), at - 1)[at - 1] : null;
      fill(cap_, c1 ? c1.text : x.last ? `The position in your game, just after ${foe} played ${x.last.san}.` : 'The position in your game.'); board.arrows(c1 ? c1.arrows : see.arrows);
      panel.dataset.on = mode;
    };
    draw();
    // The bar and the buttons sit right under the board, so the pieces stay in sight while he steps through.
    fill(view, h('div.stood', {}, h('p', {}, 'Before this move ', h('b', {}, stood.from)), h('p', {}, 'After it ', h('b.fell', {}, stood.to))), tabs, h('div.steps', {}, back, now, fwd));
    view.hidden = false;
    bcol.classList.toggle('deal', !before);
    const pace = x.used != null && x.clock != null ? `You spent ${span(x.used)} on this move and had ${span(x.clock)} left.` : null;
    deal(
      cap_,
      how === 'good' && h('section.why.good', {}, h('h2', {}, icon('good'), `What ${san} does`), h('p', {}, also(x, st.done.u || ''), ` The computer likes ${bm.san} a little better, and yours is about as good.`)),
      h('section.why.see.idea', {}, h('h2', {}, icon('lessons'), idea.name), h('p', {}, idea.what), idea.why && h('p', {}, idea.why), idea.fen && btn('Open this lesson', () => openLesson(id, true), 'link')),
      h('section.why.good.better', {}, h('h2', {}, icon('good'), `Why ${bm.san} works`), h('p', {}, right(x, compare(x)))),
      h('section.why.bad.game', {}, h('h2', {}, icon('bad'), `Why ${pm.san} went wrong`), h('p', {}, wrong(x.fen, x.played.u, x.bad.line, /checkmate/i.test(x.bad.text) ? 1 : null, x.kind, x.bad.text, x.best.u, compare(x))), pace && h('p.small', {}, pace)),
      h('section.why.see.think', {}, h('h2', {}, icon('eye'), 'How to think it through'), h('p', {}, 'The same five questions work on every move. Here is what they find in this position.'),
        h('ol.five', {}, five.answers.map((a, i) => h('li', {}, h('b', {}, QUESTIONS[i]), h('p', {}, a.text), (a.arrows.length > 0 || a.squares?.length > 0) && btn('Show me on the board', () => { at = 0; draw(); board.arrows(a.arrows); if (a.squares) board.mark({ hint: a.squares }); board.el.scrollIntoView?.({ block: 'nearest', behavior: still() ? 'auto' : 'smooth' }); }, 'link', { 'aria-label': `Show on the board: ${QUESTIONS[i]}` }))))),
      h('p.habit', {}, h('b', {}, 'Next time: '), idea.rule),
      h('p.back', {}, after.fixed ? 'You have found this four times in a row. It counts as fixed.' : `This one comes back ${due(after.due)}.`),
      nextBtn(), h('p', {}, link(x)),
      h('details.small', {}, h('summary', {}, 'What the points mean'), h('p', {}, 'Points show what the pieces are worth: a pawn is 1, a knight or a bishop 3, a rook 5 and a queen 9. A king has no number, because losing it ends the game.')));
    ask.focus({ preventScroll: true }); scrollTo(0, 0);
  }
  if (was?.done) done(was.done.how, was.done.san, true, was.done.u); else reset();
}
function link(x) { return h('a', { href: /^https:\/\/www\.chess\.com\//.test(x.url) ? x.url : 'https://www.chess.com/', target: '_blank', rel: 'noopener noreferrer' }, 'See the whole game on Chess.com'); }

// ---------- lessons ----------
// Working out the idea takes a moment, so it is kept with the loss.
const IDEAS_V = 1;
function ideaFor(x) { if (!x.fen) return null; if (x.idea?.v !== IDEAS_V) x.idea = { v: IDEAS_V, id: ideaOf(x) }; return x.idea.id; }
function byIdea() { const m = {}; for (const l of store.losses()) if (l.s.reviewed && l.x.fen) (m[ideaFor(l.x)] ||= []).push(l); return m; }
const inLosses = n => (n ? `In ${plural(n, 'loss')} you reviewed` : '');
function lessons() {
  const seen = byIdea(), top = Object.entries(seen).filter(([k]) => IDEAS[k]?.fen).sort((a, b) => b[1].length - a[1].length)[0], first = top && top[1].length > 1 ? top[0] : 'routine';
  const item = ([k, i]) => { const n = seen[k]?.length; return h('li', {}, h('button.row', { type: 'button', onclick: () => openLesson(k) }, miniBoard(i.fen, i.fen.includes(' b ')), h('span.txt', {}, h('b.wrap', {}, i.name), h('span', {}, i.rule), n && h('span.tag.new', {}, inLosses(n))))); };
  return h('main.lessons', {},
    h('section.hero', {}, h('h1', {}, 'Learn the ideas'), h('p.lead', {}, first === 'routine' ? 'Short lessons on how to think, how pieces get won, and what to do when nothing is hanging. Start with the first one.' : `The idea that has cost you the most so far is “${IDEAS[first].name}”. It was behind ${plural(top[1].length, 'loss')} you reviewed.`), btn(first === 'routine' ? 'Start the first lesson' : 'Open that lesson', () => openLesson(first), 'main')),
    h('div.side', {}, GROUPS.map(([g, title]) => h('section', {}, h('h2', {}, title), h('ul.list', {}, Object.entries(IDEAS).filter(([, i]) => i.group === g).map(item))))));
}
// `back` is true when he came from a drill and goes back to it.
function openLesson(id, back = false) {
  const i = IDEAS[id], y = scrollY, order = Object.keys(IDEAS).filter(k => IDEAS[k].fen), next = order[order.indexOf(id) + 1]; reading = { id };
  const shut = () => { reading = null; if (back) { show(drill.st); scrollTo(0, y); } else if (newer) { paint(); fresh(); } else { enter(); paint(); scrollTo(0, y); } };
  const board = new Board({ flip: i.fen.includes(' b ') }), cap_ = h('p.cap', { role: 'status' }), now = h('span.now', { role: 'status' }); let at = 0;
  const prev = h('button.second', { type: 'button', onclick: () => { at--; draw(); } }, icon('back'), 'Back'), fwd = h('button.second', { type: 'button', onclick: () => { at++; draw(); } }, 'Next', icon('next'));
  const draw = () => {
    const c = new Chess(i.fen); let m = null; for (const [san] of i.steps.slice(0, at)) m = c.move(san);
    const [, text, tag] = i.steps[at - 1] || [null, i.start];
    board.set(c.fen(), m ? { move: m } : {}); board.mark(m && tag ? { [tag > 0 ? 'good' : 'bad']: [m.to] } : {}); if (!m) board.arrows(i.arrows);
    fill(now, h('small', {}, m ? side(m.color) : 'Example'), ' ', h('b', {}, m ? m.san : 'the position')); fill(cap_, text); prev.disabled = !at; fwd.disabled = at === i.steps.length;
  };
  const mine = back ? [] : byIdea()[id] || [], part = (title, text) => h('section.why', {}, h('h2', {}, title), h('p', {}, text));
  root.replaceChildren(h('main.drill.lesson', {}, h('header.dtop', {}, h('button.quit', { type: 'button', onclick: shut }, icon('back'), back ? 'Back to your game' : 'All lessons'), h('span', {}, 'Lesson')), h('h1.ask', { tabindex: '-1' }, i.name),
    h('div.dcols', {}, h('div.bcol', {}, board.el, h('div.view', {}, h('div.steps', {}, prev, now, fwd))), h('div.pcol', {}, h('div.panel.deal', {}, cap_, part('What it is', i.what), part('Why it works', i.why), part('How to spot it', i.spot), part('How to use it', i.use), h('p.habit', {}, h('b', {}, 'Remember: '), i.rule),
      mine.length > 0 && h('section', {}, h('h2', {}, 'From your own games'), h('ul.list', {}, mine.slice(0, 5).map(l => { const r = row(l), b = r.querySelector('button'); b.addEventListener('click', () => { reading = null; }, true); return r; }))),
      back ? btn('Back to your game', shut, 'main') : next ? btn(`Next: ${IDEAS[next].name}`, () => openLesson(next), 'main') : btn('Done', shut, 'main'))))));
  draw(); root.firstChild.classList.add('opened'); scrollTo(0, 0); root.querySelector('.ask').focus({ preventScroll: true });
}

// ---------- start ----------
addEventListener('storage', e => { if (e.key === 'chesstrainer.v1' && !live.busy) { store.load(); paint(); } });
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') return; if (D().user && Date.now() - D().checked > 60000) sync(); if (cloud.on && Date.now() - cloud.synced > 60000) cloudSync(); });
addEventListener('online', () => cloudSync());
export const ui = { get drill() { return drill; }, store, live, cloud, setTab: t => { tab = t; paint(); } };
const note = comeBack(); enter(); paint(); sync(); if (note) toast(note);
(async () => {
  const back = await cloud.finish();
  if (back === 'failed') toast('Google sign-in did not finish. Try it again.');
  await cloud.look(); if (cloud.on) { if (!drill) paint(); await cloudSync(); }
})();
// Pulling down asks the site for a new version, waits until it is saved here, then reloads into it.
async function newest() {
  if (navigator.onLine === false) return NO_SIGNAL;
  const late = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('late')), ms))]);
  pulling = true;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      const found = new Promise(ok => reg.addEventListener('updatefound', ok, { once: true }));
      try { await late(reg.update(), 12000); } catch { return NO_SIGNAL; }
      if (!reg.installing && !reg.waiting) await Promise.race([found, new Promise(ok => setTimeout(ok, 400))]);
      const w = reg.installing || reg.waiting;
      if (w) {
        const ready = () => new Promise((ok, no) => { const look = () => { if (w.state === 'activated') ok(); else if (w.state === 'redundant') no(new Error('failed')); }; w.addEventListener('statechange', look); look(); });
        try { await late(ready(), 45000); newer = true; } catch { return 'The new version did not finish loading. Pull down to try again.'; }
      }
    }
    keepPlace(); location.reload();
  } finally { pulling = false; }
}
function keepPlace() {
  const y = reading && !drill ? reading.id : null, d = drill && { ids: drill.list.map(l => l.x.id), i: drill.i, mode: drill.mode, again: drill.list[drill.i].s.reviewed, was: { misses: drill.st.misses, hints: drill.st.hints, done: drill.st.done } };
  try { sessionStorage.setItem(PLACE, JSON.stringify({ t: Date.now(), newer, tab, filter, d, lesson: y })); } catch { /* it opens on Today instead */ }
}
function comeBack() {
  let p; try { p = JSON.parse(sessionStorage.getItem(PLACE)); sessionStorage.removeItem(PLACE); } catch { return ''; }
  if (!p || Date.now() - p.t > 120000) return '';
  if (D().user) {
    if (['today', 'mistakes', 'lessons', 'settings'].includes(p.tab)) tab = p.tab;
    if (KINDS[p.filter]) filter = p.filter;
    const list = (p.d?.ids || []).map(id => D().drills[id]).filter(Boolean).map(x => ({ x, s: store.state(x.id) }));
    if (list.length && list.length === p.d.ids.length && list[p.d.i]) { list[p.d.i].s.reviewed = p.d.again; drill = { list, i: p.d.i, mode: p.d.mode, total: list.length }; show(p.d.was); }
    else if (IDEAS[p.lesson]?.fen) openLesson(p.lesson);
  }
  return p.newer ? 'You have the newest version.' : 'This is already the newest version.';
}
watchPull(newest);
// A new version loads by itself, but never in the middle of a drill.
function fresh() { if (newer && !pulling && !drill && !reading && tab === 'today' && D().user && !live.busy) location.reload(); }
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  const sw = navigator.serviceWorker, had = !!sw.controller;
  sw.register('sw.js').then(r => document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { r.update().catch(() => {}); fresh(); } })).catch(() => {});
  sw.addEventListener('controllerchange', () => { if (had) { newer = true; fresh(); } });
}
