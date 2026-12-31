// Positions to remember: which ones, how the pieces hang together, and how close the rebuilt board is. No screens in here.
import { Chess, NAME, VALUE, side } from './rules.js';
const pick = (l, r) => l[Math.floor(r() * l.length)], count = fen => (fen.split(' ')[0].match(/[a-z]/gi) || []).length;
const F = 'abcdefgh', far = (a, b) => [Math.abs(F.indexOf(a[0]) - F.indexOf(b[0])), Math.abs(a[1] - b[1])];

// The board of one of his games after `ply` moves.
function boardAt(g, ply) { const c = new Chess(); let m = null; for (const s of g.moves.split(' ').slice(0, ply)) m = c.move(s); return { fen: c.fen(), last: m && { from: m.from, to: m.to, san: m.san, color: m.color } }; }
export function recallAt(games, id) { const [gid, ply] = id.split(':'), g = games.find(x => x.id === gid); if (!g || !(+ply > 0)) return null; try { return { id, ...boardAt(g, +ply), game: g, ply: +ply, n: count(boardAt(g, +ply).fen) }; } catch { return null; } }

// A quiet moment from one of his finished games with about `size` pieces left: no check, and nothing just taken.
export function findRecall(games, size, seen = new Set(), random = Math.random) {
  const used = new Set([...seen].map(i => i.split(':')[0]));
  for (const slack of [1, 2, 4, 32]) for (let go = 0; go < 60 && games.length; go++) {
    const g = pick(games, random); if (used.has(g.id) && go < 40) continue;
    const l = g.moves.split(' '), took = l.filter(s => s.includes('x')).length; if (32 - took > size + slack) continue;            // it never gets that empty
    const c = new Chess(), ok = []; try { l.forEach((s, i) => { const m = c.move(s), n = count(c.fen()); if (i >= 11 && !m.captured && !m.promotion && Math.abs(n - size) <= slack && !c.inCheck() && !c.isGameOver()) ok.push(i + 1); }); } catch { continue; }
    if (ok.length) return recallAt(games, `${g.id}:${pick(ok, random)}`);
  }
  return null;
}
export function bankRecall(rows, size, seen = new Set(), random = Math.random) {
  const l = rows.filter(r => !seen.has(r[0])).map(r => ({ r, off: Math.abs(count(r[4]) - size) })), low = Math.min(...l.map(x => x.off)), r = pick(l.filter(x => x.off <= low + 1), random).r;
  return { id: r[0], fen: r[4], last: null, game: null, n: count(r[4]) };
}

const list = l => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]);
const names = ps => { const by = {}; for (const p of ps) (by[p.type] ||= []).push(p.square); return ['k', 'q', 'r', 'b', 'n', 'p'].filter(t => by[t]).map(t => `${NAME[t]}${by[t].length > 1 ? 's' : ''} ${list(by[t].sort())}`); };
// A handful of groups in place of many single pieces: a king with its cover, pawns that touch, and pieces that belong together.
export function groups(fen) {
  const c = new Chess(fen), all = c.board().flat().filter(Boolean), left = new Set(all), out = [], put = (text, ps) => { ps.forEach(p => left.delete(p)); out.push({ text, squares: ps.map(p => p.square) }); };
  for (const w of ['w', 'b']) {
    const home = w === 'w' ? 1 : 8, up = w === 'w' ? 1 : -1, K = all.find(p => p.type === 'k' && p.color === w), f = F.indexOf(K.square[0]), who = side(w);
    if (+K.square[1] !== home || (f > 2 && f < 6)) continue;
    const near = all.filter(p => p.color === w && p !== K && ((p.type === 'p' && Math.abs(F.indexOf(p.square[0]) - f) <= 1 && [home + up, home + 2 * up].includes(+p.square[1])) || (p.type === 'p' && f === 7 && p.square[0] === 'f' && +p.square[1] === home + up) || (p.type === 'r' && +p.square[1] === home && Math.abs(F.indexOf(p.square[0]) - f) === 1)));
    if (near.length >= 2) put(`${who}’s king and its cover: ${list(names([K, ...near]))}`, [K, ...near]);
  }
  // Pieces that have not left their first squares hold together too.
  const HOME = { a: 'r', b: 'n', c: 'b', d: 'q', e: 'k', f: 'b', g: 'n', h: 'r' };
  for (const w of ['w', 'b']) { const l = [...left].filter(p => p.color === w && p.type !== 'p' && p.square[1] === (w === 'w' ? '1' : '8') && HOME[p.square[0]] === p.type); if (l.length > 2) put(`${side(w)}’s pieces still at home: ${list(names(l))}`, l); }
  for (const w of ['w', 'b']) {
    const first = w === 'w' ? '2' : '7', pawns = [...left].filter(p => p.type === 'p' && p.color === w), done = new Set();
    for (const p of pawns) { if (done.has(p)) continue; const g = [p]; done.add(p); for (const a of g) for (const b of pawns) { const [x, y] = far(a.square, b.square); if (!done.has(b) && x === 1 && y <= 1) { done.add(b); g.push(b); } } if (g.length > 1) { const sq = g.map(q => q.square).sort(); put(`${side(w)}’s pawns ${sq.every(q => q[1] === first) ? 'that have not moved' : 'that touch'}: ${list(sq)}`, g); } }
  }
  // Pieces that attack or guard one another, the most valuable first.
  const rest = () => [...left].filter(p => p.type !== 'p' && p.type !== 'k').sort((a, b) => VALUE[b.type] - VALUE[a.type]);
  for (const p of rest()) {
    if (!left.has(p)) continue; const hit = rest().find(q => q !== p && q.color !== p.color && c.attackers(q.square, p.color).includes(p.square)), aid = !hit && rest().find(q => q !== p && q.color === p.color && c.attackers(q.square, p.color).includes(p.square)), q = hit || aid; if (!q) continue;
    put(`${side(p.color)}’s ${NAME[p.type]} on ${p.square} ${hit ? `attacks the ${NAME[q.type]} on ${q.square}` : `guards the ${NAME[q.type]} on ${q.square}`}`, [p, q]);
  }
  for (const w of ['w', 'b']) { const l = [...left].filter(p => p.color === w); if (l.length) { put(`${side(w)} ${out.some(g => g.squares.some(q => c.get(q)?.color === w)) ? 'also ' : ''}has: ${list(names(l))}`, l); out[out.length - 1].rest = side(w); } }
  return out;
}

// What slipped, in groups. From the odd pieces only the ones he missed.
export function slipped(fen, lost) {
  const c = new Chess(fen); return groups(fen).filter(g => g.squares.some(q => lost.includes(q))).map(g => (g.rest ? `${g.rest}’s ${list(names(g.squares.filter(q => lost.includes(q)).map(q => c.get(q)).map((p, i) => ({ ...p, square: g.squares.filter(q => lost.includes(q))[i] }))))}` : g.text));
}
// Compares the board he built with the real one. built = { e4: 'wp', … }.
export function compareBoards(fen, built) {
  const want = Object.fromEntries(new Chess(fen).board().flat().filter(Boolean).map(p => [p.square, p.color + p.type])), right = [], wrong = [], missing = [];
  for (const [q, p] of Object.entries(built)) (want[q] === p ? right : wrong).push(q);
  for (const q of Object.keys(want)) if (built[q] !== want[q]) missing.push(q);
  const n = Object.keys(want).length, extra = wrong.filter(q => !want[q]).length;
  return { want, right, wrong, missing, n, got: Math.max(0, right.length - extra), clean: !wrong.length && !missing.length };
}
// Something true about the position that is worth seeing: a piece under attack with nobody guarding it.
export function worthSeeing(fen) {
  const c = new Chess(fen), l = c.board().flat().filter(p => p && p.type !== 'k' && p.type !== 'p'), open = l.filter(p => !c.attackers(p.square, p.color).length), idle = open.filter(p => p.type === 'b' || p.type === 'n').slice(0, 2), hit = open.filter(p => c.attackers(p.square, p.color === 'w' ? 'b' : 'w').length), say = p => `${side(p.color)}’s ${NAME[p.type]} on ${p.square}`;
  if (hit.length) return { text: `${list(hit.map(say))} ${hit.length > 1 ? 'are attacked and nothing guards them' : 'is attacked and nothing guards it'}. It is ${side(c.turn())}’s move.`, squares: hit.map(p => p.square) };
  if (idle.length) return { text: `Nothing guards ${list(idle.map(say))}. In a real game, look for a piece like that first.`, squares: idle.map(p => p.square) };
  return { text: 'No knight, bishop, rook or queen is attacked without a guard here.', squares: [] };
}
