// Pull down at the top of any screen to bring in the newest version of the app.
// It never starts on a board you can still move on, in a text box, or further down the page.
const GO = 60, MOST = 84, REST = 52;
const NOT_HERE = '.board.live, .promo, .alarm, .wake, .skill, .squares, input, textarea, select, dialog';

// load() either reloads the page, or answers with a sentence that says why it could not.
export function watchPull(load) {
  const el = (t, c) => { const e = document.createElement(t); if (c) e.className = c; return e; };
  const strip = el('div', 'pull'), box = el('div', 'pullbox'), words = el('span'), line = el('i');
  words.setAttribute('role', 'status'); box.append(words, line); strip.append(box); document.body.prepend(strip);
  let from = null, high = 0, busy = false;
  const size = n => { high = n; strip.style.height = n + 'px'; line.style.transform = `scaleX(${Math.min(1, n / GO)})`; words.style.opacity = Math.min(1, n / 40); };
  const rest = () => { from = null; strip.className = 'pull ease'; size(0); words.textContent = ''; };

  addEventListener('touchstart', e => {
    if (busy) return;
    if (from && from.on) rest();
    from = null;
    if (e.touches.length !== 1 || scrollY > 0 || e.target.closest?.(NOT_HERE)) return;
    from = { x: e.touches[0].clientX, y: e.touches[0].clientY, on: false };
  }, { passive: true });
  addEventListener('touchmove', e => {
    if (!from || busy) return;
    const dy = e.touches[0].clientY - from.y, dx = Math.abs(e.touches[0].clientX - from.x);
    if (!from.on) {
      if (!dy && !dx) return;
      if (dy <= 0 || dx > dy || scrollY > 0) { from = null; return; }   // scrolling or a sideways swipe
      from.on = true; strip.className = 'pull';
    }
    if (e.cancelable) e.preventDefault();
    size(Math.max(0, Math.min(MOST, dy * 0.45)));
    words.textContent = high >= GO ? 'Let go to reload' : 'Pull down to reload';
  }, { passive: false });
  addEventListener('touchcancel', () => { if (from && !busy) rest(); });
  addEventListener('touchend', async () => {
    if (!from || busy) return;
    if (!from.on || high < GO) { if (from.on) rest(); from = null; return; }
    from = null; busy = true; strip.className = 'pull ease busy'; size(REST); words.textContent = 'Getting the newest version…';
    let sorry; try { sorry = await load(); } catch { sorry = 'That did not work. Pull down to try again.'; }
    if (!sorry) return;                                                 // the page is on its way
    strip.className = 'pull ease'; words.textContent = sorry;
    setTimeout(() => { busy = false; rest(); }, 2600);
  });
}
