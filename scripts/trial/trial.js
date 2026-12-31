// A small copy of the app that holds only the four short drills, for trying them before they go live.
import { Skills } from './skills.js';
import { Store, addDays, dayStart } from './store.js';
import { Bank } from './drills.js';
const root = document.getElementById('app'), store = new Store();
function h(tagName, props = {}, ...kids) {
  const [t, ...cls] = tagName.split('.'); const e = document.createElement(t);
  if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter(x => x != null && x !== false)); return e;
}
const btn = (label, onclick, cls = '', p = {}) => h('button' + (cls ? '.' + cls : ''), { type: 'button', onclick, ...p }, label);
const dayName = t => new Date(t).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
function due(t) {
  const n = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5);
  return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : 'on ' + dayName(t);
}
const ICON = {
  today: ['M4 4h16v16H4z', 'M12 4v16', 'M4 12h16'], mistakes: ['M5 20V12', 'M12 20V5', 'M19 20v-5'], settings: ['M4 8h9', 'M19 8h1', 'M4 16h1', 'M11 16h9', 'M16 5.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 1 0 0-5.2', 'M8 13.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 1 0 0-5.2'],
  drills: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 1 0 0-17', 'M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8', 'M12 11.9v.2'],
  lessons: ['M12 7v13', 'M12 7C10 5 7 4.5 3.5 4.7v13C7 17.5 10 18 12 20', 'M12 7c2-2 5-2.5 8.5-2.3v13C17 17.5 14 18 12 20'],
  fold: ['M4 5h16v14H4z', 'M9.5 5v14'],
  bell: ['M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z', 'M10.3 20.6a2 2 0 0 0 3.4 0'],
  back: ['M14.5 6 8.5 12l6 6'], next: ['M9.5 6l6 6-6 6'], eye: ['M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12', 'M12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 1 0 0-5.6'], good: ['M5 12.8 9.8 17.5 19 7'], bad: ['M7 7l10 10', 'M17 7 7 17'],
};
function icon(name) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'icon i-' + name); svg.setAttribute('aria-hidden', 'true');
  for (const d of ICON[name]) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('pathLength', '1'); svg.append(p); }
  return svg;
}
function toast(t) { const e = h('p.toast', { role: 'status' }, t); document.body.append(e); setTimeout(() => e.remove(), 3500); }
const read = f => fetch(f).then(r => { if (!r.ok) throw new Error(f); return r.json(); });
let bank = null, games = null;
const skills = new Skills({ h, btn, icon, root, store, due, day: dayName, copied: toast, page: 'https://thestormkingg.github.io/chessapp/trainer/', games: () => (games ||= read('games.json')), bank: () => bank, begin() {}, ended() {}, shut: () => cover() });
function cover() {
  root.replaceChildren(h('main.trial', {},
    h('div.say', {}, h('h1', {}, 'Try your four new drills'), h('p.lead', {}, 'This test copy has only the new drills. Your losses and your other drills stay in the app. Your results here are not sent to the app.')),
    skills.section()));
  scrollTo(0, 0);
}
cover(); read('bank-2.json').then(b => { bank = new Bank(b); }).catch(() => {});
