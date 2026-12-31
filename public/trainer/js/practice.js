// What the four short drills keep, and what comes next in each. No screens in here.
// One finished exercise: [drill, time, item, how, level, code, right, out of, milliseconds, what he missed]
//   drill  'square' a round of squares, 'move' a round of written moves, 'memory' one position, 'opening' one line
//   code   2 all right first time with no help, 1 mostly right or with help, 0 not yet
import { stateOf, dayStart, CLEAN } from './store.js';

export const SKILLS = ['square', 'move', 'memory', 'opening'];
export const DAILY = { square: 10, move: 10, memory: 2, opening: 2 };         // about ten minutes for all four
const whole = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;
export const okSkill = t => Array.isArray(t) && t.length === 10 && SKILLS.includes(t[0]) && whole(t[1], 1, 1e14) && /^[A-Za-z0-9:_-]{1,40}$/.test(t[2]) && /^[a-z]{2,10}$/.test(t[3]) && whole(t[4], 0, 3500) && whole(t[5], 0, 2)
  && whole(t[6], 0, 99) && whole(t[7], 1, 99) && t[6] <= t[7] && whole(t[8], 0, 36e5) && typeof t[9] === 'string' && /^[A-Za-z0-9+#= -]{0,200}$/.test(t[9]);
// Makes a row that is always fit to save.
export const skillRow = (drill, item, how, level, code, right, of, ms, missed = []) => [drill, Date.now(), item, how, Math.round(level), code, Math.max(0, Math.min(right, of)), of, Math.max(0, Math.min(36e5, Math.round(ms))), missed.join(' ').slice(0, 200).trim()];

const of = (rows, drill) => rows.filter(t => t[0] === drill).sort((a, b) => a[1] - b[1]);
// How much of today's share is done. Squares and moves count questions, the other two count positions and lines.
export function todaysShare(rows, now = Date.now()) {
  const day = dayStart(now), out = {};
  for (const k of SKILLS) { const l = rows.filter(t => t[0] === k && t[1] >= day), n = k === 'square' || k === 'move' ? l.reduce((a, t) => a + t[7], 0) : l.length; out[k] = { n, need: DAILY[k], done: n >= DAILY[k] }; }
  return out;
}

// When a position or a line comes back: 3, 7 and 21 days after a clean one, and the next day after a miss, like his own mistakes.
export const itemState = (rows, drill, item) => stateOf(rows.filter(t => t[0] === drill && t[2] === item).map(t => [t[2], t[1], t[5]]));
export function dueItems(rows, drill, now = Date.now()) {
  return [...new Set(rows.filter(t => t[0] === drill).map(t => t[2]))].map(item => ({ item, s: itemState(rows, drill, item) })).filter(x => x.s.due !== null && x.s.due <= now).sort((a, b) => a.s.due - b.s.due);
}

// Squares he has missed lately, the most missed first.
export function weakSquares(rows) {
  const n = {}; for (const t of of(rows, 'square').slice(-12)) for (const q of t[9].split(' ')) if (/^[a-h][1-8]$/.test(q)) n[q] = (n[q] || 0) + 1;
  return Object.entries(n).sort((a, b) => b[1] - a[1]).map(e => e[0]);
}

// Written moves grow in four steps. Two good rounds in a row move him up, two poor ones move him down.
export const STEPS = 4;
export function moveStep(rows) {
  let step = 1, run = 0;
  for (const t of of(rows, 'move')) { if (t[4] !== step) continue; const p = t[6] / t[7]; run = p >= .9 ? Math.max(1, run + 1) : p <= .5 ? Math.min(-1, run - 1) : 0; if (run >= 2 && step < STEPS) { step++; run = 0; } else if (run <= -2 && step > 1) { step--; run = 0; } }
  return step;
}

// How many pieces the next new position has. It starts small, grows with every full board, and steps back after a hard one.
export const FEWEST = 5, MOST = 30;
export function memorySize(rows) {
  let n = FEWEST;
  for (const t of of(rows, 'memory')) if (t[3] === 'new') { if (t[5] === CLEAN) n += n < 14 ? 2 : 1; else if (t[6] / t[7] < .6) n -= 1; n = Math.max(FEWEST, Math.min(MOST, n)); }
  return n;
}
