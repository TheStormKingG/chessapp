// The alarm sound. It is worked out here, so there is no file to load, and played by an <audio> element, because an iPhone's silent switch mutes the other kind of web sound.
const RATE = 22050, LONG = 2.4;
const HITS = [[0, 1318.5], [.15, 1046.5], [.3, 1318.5], [.45, 1568], [.9, 1318.5], [1.05, 1046.5], [1.2, 1318.5], [1.35, 1568]];
const PARTS = [[1, .62, 7], [2, .34, 9], [3.01, .2, 13], [4.2, .1, 18]];      // a small bell: how high, how loud, how fast it fades

export function samples() {
  const n = Math.round(RATE * LONG), out = new Float32Array(n);
  for (const [at, f] of HITS) for (let i = 0, from = Math.round(at * RATE); i < RATE * .9; i++) {
    const t = i / RATE, rise = Math.min(1, t / .003); let v = 0;
    for (const [m, loud, fade] of PARTS) v += loud * Math.exp(-t * fade) * Math.sin(2 * Math.PI * f * m * t);
    out[(from + i) % n] += v * rise;                                           // the last note rings on into the first, so the loop has no gap
  }
  let top = 0; for (let i = 0; i < n; i++) { out[i] = Math.tanh(out[i] * 1.7); top = Math.max(top, Math.abs(out[i])); }
  for (let i = 0; i < n; i++) out[i] *= .96 / top;
  return out;
}
export function wav() {
  const s = samples(), b = new ArrayBuffer(44 + s.length * 2), v = new DataView(b), word = (at, t) => { for (let i = 0; i < 4; i++) v.setUint8(at + i, t.charCodeAt(i)); };
  word(0, 'RIFF'); v.setUint32(4, 36 + s.length * 2, true); word(8, 'WAVE'); word(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); word(36, 'data'); v.setUint32(40, s.length * 2, true);
  for (let i = 0; i < s.length; i++) v.setInt16(44 + i * 2, Math.round(s[i] * 32767), true);
  return b;
}

const KEYS = ['play', 'pause', 'stop'];
export class Noise {
  constructor() { this.on = false; this.a = null; this.lock = null; }
  // Answers true once it can be heard. Safari says no until he has tapped the page.
  async start(name) {
    this.on = true;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older phones do without */ }
    if (!this.a) {
      this.a = new Audio(); this.url = URL.createObjectURL(new Blob([wav()], { type: 'audio/wav' })); this.a.src = this.url; this.a.loop = true; this.a.setAttribute('playsinline', '');
      for (const k of ['pause', 'ended']) this.a.addEventListener(k, () => { if (this.on) setTimeout(() => this.again(), 300); });
    }
    const ok = await this.again();
    if (ok) {
      try { navigator.mediaSession.metadata = new MediaMetadata({ title: name }); for (const k of KEYS) navigator.mediaSession.setActionHandler(k, () => this.again()); } catch { /* no controls on the lock screen */ }
      this.awake();
    }
    return ok;
  }
  // Goes on if anything stopped it before the drill is done.
  async again() { if (!this.on || !this.a) return false; if (!this.a.paused) return true; try { await this.a.play(); return this.on; } catch { return false; } }
  // Keeps the screen lit while the alarm is on.
  async awake() { if (!this.on || document.visibilityState !== 'visible') return; try { const l = await navigator.wakeLock.request('screen'); if (this.on) this.lock = l; else l.release(); } catch { /* the screen dims as usual */ } }
  stop() {
    this.on = false;
    if (this.a) { this.a.pause(); this.a.removeAttribute('src'); this.a.load(); URL.revokeObjectURL(this.url); this.a = null; }
    try { for (const k of KEYS) navigator.mediaSession.setActionHandler(k, null); navigator.mediaSession.metadata = null; } catch { /* nothing to clear */ }
    try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch { /* nothing to clear */ }
    this.lock?.release?.().catch?.(() => {}); this.lock = null;
  }
}
