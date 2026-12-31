// Sign in with Google, and the same results on every device. The app works without it.
// Both values below are public by design: the database only ever shows a person their own rows.
const URL_ = 'https://wkmuvgmlgolvuezdtbvh.supabase.co', KEY = 'sb_publishable_j1OxgdnLLYexHKgCC8txLQ_lXvSfVDa';
const BOX = 'chesstrainer.auth', TRY = 'chesstrainer.try';

export class Cloud {
  // finished() lists his finished games with the idea each loss turned on.
  constructor(store, changed, finished = () => []) {
    this.store = store; this.finished = finished; this.changed = changed; this.ready = false; this.busy = false; this.error = null; this.synced = 0; this.sent = new Set(); this.games = new Set(); this.s = null; this.again = false;
    try { this.s = JSON.parse(localStorage.getItem(BOX)); } catch { /* signed out */ }
  }
  get on() { return !!this.s; }
  get email() { return this.s?.email || ''; }
  keep(s) { this.s = s; try { if (s) localStorage.setItem(BOX, JSON.stringify(s)); else localStorage.removeItem(BOX); } catch { /* stays for this visit */ } }

  // Shows the button only when Google sign-in is really switched on.
  async look() {
    if (this.on) { this.ready = true; return; }
    try { const r = await fetch(`${URL_}/auth/v1/settings`, { headers: { apikey: KEY } }); this.ready = r.ok && (await r.json()).external?.google === true; } catch { this.ready = false; }
    this.changed();
  }
  async signIn(go = u => location.assign(u)) {
    const v = b64(crypto.getRandomValues(new Uint8Array(48))), c = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))));
    localStorage.setItem(TRY, v);
    go(`${URL_}/auth/v1/authorize?provider=google&code_challenge=${c}&code_challenge_method=s256&redirect_to=${encodeURIComponent(here())}`);
  }
  // Coming back from Google. Returns 'in', 'failed' or null when this is an ordinary visit.
  async finish() {
    const q = new URLSearchParams(location.search), code = q.get('code'), bad = q.get('error') || new URLSearchParams(location.hash.slice(1)).get('error');
    if (!code && !bad) return null;
    history.replaceState(null, '', here());
    const v = localStorage.getItem(TRY); localStorage.removeItem(TRY);
    if (!code || !v) return 'failed';
    try { await this.token('pkce', { auth_code: code, code_verifier: v }); return 'in'; } catch { return 'failed'; }
  }
  async token(kind, body) {
    const r = await fetch(`${URL_}/auth/v1/token?grant_type=${kind}`, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw Object.assign(new Error('sign-in'), { status: r.status });
    const x = await r.json();
    this.keep({ a: x.access_token, r: x.refresh_token, until: Date.now() + x.expires_in * 1000, id: x.user.id, email: x.user.email || '' });
  }
  async fresh() {
    if (Date.now() < this.s.until - 60000) return;
    try { await this.token('refresh_token', { refresh_token: this.s.r }); }
    catch (e) {
      let other = null; try { other = JSON.parse(localStorage.getItem(BOX)); } catch { /* none */ }
      if (other && other.r !== this.s.r) { this.s = other; return; }            // another tab already renewed it
      if (e.status >= 400 && e.status < 500 && e.status !== 429) { this.keep(null); throw Object.assign(new Error('out'), { out: true }); }
      throw e;
    }
  }
  async call(path, { method = 'GET', body, prefer } = {}) {
    await this.fresh();
    const r = await fetch(`${URL_}/rest/v1/${path}`, { method, headers: { apikey: KEY, authorization: `Bearer ${this.s.a}`, ...(body ? { 'content-type': 'application/json' } : {}), ...(prefer ? { prefer } : {}) }, body: body && JSON.stringify(body) });
    if (!r.ok) throw Object.assign(new Error('save'), { status: r.status });
    return method === 'GET' ? r.json() : null;
  }
  signOut() {
    const s = this.s; this.keep(null); this.sent.clear(); this.games.clear(); this.synced = 0; this.error = null; this.ready = true;
    if (s) fetch(`${URL_}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: KEY, authorization: `Bearer ${s.a}` } }).catch(() => {});
    this.changed();
  }

  async all(path, order) {
    const rows = []; for (let at = 0; ; at += 1000) { const part = await this.call(`${path}&order=${order}&limit=1000&offset=${at}`); rows.push(...part); if (part.length < 1000) return rows; }
  }
  async add(table, on, rows) {
    for (let i = 0; i < rows.length; i += 500) await this.call(`${table}?on_conflict=${on}`, { method: 'POST', prefer: 'resolution=ignore-duplicates,return=minimal', body: rows.slice(i, i + 500).map(x => ({ user_id: this.s.id, ...x })) });
  }

  // Brings in what other devices saved, then sends what this one has. Adds up, never overwrites.
  async sync() {
    if (!this.on) return;
    if (this.busy) { this.again = true; return; }
    this.busy = true; this.error = null; let before = this.store.d.user;
    try {
      do {
        this.again = false; const d = this.store.d;
        const [p] = await this.call('trainer_profiles?select=chess_user,start_at,plan,plan_at'), rows = await this.all('trainer_results?select=game,at,code', 'at,game,code');
        const done = await this.all('trainer_practice?select=drill,at,idea,how,level,code,hints,misses,ms,fresh', 'at,drill'), [f] = await this.call('trainer_focus?select=lead,also,rest,start,size,note,set_at,until_at');
        // The four short drills have a table of their own. Until it is there, their results wait on this device.
        let skills = null; try { skills = await this.all('trainer_skills?select=drill,at,item,how,level,code,good,total,ms,missed', 'at,drill'); } catch (e) { if (e.out || e.status !== 404) throw e; }
        if (!this.games.size) for (const g of await this.all('trainer_games?select=game', 'game')) this.games.add(g.game);
        if (!this.on) return;
        for (const x of rows) this.sent.add(`${x.game}|${x.at}|${x.code}`);
        for (const x of done) this.sent.add(`${x.drill}|${x.at}`);
        for (const x of skills || []) this.sent.add(`s|${x.drill}|${x.at}`);
        if (p) {
          const got = this.store.merge({ user: p.chess_user, start: p.start_at, plan: p.plan, planAt: p.plan_at, events: rows.map(x => [x.game, x.at, x.code]), tries: done.map(x => [x.drill, x.at, x.idea, x.how, x.level, x.code, x.hints, x.misses, x.ms, x.fresh ? 1 : 0]), skills: (skills || []).map(x => [x.drill, x.at, x.item, x.how, x.level, x.code, x.good, x.total, x.ms, x.missed]) });
          if (got?.wrongUser) { this.error = { user: got.wrongUser }; return; }
        }
        d.focus = f ? { lead: f.lead, also: f.also, rest: f.rest, start: f.start, size: f.size, note: f.note, at: f.set_at, until: f.until_at } : null; this.store.save();
        if (d.user && d.start) {
          const same = p && p.start_at === d.start && p.plan === d.plan && p.plan_at === (d.planAt || 0);
          if (!same) await this.call('trainer_profiles?on_conflict=user_id', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: { user_id: this.s.id, chess_user: d.user, start_at: d.start, plan: d.plan, plan_at: d.planAt || 0 } });
          const fresh = d.events.filter(e => !this.sent.has(e.join('|'))), tries = d.tries.filter(t => !this.sent.has(t[0] + '|' + t[1])), games = this.finished().filter(g => !this.games.has(g.game));
          await this.add('trainer_results', 'user_id,game,at,code', fresh.map(([game, at, code]) => ({ game, at, code }))); fresh.forEach(e => this.sent.add(e.join('|')));
          await this.add('trainer_practice', 'user_id,drill,at', tries.map(([drill, at, idea, how, level, code, hints, misses, ms, n]) => ({ drill, at, idea, how, level, code, hints, misses, ms, fresh: n === 1 }))); tries.forEach(t => this.sent.add(t[0] + '|' + t[1]));
          if (skills) { const l = d.skills.filter(t => !this.sent.has(`s|${t[0]}|${t[1]}`)); await this.add('trainer_skills', 'user_id,drill,at', l.map(([drill, at, item, how, level, code, good, total, ms, missed]) => ({ drill, at, item, how, level, code, good, total, ms, missed }))); l.forEach(t => this.sent.add(`s|${t[0]}|${t[1]}`)); }
          await this.add('trainer_games', 'user_id,game', games); games.forEach(g => this.games.add(g.game));
        }
        this.synced = Date.now();
      } while (this.again);
    } catch (e) { this.error = e.out ? 'out' : 'net'; }
    finally { this.busy = false; this.changed(before !== this.store.d.user); }
  }
}
const here = () => location.origin + location.pathname;
const b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
