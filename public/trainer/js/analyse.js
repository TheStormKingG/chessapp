// Checks one lost game and builds its drill.
import { Chess, uci, side, other, passTurn } from './rules.js';
import { chance, flip, candidates, whyBad, whyBest } from './facts.js';

export const FIRST_PASS = 60000, CONFIRM = 900000, ANSWER = 450000;
export const GOOD = 7, CLOSE = 14;       // points out of 100 below the best move

const over = c => (c.isCheckmate() ? { mate: -0.5 } : c.isGameOver() ? { cp: 0 } : null);   // for the side to move
export const toChance = s => (s.mate != null ? (s.mate > 0 ? 100 : 0) : chance(s));

export async function scoreAfter(engine, fen, u, opt) {
  const c = new Chess(fen); c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  const end = over(c);
  if (end) return { chance: 100 - toChance(end), line: [], mate: null, won: c.isCheckmate() };
  const [r] = await engine.search(c.fen(), opt);
  return { chance: 100 - toChance(r), line: r.pv, mate: r.mate > 0 ? r.mate : null, wonIn: r.mate < 0 ? -r.mate : null };
}

// The engine sometimes stops its line early. Let it carry on until the position settles.
async function extend(engine, fen, line, opt = {}, want = 12) {
  const c = new Chess(fen), out = [];
  const add = pv => { for (const u of pv) { if (out.length >= want || c.isGameOver()) return; try { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return; } out.push(u); } };
  add(line);
  for (let i = 0; i < 6 && out.length < want && !c.isGameOver(); i++) { const n = out.length; const [r] = await engine.search(c.fen(), { nodes: 100000, ...opt }); if (r) add(r.pv); if (out.length === n) break; }
  return out;
}
const afterMove = (fen, u) => { const c = new Chess(fen); c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); return c.fen(); };

// Extra looks for the explanations: what the other side threatened before his move, and what the better move threatens.
export async function lookMore(engine, x) {
  const more = { v: 1 }, look = async fen => { const p = passTurn(fen); if (!p) return null; const [r] = await engine.search(p, { nodes: 150000 }); return r ? { line: r.pv.length > 5 ? r.pv.slice(0, 8) : await extend(engine, p, r.pv, {}, 6), mate: r.mate > 0 ? r.mate : null } : null; };
  more.threat = await look(x.fen); more.ours = await look(afterMove(x.fen, x.best.u));
  return more;
}

export async function analyse(engine, game, progress = () => {}) {
  const pgn = new Chess(); pgn.loadPgn(game.pgn);
  const moves = pgn.history({ verbose: true });
  const me = game.color;
  const clocks = [...game.pgn.matchAll(/\[%clk (\d+):(\d+):([\d.]+)\]/g)].map(x => +x[1] * 3600 + +x[2] * 60 + +x[3]);
  const base = { id: game.id, url: game.url, end: game.end, color: me, opp: game.opp, oppRating: game.oppRating, rating: game.rating, how: game.how, moves: Math.ceil(moves.length / 2) };
  if (moves.length < 4) return { ...base, kind: 'none', note: 'The game ended before it got going.' };

  const chances = [];
  for (let i = 0; i <= moves.length; i++) {
    const fen = i < moves.length ? moves[i].before : moves[i - 1].after;
    const end = i === moves.length ? over(new Chess(fen)) : null;
    const s = end || (await engine.search(fen, { nodes: FIRST_PASS, fresh: i === 0 }))[0];
    const w = toChance(s), turn = fen.split(' ')[1];
    chances.push(turn === me ? w : 100 - w);
    progress((i + 1) / (moves.length + 1) * 0.85);
  }
  const cands = candidates(chances, i => moves[i].color === me);
  const spare = chances[chances.length - 1];
  for (const cand of cands) {
    const m = moves[cand.i], fen = m.before;
    const top = await engine.search(fen, { nodes: CONFIRM, lines: 4, fresh: true });
    const before = toChance(top[0]);
    const bad = await scoreAfter(engine, fen, uci(m), { nodes: ANSWER });
    progress(0.95);
    if (before - bad.chance < Math.max(15, CLOSE + 1) || before < 25 || top[0].pv[0] === uci(m)) continue;
    const winMate = top[0].mate > 0 ? top[0].mate : null;
    if (!bad.mate) bad.line = await extend(engine, afterMove(fen, uci(m)), bad.line);
    if (!winMate) top[0].pv = await extend(engine, fen, top[0].pv);
    const why = whyBad(fen, uci(m), bad.line, bad.mate, whyBest(fen, top[0].pv, winMate));
    const best = whyBest(fen, top[0].pv, winMate, why.kind, Math.round(before), Math.round(bad.chance));
    const bc = new Chess(fen); const bm = bc.move({ from: top[0].pv[0].slice(0, 2), to: top[0].pv[0].slice(2, 4), promotion: top[0].pv[0][4] });
    const prev = moves[cand.i - 1];
    progress(1);
    return {
      ...base, kind: why.kind, ply: cand.i, no: Math.floor(cand.i / 2) + 1, fen,
      last: prev ? { from: prev.from, to: prev.to, san: prev.san } : null,
      played: { u: uci(m), san: m.san }, best: { u: uci(bm), san: bm.san },
      ok: top.filter(l => before - toChance(l) <= GOOD).map(l => l.pv[0]),
      mateIn: winMate, before: Math.round(before), after: Math.round(bad.chance),
      bad: { text: why.text, line: bad.line.slice(0, 12), show: why.show }, good: { text: best.text, line: top[0].pv.slice(0, 12) },
      clock: clocks[cand.i] ?? null, used: cand.i >= 2 && clocks[cand.i - 2] != null ? Math.max(0, Math.round((clocks[cand.i - 2] - clocks[cand.i]) * 10) / 10) : null,
    };
  }
  progress(1);
  const s = Math.round(spare), stood = s >= 85 ? 'you were winning' : s >= 62 ? 'you were better' : s >= 39 ? 'the game was about level' : s >= 16 ? 'you were worse' : 'you were losing';
  const note = game.how === 'timeout' ? `You ran out of time. When your clock hit zero, ${stood}.`
    : game.how === 'abandoned' ? `Chess.com ended the game because you left or lost your connection. At that point ${stood}.`
    : game.how === 'resigned' && s >= 30 ? `You resigned, but the game was not lost yet.`
    : `There was no single big mistake. The game slipped away a little at a time.`;
  return { ...base, kind: 'none', note, finalFen: moves[moves.length - 1].after };
}

// Judge the move he tries on the board.
export async function judge(engine, drill, u) {
  if (u === drill.best.u) return { verdict: 'best', chance: drill.before };
  if (drill.ok.includes(u)) return { verdict: 'good', chance: null };
  if (u === drill.played.u) return { verdict: 'same', chance: drill.after, why: { ...drill.bad, kind: drill.kind, mate: /checkmate/i.test(drill.bad.text) ? 1 : null } };
  const r = await scoreAfter(engine, drill.fen, u, { nodes: ANSWER, urgent: true });
  const down = drill.before - r.chance;
  if (r.won || down <= GOOD) return { verdict: 'good', chance: Math.round(r.chance) };
  if (down <= CLOSE) return { verdict: 'close', chance: Math.round(r.chance) };
  if (!r.mate) r.line = await extend(engine, afterMove(drill.fen, u), r.line, { urgent: true });
  const why = whyBad(drill.fen, u, r.line, r.mate, whyBest(drill.fen, drill.good.line, drill.mateIn));
  return { verdict: 'wrong', chance: Math.round(r.chance), why: { ...why, mate: r.mate, line: r.line.slice(0, 12) } };
}
