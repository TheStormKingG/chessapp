// Turns engine numbers into the turning point of a game and a plain explanation.
// Every sentence is written only when the board or the engine's own line shows it is true.
import { Chess, VALUE, NAME, side, other, uci, tryPlay, swap, freeCaptures, passTurn, say, playLine, pieceList, cancel } from './rules.js';

// Chance of winning out of 100, from the engine's score (the published Lichess curve).
export function chance(score) {
  if (score.mate != null) return score.mate > 0 ? 100 : 0;
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * score.cp)) - 1);
}
export const flip = s => (s.mate != null ? { mate: -s.mate } : { cp: -s.cp });

export const KINDS = {
  mate: { name: 'Walked into checkmate', habit: 'Before you move, check your king. Can they give check next, and does your king have a way out?' },
  walked: { name: 'Moved a piece where it could be taken', habit: 'Before you let go of a piece, ask who can take it on its new square.' },
  ignored: { name: 'Missed a threat that was already there', habit: 'Before you choose a move, ask what their last move is attacking.' },
  opened: { name: 'Left a piece open to capture', habit: 'Once you pick a move, look at every other piece you own. Can any of them be taken now?' },
  trick: { name: 'Fell for a two-move trick', habit: 'Look at every check and every capture they would have after your move.' },
  missed: { name: 'Missed a winning chance', habit: 'Look at your own checks and captures first, on every move.' },
  pawn: { name: 'Lost a pawn', habit: 'Count the attackers and the defenders before you leave a pawn behind.' },
  slow: { name: 'Position got worse, nothing taken', habit: 'When nothing is being attacked, find your least useful piece and give it a better square.' },
  none: { name: 'No single mistake', habit: '' },
};

// The moves of his that could be the turning point, best candidate first.
// chances[i] = his chance of winning before half-move i.
export function candidates(chances, myTurnAt) {
  const drops = [];
  for (let i = 0; i + 1 < chances.length; i++) if (myTurnAt(i)) drops.push({ i, before: chances[i], drop: chances[i] - chances[i + 1] });
  // The last time a game he could still play fell apart.
  const big = drops.filter(d => d.drop >= 18 && d.before >= 38).reverse();
  const rest = drops.filter(d => d.drop >= 12 && d.before >= 25 && !big.includes(d)).sort((a, b) => b.drop - a.drop);
  return [...big, ...rest].slice(0, 4);
}

const cap = s => s[0].toUpperCase() + s.slice(1);

// Why a move is bad. line = the engine's best answer and what follows. mate = moves until he is mated, if forced.
export function whyBad(fen, u, line, mate, bestInfo) {
  const c = new Chess(fen), me = c.turn(), them = other(me), T = side(them);
  const m = tryPlay(c, u);
  if (!m || !line.length) return { kind: 'slow', text: 'The computer rates this move much lower than the best one.', show: 0 };
  const after = c.fen();
  const rc = new Chess(after), r = tryPlay(rc, line[0]);
  if (!r) return { kind: 'slow', text: 'The computer rates this move much lower than the best one.', show: 0 };
  if (rc.isCheckmate()) return { kind: 'mate', text: `${T} plays ${say(r).replace(', checkmate', '')}, and that is checkmate.`, show: 1 };
  if (mate > 6) return { kind: 'mate', text: `${T} now wins by force, starting with ${say(r)}. Checkmate comes in ${mate} moves at most.`, show: 1 };
  if (mate) return { kind: 'mate', text: `${T} can now force checkmate in ${mate} moves. It starts with ${say(r)}.`, show: Math.min(line.length, mate * 2 - 1) };

  const took = (m.captured ? VALUE[m.captured] : 0) + (m.promotion ? VALUE[m.promotion] - 1 : 0);
  const intro = m.captured ? `You win a ${NAME[m.captured]}, but ` : '';
  const start = s => (intro ? intro + s : cap(s));

  // One move: the answer is a capture that wins at least 2 points, counting what this move had taken.
  if (r.captured && swap(new Chess(after), r) - took >= 2) {
    const canTakeBack = rc.moves({ verbose: true }).some(x => x.to === r.to && x.captured);
    const what = `your ${NAME[r.captured]} on ${r.to}`;
    let text = start(`${T} takes ${what} with the ${NAME[r.piece]} (${r.san}).`);
    text += !canTakeBack ? ` You can't take back.` : VALUE[r.piece] < VALUE[r.captured] - 1 ? ` You can take back, but you only get a ${NAME[r.piece]} for it.` : ` If you take back, ${T} takes again, and you come out behind.`;
    let kind;
    if (r.to === m.to) { kind = 'walked'; }
    else {
      const p = passTurn(fen);
      const was = p && freeCaptures(p).some(x => x.m.to === r.to);
      if (was) { kind = 'ignored'; text += ` That ${NAME[r.captured]} was already under attack before you moved.`; }
      else { kind = 'opened'; if (p) text += ` It was safe before your move, and not after it.`; }
    }
    return { kind, text, show: 1 };
  }

  const L = playLine(after, line);           // counted from their side
  const net = L ? L.net - took : 0;          // points they gain overall
  if (net >= 2) {
    const f = fork(after, line);
    if (f) return { kind: 'trick', text: start(`${T} plays ${say(r)}. ${f}`), show: Math.min(3, line.length) };
    const mine = [...L.won], theirs = [...L.lost, ...(m.captured ? [m.captured] : [])];
    const [a, b] = cancel(mine, theirs);
    if (a.length && !L.promo && !m.promotion) {
      const k = Math.ceil(L.quiet / 2);
      const swapText = b.length ? `you lose ${pieceList(a)} and get only ${pieceList(b)}` : `you lose ${pieceList(a)} for nothing`;
      return { kind: 'trick', text: `${T} plays ${say(r)}. With best play, ${swapText} over the next ${k === 1 ? 'move' : k + ' moves'}.`, show: L.quiet };
    }
    if (L.promo > 0) return { kind: 'trick', text: `${T} plays ${say(r)}. With best play, ${T} gets a new queen or another strong piece from a pawn.`, show: L.quiet };
  }
  if (bestInfo && bestInfo.wins) return { kind: 'missed', text: `This move loses nothing right away. The cost is the chance you passed up.`, show: 1 };
  if (net === 1 && L.won.includes('p')) {
    const [a, b] = cancel(L.won, [...L.lost, ...(m.captured ? [m.captured] : [])]);
    if (a.length === 1 && a[0] === 'p' && !b.length) return { kind: 'pawn', text: `${T} plays ${say(r)}. With best play you lose a pawn, and your position gets harder to hold.`, show: L.quiet };
  }
  return { kind: 'slow', text: `No piece is lost right away. The computer's best answer for ${T} is ${say(r)}, and from there your position gets harder to hold.`, show: 1 };
}

// Their answer attacks two of his pieces with one piece, and the engine's line then takes one of them with it.
function fork(after, line) {
  if (line.length < 3) return null;
  const c = new Chess(after), them = c.turn(), me = other(them);
  const r = tryPlay(c, line[0]); if (!r) return null;
  const hit = [];
  for (const row of c.board()) for (const p of row) {
    if (!p || p.color !== me || !c.attackers(p.square, them).includes(r.to)) continue;
    const guarded = c.attackers(p.square, me).length > 0;
    if (p.type === 'k' || VALUE[p.type] > VALUE[r.piece] || (p.type !== 'p' && !guarded)) hit.push(p);
  }
  if (hit.length < 2) return null;
  if (!tryPlay(c, line[1])) return null;
  const t = tryPlay(c, line[2]);
  if (!t || t.from !== r.to || !t.captured || !hit.some(p => p.square === t.to)) return null;
  hit.sort((a, b) => VALUE[b.type] - VALUE[a.type]);
  const names = hit.map(p => `your ${NAME[p.type]} on ${p.square}`);
  const list = names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  return `That one ${NAME[r.piece]} attacks ${list} at the same time. You can't save everything, and it takes the ${NAME[t.captured]} next.`;
}

// What the best move does. line = engine line starting with it. mate = moves until he mates, if forced.
export function whyBest(fen, line, mate, kind, before, after) {
  const c = new Chess(fen), me = c.turn(), T = side(other(me));
  const m = tryPlay(c, line[0]);
  if (c.isCheckmate()) return { wins: true, text: `${cap(say(m).replace(', checkmate', ''))} is checkmate.` };
  if (mate) return { wins: true, text: `${cap(say(m))} forces checkmate in ${mate} moves.` };
  const out = [`${cap(say(m))}.`];
  let wins = false;
  const p = passTurn(fen);
  const threats = p ? freeCaptures(p) : [];
  if (m.captured && swap(new Chess(fen), m) >= 2) {
    wins = true;
    const back = c.moves({ verbose: true }).some(x => x.to === m.to && x.captured);
    out.push(back ? `${T} can take back, but you gave up only a ${NAME[m.piece]} for the ${NAME[m.captured]}.` : `${T} can't take back, so the ${NAME[m.captured]} is free.`);
  } else {
    const L = playLine(fen, line);
    if (L && L.net >= 2 && !L.promo) {
      const [a, b] = cancel(L.won, L.lost);
      if (a.length) { wins = true; const k = Math.ceil(L.quiet / 2); out.push(`With best play you win ${pieceList(a)}${b.length ? ' for ' + pieceList(b) : ''} over the next ${k === 1 ? 'move' : k + ' moves'}.`); }
    }
  }
  const open = freeCaptures(c.fen());
  const saved = threats.filter(t => !open.some(o => o.m.to === t.m.to));
  if (threats.some(t => t.m.to === m.from) && !open.some(o => o.m.to === m.to)) out.push(`It gets your ${NAME[m.piece]} out of danger.`);
  else if (saved.length && !open.length) out.push(`${T} was threatening your ${NAME[saved[0].m.captured]} on ${saved[0].m.to}, and this stops it.`);
  if (out.length === 1) {
    const L = line.length > 1 ? playLine(c.fen(), line.slice(1)) : null;
    const took = (m.captured ? VALUE[m.captured] : 0);
    if (kind === 'mate') out.push('It avoids the checkmate.');
    else if (['walked', 'ignored', 'opened'].includes(kind) && !open.length) out.push(`After it, ${T} has no capture that wins a piece.`);
    else if (['trick', 'pawn'].includes(kind) && L && L.net - took <= 0) out.push('With best play after it, you lose nothing.');
    else if (before != null) out.push(`It keeps your chances at about ${before} in 100. Your game move left you ${after}.`);
  }
  return { wins, text: out.join(' ') };
}
