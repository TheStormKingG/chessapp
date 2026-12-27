// The words that teach. Everything here is read off the board or off the engine's own line, so each sentence can be checked.
// tools/check_coach.py reads the sentences back and tests them with a different chess library.
import { Chess, VALUE, NAME, side, other, uci, play, tryPlay, swap, onto, freeCaptures, passTurn, say, playLine, pieceList, cancel } from './rules.js';

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], word = n => WORDS[n] || String(n);
const cap = s => s[0].toUpperCase() + s.slice(1);
const and = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
const pts = n => `${n} point${n === 1 ? '' : 's'}`;
const names = l => and(l.map(p => `the ${NAME[p.type || p.piece]} on ${p.square || p.from}`));
const FILES = 'abcdefgh';
// What a line wins, with pieces both sides lose alike left out.
const haul = L => { const [a, b] = cancel(L.won, L.lost); return pieceList(a) + (b.length ? ' for ' + pieceList(b) : ''); };
const load = f => { try { return new Chess(f); } catch { return null; } };
const all = c => c.board().flat().filter(Boolean);

// Who can take on a square right now, one entry for each piece.
const takers = (c, sq) => [...new Map(onto(c, sq).map(m => [m.from, m])).values()].sort((a, b) => VALUE[a.piece] - VALUE[b.piece]);

// The captures on one square, both sides taking with the cheapest piece while it pays.
export function trade(fen, m) {
  const c = new Chess(fen), out = [];
  for (let n = m; n;) {
    out.push(c.move({ from: n.from, to: n.to, promotion: n.promotion }));
    const back = takers(c, m.to)[0];
    n = back && swap(c, back) > 0 ? back : null;
  }
  return out;
}

// Squares strictly between two squares on one line, or [] if they are not on one.
function between(a, b) {
  const x = FILES.indexOf(a[0]), y = +a[1], dx = FILES.indexOf(b[0]) - x, dy = +b[1] - y, n = Math.max(Math.abs(dx), Math.abs(dy));
  if (!n || (dx && dy && Math.abs(dx) !== Math.abs(dy))) return [];
  return Array.from({ length: n - 1 }, (_, i) => FILES[x + Math.sign(dx) * (i + 1)] + (y + Math.sign(dy) * (i + 1)));
}

// Why a mated king has nowhere to go.
export function trapped(fen, mine) {
  const c = new Chess(fen); if (!c.isCheckmate()) return '';
  const me = c.turn(), k = all(c).find(p => p.type === 'k' && p.color === me), own = [], shut = [];
  const x = FILES.indexOf(k.square[0]), y = +k.square[1];
  // The king is lifted off, because it can't hide behind itself.
  const e = new Chess(); e.clear(); for (const p of all(c)) if (p.square !== k.square) e.put(p, p.square);
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const q = FILES[x + dx] + (y + dy); if ((!dx && !dy) || !FILES[x + dx] || y + dy < 1 || y + dy > 8) continue;
    const p = c.get(q); if (p && p.color === me) own.push(p.type + q); else if (e.attackers(q, other(me)).length) shut.push(q);
  }
  const by = {}; for (const o of own) (by[o[0]] ||= []).push(o.slice(1));
  const block = and(Object.entries(by).map(([t, s]) => `${NAME[t]}${s.length > 1 ? 's' : ''} on ${and(s.sort())}`));
  const T = side(other(me)), K = mine ? 'Your king' : `${side(me)}'s king`, hers = mine ? 'your own' : 'its own';
  const why = [block && `${hers} ${block} ${own.length > 1 ? 'are' : 'is'} in the way`, shut.length && `${T} covers ${and(shut.sort())}`].filter(Boolean);
  let s = `${K} on ${k.square} has nowhere to go: ${why.join(', and ')}.`;
  const home = me === 'w' ? '1' : '8', from = all(c).filter(p => p.color !== me && 'rq'.includes(p.type) && c.attackers(k.square, p.color).includes(p.square));
  const front = own.filter(o => o[0] === 'p' && o[2] === (me === 'w' ? '2' : '7')).length, room = [-1, 0, 1].filter(d => FILES[x + d]).length;
  if (k.square[1] === home && from.some(p => p.square[1] === home) && front === room) s += ' Players call this a back-rank mate.';
  return s;
}

// What a quiet or natural move does, best reason first. `me` is the reader's colour.
export function does(fen, u, me) {
  const c = new Chess(fen), m = tryPlay(c, u); if (!m) return [];
  const mine = m.color === me, their = mine ? `${side(other(me))}'s` : 'your', my = mine ? 'your' : 'its', out = [];
  const add = (key, text, arrows = []) => out.push({ key, text, arrows });
  const again = passTurn(c.fen()), g = again && load(again), was = passTurn(fen);
  if (new Chess(fen).inCheck()) add('answers', m.piece === 'k' ? 'It gets the king out of check.' : m.captured && new Chess(fen).attackers(all(new Chess(fen)).find(p => p.type === 'k' && p.color === m.color).square, other(m.color)).includes(m.to) ? 'It takes the piece that gave check.' : 'It blocks the check.');
  // Threats it makes: what this side could take next that it could not take before.
  if (g) {
    const mate = g.moves({ verbose: true }).find(x => x.san.includes('#'));
    if (mate) add('mates', `It threatens checkmate with ${mate.san}.`, [[mate.from, mate.to]]);
    const old = new Set(freeCaptures(fen).map(x => x.m.to)), now = freeCaptures(again).filter(x => !old.has(x.m.to));
    if (now.length) {
      const seen = new Map(now.map(x => [x.m.to, x.m]).reverse()), l = [...seen.values()].sort((a, b) => VALUE[b.captured] - VALUE[a.captured]).slice(0, 2);
      add('threat', `It threatens to take ${and(l.map(x => `${their} ${NAME[x.captured]} on ${x.to}`))}.`.replace(/ and (?=(your|\w+'s) \w+ on \w\d\.$)/, ' or '), l.map(x => [x.from, x.to]));
    }
  }
  // Danger it removes.
  if (was) {
    const before = freeCaptures(was), after = new Set(freeCaptures(c.fen()).map(x => x.m.to)), done = new Set();
    for (const { m: t } of before) {
      if (done.has(t.to)) continue; done.add(t.to);
      if (t.to === m.from) { if (!after.has(m.to)) add('escapes', `It gets ${my} ${NAME[m.piece]} away from ${names(takers(load(was), t.to))}.`); continue; }
      if (after.has(t.to)) continue;
      const it = `${my} ${NAME[t.captured]} on ${t.to}`;
      if (m.to === t.from) add('removes', `It takes the ${NAME[t.piece]} that was attacking ${it}.`);
      else if (between(t.from, t.to).includes(m.to)) add('blocks', `It stands between the ${NAME[t.piece]} on ${t.from} and ${it}.`);
      else if (c.attackers(t.to, m.color).includes(m.to)) add('guards', `It guards ${it}, which was in danger.`, [[m.to, t.to]]);
      else add('saves', `After it, ${it} can no longer be taken for free.`);
    }
  }
  if (m.san.startsWith('O-O')) {
    const k = all(c).find(p => p.type === 'k' && p.color === m.color).square, x = FILES.indexOf(k[0]), row = m.color === 'w' ? '2' : '7';
    const front = [x - 1, x, x + 1].filter(f => { const p = FILES[f] && c.get(FILES[f] + row); return p && p.type === 'p' && p.color === m.color; }).length;
    add('castles', front > 1 ? `It puts ${my} king behind its pawns and brings the rook toward the middle.` : `It moves ${my} king off the middle and brings the rook toward it.`);
  };
  const start = { n: ['b', 'g'], b: ['c', 'f'] }[m.piece];
  if (start && start.includes(m.from[0]) && m.from[1] === (m.color === 'w' ? '1' : '8') && +fen.split(' ')[5] <= 15) add('develops', `It brings ${my} ${NAME[m.piece]} into the game from the back row.`);
  if (m.piece === 'r' && m.from[0] !== m.to[0]) {
    const pawns = all(c).filter(p => p.type === 'p' && p.square[0] === m.to[0]);
    if (!pawns.length) add('file', `There are no pawns on the ${m.to[0]} file, so the rook has room to work there.`);
  }
  if (g && 'nbrq'.includes(m.piece)) {
    const a = new Set(new Chess(fen).moves({ square: m.from, verbose: true }).map(x => x.to)).size, b = new Set(g.moves({ square: m.to, verbose: true }).map(x => x.to)).size;
    if (b >= a + 3) add('active', `The ${NAME[m.piece]} can reach ${b} squares from ${m.to}, up from ${a} on ${m.from}.`);
  }
  if (m.piece === 'p' && !m.promotion) {
    const up = m.color === 'w' ? 1 : -1, f = FILES.indexOf(m.to[0]);
    const free = !all(c).some(p => p.type === 'p' && p.color !== m.color && Math.abs(FILES.indexOf(p.square[0]) - f) <= 1 && (+p.square[1] - +m.to[1]) * up > 0), left = m.color === 'w' ? 8 - +m.to[1] : +m.to[1] - 1;
    if (free && left <= 4) add('runs', `No pawn can stop it any more, and it is ${left === 1 ? 'one step' : left + ' steps'} from becoming a queen.`);
  }
  if (m.captured && !m.promotion && swap(new Chess(fen), m) === 0 && takers(c, m.to).length) add('trade', `It is an even trade.`);
  return out;
}

// What was there to see before the move.
export function notice(x) {
  const c = new Chess(x.fen), me = x.color, T = side(other(me)), p = passTurn(x.fen), out = [], arrows = [];
  const best = tryPlay(new Chess(x.fen), x.best.u), last = x.last;
  if (c.inCheck()) {
    const k = all(c).find(q => q.type === 'k' && q.color === me), by = c.attackers(k.square, other(me));
    out.push(`You were in check from ${names(by.map(s => ({ type: c.get(s).type, square: s })))}, so your move had to answer that first.`); by.forEach(s => arrows.push([s, k.square, 'bad']));
  }
  const free = p ? freeCaptures(p) : [], targets = [...new Set(free.map(t => t.m.to))].sort((a, b) => VALUE[c.get(b).type] - VALUE[c.get(a).type]);
  // The piece that was lost in the game comes first.
  const hit = x.bad.line[0]?.slice(2, 4); targets.sort((a, b) => (b === hit) - (a === hit));
  if (targets.length) {
    const sq = targets[0], t = free.find(f => f.m.to === sq).m, a = takers(new Chess(p), sq), d = new Chess(p); play(d, uci(t)); const g = takers(d, sq);
    const list = and(a.map(q => `the ${NAME[q.piece]} on ${q.from}${last && last.to === q.from ? ' (it had just moved there)' : ''}`));
    out.push(`${T} was threatening your ${NAME[t.captured]} on ${sq}. ${cap(list)} ${a.length > 1 ? 'were' : 'was'} attacking it, ${!g.length ? 'and nothing of yours could take back' : VALUE[t.piece] < VALUE[t.captured] - 1 ? `and a ${NAME[t.piece]} is worth much less than a ${NAME[t.captured]}` : `with only ${names(g)} to take back`}.`);
    a.forEach(q => arrows.push([q.from, sq, 'bad']));
    if (targets[1]) { const q = c.get(targets[1]); out.push(`Your ${NAME[q.type]} on ${targets[1]} was in danger too.`); arrows.push([free.find(f => f.m.to === targets[1]).m.from, targets[1], 'bad']); }
  } else if (x.more?.threat && !c.inCheck()) {
    const { line, mate } = x.more.threat, t = tryPlay(new Chess(p), line[0]), L = playLine(p, line);
    if (t && mate) { out.push(`${T} had a threat against your king. If you did nothing, ${say(t)} would ${mate === 1 ? 'be checkmate' : `force checkmate in ${mate} moves`}.`.replace(', checkmate (', ' (')); arrows.push([t.from, t.to, 'bad']); }
    else if (t && L && L.net >= 2 && L.won.length && !L.promo) { out.push(`${T} had a hidden threat. If you did nothing, ${T} would start with ${say(t)} and win ${haul(L)}.`); arrows.push([t.from, t.to, 'bad']); }
  }
  // Something of his own to win.
  const want = out.length ? out.join(' ') : 'Nothing urgent. No capture of theirs wins a piece right now.', had = out.length;
  const b = freeCaptures(x.fen).find(f => uci(f.m) === x.best.u);
  if (x.mateIn) out.push(x.mateIn === 1 ? 'You had checkmate on the board.' : `${T}'s king was open to a forced checkmate.`);
  else if (b) {
    const g = c; play(g, x.best.u); const back = takers(g, best.to);
    out.push(`${T}'s ${NAME[best.captured]} on ${best.to} was there to take${back.length ? ', and the trade comes out in your favor' : ', with nothing guarding it'}.`); arrows.push([best.from, best.to, 'good']);
  }
  if (!out.length) {
    // Nothing was hanging. Point at what the game move let in.
    const r = tryPlay(new Chess(tryPlay(new Chess(x.fen), x.played.u).after), x.bad.line[0]), could = p && tryPlay(new Chess(p), x.bad.line[0]);
    const k = all(new Chess(x.fen)).find(q => q.type === 'k' && q.color === me);
    if (x.kind === 'mate' && !new Chess(x.fen).moves({ square: k.square }).length) out.push(`Your king on ${k.square} had no square to move to, so any check was dangerous.`);
    else if (x.kind === 'opened' && r) { const g = new Chess(x.fen).attackers(r.to, me); if (g.length === 1 && g[0] === x.played.u.slice(0, 2)) { out.push(`Nothing was in danger yet, but your ${NAME[r.captured]} on ${r.to} had one guard, the ${NAME[new Chess(x.fen).get(g[0]).type]} on ${g[0]}.`); arrows.push([g[0], r.to, 'good']); } }
    const over = x.kind === 'walked' && takers(new Chess(tryPlay(new Chess(x.fen), x.played.u).after), x.played.u.slice(2, 4));
    if (!out.length && over && over.length) out.push(`Nothing of yours was in danger. The square to be careful with was ${x.played.u.slice(2, 4)}, because ${T} had it covered.`);
    if (!out.length) out.push(`Nothing of yours could be taken for free${freeCaptures(x.fen).length ? '' : ', and nothing of theirs could either'}. ${could ? `The move to watch was ${say(could)}.` : `The question was which move keeps it that way.`}`);
    if (could && !arrows.length) arrows.push([could.from, could.to, 'bad']);
  }
  return { text: out.join(' '), arrows, want: had || x.mateIn || b ? want : out.join(' ') };
}

// Why a move goes wrong. `base` is what facts.js found: the kind of mistake and the first sentence.
export function wrong(fen, u, line, mate, kind, base, best, far = null) {
  const m = tryPlay(new Chess(fen), u); if (!m || !line.length) return base;
  const me = m.color, T = side(other(me)), after = m.after, r = tryPlay(new Chess(after), line[0]); if (!r) return base;
  const out = [], took = m.captured ? VALUE[m.captured] : 0;
  if (r.san.includes('#') || mate) {
    out.push(base);
    const c = new Chess(after); for (const q of line) { if (!tryPlay(c, q)) break; }
    if (c.isCheckmate()) out.push((line.length > 1 ? 'At the end: ' + trapped(c.fen(), true).replace('Your king', 'your king') : trapped(c.fen(), true)));
    return out.join(' ');
  }
  if (['walked', 'ignored', 'opened'].includes(kind) && r.captured) {
    const n = NAME[r.captured], ex = trade(after, r), back = takers(new Chess(r.after), r.to), hit = takers(new Chess(after), r.to);
    out.push(`${m.captured ? `You win a ${NAME[m.captured]}, but ` : ''}${T} takes your ${n} on ${r.to} with the ${NAME[r.piece]} (${r.san}).`);
    if (!back.length) out.push("Nothing of yours can take back.");
    else if (ex.length === 1) out.push(`If you take back with the ${NAME[back[0].piece]}, ${T} takes that too.`);
    else if (ex.length === 2) out.push(`You can take back, but you only get a ${NAME[r.piece]} for it.`);
    else out.push(`You can take back with the ${NAME[ex[1].piece]}, and then ${T} takes again with the ${NAME[ex[2].piece]} from ${ex[2].from}.`);
    const lost = ex.filter(q => q.color !== me).map(q => q.captured), got = [...(m.captured ? [m.captured] : []), ...ex.filter(q => q.color === me).map(q => q.captured)];
    const bill = l => and([...new Set(l)].map(q => { const k = l.filter(z => z === q).length; return k === 1 ? `a ${NAME[q]} (${VALUE[q]})` : `${word(k)} ${NAME[q]}s (${k * VALUE[q]})`; }));
    if (!ex.some(q => q.promotion) && !m.promotion) out.push(`Count it: you give up ${bill(lost)} and get ${got.length ? bill(got) : 'nothing'}.`);
    if (kind === 'walked') out.splice(1, 0, `${T} had ${m.to} covered with ${names(hit)}.`);
    if (kind === 'ignored') out.push(`That ${n} was under attack before your move, and ${m.san} did nothing about it.`);
    if (kind === 'opened') {
      const c = new Chess(fen), g = c.attackers(r.to, me), h = c.attackers(r.to, other(me));
      if (g.includes(m.from) && !new Chess(after).attackers(r.to, me).includes(m.to)) out.push(`The ${NAME[m.piece]} you moved was guarding it, and ${m.piece === 'p' || m.to ? `from ${m.to} it no longer does` : 'left'}.`);
      else if (!h.includes(r.from) && between(r.from, r.to).includes(m.from)) out.push(`Your ${NAME[m.piece]} on ${m.from} was standing in the way, and moving it opened the line.`);
      else if (passTurn(fen)) out.push('It was safe before your move.');
    }
    return out.join(' ');
  }
  if (kind === 'missed') {
    out.push('Nothing is lost right away, but your chance is.');
    const c = new Chess(r.after), b = best && tryPlay(new Chess(fen), best), t = b && c.get(b.from)?.type === b.piece && c.get(b.from)?.color === me && !!c.get(b.to) === !!b.captured && tryPlay(new Chess(r.after), best);
    const gone = b && (!t || (b.captured && swap(new Chess(r.after), t) < 2));
    out.push(`${T} answers ${say(r)}${gone ? `, and ${b.san} ${t ? 'no longer wins anything' : 'is gone'}` : ''}.`);
    const d = does(after, line[0], me).find(q => ['mates', 'threat', 'escapes', 'removes', 'blocks', 'guards'].includes(q.key)); if (d) out.push(d.text.replace(/^It (gets|takes|threatens|stands|guards)/, 'That move $1'));
    return out.join(' ');
  }
  const L = playLine(after, line);
  out.push(kind === 'slow' ? `${r.captured ? `Once the trades are done no piece is lost, but ${T} comes out better.` : 'No piece is lost right away.'} ${T}'s best answer is ${say(r)}.` : kind === 'pawn' ? `${T} plays ${say(r)}. With best play you lose a pawn.` : base);
  if (kind === 'trick' && L && !base.includes('at the same time')) {
    const i = L.steps.slice(0, L.quiet).findIndex((q, k) => k > 0 && q.color !== me && q.captured && VALUE[q.captured] >= 3);
    if (i > 0) { const q = L.steps[i], w = i === 2 ? 'on the next move' : `${word(i / 2)} moves later`; out.push(`${r.san.includes('+') ? 'You have to answer the check, and ' : `The piece that falls is your ${NAME[q.captured]}: `}${T} takes ${r.san.includes('+') ? `your ${NAME[q.captured]}` : 'it'} on ${q.to} ${w} (${q.san}).`); }
  }
  if (kind === 'pawn' && L) { const q = L.steps.slice(0, L.quiet).find(k => k.color !== me && k.captured === 'p'); if (q && q !== L.steps[0]) out.push(`The pawn that goes is the one on ${q.to} (${q.san}).`); }
  if (kind === 'slow' || kind === 'pawn') {
    const seen = r.captured && kind === 'pawn' ? [] : does(after, line[0], me).filter(d => ['mates', 'threat', 'escapes', 'removes', 'blocks', 'guards', 'develops', 'castles', 'file', 'active', 'runs'].includes(d.key)).slice(0, 1).map(d => d.text.replace(/^It (gets|takes|threatens|stands|guards|brings|puts)/, 'That move $1')), more = drift(fen, u, line).slice(0, 2 - seen.length);
    out.push(...seen, ...more); if (far) out.push(far.text); else if (!seen.length && !more.length) out.push('From there your position gets harder to hold.');
  }
  return out.join(' ');
}

// What changes along a line when no piece is lost.
export function drift(fen, u, line) {
  const c = new Chess(fen), me = c.turn(), T = side(other(me)), out = [], rights = fen.split(' ')[2], can = me === 'w' ? /[KQ]/.test(rights) : /[kq]/.test(rights);
  const steps = []; for (const q of [u, ...line.slice(0, 9)]) { const m = tryPlay(c, q); if (!m) break; steps.push(m); }
  const mine = steps.filter(m => m.color === me), theirs = steps.filter(m => m.color !== me), k = mine.find(m => m.piece === 'k');
  if (can && k && !k.san.startsWith('O-O')) out.push(`Your king has to move (${k.san}), so you can no longer castle.`);
  const checks = theirs.filter(m => m.san.includes('+')).length;
  if (checks > 1) out.push(`${T} gets to give check ${checks === 2 ? 'twice' : word(checks) + ' times'} in the next ${word(theirs.length)} moves, and you have to answer each one.`);
  const far = theirs.filter(m => m.piece === 'p' && (me === 'w' ? +m.to[1] <= 3 : +m.to[1] >= 6) && all(new Chess(steps[steps.length - 1].after)).some(p => p.type === 'p' && p.color !== me && p.square === m.to)).pop();
  if (far) { const left = me === 'w' ? +far.to[1] - 1 : 8 - +far.to[1]; out.push(`${T}'s pawn gets to ${far.to}, ${left === 1 ? 'one step' : left + ' steps'} from becoming a queen.`); }
  const won = theirs.filter(m => m.captured === 'p').length, lost = mine.filter(m => m.captured === 'p').length, big = steps.some(m => m.captured && m.captured !== 'p');
  if (won > lost && !big) out.push(`Later in the line ${T} picks up ${won - lost === 1 ? 'a pawn' : won - lost + ' pawns'}.`);
  return out;
}

// What the game's punishing reply runs into after the better move.
export function nowFails(x) {
  const b = tryPlay(new Chess(x.fen), x.best.u), g = tryPlay(new Chess(x.fen), x.played.u), r = g && x.bad.line[0] && tryPlay(new Chess(g.after), x.bad.line[0]);
  if (b && r && b.captured && b.to === r.from) return `It takes the ${NAME[r.piece]} that would have played ${r.san}.`;
  if (!b || !r || (r.captured && (r.to === g.to || r.to === b.from))) return '';
  const T = side(other(x.color)), c = new Chess(b.after);
  const t = c.get(r.from)?.type === r.piece && c.get(r.from)?.color === r.color && !!c.get(r.to) === !!r.captured ? tryPlay(c, x.bad.line[0]) : null;
  if (!t && b.to === r.to && tryPlay(new Chess(b.after), x.bad.line[0])) return '';        // the square can still be taken
  if (!t && b.to === r.to) return `It gets to ${b.to} before ${T} can.`;
  if (!t) return `After it, ${T} no longer has ${r.san}.`;
  if (r.san.includes('#') && c.isCheckmate()) return '';
  const take = takers(c, r.to).filter(q => swap(new Chess(c.fen()), q) >= Math.min(3, VALUE[r.piece]))[0];
  if (take) return `If ${T} still plays ${t.san}, you take the ${NAME[r.piece]} (${take.san}).`;
  if (r.san.includes('#')) { const a = c.moves({ verbose: true })[0]; return `${t.san} is then no longer checkmate, because you have ${a.san}.`; }
  return '';
}

// Why the better move is better. `far` is what differs once both moves are played on, when that is known.
export function right(x, far = null) {
  const m = tryPlay(new Chess(x.fen), x.best.u), T = side(other(x.color));
  const c = new Chess(m.after);
  if (c.isCheckmate()) return `${cap(say(m).replace(', checkmate', ''))} is checkmate. ${trapped(c.fen(), false)}`;
  const out = [], base = x.good.text.split(/(?<=\.) (?=[A-Z])/);
  out.push(base[0]);
  if (x.mateIn) { const e = new Chess(x.fen); for (const q of x.good.line) if (!tryPlay(e, q)) break; if (e.isCheckmate()) out.push('At the end: ' + trapped(e.fen(), false)); return out.join(' '); }
  const win = base.slice(1).filter(s => /is free\.|gave up only|With best play you win/.test(s)); out.push(...win);
  if (win.some(s => /is free\./.test(s))) out.push(`That is ${pts(VALUE[m.captured])} for nothing.`);
  const facts = does(x.fen, x.best.u, x.color).filter(d => d.key !== 'trade' || !win.length), fail = nowFails(x);
  out.push(...facts.slice(0, win.length ? 1 : 2).map(d => d.text + (d.key === 'active' ? ' The more squares a piece reaches, the more it can attack and guard at once.' : d.key === 'file' ? ' From there it can go into their side of the board.' : '')));
  if (fail && (x.kind !== 'missed' || !win.length)) out.push(fail);
  if (out.length === 1 && x.more?.ours) {
    const p = passTurn(m.after), t = p && tryPlay(new Chess(p), x.more.ours.line[0]), L = p && playLine(p, x.more.ours.line);
    if (t && L && L.net >= 2 && L.won.length && !L.promo) out.push(`It prepares ${say(t)}, which would win ${haul(L)}.`);
  }
  if (out.length === 1 && m.san.includes('+')) out.push(`The check comes first, so ${T} has to answer it.`);
  if (out.length < 3 && !takers(new Chess(m.after), m.to).length && !'k'.includes(m.piece) && ['walked', 'ignored'].includes(x.kind)) out.push(`On ${m.to} nothing can take it.`);
  if (out.length < 2 && x.kind === 'walked') out.push(`The move itself is quiet. What matters more is what it avoids: your ${NAME[tryPlay(new Chess(x.fen), x.played.u).piece]} stays on the board.`);
  if (out.length < 2 && far) out.push('Nothing changes at once, but it pays off later, as the next part shows.');
  if (out.length < 2) out.push("I can't point to one clear reason on the board. The difference only shows many moves later, so don't try to memorize this move.");
  return out.join(' ');
}

// What a move of his that is as good as the computer's does.
export function also(x, u) {
  const m = tryPlay(new Chess(x.fen), u); if (!m) return '';
  return [`${cap(say(m))}.`, ...does(x.fen, u, x.color).slice(0, 2).map(d => d.text)].join(' ');
}

// One line of words for each step of a line, or only for step `at`, since working one out takes a moment on a phone.
export function captions(x, first, line, at = null) {
  const me = x.color, T = side(other(me)), c = new Chess(x.fen), out = []; let sum = 0;
  for (const u of [first, ...line]) {
    const fen = c.fen(), m = tryPlay(c, u); if (!m) break;
    const mine = m.color === me, who = mine ? 'You' : T, s = mine ? '' : 's', poss = mine ? 'your' : 'the', n = NAME[m.piece];
    let t = m.san.startsWith('O-O-O') ? `${who} castle${s} on the queen's side.` : m.san.startsWith('O-O') ? `${who} castle${s} on the king's side.`
      : m.captured ? `${who} take${s} ${mine ? 'the' : 'your'} ${NAME[m.captured]} on ${m.to} with ${poss} ${n}${m.promotion ? `, which becomes a ${NAME[m.promotion]}` : ''}.`
      : m.promotion ? `${mine ? 'Your' : T + "'s"} pawn reaches ${m.to} and becomes a ${NAME[m.promotion]}.` : `${who} move${s} ${poss} ${n} to ${m.to}.`;
    const add = (m.captured ? VALUE[m.captured] : 0) + (m.promotion ? VALUE[m.promotion] - 1 : 0); sum += mine ? add : -add;
    let arrows = [];
    if (at !== null && out.length !== at) { out.push(null); continue; }
    if (c.isCheckmate()) t += ' Checkmate.';
    else {
      if (m.san.includes('+')) t += ' Check.';
      const d = does(fen, u, me).find(q => (m.captured ? ['mates', 'threat'] : ['mates', 'threat', 'escapes', 'blocks', 'guards', 'runs', 'castles', 'develops']).includes(q.key));
      if (d && out.length) { t += ' ' + d.text; arrows = d.arrows.map(a => [...a, mine ? 'good' : 'bad']); }
    }
    if (!out.length && line.length) t += ` Press Next to see ${line.length === 1 ? 'the answer' : 'what follows'}.`;
    else if (add && !c.isCheckmate()) t += ` Count so far: ${sum === 0 ? 'even' : `${pts(Math.abs(sum))} ${sum > 0 ? 'up' : 'down'}`}.`;
    out.push({ text: t, arrows });
  }
  return out;
}

// Three steps of help: an idea, then the piece, then the move.
export function hints(x) {
  const T = side(other(x.color)), c = new Chess(x.fen), b = tryPlay(new Chess(x.fen), x.best.u), n = notice(x), p = passTurn(x.fen), free = p && freeCaptures(p).length;
  // In a "keep everything safe" drill the danger is the point, so the first hint is about that.
  const wins = x.how === 'hold' ? false : x.mateIn || /is free\.|gave up only|With best play you win/.test(x.good.text), could = p && x.bad.line[0] && tryPlay(new Chess(p), x.bad.line[0]);
  const red = n.arrows.filter(a => a[2] === 'bad');
  const idea = c.inCheck() ? { text: 'You are in check. There are three ways out: move the king, block the line, or take the piece giving check.', arrows: red }
    : x.mateIn && x.how !== 'hold' ? { text: `You can force checkmate. Start by looking at every check.`, arrows: [] }
    : wins ? { text: 'There is something to win. Look at every check and every capture you have, even the ones that look odd.', arrows: [] }
    : free ? { text: `${T} is threatening to take something. Follow the arrow, then find a move that deals with it.`, arrows: red }
    : could ? { text: `${T} would like to play ${could.san}. Find a move that makes it harmless.`, arrows: [[could.from, could.to, 'bad']] }
    : { text: `Pick a move, then picture ${T}'s best check and best capture after it. Does your move still hold?`, arrows: [] };
  return [idea, { text: `Your ${NAME[b.piece]} on ${b.from} is the piece to move.`, arrows: idea.arrows, squares: [b.from] }, { text: `Move the ${NAME[b.piece]} from ${b.from} to ${b.to}.`, arrows: [[b.from, b.to, 'good']], squares: [b.from, b.to] }];
}
