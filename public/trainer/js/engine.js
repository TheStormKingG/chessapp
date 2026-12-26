// Talks to Stockfish in plain text messages. One job at a time, urgent jobs first.
export class Engine {
  constructor(port, { hash = 32 } = {}) {
    this.port = port; this.queue = []; this.job = null; this.dead = null;
    this.ready = new Promise((ok, no) => { this._ok = ok; this._no = no; });
    port.onmessage = e => this._line(typeof e === 'string' ? e : e.data);
    port.onerror = e => this._fail(new Error((e && e.message) || 'engine stopped'));
    port.postMessage('uci');
    port.postMessage('setoption name Hash value ' + hash);
    port.postMessage('isready');
  }
  _fail(err) {
    this.dead = err; this._no(err);
    if (this.job) this.job.no(err);
    for (const j of this.queue) j.no(err);
    this.queue = []; this.job = null;
  }
  // Returns [{cp|mate, pv:[uci]}] best first, scored for the side to move.
  search(fen, { nodes = 80000, lines = 1, urgent = false, fresh = false } = {}) {
    if (this.dead) return Promise.reject(this.dead);
    return new Promise((ok, no) => {
      const job = { fen, nodes, lines, fresh, ok, no, out: [] };
      if (urgent) this.queue.unshift(job); else this.queue.push(job);
      this.ready.then(() => this._next(), () => {});
    });
  }
  _next() {
    if (this.job || !this.queue.length) return;
    const j = (this.job = this.queue.shift());
    if (j.fresh) this.port.postMessage('ucinewgame');
    this.port.postMessage('setoption name MultiPV value ' + j.lines);
    this.port.postMessage('position fen ' + j.fen);
    this.port.postMessage('go nodes ' + j.nodes);
  }
  _line(s) {
    if (typeof s !== 'string') return;
    if (s === 'readyok') return this._ok();
    const j = this.job; if (!j) return;
    if (s.startsWith('info ') && s.includes(' pv ')) {
      if (/ (upper|lower)bound /.test(s)) return;
      const k = +(/ multipv (\d+)/.exec(s) || [0, 1])[1] - 1;
      const sc = / score (cp|mate) (-?\d+)/.exec(s); if (!sc) return;
      j.out[k] = { [sc[1]]: +sc[2], pv: s.slice(s.indexOf(' pv ') + 4).trim().split(' '), depth: +(/ depth (\d+)/.exec(s) || [0, 0])[1] };
    } else if (s.startsWith('bestmove')) {
      this.job = null; j.ok(j.out.filter(Boolean)); this._next();
    }
  }
}
