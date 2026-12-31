// The rules of the square drill, apart from the screens so they can be tested alone.
// The morning alarm is built and tested, and stays off until he asks for it. Turning this on brings back its link, its page and its sound.
export const ALARM = false;
export const FILES = 'abcdefgh', ALL = [...FILES].flatMap(f => [1, 2, 3, 4, 5, 6, 7, 8].map(r => f + r));
export const NEED = [5, 10, 15, 20], KINDS = ['both', 'find', 'name'], SIDES = ['w', 'b', 'both'], USUAL = { need: 10, ask: 'both', side: 'w' };
const NTH = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

// Anything odd falls back to the usual setting, so a mistyped link still wakes him.
export function clean(o = {}) {
  const n = Math.round(+o.need);
  return { need: n >= 1 && n <= 50 ? n : USUAL.need, ask: KINDS.includes(o.ask) ? o.ask : USUAL.ask, side: SIDES.includes(o.side) ? o.side : USUAL.side };
}
export function readAlarm(search) { const q = new URLSearchParams(search); return ALARM && q.has('alarm') ? clean({ need: q.get('alarm') || undefined, ask: q.get('ask'), side: q.get('side') }) : null; }
export const alarmLink = (page, o) => { const c = clean(o); return `${page}?alarm=${c.need}&ask=${c.ask}&side=${c.side}`; };

// How to count to a square, from the side he is looking from.
export function where(sq, flip) {
  const f = FILES.indexOf(sq[0]), r = +sq[1];
  return `Column ${sq[0]} is the ${NTH[flip ? 7 - f : f]} from the left. Row ${r} is the ${NTH[flip ? 8 - r : r - 1]} from the bottom.`;
}

export class Round {
  // weak: squares he missed lately. About one new question in three comes from them.
  constructor(o, random = Math.random, weak = []) { Object.assign(this, clean(o)); this.random = random; this.weak = weak; this.got = 0; this.asked = 0; this.wrong = []; this.owed = []; this.recent = []; this.q = null; }
  get over() { return this.got >= this.need; }
  next() {
    // With both sides, the board turns round once, half way.
    const flip = this.side === 'b' || (this.side === 'both' && this.got >= Math.ceil(this.need / 2)), turned = !!this.q && flip !== this.q.flip;
    const back = this.owed.findIndex(m => m.at <= this.asked && m.sq !== this.q?.sq); let sq, kind = this.ask === 'both' ? (this.asked % 2 ? 'name' : 'find') : this.ask;
    if (back >= 0) ({ sq, kind } = this.owed.splice(back, 1)[0]);              // one he missed comes back a few questions later, asked the same way
    else { const left = ALL.filter(s => !this.recent.includes(s) && !this.owed.some(m => m.sq === s)); const sore = left.filter(s => this.weak.includes(s)), from = sore.length && this.random() < .35 ? sore : left; sq = from[Math.floor(this.random() * from.length)]; }
    this.recent = [...this.recent, sq].slice(-12); this.asked++;
    return this.q = { sq, kind, flip, turned };
  }
  answer(sq) {
    if (sq === this.q.sq) { this.got++; return true; }
    this.wrong.push(this.q.sq); this.owed.push({ sq: this.q.sq, kind: this.q.kind, at: this.asked + 2 }); return false;
  }
}
