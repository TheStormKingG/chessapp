// The drill bank: fresh positions the engine has checked, and the plain words about why each one was picked and how he is doing.
import { Chess, tryPlay } from './rules.js';
import { whyBad, whyBest } from './facts.js';
import { IDEAS } from './ideas.js';
import { ENOUGH, TREND, DRILLED } from './progress.js';

const q = id => `“${IDEAS[id].name}”`, n_ = (n, w) => `${n} ${w}${n === 1 ? '' : w.endsWith('s') ? 'es' : 's'}`;
const san = (fen, u) => tryPlay(new Chess(fen), u).san, list = s => (s ? s.split(' ') : []);

export class Bank {
  constructor(file) { this.raw = file.drills; this.rows = new Map(file.drills.map(r => [r[0], r])); this.list = file.drills.map((r, n) => ({ id: r[0], idea: r[1], how: r[2], d: r[3], n })); this.made = new Map(); }
  // The same shape as one of his own losses, so the drill screen and every explanation work on it.
  get(id) {
    if (this.made.has(id)) return this.made.get(id); const r = this.rows.get(id); if (!r) return null;
    const [, idea, how, d, fen, ask, real, last, ok, played, good, bad, mateIn, mateBy, before, after, tl, tm, ol, om, proof] = r, G = list(good), B = list(bad), info = whyBest(fen, G, mateIn || null), w = whyBad(fen, played, B, mateBy || null, info);
    const x = { id, drill: true, how, ask, real: !!real, d, fen, color: fen.split(' ')[1], last: last ? { from: last.slice(0, 2), to: last.slice(2, 4), san: last.slice(5) } : null, played: { u: played, san: san(fen, played) }, best: { u: G[0], san: san(fen, G[0]) }, ok: list(ok), mateIn: mateIn || null, before, after,
      kind: w.kind, mateBy: mateBy || null, bad: { text: w.text, line: B, show: w.show }, good: { text: whyBest(fen, G, mateIn || null, w.kind).text, line: G }, more: { v: 1, threat: tl ? { line: list(tl), mate: tm || null } : null, ours: ol ? { line: list(ol), mate: om || null } : null }, proof: list(proof), train: idea };
    this.made.set(id, x); return x;
  }
}

// Why he got this drill. c comes from choose(), S from standingOf() before he answered.
export function reason(c, S) {
  const i = c.idea, s = S[i], g = s.games, out = [];
  const facts = [g.all ? `it was behind ${g.all} of the ${n_(g.of, 'loss')} I have checked` : '', s.n >= ENOUGH ? `you got ${s.right} of your last ${s.last} new drills on it right first time` : ''].filter(Boolean).join(', and ');
  if (c.why === 'again') out.push(`You missed one on ${q(i)} a moment ago, so here is another, a step easier.`);
  else if (c.why === 'test') out.push(`I have not seen enough of you on ${q(i)} yet. This one is a check.`);
  else if (c.why === 'keep') out.push(`You are doing well on ${q(i)}. This one checks that it stays that way.`);
  else if (c.why === 'turn') out.push(`${q(i)} has not come up for a while, so it gets a turn.`);
  else if (c.moved) out.push(`You got your last three on ${q(c.moved)} right, so today moved on to ${q(i)}.`);
  else if (c.set) out.push(`${q(i)} is the main idea I set for you, so it comes up most.`);
  else out.push(`${q(i)} is ${c.why === 'lead' ? 'your main idea right now' : 'next on your list'}${facts ? `: ${facts}` : ''}.`);
  if (c.stuck && c.why !== 'again') out.push('It has not moved for a while, so these are easier for now. Read its lesson again before the next one.');
  else if (c.step && c.why !== 'again') out.push(`It is a step ${c.step} than your last one on this idea.`);
  if (!c.fresh) out.push('You have seen this position before, because I am out of new ones on this idea. It does not count toward your progress.');
  return out.join(' ');
}

const LABEL = { work: 'Needs work', fair: 'Coming along', solid: 'Holding up', early: 'Too early to say' };
export const ORDER = ['work', 'fair', 'solid', 'early'];
export function report(S, tries) {
  const out = ORDER.map(k => ({ key: k, title: LABEL[k], items: [] }));
  for (const i of [...DRILLED].sort((a, b) => S[b].need - S[a].need)) {
    const s = S[i], g = s.games, words = [];
    if (s.n < ENOUGH) words.push(s.n ? `${n_(s.n, 'new drill')} so far. I need ${ENOUGH} to judge.` : `No drills yet. I need ${ENOUGH} to judge.`);
    else words.push(`${s.right} of your last ${s.last} new drills right first time.`);
    if (s.n >= ENOUGH && s.n < TREND) words.push(`${n_(TREND - s.n, 'more drill')} before I can say if it is improving.`);
    if (g.tenOf >= 5 && (g.ten || g.all)) words.push(`Behind ${g.ten} of your last ${g.tenOf} losses${g.beforeOf >= 10 ? `, and ${g.before} of the ${g.beforeOf} before those` : ''}.`);
    out[ORDER.indexOf(s.state)].items.push({ id: i, name: IDEAS[i].name, trend: s.trend, tag: { up: 'Getting better', down: 'Slipping', flat: 'No clear change' }[s.trend] || '', text: words.join(' '), dots: tries.filter(t => t[2] === i && t[9] === 1).sort((a, b) => a[1] - b[1]).slice(-8).map(t => t[5]), need: s.need });
  }
  return out.filter(o => o.items.length);
}
