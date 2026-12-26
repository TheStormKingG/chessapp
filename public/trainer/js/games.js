// Finished games from Chess.com's public monthly records. Never asks for games still being played.
const BASE = 'https://api.chess.com/pub/player/';
const DRAW = new Set(['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient']);

export class NetError extends Error { constructor(kind) { super(kind); this.kind = kind; } }

async function get(url, fetcher = fetch) {
  let r;
  try { r = await fetcher(url, { cache: 'no-cache' }); } catch { throw new NetError('offline'); }
  if (r.status === 404) throw new NetError('name');
  if (!r.ok) throw new NetError('busy');
  return r.json();
}
export const months = async (user, f) => (await get(BASE + encodeURIComponent(user.toLowerCase()) + '/games/archives', f)).archives.filter(u => /^https:\/\/api\.chess\.com\/pub\/player\/[^/]+\/games\/\d{4}\/\d{2}$/.test(u)).reverse();
export const month = async (url, user, f) => (await get(url, f)).games.map(g => simplify(g, user)).filter(Boolean).sort((a, b) => b.end - a.end);

export function simplify(g, user) {
  const u = user.toLowerCase();
  if (g.rules !== 'chess' || g.time_class !== 'rapid' || !g.pgn || !g.end_time) return null;
  const color = g.white.username.toLowerCase() === u ? 'w' : g.black.username.toLowerCase() === u ? 'b' : null;
  if (!color) return null;
  const [mine, theirs] = color === 'w' ? [g.white, g.black] : [g.black, g.white];
  const result = mine.result === 'win' ? 'win' : DRAW.has(mine.result) ? 'draw' : 'loss';
  return { id: g.uuid.slice(0, 13).replace('-', ''), url: g.url, end: g.end_time * 1000, color, opp: theirs.username, oppRating: theirs.rating, rating: mine.rating, result, how: mine.result, pgn: g.pgn };
}
