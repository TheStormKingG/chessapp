// Written moves: what each sign means, which moves to ask, and what a wrong answer got wrong. No screens in here.
import { Chess, NAME, side } from './rules.js';

// What each step adds.
export const STEP = [null,
  { name: 'Pieces and pawns', text: 'A letter for the piece, then the square it goes to. A pawn has no letter.', is: /^(?:[KQRBN]?[a-h][1-8])$/ },
  { name: 'Taking', text: 'An x means that the move takes something.', is: /^(?:[KQRBN]x[a-h][1-8]|[a-h]x[a-h][1-8])$/ },
  { name: 'Checks and castling', text: 'A plus sign means check, and a number sign means checkmate. O-O is castling.', is: /^(?:O-O(?:-O)?[+#]?|(?:[KQRBN]?x?|[a-h]x)[a-h][1-8][+#])$/ },
  { name: 'Which one, and new pieces', text: 'An extra letter or number says which piece moves. An equals sign says what a pawn becomes.', is: /^(?:[QRBN](?:[a-h]|[1-8]|[a-h][1-8])x?[a-h][1-8]|(?:[a-h]x)?[a-h][1-8]=[QRBN])[+#]?$/ }];

const pick = (l, r) => l[Math.floor(r() * l.length)];
// One move from his own games of the kind that this step teaches. `not` holds the ones he has just had.
export function findMove(games, step, not = new Set(), random = Math.random) {
  for (let go = 0; go < 80 && games.length; go++) {
    const g = pick(games, random), l = g.moves.split(' '), at = l.map((s, i) => i).filter(i => STEP[step].is.test(l[i]) && !not.has(l[i])); if (!at.length) continue;
    // Different pieces, not one pawn move after another.
    const kinds = [...new Set(at.map(i => /[KQRBN]/.test(l[i][0]) ? l[i][0] : l[i][0] === 'O' ? 'O' : 'p'))], k = pick(kinds, random), n = pick(at.filter(i => (/[KQRBN]/.test(l[i][0]) ? l[i][0] : l[i][0] === 'O' ? 'O' : 'p') === k), random);
    const c = new Chess(); try { for (const s of l.slice(0, n)) c.move(s); const fen = c.fen(), m = c.move(l[n]); if (m.san !== l[n]) continue; return { fen, m, san: m.san, id: `${g.id}:${n}` }; } catch { continue; }
  }
  return null;
}
// The same from the free positions the app carries, for someone with no games yet.
export function bankMove(rows, step, not = new Set(), random = Math.random) {
  for (let go = 0; go < 400; go++) { const r = pick(rows, random), c = new Chess(r[4]), l = c.moves({ verbose: true }).filter(m => STEP[step].is.test(m.san) && !not.has(m.san)); if (l.length) { const m = pick(l, random); return { fen: r[4], m, san: m.san, id: r[0] }; } }
  return null;
}

// Every sign in the move, with its meaning.
export function parts(m) {
  const s = m.san, end = s.endsWith('#') ? [['#', 'checkmate']] : s.endsWith('+') ? [['+', 'check']] : [];
  if (s.startsWith('O-O-O')) return [['O-O-O', 'castling on the queen’s side'], ...end]; if (s.startsWith('O-O')) return [['O-O', 'castling on the king’s side'], ...end];
  const [, piece = '', from, x, to, up] = /^([KQRBN]?)([a-h]?[1-8]?)(x?)([a-h][1-8])(=[QRBN])?/.exec(s), out = [];
  if (piece) out.push([piece, NAME[m.piece]]);
  if (from) out.push([from, piece ? `the ${NAME[m.piece]} ${from.length === 2 ? 'on ' + from : /[a-h]/.test(from) ? `from the ${from} column` : `from row ${from}`}` : `the pawn from the ${from} column`]);
  if (x) out.push(['x', 'takes']); out.push([to, x ? `the ${NAME[m.captured]} on ${to}` : 'the square it goes to']); if (!piece && !from) out[out.length - 1][1] = `a pawn goes to ${to}`;
  if (up) out.push([up, `becomes a ${NAME[m.promotion]}`]); return [...out, ...end];
}

// What is wrong with what he wrote. ok: right. near: the right move with a sign missing or too many.
export function judgeMove(text, q) {
  const { m, san } = q, t = text.trim().replace(/0/g, 'O'); if (t === san) return { ok: true };
  const bare = s => s.replace(/[x+#=]/g, '');
  if (bare(t) === bare(san)) {
    const has = c => san.includes(c), wrote = c => t.includes(c), say = [];
    if (has('x') && !wrote('x')) say.push(`It takes the ${NAME[m.captured]}, so it needs an x.`); if (!has('x') && wrote('x')) say.push('Nothing is taken, so leave out the x.');
    if (has('#') && !wrote('#')) say.push('It is checkmate, so it ends with #.'); else if (has('+') && !wrote('+')) say.push('It gives check, so it ends with +.'); if (!has('+') && !has('#') && /[+#]/.test(t)) say.push('It gives no check, so leave out the last sign.');
    if (has('=') && !wrote('=')) say.push('Put = before the new piece.'); if (!has('=') && wrote('=')) say.push('No pawn becomes a new piece, so leave out the =.');
    return { near: true, say: say.join(' ') || 'The signs are in the wrong order.' };
  }
  if (san.startsWith('O')) return { say: t.startsWith('O') ? `The king went to the ${m.to[0] === 'g' ? 'king’s side, so it is O-O' : 'queen’s side, so it is O-O-O'}.` : `The king and the rook move together. That is castling: ${san}.` };
  if (t.startsWith('O')) return { say: 'This is not castling. Only one piece moves.' };
  const a = /^([KQRBN]?)([a-h]?[1-8]?)x?([a-h][1-8])/.exec(bare(t)), b = /^([KQRBN]?)([a-h]?[1-8]?)x?([a-h][1-8])/.exec(bare(san)); if (!a) return { say: 'That is not a full move. It needs the square the piece goes to.' };
  const say = [];
  if (a[1] !== b[1]) say.push(b[1] ? `The piece that moves is a ${NAME[m.piece]}, so the letter is ${b[1]}.` : 'A pawn moves, and a pawn has no letter of its own.');
  if (a[3] !== b[3]) say.push(`It lands on ${m.to}, not ${a[3]}.`);
  if (a[1] === b[1] && a[3] === b[3] && a[2] !== b[2]) say.push(!b[1] ? `A pawn that takes starts with its own column, ${m.from[0]}.` : b[2] ? `Two ${NAME[m.piece]}s could go to ${m.to}. This one is told apart by ${b[2]}.` : `Only one ${NAME[m.piece]} can go to ${m.to}, so leave out ${a[2]}.`);
  return { say: say.join(' ') || `It is ${san}.` };
}
export const mover = q => side(q.m.color);
