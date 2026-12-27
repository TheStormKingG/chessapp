// How he is doing on each idea, and which drill comes next. No screen and no network in here, so tools/learners.mjs can test it with pretend learners.
// Everything is worked out again from the list of answers, so the phone and the computer always agree.
//
// One answer: [drill id, time, idea, how, difficulty, code, hints, misses, milliseconds, new]
//   how  'win' find the winning move, 'hold' find a move that keeps everything, 'safe' is this move safe, 'loss' his own lost game again
//   code 2 right first time with no help, 1 right after a hint or a wrong try, 0 shown or wrong
//   new  1 a position he had not seen before, 0 a repeat. Only new positions count as proof.
import { dayStart, DAY } from './store.js';

export const DRILLED = ['force', 'threat', 'count', 'fork', 'guard', 'loose', 'king', 'backrank', 'finish'];
export const SIZE = 8, ENOUGH = 8, TREND = 24;          // drills a day, answers needed to judge an idea, answers needed to see a change
const FIRST = 850, EASY = 150;                          // where he starts, and how far below his level a drill is picked (about 7 in 10 right)
const PATTERN = ['lead', 'next', 'lead', 'check', 'lead', 'next', 'lead', 'check'];

const isNew = t => t[9] === 1 && t[3] !== 'loss', worth = t => (t[5] === 2 ? 1 : 0);       // only a first try with no help is proof
// How often someone at level `a` gets a drill of difficulty `d` right. A yes or no question can be guessed.
export const odds = (a, d, how) => { const p = 1 / (1 + 10 ** ((d - a) / 400)); return how === 'safe' ? 0.35 + 0.65 * p : p; };

// His level on one idea after each answer.
export function level(list, from = FIRST) {
  let a = from; list.forEach((t, i) => { a += (i < 8 ? 70 : 45) * (worth(t) - odds(a, t[4], t[3])); a = Math.max(450, Math.min(1700, a)); });
  return a;
}
// The level that fits a stretch of answers best, whatever came before it.
function fit(list, mid) {
  let best = mid, top = -Infinity;
  for (let a = 400; a <= 1800; a += 20) {
    let s = -((a - mid) ** 2) / (2 * 300 ** 2);
    for (const t of list) { const p = odds(a, t[4], t[3]), w = worth(t); s += w * Math.log(p) + (1 - w) * Math.log(1 - p); }
    if (s > top) { top = s; best = a; }
  }
  return best;
}

// How much a stretch of answers can tell about his level. Yes or no questions tell less, because they can be guessed.
function told(list, a) { let n = 1 / 300 ** 2; for (const t of list) { const q = 1 / (1 + 10 ** ((t[4] - a) / 400)), p = odds(a, t[4], t[3]), up = (t[3] === 'safe' ? 0.65 : 1) * q * (1 - q) * Math.LN10 / 400; n += up * up / (p * (1 - p)); } return n; }

// Everything known about each idea. games = finished games, newest first: { end, result, idea }.
export function standingOf(tries, games, focus = null) {
  const by = Object.fromEntries(DRILLED.map(i => [i, []])), all = [...tries].sort((a, b) => a[1] - b[1]);
  for (const t of all) if (isNew(t)) by[t[2]]?.push(t);
  const losses = games.filter(g => g.result === 'loss' && g.idea), weight = {}; let sum = 0;
  losses.forEach((g, i) => { const w = 0.96 ** i; weight[g.idea] = (weight[g.idea] || 0) + w; sum += w; });       // newer losses weigh more
  const top = Math.max(1e-9, ...DRILLED.map(i => (weight[i] || 0) / (sum || 1)));
  const known = DRILLED.filter(i => by[i].length >= 5).map(i => level(by[i])), base = known.length ? known.reduce((a, b) => a + b, 0) / known.length : FIRST;
  const out = {};
  for (const i of DRILLED) {
    const l = by[i], n = l.length, a = level(l, l.length ? FIRST : base), last = l.slice(-8), right = last.filter(t => t[5] === 2).length;
    const count = x => x.filter(g => g.idea === i).length, ten = losses.slice(0, 10), before = losses.slice(10, 20);
    const g = { all: count(losses), of: losses.length, ten: count(ten), tenOf: ten.length, before: count(before), beforeOf: before.length };
    let state = 'early'; if (n >= ENOUGH) state = a >= 1150 && right >= 6 && g.ten <= 2 ? 'solid' : a < 1000 || right <= 4 ? 'work' : 'fair';
    let trend = 'early', change = 0;
    if (n >= TREND) {
      const k = Math.min(24, Math.floor(n / 2)), old = l.slice(-2 * k, -k), late = l.slice(-k), mid = fit(l.slice(-2 * k), 950), sure = Math.max(110, 1.7 * Math.sqrt(1 / told(old, mid) + 1 / told(late, mid)));
      change = fit(late, mid) - fit(old, mid); trend = change >= sure ? 'up' : change <= -sure ? 'down' : 'flat';      // a change has to be bigger than luck would explain
    }
    const need = (0.55 * ((weight[i] || 0) / (sum || 1)) / top + 0.45 * Math.max(0, Math.min(1, (1300 - a) / 600))) * (state === 'solid' ? 0.4 : 1);
    out[i] = { id: i, n, level: a, last: last.length, right, state, trend, change, games: g, need, at: n ? l[n - 1][1] : 0, stuck: n >= TREND && trend !== 'up' && state === 'work' };
  }
  return out;
}

// A review can set these without a new version of the app. Anything it doesn't know is left out.
export function cleanFocus(f, now = Date.now()) {
  if (!f || !(f.until > now) || !(f.at > 0)) return null;
  const ok = i => DRILLED.includes(i), list = v => (Array.isArray(v) ? v.filter(ok) : []), start = {};
  for (const [k, v] of Object.entries(f.start || {})) if (ok(k) && v >= 500 && v <= 1600) start[k] = +v;
  return { lead: ok(f.lead) ? f.lead : null, also: list(f.also), rest: list(f.rest).filter(i => i !== f.lead), start, size: f.size >= 4 && f.size <= 20 ? Math.round(f.size) : null, note: typeof f.note === 'string' ? f.note.slice(0, 400) : '', at: f.at, until: f.until };
}

export const todays = (tries, now = Date.now()) => tries.filter(t => t[3] !== 'loss' && t[1] >= dayStart(now)).sort((a, b) => a[1] - b[1]);
export const sizeOf = focus => focus?.size || SIZE;
const missed = t => t[5] < 2;

// The next drill, or null when the bank is empty. bank = [{ id, idea, how, d }].
// It is worked out fresh after each answer, so a miss or a good run changes what comes next.
export function choose(tries, games, bank, focus = null, now = Date.now()) {
  const S = standingOf(tries, games, focus), day = todays(tries, now), at = day.length, last = day[at - 1], back = day[at - 2];
  const rest = new Set(focus?.rest || []), has = new Set(bank.map(b => b.idea)), can = DRILLED.filter(i => has.has(i) && !rest.has(i)); if (!can.length) return null;
  const order = [...can].sort((a, b) => S[b].need - S[a].need || DRILLED.indexOf(a) - DRILLED.indexOf(b));
  for (const i of [...(focus?.also || [])].reverse()) if (can.includes(i)) { order.splice(order.indexOf(i), 1); order.unshift(i); }
  if (focus?.lead && can.includes(focus.lead)) { order.splice(order.indexOf(focus.lead), 1); order.unshift(focus.lead); }
  const lead0 = order[0]; let why = null, idea = null, moved = null;
  // Three right in a row on an idea today: the rest of today goes to the next one.
  const won = i => { const l = day.filter(t => t[2] === i); return l.length >= 3 && l.slice(-3).every(t => !missed(t)); };
  const live = order.filter(i => !won(i)); if (live.length && live[0] !== lead0) moved = lead0;
  const line = live.length ? live : order;
  if (at >= 2 && missed(back) && last[2] !== back[2] && can.includes(back[2])) { idea = back[2]; why = 'again'; }        // one other drill in between, then the same idea a step easier
  if (!idea) {
    const slot = PATTERN[at % PATTERN.length];
    if (slot === 'check') {
      const rare = line.filter(i => i !== line[0] && i !== last?.[2]).sort((a, b) => (S[a].n >= ENOUGH) - (S[b].n >= ENOUGH) || (S[a].n >= ENOUGH ? S[a].at - S[b].at : S[b].need - S[a].need))[0];
      if (rare) { idea = rare; why = S[rare].n < ENOUGH ? 'test' : S[rare].state === 'solid' ? 'keep' : 'turn'; }
    }
    if (!idea) { idea = slot === 'next' && line[1] ? line[1] : line[0]; why = idea === line[0] ? (moved ? 'moved' : 'lead') : 'next'; }
    if (idea === last?.[2] && missed(last) && line.length > 1) { idea = line.find(i => i !== idea); why = 'next'; }          // never the same idea straight after a miss
  }
  const s = S[idea], given = focus?.start?.[idea], since = given ? tries.filter(t => t[2] === idea && isNew(t) && t[1] > focus.at) : [];
  const mine = given ? level(since, given) : s.level;
  const want = mine - (why === 'again' ? EASY * 2 : s.stuck ? EASY + 100 : EASY);
  const seen = new Set(tries.map(t => t[0])), pool = bank.filter(b => b.idea === idea), left = pool.filter(b => !seen.has(b.id));
  const recent = tries.filter(t => t[2] === idea && t[3] !== 'loss').sort((a, b) => a[1] - b[1]).slice(-4).map(t => t[3]);
  // Close in difficulty first, then the kind of question he has had least of lately.
  const cost = b => Math.abs(b.d - want) + 70 * recent.filter(h => h === b.how).length + (b.n % 97) / 10;
  let from = left; if (!from.length) { const old = new Map(tries.map(t => [t[0], t[1]])); from = [...pool].sort((a, b) => old.get(a.id) - old.get(b.id)).slice(0, 10); }
  const pick = from.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  const before = tries.filter(t => t[2] === idea && t[3] !== 'loss').sort((a, b) => b[1] - a[1])[0], step = !before ? '' : pick.d - before[4] >= 60 ? 'harder' : before[4] - pick.d >= 60 ? 'easier' : '';
  return { pick, idea, why, moved, step, stuck: s.stuck, fresh: left.length > 0, set: focus?.lead === idea && why === 'lead', want: Math.round(want), left: left.length };
}
export { DAY };
