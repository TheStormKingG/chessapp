import { okSkill } from './practice.js';
// Everything the app remembers. It stays in this browser unless he signs in (cloud.js) or copies it out.
const KEY = 'chesstrainer.v1';
export const DAY = 86400000;
export const GAPS = [3, 7, 21];            // days until a mistake comes back after each clean solve
export const CLEAN = 2, HELPED = 1, SHOWN = 0, READ = 9;
const CODES = new Set([CLEAN, HELPED, SHOWN, READ]);
const blank = () => ({ v: 1, user: '', start: 0, plan: 2, planAt: 0, drills: {}, log: {}, todo: {}, months: {}, events: [], tries: [], skills: [], focus: null, checked: 0 });
// One drill answer, checked before it is taken in from anywhere: [drill, time, idea, how, difficulty, code, hints, misses, milliseconds, new]
const HOW = new Set(['win', 'hold', 'safe']), whole = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;
const okTry = t => Array.isArray(t) && t.length === 10 && /^[A-Za-z0-9_-]{3,24}$/.test(t[0]) && whole(t[1], 1, 1e14) && /^[a-z]{3,12}$/.test(t[2]) && HOW.has(t[3]) && whole(t[4], 0, 3500) && whole(t[5], 0, 2) && whole(t[6], 0, 9) && whole(t[7], 0, 99) && whole(t[8], 0, 36e5) && (t[9] === 0 || t[9] === 1);

export class Store {
  constructor(box = globalThis.localStorage) { this.box = box; this.full = false; this.d = blank(); this.load(); }
  load() { try { const x = JSON.parse(this.box.getItem(KEY)); if (x && x.v === 1) this.d = { ...blank(), ...x }; } catch { /* start fresh */ } }
  save() { try { this.box.setItem(KEY, JSON.stringify(this.d)); this.full = false; } catch { this.full = true; } }
  clear() { this.d = blank(); try { this.box.removeItem(KEY); } catch { /* nothing to clear */ } }

  addGame(g) {
    const { pgn, ...light } = g;
    if (!this.d.log[g.id]) this.d.log[g.id] = light;
    if (g.result === 'loss' && g.end >= this.d.start && !this.d.drills[g.id]) this.d.todo[g.id] = g;
  }
  addDrill(x) { this.d.drills[x.id] = x; delete this.d.todo[x.id]; }
  record(id, code, t = Date.now()) { this.d.events.push([id, t, code]); this.save(); this.onRecord?.(); }

  practise(t) { if (!okTry(t)) throw new Error('bad drill result'); this.d.tries.push(t); this.save(); this.onRecord?.(); }

  // One finished exercise of the four short drills (practice.js).
  drilled(t) { if (!okSkill(t)) throw new Error('bad exercise result'); this.d.skills.push(t); this.save(); this.onRecord?.(); }

  state(id) { return stateOf(this.d.events.filter(e => e[0] === id)); }
  // Newest loss first.
  losses() {
    const by = {};
    for (const e of this.d.events) (by[e[0]] ||= []).push(e);
    return Object.values(this.d.drills).filter(x => x.end >= this.d.start).sort((a, b) => b.end - a.end).map(x => ({ x, s: stateOf(by[x.id] || []) }));
  }
  today(now = Date.now()) { const d = dayStart(now); return Object.values(this.d.log).filter(g => g.end >= d).sort((a, b) => a.end - b.end); }

  // Moving progress between devices: a block of text with the results, never a password.
  copyOut() {
    const { user, start, plan, events, tries, skills } = this.d;
    return 'CHESS1.' + b64(JSON.stringify({ user, start, plan, events, tries, skills }));
  }
  bringIn(text) {
    const m = /CHESS1\.([A-Za-z0-9_-]+)/.exec(text || ''); if (!m) return null;
    let x; try { x = JSON.parse(unb64(m[1])); } catch { return null; }
    return this.merge(x);
  }
  // Adds another device's results to this one's. Used by the code above and by the signed-in copy.
  merge(x) {
    if (!x || typeof x.user !== 'string' || !/^[\w-]{1,40}$/.test(x.user) || !Array.isArray(x.events)) return null;
    if (this.d.user && this.d.user.toLowerCase() !== x.user.toLowerCase()) return { wrongUser: x.user };
    const have = new Set(this.d.events.map(e => e.join('|'))), first = !this.d.user, okPlan = x.plan >= 1 && x.plan <= 9; let added = 0;
    for (const e of x.events) {
      if (!Array.isArray(e) || !/^[0-9a-f]{12}$/.test(e[0]) || !Number.isFinite(e[1]) || !CODES.has(e[2])) continue;
      const k = [e[0], e[1], e[2]].join('|');
      if (!have.has(k)) { have.add(k); this.d.events.push([e[0], e[1], e[2]]); added++; }
    }
    const did = new Set(this.d.tries.map(t => t[0] + '|' + t[1]));
    for (const t of Array.isArray(x.tries) ? x.tries : []) if (okTry(t) && !did.has(t[0] + '|' + t[1])) { did.add(t[0] + '|' + t[1]); this.d.tries.push(t.slice()); added++; }
    const drilled = new Set(this.d.skills.map(t => t[0] + '|' + t[1]));
    for (const t of Array.isArray(x.skills) ? x.skills : []) if (okSkill(t) && !drilled.has(t[0] + '|' + t[1])) { drilled.add(t[0] + '|' + t[1]); this.d.skills.push(t.slice()); added++; }
    if (Number.isFinite(x.start) && x.start > 0 && (!this.d.start || x.start < this.d.start)) { this.d.start = x.start; this.d.months = {}; }
    if (first) this.d.user = x.user;
    if (okPlan && (first || (x.planAt || 0) > (this.d.planAt || 0))) { this.d.plan = x.plan; this.d.planAt = x.planAt || 0; }
    this.save();
    return { added };
  }
}

export function dayStart(t) { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
export function addDays(t, n) { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d.getTime(); }

// Works the schedule out again from the list of results, so two devices always agree.
export function stateOf(events) {
  const s = { reviewed: false, stage: 0, due: null, fixed: false, read: false, tries: 0, clean: 0, first: null };
  for (const [, t, code] of [...events].sort((a, b) => a[1] - b[1])) {
    s.reviewed = true;
    if (code === READ) { s.read = true; continue; }
    s.tries++; if (s.first === null) s.first = code; if (code === CLEAN) s.clean++;
    if (code !== CLEAN) { s.stage = 0; s.fixed = false; s.due = addDays(t, 1); continue; }
    if (s.fixed || (s.due !== null && t < s.due)) continue;     // extra practice before the date changes nothing
    s.stage++;
    if (s.stage > GAPS.length) { s.fixed = true; s.due = null; } else s.due = addDays(t, GAPS[s.stage - 1]);
  }
  return s;
}

const b64 = s => btoa(bytes(s)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function bytes(s) { let o = ''; for (const x of new TextEncoder().encode(s)) o += String.fromCharCode(x); return o; }
const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
