// The thinking behind a position: who stood better, which idea the loss teaches, and the five questions answered from the board.
// Claims that can be tested go into `facts` too, so tools/check_teach.py can check them with a different chess library.
import { Chess, VALUE, NAME, side, other, uci, tryPlay, swap, freeCaptures, passTurn, playLine, material } from './rules.js';
import { IDEAS } from './ideas.js';
import { fork } from './facts.js';
import { notice, does, drift, trapped, nowFails } from './coach.js';

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'], word = n => WORDS[n] || String(n);
const cap = s => s[0].toUpperCase() + s.slice(1), FILES = 'abcdefgh';
const and = (a, w = 'and') => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ` ${w} ` + a[a.length - 1]);
const all = c => c.board().flat().filter(Boolean);
const after = (fen, u) => tryPlay(new Chess(fen), u).after;

// ---------- who stood better, in words ----------
const BAND = n => (n >= 85 ? 4 : n >= 62 ? 3 : n >= 39 ? 2 : n >= 16 ? 1 : 0), STAND = ['losing', 'worse', 'level', 'better', 'winning'];
export function standing(x) {
  const a = BAND(x.before), b = BAND(x.after), say = n => (n === 2 ? 'the game was level' : `you were ${STAND[n]}`);
  const put = n => (n === 2 ? 'the game was level' : `you were ${STAND[n]}`);
  return { from: put(a), to: a !== b ? put(b) : a === 2 ? 'you had the harder side' : a < 2 ? 'it was worse still' : `still ${STAND[a]}, but by less`, text: a === b ? (a === 2 ? 'The game was level before this move. After it you had the harder side.' : `You were ${STAND[a]} before this move, and by less after it.`.replace('by less', a < 2 ? 'by more' : 'by less')) : `${cap(say(a))} before this move. After it ${say(b)}.` };
}
// Notes saved by older versions spoke of chances.
export const plainNote = s => s.replace(/ ?The computer gave you about (\d+) chances in 100[^.]*\./, (_, n) => ` At that point ${+n >= 39 && +n < 62 ? 'the game was about level' : `you were ${STAND[BAND(+n)]}`}.`).replace(/You resigned with about \d+ chances in 100 left\. The computer thinks this one was still a game\./, 'You resigned, but the game was not lost yet.');

// ---------- reading the board ----------
export function read(fen, me) {
  const c = new Chess(fen), P = all(c), foe = other(me), n = +fen.split(' ')[5], rights = fen.split(' ')[2];
  const of = (col, types) => P.filter(p => p.color === col && types.includes(p.type));
  const home = { w: { n: ['b1', 'g1'], b: ['c1', 'f1'] }, b: { n: ['b8', 'g8'], b: ['c8', 'f8'] } };
  const asleep = col => of(col, 'nb').filter(p => home[col][p.type].includes(p.square));
  const king = col => of(col, 'k')[0].square, can = col => (col === 'w' ? /[KQ]/ : /[kq]/).test(rights);
  const heavy = col => of(col, 'nbrq').reduce((t, p) => t + VALUE[p.type], 0);
  const phase = !of('w', 'q').length && !of('b', 'q').length && heavy('w') <= 13 && heavy('b') <= 13 ? 'endgame' : n <= 12 && asleep('w').length + asleep('b').length >= 3 ? 'opening' : 'middlegame';
  const passed = col => of(col, 'p').filter(p => !of(other(col), 'p').some(q => Math.abs(FILES.indexOf(q.square[0]) - FILES.indexOf(p.square[0])) <= 1 && (col === 'w' ? +q.square[1] > +p.square[1] : +q.square[1] < +p.square[1])));
  const open = [...FILES].filter(f => !P.some(p => p.type === 'p' && p.square[0] === f));
  const loose = col => of(col, 'nbrq').filter(p => !c.attackers(p.square, col).length);
  // Pieces of the other side that cover the king's square or one next to it.
  const near = col => { const k = king(col), x = FILES.indexOf(k[0]), y = +k[1], S = new Set(); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (FILES[x + i] && y + j > 0 && y + j < 9) c.attackers(FILES[x + i] + (y + j), other(col)).forEach(s => { if (!'pk'.includes(c.get(s).type)) S.add(s); }); return [...S]; };
  return { c, P, of, me, foe, n, phase, asleep, king, can, passed, open, loose, near, lead: material(c, me) - material(c, foe), T: side(foe) };
}

// Plays both lines on and names the biggest difference between where they end.
const far = new WeakMap();
export function compare(x) { if (!far.has(x)) far.set(x, differ(x)); return far.get(x); }
function differ(x) {
  const T = side(other(x.color)), end = (u, line) => { const f = after(x.fen, u), L = playLine(f, line, 9); if (!L || L.quiet < 3) return null; return read(L.steps[L.quiet - 1].after, x.color); };
  const b = end(x.best.u, x.good.line.slice(1)), g = end(x.played.u, x.bad.line); if (!b || !g) return null;
  const me = x.color, foe = other(me), A = x.played.san, B = x.best.san, out = [];
  const pw = r => r.of(me, 'p').length - r.of(foe, 'p').length, same = b.lead - g.lead === pw(b) - pw(g);
  if (same && pw(b) - pw(g) >= 1) out.push({ key: 'pawns', text: `you end up ${word(pw(b) - pw(g))} ${pw(b) - pw(g) === 1 ? 'pawn' : 'pawns'} better off after ${B}` });
  const nb = b.near(me).length, ng = g.near(me).length, tb = b.near(foe).length, tg = g.near(foe).length;
  const aim = n => `${n ? word(n) : 'none'} of ${T}'s pieces ${n === 1 ? 'aims' : 'aim'}`, ours = n => `${n ? word(n) : 'none'} of yours ${n === 1 ? 'does' : 'do'}`;
  if (ng - nb >= 2) out.push({ key: 'king', text: `after ${A}, ${aim(ng)} at the squares around your king. After ${B}, ${nb ? `only ${word(nb)} ${nb === 1 ? 'does' : 'do'}` : 'none do'}` });
  if (tb - tg >= 2) out.push({ key: 'attack', text: `after ${B}, ${word(tb)} of your pieces aim at the squares around ${T}'s king. After ${A}, ${ours(tg).replace(' of yours', '')}` });
  const pg = g.passed(foe).filter(p => (foe === 'w' ? +p.square[1] >= 5 : +p.square[1] <= 4)), pb = b.passed(foe).filter(p => (foe === 'w' ? +p.square[1] >= 5 : +p.square[1] <= 4));
  if (pg.length && !pb.length) out.push({ key: 'passed', text: `after ${A}, ${T} has a pawn on ${pg[0].square} that no pawn of yours can stop. After ${B}, there is none like it past the middle` });
  const wall = r => { const k = r.king(me), f = FILES.indexOf(k[0]); return k[1] !== (me === 'w' ? '1' : '8') ? null : r.of(me, 'p').filter(p => Math.abs(FILES.indexOf(p.square[0]) - f) <= 1 && (me === 'w' ? +p.square[1] <= 3 : +p.square[1] >= 6)).length; }, wb = wall(b), wg = wall(g);
  if (wb !== null && wg !== null && wb - wg >= 1 && wb >= 2 && g.of(foe, 'q').length) out.push({ key: 'wall', text: `after ${A}, your king has ${wg ? `only ${word(wg)} pawn${wg === 1 ? '' : 's'}` : 'no pawns'} close in front of it. After ${B}, it has ${word(wb)}` });
  const twins = r => r.of(me, 'p').filter(p => r.of(me, 'p').some(q => q.square[0] === p.square[0] && q.square !== p.square)).map(p => p.square[0]), dg = [...new Set(twins(g))].filter(f => !twins(b).includes(f));
  if (dg.length) out.push({ key: 'twins', text: `after ${A}, two of your pawns stand one behind the other on the ${dg[0]} file, where they can't guard each other. After ${B}, that doesn't happen` });
  const sb = b.asleep(me).length, sg = g.asleep(me).length;
  if (sg > sb) out.push({ key: 'develop', text: `after ${A}, ${word(sg)} of your knights and bishops ${sg === 1 ? 'is' : 'are'} still at home. After ${B}, ${sb ? `only ${word(sb)} ${sb === 1 ? 'is' : 'are'}` : 'none are'}` });
  const d = out[0]; return d && { key: d.key, text: `Play both moves on with best play and look at where they end: ${d.text}.` };
}

// ---------- which idea this loss teaches ----------
export function ideaOf(x) {
  const m = tryPlay(new Chess(x.fen), x.best.u), me = x.color;
  if (x.kind === 'mate') { const c = new Chess(after(x.fen, x.played.u)); for (const u of x.bad.line) if (!tryPlay(c, u)) break; return c.isCheckmate() && /back-rank/.test(trapped(c.fen(), true)) ? 'backrank' : 'king'; }
  if (x.kind === 'walked') return 'count';
  if (x.kind === 'ignored') return 'threat';
  if (x.kind === 'opened') { const r = tryPlay(new Chess(after(x.fen, x.played.u)), x.bad.line[0]); return new Chess(x.fen).attackers(r.to, me).includes(x.played.u.slice(0, 2)) || !new Chess(x.fen).attackers(r.to, other(me)).includes(r.from) ? 'guard' : 'loose'; }
  if (x.kind === 'trick') return /at the same time/.test(x.bad.text) ? 'fork' : /gets a new queen/.test(x.bad.text) ? 'passed' : 'force';
  if (x.kind === 'missed') return x.mateIn ? 'finish' : fork(x.fen, x.good.line) ? 'fork' : m.captured && !new Chess(x.fen).attackers(m.to, other(me)).length ? 'loose' : 'force';
  if (x.kind === 'pawn') return 'pawns';
  if (x.kind !== 'slow') return null;
  const R = read(x.fen, me), keys = does(x.fen, x.best.u, me).map(d => d.key), has = k => keys.includes(k);
  if (new Chess(x.fen).inCheck()) return 'king';
  if (has('castles')) return 'castle';
  if (has('develops')) return 'develop';
  if (has('escapes') || has('removes') || has('blocks') || has('guards') || has('saves')) return 'threat';
  if (has('mates') || has('threat')) return 'tempo';
  if (has('runs')) return 'passed';
  if (m.piece === 'k' && R.phase === 'endgame') return 'kingup';
  if (nowFails(x)) return 'stop';
  if (has('trade') && Math.abs(R.lead) >= 2) return 'trade';
  if (has('file') && m.piece === 'r') return 'file';
  if (R.phase === 'opening' && m.piece === 'p' && ['d4', 'e4', 'd5', 'e5'].includes(m.to)) return 'center';
  const d = compare(x);
  if (d) return { pawns: 'pawns', king: 'king', attack: 'king', passed: 'passed', develop: 'develop', wall: 'king', twins: 'pawns' }[d.key];
  if (has('active')) return 'worst';
  return 'fine';
}

// ---------- the plan ----------
export function plan(x) {
  const R = read(x.fen, x.color), { T, lead, me, foe } = R, F = [], out = (idea, text) => ({ idea, text, facts: F });
  const big = Math.abs(lead) >= 3, l = Math.abs(lead), P = `${l} points`;
  if (big) F.push(['lead', lead]);
  if (x.mateIn) return out('finish', 'When you can force checkmate, you need no other plan.');
  if (R.phase === 'endgame') {
    const mine = R.passed(me), his = R.passed(foe).filter(p => (foe === 'w' ? +p.square[1] >= 5 : +p.square[1] <= 4));
    if (his.length) { F.push(['passed', foe, his[0].square]); return out('passed', `This is an endgame, and ${T}'s pawn on ${his[0].square} has no pawn in its way. Put a piece in front of it before it gets further.`); }
    if (mine.length) { F.push(['passed', me, mine[0].square]); return out('passed', `This is an endgame, and no pawn can stop yours on ${mine[0].square}. Help it forward with your king and your other pieces.`); }
    return out('kingup', `This is an endgame. Bring your king toward the middle and look for pawns to attack.`);
  }
  if (lead >= 3) return out('trade', `You are ${P} ahead. Keep it simple: trade pieces when you can, keep your pawns, and give ${T} no tricks.`);
  if (lead <= -3) return out('trade', `You are ${P} behind. Avoid even trades, keep your pieces active, and set ${T} problems with every move.`);
  const z = R.asleep(me);
  if (R.n <= 15 && z.length >= 2) { F.push(['home', z.map(p => p.square)]); return out('develop', `${cap(and(z.map(p => `your ${NAME[p.type]} on ${p.square}`)))} ${z.length > 1 ? 'have' : 'has'} not moved from home. Get ${z.length > 1 ? 'them' : 'it'} out${R.can(me) ? ', then castle' : ''}.`); }
  if (R.can(me) && R.of(foe, 'q').length) { F.push(['cancastle', me]); return out('castle', `Your king is still in the middle with the queens on. Castling is the first thing to get done.`); }
  if (R.n >= 12 && R.of(me, 'q').length && 'de'.includes(R.king(foe)[0]) && R.king(foe)[1] === (foe === 'w' ? '1' : '8')) { F.push(['king', foe, R.king(foe)]); return out('king', `${T}'s king is still in the middle. Keep the queens on and open lines toward it.`); }
  const rooks = R.of(me, 'r'), free = R.open.filter(f => !rooks.some(r => r.square[0] === f));
  if (rooks.length && free.length) { F.push(['open', free[0]]); return out('file', `The ${free[0]} file has no pawns and none of your rooks is on it. Get one there.`); }
  const pass = passTurn(x.fen), mv = new Chess(x.fen), slow = R.of(me, 'nbr').map(p => [p, new Set(mv.moves({ square: p.square, verbose: true }).map(m => m.to)).size]).sort((a, b) => a[1] - b[1])[0];
  if (slow && slow[1] <= 3 && !mv.inCheck()) { F.push(['moves', slow[0].square, slow[1]]); return out('worst', `Your ${NAME[slow[0].type]} on ${slow[0].square} has ${slow[1] === 1 ? 'only one square' : slow[1] ? `only ${word(slow[1])} squares` : 'nowhere'} to go. Find it a better place when you have a quiet moment.`); }
  return out('stop', `Nothing big stands out, so improve your pieces one at a time and keep asking what ${T} wants.`);
}

// ---------- the five questions, answered ----------
export function think(x) {
  const c = new Chess(x.fen), me = x.color, foe = other(me), T = side(foe), R = read(x.fen, me), F = [], n = notice(x);
  const A = [];
  A.push({ text: n.want, arrows: n.arrows.filter(a => a[2] === 'bad') });
  // A rook in its corner that nothing attacks is not worth a word of its own.
  const corner = p => p.type === 'r' && ['a1', 'h1', 'a8', 'h8'].includes(p.square) && !c.attackers(p.square, other(p.color)).length, L1 = R.loose(me), L2 = R.loose(foe), mine = L1.filter(p => !corner(p)), his = L2.filter(p => !corner(p)), list = (l, who) => and(l.map(p => `${who} ${NAME[p.type]} on ${p.square}`));
  F.push(['loose', me, L1.map(p => p.square)], ['loose', foe, L2.map(p => p.square)]);
  const none = (l, who) => (l.length ? `${who} only a rook in its corner has no guard` : `${who} every piece has a guard`);
  A.push({ text: mine.length ? `${cap(list(mine, 'your'))} ${mine.length > 1 ? 'have' : 'has'} no guard. ${his.length ? `On their side, ${list(his, 'the')} ${his.length > 1 ? 'have' : 'has'} none either.` : none(L2, 'On their side') + '.'}` : his.length ? `${cap(list(his, 'their'))} ${his.length > 1 ? 'have' : 'has'} no guard. ${none(L1, 'On your side')}.` : 'Very little. The pieces on both sides guard each other.', arrows: [], squares: [...mine, ...his].map(p => p.square) });
  // Checks and captures.
  const ms = c.moves({ verbose: true }), checks = ms.filter(m => /[+#]/.test(m.san)), take = ms.filter(m => m.captured), win = [...new Map(freeCaptures(x.fen).map(f => [f.m.san, f.m])).values()].slice(0, 2), mate = checks.find(m => m.san.includes('#'));
  F.push(['checks', [...new Set(checks.map(m => m.san))]], ['wins', win.map(m => m.san)], ['captures', take.length]);
  const cs = [...new Set(checks.map(m => m.san))], q = [];
  if (c.inCheck()) q.push(`You are in check, so first list the ways out: ${ms.length === 1 ? 'there is only one legal move' : `there are ${ms.length} legal moves`}.`);
  if (mate) q.push(`${mate.san} is checkmate.`);
  else {
    q.push(cs.length ? `Checks: ${and(cs.slice(0, 4))}${cs.length > 4 ? ` and ${cs.length - 4} more` : ''}.` : 'You have no checks.');
    q.push(!take.length ? 'You have no captures.' : win.length ? `${and(win.map(m => m.san))} ${win.length > 1 ? 'both win' : 'wins'} material straight away${win.some(m => uci(m) === x.played.u) ? `, and ${x.played.san} is ${x.drill ? 'the tempting one' : 'what you played'}. That is why the last question matters.` : win.some(m => uci(m) === x.best.u) ? '.' : ', so look hard at it. Then test it with the last question, because here there was something even better.'}` : take.length === 1 ? `Your only capture, ${take[0].san}, wins no piece by itself.` : `You have ${word(take.length)} captures, and none wins a piece by itself.`);
    const b = tryPlay(new Chess(x.fen), x.best.u);
    if (x.mateIn) q.push(`${b.san} starts a forced checkmate.`);
    else if (!win.some(m => uci(m) === x.best.u) && x.kind === 'missed' && (b.captured || /\+/.test(b.san))) q.push(`${b.san} is the one that works, but you have to look a few moves further to see it.`);
  }
  A.push({ text: q.join(' '), arrows: [] });
  const p = plan(x); F.push(...p.facts);
  const first = x.mateIn || x.kind === 'slow' || x.kind === 'pawn' ? '' : x.kind === 'missed' ? 'Take what is there first, then think about this. ' : 'Deal with the danger first, then think about this. ';
  A.push({ text: first + p.text, arrows: [], idea: p.idea });
  // The answer to his move against the answer to the better one.
  const r = x.bad.line[0] && tryPlay(new Chess(after(x.fen, x.played.u)), x.bad.line[0]), b = new Chess(after(x.fen, x.best.u)), e = [];
  if (r) e.push(`After ${x.played.san}, the answer is ${r.san}${/#/.test(r.san) ? '' : x.kind === 'mate' ? ', and that leads to checkmate' : r.captured && swap(new Chess(after(x.fen, x.played.u)), r) >= 2 ? `, taking your ${NAME[r.captured]}` : ''}.`);
  if (b.isCheckmate()) e.push(`After ${x.best.san}, there is no answer.`);
  else {
    const f = freeCaptures(b.fen()), a = x.good.line[1] && tryPlay(new Chess(b.fen()), x.good.line[1]), z = a && x.good.line[2] && tryPlay(new Chess(a.after), x.good.line[2]);
    if (!f.length) F.push(['nowins', x.best.u]);
    e.push(!f.length ? `After ${x.best.san}, ${T} has no capture that wins a piece${a ? `. The best try is ${a.san}` : ''}.` : a ? `After ${x.best.san}, the best try is ${a.san}${z ? `, and you answer with ${z.san}` : ''}.` : '');
  }
  A.push({ text: e.filter(Boolean).join(' '), arrows: [] });
  return { answers: A, facts: F };
}

export function lesson(id) { return IDEAS[id]; }
