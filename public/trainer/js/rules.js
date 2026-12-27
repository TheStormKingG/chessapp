// Chess facts worked out from the rules alone. No engine and no guessing in here.
import { Chess } from '../vendor/chess.js';
export { Chess };

export const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
export const side = c => (c === 'w' ? 'White' : 'Black');
export const other = c => (c === 'w' ? 'b' : 'w');
export const uci = m => m.from + m.to + (m.promotion || '');

export function play(chess, u) {
  return chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
}
export function tryPlay(chess, u) {
  try { return play(chess, u); } catch { return null; }
}

// Every legal capture on one occupied square. Asking only the pieces that attack it is far quicker than listing all moves.
export function onto(chess, sq) {
  return chess.attackers(sq, chess.turn()).flatMap(a => chess.moves({ square: a, verbose: true })).filter(x => x.to === sq && x.captured);
}

// Points won by a capture if both sides then keep taking on that square as well as they can.
// Uses legal moves, so pinned pieces count as pinned.
export function swap(chess, m) {
  let gain = m.captured ? VALUE[m.captured] : 0;
  if (m.promotion) gain += VALUE[m.promotion] - 1;
  chess.move(m);
  const back = onto(chess, m.to);
  let best = 0;
  if (back.length) {
    back.sort((a, b) => VALUE[a.piece] - VALUE[b.piece]);
    best = Math.max(0, swap(chess, back[0]));
  }
  chess.undo();
  return gain - best;
}

// Captures that win 2 or more points for the side to move, best first.
const seen = new Map();      // the same positions are asked about many times over
export function freeCaptures(fen) {
  if (seen.has(fen)) return seen.get(fen);
  const c = new Chess(fen);
  const l = c.moves({ verbose: true })
    .filter(m => m.captured)
    .map(m => ({ m, gain: swap(c, m) }))
    .filter(x => x.gain >= 2)
    .sort((a, b) => b.gain - a.gain);
  if (seen.size > 400) seen.clear();
  seen.set(fen, l);
  return l;
}

export function material(chess, color) {
  let n = 0;
  for (const row of chess.board()) for (const p of row) if (p && p.color === color && p.type !== 'k') n += VALUE[p.type];
  return n;
}

// The same position with the other side to move: "what are they threatening right now?"
export function passTurn(fen) {
  const p = fen.split(' ');
  if (new Chess(fen).inCheck()) return null;
  p[1] = other(p[1]); p[3] = '-';
  const f = p.join(' ');
  try { new Chess(f); return f; } catch { return null; }
}

// Say a move in words, with the usual short form after it.
export function say(m) {
  const end = m.san.includes('#') ? ', checkmate' : m.san.includes('+') ? ', check' : '';
  if (m.san.startsWith('O-O-O')) return `castling on the queen's side${end} (${m.san})`;
  if (m.san.startsWith('O-O')) return `castling on the king's side${end} (${m.san})`;
  const how = m.captured ? ` takes ${NAME[m.captured]} on ${m.to}` : ` to ${m.to}`;
  const up = m.promotion ? `, becoming a ${NAME[m.promotion]}` : '';
  return `${NAME[m.piece]}${how}${up}${end} (${m.san})`;
}

// Play a line out and list what each side loses, stopping where no capture is left hanging.
// Returns null if any move in the line is not legal.
export function playLine(fen, line, max = 12) {
  const c = new Chess(fen), me = c.turn();
  const steps = [];
  for (const u of line.slice(0, max)) {
    const m = tryPlay(c, u);
    if (!m) break;
    steps.push(m);
  }
  if (!steps.length) return null;
  // Cut back to a quiet point: the side to move there must have no capture that wins 2 or more,
  // and the last move played must not be a capture that can be taken back.
  let n = steps.length;
  while (n > 0) {
    const last = steps[n - 1];
    const now = new Chess(last.after);
    const open = now.moves({ verbose: true }).some(m => m.captured && swap(now, m) >= 1);
    if (!open) break;
    n--;
  }
  const lost = [], won = [];
  let promo = 0;
  for (const m of steps.slice(0, n)) {
    if (m.captured) (m.color === me ? won : lost).push(m.captured);
    if (m.promotion) promo += (m.color === me ? 1 : -1) * (VALUE[m.promotion] - 1);
  }
  const sum = a => a.reduce((t, p) => t + VALUE[p], 0);
  return { me, steps, quiet: n, lost, won, promo, net: sum(won) - sum(lost) + promo, mate: new Chess(steps[steps.length - 1].after).isCheckmate() };
}

const COUNT = ['no', 'a', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
export function pieceList(list) {
  const by = {};
  for (const p of list) by[p] = (by[p] || 0) + 1;
  const parts = ['q', 'r', 'b', 'n', 'p'].filter(p => by[p]).map(p => (by[p] === 1 ? 'a ' + NAME[p] : COUNT[by[p]] + ' ' + NAME[p] + 's'));
  return parts.length < 2 ? parts.join('') : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1];
}
// Take away what both sides lost alike, so "a queen and a pawn for a queen" reads "a pawn".
export function cancel(a, b) {
  const x = [...a], y = [...b];
  for (const p of [...x]) { const i = y.indexOf(p); if (i >= 0) { y.splice(i, 1); x.splice(x.indexOf(p), 1); } }
  return [x, y];
}
