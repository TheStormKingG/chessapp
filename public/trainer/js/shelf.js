// His finished games as plain move lists, for the memory and opening drills. They stay in this browser.
import { months, month } from './games.js';
const KEY = 'chesstrainer.games', ENOUGH = 300, MOST = 500;
const MOVE = /^(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)[+#]?$/;
export const movesOf = pgn => pgn.replace(/\r/g, '').split('\n\n').slice(1).join(' ').replace(/\{[^}]*\}/g, ' ').replace(/\d+\.+/g, ' ').split(/\s+/).filter(t => MOVE.test(t));

export class Shelf {
  constructor({ box = globalThis.localStorage, get = { months, month } } = {}) { this.box = box; this.get = get; this.d = { v: 1, user: '', at: 0, months: {}, list: [] }; try { const x = JSON.parse(box.getItem(KEY)); if (x?.v === 1) this.d = x; } catch { /* it fills again */ } }
  // Newest first: { id, end, color, result, opp, moves }.
  get games() { return this.d.list; }
  save() { try { this.box.setItem(KEY, JSON.stringify(this.d)); } catch { /* it is read again next time */ } }
  clear() { this.d = { v: 1, user: '', at: 0, months: {}, list: [] }; try { this.box.removeItem(KEY); } catch { /* nothing to clear */ } }
  // Reads back far enough to know what he plays. Two calls at once share one trip.
  fill(user) { return this.busy ||= this._fill(user).finally(() => { this.busy = null; }); }
  async _fill(user) {
    if (this.d.user.toLowerCase() !== user.toLowerCase()) this.clear(); this.d.user = user;
    if (this.d.list.length && Date.now() - this.d.at < 600000) return this.games;
    const have = new Set(this.d.list.map(g => g.id)); let total = 0;
    for (const url of await this.get.months(user)) {
      const [y, m] = url.split('/').slice(-2).map(Number), over = Date.UTC(y, m, 1) + 864e5;
      if (!(this.d.months[url] > over)) {                                   // a month that is over never changes
        for (const g of await this.get.month(url, user)) if (!have.has(g.id)) { const moves = movesOf(g.pgn); if (moves.length < 4) continue; have.add(g.id); this.d.list.push({ id: g.id, end: g.end, color: g.color, result: g.result, opp: g.opp, moves: moves.join(' ') }); }
        this.d.months[url] = Date.now();
      }
      total = this.d.list.length; if (total >= ENOUGH) break;
    }
    this.d.list.sort((a, b) => b.end - a.end); this.d.list.length = Math.min(this.d.list.length, MOST); this.d.at = Date.now(); this.save();
    return this.games;
  }
}
