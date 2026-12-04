
/* 3.10.3 #4 Simkl Continue watching, both ways.
   Before: MKCinema only told Simkl when a title was finished (past 80 %), and never read anything back, so Simkl's
   Continue watching and MKCinema's never matched. Now:
   - while you watch, Simkl hears start / pause / stop like Trakt does (Simkl's scrobble), so a film or episode you
     stop part way is saved on Simkl as a paused playback you can resume from any app;
   - MKCinema reads your paused playbacks back from Simkl (and the next episode of the shows you are watching there)
     into Continue watching. It asks Simkl's cheap "anything new?" call first and only fetches what changed, at most
     every 10 minutes, as Simkl's rules ask. Your own newer progress on this device always wins.
   - every Simkl call now names the app (client_id, app-name, app-version), as Simkl asks.
   - Import watchlist asked Simkl for titles without their IMDb ids, so it imported nothing; it now asks for the ids. */
(() => {
  if (typeof Simkl === 'undefined' || typeof Scrobble === 'undefined' || typeof Trakt === 'undefined') return;
  const VER = typeof APP_VERSION !== 'undefined' ? String(APP_VERSION) : '3';
  const api0 = Simkl.api.bind(Simkl);
  Simkl.api = function (path, opts, again) {
    let p = String(path || ''); const cid = this.cid();
    if (cid && !/[?&]client_id=/.test(p)) p += `${p.includes('?') ? '&' : '?'}client_id=${encodeURIComponent(cid)}&app-name=mkcinema&app-version=${encodeURIComponent(VER)}`;
    return api0(p, opts, again);
  };
  // Import watchlist: the plain list has only Simkl's own ids; ids_only adds the IMDb ids MKCinema needs
  try {
    const il = Simkl.importList;
    if (/plantowatch'\)/.test(String(il))) Simkl.importList = async function () {
      const [mv, sh] = await Promise.all([this.api('/sync/all-items/movies/plantowatch?extended=ids_only').catch(() => null), this.api('/sync/all-items/shows/plantowatch?extended=ids_only').catch(() => null)]);
      const items = [...((mv && mv.movies) || []).map((x) => ({ type: 'movie', o: x.movie })), ...((sh && sh.shows) || []).map((x) => ({ type: 'series', o: x.show }))];
      return Watch.merge(items.filter((x) => x.o && x.o.ids && x.o.ids.imdb).map((x) => ({ id: x.o.ids.imdb, type: x.type, name: x.o.title, releaseInfo: String(x.o.year || '') })));
    };
  } catch (e) { /* keep the old import */ }

  /* ---- scrobble: one call per real start, pause or stop. Simkl locks a user's scrobbles for 20 s after each one, so
     a change that comes sooner waits for the lock to end, and only the newest one is sent. ---- */
  const Q = { at: 0, t: 0 };
  const post = (action, body, retry) => {
    Q.at = Date.now();
    Simkl.api(`/scrobble/${action}`, { method: 'POST', body }).catch((e) => {
      if (!retry && /RATE_LIMIT|\b400\b/i.test(String((e && e.message) || ''))) { clearTimeout(Q.t); Q.t = setTimeout(() => post(action, body, true), 21000); }
    });
  };
  const queue = (action, body) => {
    clearTimeout(Q.t); const wait = 21000 - (Date.now() - Q.at);
    if (wait <= 0) post(action, body); else Q.t = setTimeout(() => post(action, body), wait);
  };
  const send = Scrobble.send;
  Scrobble.send = function (action) {
    const r = send.apply(this, arguments);
    try {
      if (/^(start|pause|stop)$/.test(action) && this.ctx && Simkl.on()) {
        const it = Trakt.item(this.ctx), pct = Number(this.pct());
        if (it && isFinite(pct)) queue(action, { ...it, progress: Number(Math.max(0, Math.min(100, pct)).toFixed(2)) });
      }
    } catch (e) { /* Simkl stays as it was */ }
    return r;
  };

  /* ---- reading back: paused playbacks and the next episode of shows marked Watching on Simkl ---- */
  const SimklCW = {
    busy: false, at: 0, GAP: 10 * 60e3,
    snap() { return Store.get('simklAct', {}); },
    keyOf(x) {
      const o = x.movie || x.show || x.anime; const imdb = o && o.ids && /^tt\d+$/.test(String(o.ids.imdb || '')) ? o.ids.imdb : '';
      if (!imdb) return null;
      if (x.movie || x.type === 'movie') return { key: imdb, imdb, type: 'movie', name: o.title || '' };
      const e = x.episode || {}; const s = Number(e.tvdb_season != null ? e.tvdb_season : e.season), n = Number(e.tvdb_number != null ? e.tvdb_number : e.number);
      if (!(s >= 0) || !(n > 0)) return null;
      return { key: `${imdb}:${s}:${n}`, imdb, type: 'series', name: o.title || '', season: s, episode: n, epTitle: e.title || '' };
    },
    entry(k, at, extra) {
      const m = { id: k.imdb, type: k.type };
      return { videoId: k.key, metaId: k.imdb, type: k.type, name: k.name, poster: metaPoster(m), background: metaBg(m), genres: [], season: k.season, episode: k.episode, epTitle: k.epTitle || undefined, at, sk: 1, ...extra };
    },
    async pull(force) {
      if (!Simkl.on() || this.busy || (!force && Date.now() - this.at < this.GAP)) return false;
      this.busy = true; this.at = Date.now(); let changed = false;
      try {
        const act = await Simkl.api('/sync/activities'); if (!act || typeof act !== 'object') return false;
        const old = this.snap(), pb = (a) => ['tv_shows', 'anime', 'movies'].map((k) => (a[k] && a[k].playback) || '').join('|'), wt = (a) => ['tv_shows'].map((k) => (a[k] && (a[k].watching || a[k].all)) || '').join('|');
        if (old.all && old.all === act.all) return false;
        if (!old.all || pb(old) !== pb(act)) changed = (await this.playback()) || changed;
        if (!old.all || wt(old) !== wt(act)) changed = (await this.upNext(old.all || '')) || changed;
        Store.set('simklAct', act);
      } catch (e) { /* offline or signed out: try again later */ } finally { this.busy = false; }
      if (changed) this.redraw();
      return changed;
    },
    // paused playbacks (Simkl keeps them 7 days on a free account): the whole list, it is small
    async playback() {
      const list = await Simkl.api('/sync/playback'); if (!Array.isArray(list)) return false;
      const live = new Set(); let n = 0;
      for (const x of list) {
        const k = this.keyOf(x); const pct = Number(x.progress); if (!k || !(pct > 1 && pct < 95)) continue;
        live.add(k.key);
        const at = Date.parse(x.paused_at) || Date.now(), cur = S.progress[k.key];
        if (cur && (cur.at || 0) >= at) continue;                         // this device watched it more recently
        const w = typeof watchedMap === 'function' ? watchedMap()[k.key] : 0; if (w && w >= at) continue;
        const d = cur && cur.d > 60 ? cur.d : (k.type === 'movie' ? 6600 : 2700);
        S.progress[k.key] = this.entry(k, at, { t: d * pct / 100, d, pct, skFix: !(cur && cur.d > 60), bingeGroup: cur && cur.bingeGroup, addon: cur && cur.addon, thumb: cur && cur.thumb });
        n++;
      }
      // a paused playback that came from Simkl and is gone there now (finished or cleared elsewhere) leaves too
      Object.keys(S.progress).forEach((id) => { const p = S.progress[id]; if (p && p.sk === 1 && p.pct != null && !live.has(id)) { delete S.progress[id]; n++; } });
      if (n) Store.set('progress', S.progress);
      return n > 0;
    },
    // the next episode of each show marked Watching on Simkl (shows only: anime episode numbers differ between services)
    async upNext(from) {
      const q = from ? `/sync/all-items/shows?extended=full&date_from=${encodeURIComponent(from)}` : '/sync/all-items/shows/watching?extended=full';
      const r = await Simkl.api(q); const shows = (r && r.shows) || [];
      const map = Store.get('simklUp', {}); let n = 0;
      for (const x of shows) {
        const o = x.show || {}, imdb = o.ids && /^tt\d+$/.test(String(o.ids.imdb || '')) ? o.ids.imdb : ''; if (!imdb) continue;
        const m = /^S(\d+)E(\d+)$/i.exec(String(x.next_to_watch || ''));
        if (x.status !== 'watching' || !m) { if (map[imdb]) { delete map[imdb]; n++; } continue; }
        map[imdb] = { s: Number(m[1]), e: Number(m[2]), at: Date.parse(x.last_watched_at) || 0, name: o.title || '', rt: Number(o.runtime) || 0 }; n++;
      }
      Store.set('simklUp', map);
      // Continue watching gets the next episode of the 12 shows watched most recently, unless this device has newer progress on that show
      const S0 = Object.values(S.progress);
      Object.keys(S.progress).forEach((id) => { const p = S.progress[id]; if (p && p.sk === 2) delete S.progress[id]; });
      Object.entries(map).sort((a, b) => b[1].at - a[1].at).slice(0, 12).forEach(([imdb, u]) => {
        const key = `${imdb}:${u.s}:${u.e}`; if (S.progress[key]) return;
        if (S0.some((p) => p && p.metaId === imdb && !p.sk && (p.at || 0) >= u.at)) return;
        if (typeof isWatched === 'function' && isWatched(key)) return;
        S.progress[key] = this.entry({ key, imdb, type: 'series', name: u.name, season: u.s, episode: u.e }, u.at || Date.now() - 864e5, { t: 0, d: (u.rt || 45) * 60, sk: 2 });
      });
      Store.set('progress', S.progress);
      return n > 0 || Object.keys(map).length > 0;
    },
    /* Continue watching is redrawn in place, never while the remote is on it */
    redraw() {
      try {
        if (S.view !== 'home') return;
        const sec = document.getElementById('cwRow');
        if (sec && sec.contains(document.activeElement)) { setTimeout(() => this.redraw(), 4000); return; }
        const cw = Layout.shows('cw') ? continueItems() : [];
        if (sec && cw.length) { fillRail(sec, cw.slice(0, 20).map((p) => cardHTML({ id: p.metaId, type: p.type, name: p.name, poster: p.poster, background: p.background, genres: p.genres }, { wide: true, progress: p, sub: progressSub(p) })).join('')); return; }
        if (!sec && cw.length && !(typeof IS_TV !== 'undefined' && IS_TV && document.activeElement && document.activeElement !== document.body)) rerender();
      } catch (e) { /* the next Home visit shows it */ }
    },
  };
  window.SimklCW = SimklCW;
  // the next episode of a Simkl show shows its episode, not "45:00 left"
  try { const ps = progressSub; progressSub = function (p) { if (p && p.sk === 2 && p.season != null) return `S${p.season} · E${p.episode}`; return ps.apply(this, arguments); }; } catch (e) { /* default label */ }
  // a playback read from Simkl knows its percent, not its length: the place is set once the film's real length is known
  try {
    video.addEventListener('loadedmetadata', () => {
      try {
        const c = P.ctx; if (!c) return; const key = c.video ? c.video.id : c.meta.id, p = S.progress[key];
        if (!p || !p.skFix || !(p.pct > 0)) return; const d = pDur(); if (!isFinite(d) || d < 60) return;
        p.skFix = false; p.d = d; const t = d * p.pct / 100;
        if (Math.abs(pNow() - t) > 30 && pNow() < t) pSeek(t, { user: false });
      } catch (e) { /* plays from where it started */ }
    });
  } catch (e) { /* no web player here */ }
  const kick = (force) => setTimeout(() => SimklCW.pull(force).catch(() => {}), force ? 0 : 6000);
  kick(false);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(false); });
  // connecting Simkl brings its Continue watching in at once
  try { const cq = Simkl.connectQR; Simkl.connectQR = async function () { const r = await cq.apply(this, arguments); if (r) { Store.set('simklAct', {}); SimklCW.at = 0; kick(true); } return r; }; } catch (e) { /* none */ }
  try { const out = Simkl.out; Simkl.out = async function () { const r = await out.apply(this, arguments); Store.set('simklAct', {}); Store.set('simklUp', {}); Object.keys(S.progress).forEach((id) => { if (S.progress[id] && S.progress[id].sk === 2) delete S.progress[id]; }); Store.set('progress', S.progress); return r; }; } catch (e) { /* none */ }
})();
