
/* 3.12 Your cloud on title pages. With only a debrid key (no stream addon), what is already in the person's debrid
   account now plays from the title itself:
   - every film and episode in the account is matched to its title by name (the same matcher as Your files, Cinemeta),
   - it is the first source on that title (season packs: the right episode inside the pack),
   - and it fills two Home rows, "Films in your cloud" and "Series in your cloud".
   Only the person's own account is read, with their own key, straight from the service. Nothing is searched for. The
   index (names and matches, no links and no key) lives in Cache Storage and is read again at most every 20 minutes. */
(() => {
  const safe = (fn, d) => { try { return fn(); } catch (e) { return d; } };
  const ADDON = 'mkc-virtual://mkc.yourcloud', AID = 'mkc.yourcloud', CN = 'mkc-cloud', MAX = 400, FRESH = 20 * 60e3;
  const count = (k) => safe(() => Usage.feat && Usage.feat(k));
  const DB = {
    async open() { try { return await caches.open(CN); } catch (e) { return null; } },
    async get(k, d) { const c = await this.open(); if (!c) return d; try { const r = await c.match(`https://mkc.local/cloud/${k}`); return r ? await r.json() : d; } catch (e) { return d; } },
    async put(k, v) { const c = await this.open(); if (c) await c.put(`https://mkc.local/cloud/${k}`, new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } })).catch(() => {}); },
  };
  // "Show.Name.S02.1080p…", "Show Name Season 2", "Show.Name.Complete.Series": a pack of episodes, not a film
  const PACK = /^(.*?)[\s._(\[-]+(?:S(\d{1,2})(?![\s._-]*E\d)(?:[\s._-]*-?[\s._-]*S?\d{1,2})?|Season[\s._-]*(\d{1,2})|(?:the[\s._-]+)?complete[\s._-]+(?:series|seasons?|collection))(?=[\s._)\]-]|$)/i;
  const parseItem = (name) => {
    // a torrent name has no extension: "Film.Name.2019" must not lose ".2019" as if it were one
    const n = String(name || '').split('/').pop(), p = safe(() => MkLan.parse(VIDEO_EXT.test(n) ? n : `${n}.mkv`), null);
    if (p && p.type === 'series') return p;
    const m = n.replace(/\.[a-z0-9]{2,4}$/i, (x) => (VIDEO_EXT.test(x) ? '' : x)).match(PACK);
    if (m && m[1]) { const show = safe(() => MkLan.parse(`${m[1]}.mkv`), null); if (show && show.name) return { type: 'series', name: show.name, year: show.year, s: m[2] ? Number(m[2]) : m[3] ? Number(m[3]) : null, e: null, pack: true }; }
    return p;
  };
  const C = {
    svc: '', idx: null, loading: null, refreshing: null, files: new Map(), urls: new Map(),
    on() { return safe(() => !!Vault.service(), false) && typeof MyCloud !== 'undefined' && !!window.MkLan; },
    async load() {
      const svc = safe(() => Vault.service(), null); if (!svc) { this.idx = null; return null; }
      if (this.idx && this.svc === svc) return this.idx;
      if (!this.loading) this.loading = DB.get(`idx-${svc}`, null).then((d) => { this.svc = svc; this.idx = d; this.loading = null; return d; });
      return this.loading;
    },
    stale() { return !this.idx || Date.now() - (this.idx.at || 0) > FRESH; },
    /* read the account and match what is new (names already matched keep their match) */
    async refresh(force) {
      if (!this.on()) return null;
      await this.load();
      if (!force && !this.stale()) return this.idx;
      if (this.refreshing) return this.refreshing;
      this.refreshing = (async () => {
        const svc = Vault.service(); MyCloud.svc = svc;
        let items; try { items = await Vault.within(MyCloud.list(), 30000, 'Your debrid service did not answer'); } catch (e) { count('cloud:list_fail'); return this.idx; }
        items = items.slice().sort((a, b) => String(b.at || '').localeCompare(String(a.at || ''))).slice(0, MAX);
        const old = new Map(((this.idx && this.idx.svc === svc && this.idx.items) || []).map((x) => [x.id, x]));
        const out = items.map((it) => { const o = old.get(it.id); return o && o.name === it.name ? { ...o, size: it.size, at: it.at, files: it.files } : { id: it.id, name: it.name, size: it.size, at: it.at, files: it.files, q: parseItem(it.name) }; });
        const todo = new Map(); out.forEach((x) => { if (x.m === undefined && x.q) { const k = `${x.q.type}|${normTitle(x.q.name)}|${x.q.year || ''}`; if (!todo.has(k)) todo.set(k, x.q); } });
        const res = new Map(), keys = [...todo.keys()]; let at = 0;
        await Promise.all([0, 1, 2, 3].map(async () => { for (let k; (k = keys[at++]) !== undefined;) res.set(k, await MkLan.match(todo.get(k)).catch(() => null)); }));
        out.forEach((x) => { if (x.m !== undefined || !x.q) return; const v = res.get(`${x.q.type}|${normTitle(x.q.name)}|${x.q.year || ''}`); if (v !== null && v !== undefined) x.m = v; });
        safe(() => { if (MkLan.memoDirty) { MkLan.memoDirty = false; caches.open('mkc-lan').then((c) => c.put('https://mkc.local/lan/match', new Response(JSON.stringify(MkLan.memo), { headers: { 'Content-Type': 'application/json' } }))).catch(() => {}); } });
        const d = { at: Date.now(), svc, items: out };
        this.idx = d; this.svc = svc; await DB.put(`idx-${svc}`, d);
        out.forEach((x) => { if (x.files) this.files.set(`${svc}:${x.id}`, x.files); });
        count(`cloud:indexed:${out.filter((x) => x.m).length ? 'some' : 'none'}`);
        this.mount(true);
        return d;
      })().finally(() => { this.refreshing = null; });
      return this.refreshing;
    },
    async filesOf(it) {
      const k = `${this.svc}:${it.id}`; if (this.files.has(k)) return this.files.get(k);
      if (it.files && this.svc !== 'tb') return it.files;
      MyCloud.svc = this.svc;
      const f = await Vault.within(MyCloud.files(it), 15000, 'Your debrid service did not answer');
      this.files.set(k, f); return f;
    },
    /* ---- sources on a title ---- */
    async streams(type, id) {
      if ((type !== 'movie' && type !== 'series') || !this.on()) return [];
      if (safe(() => typeof Seats !== 'undefined' && Seats.kids(), false)) return [];
      await this.load(); if (this.stale()) this.refresh();   // a first or old index: these sources come next time, never wait
      if (!this.idx) return [];
      const [tt, se, ep] = String(id).split(':'), S0 = Number(se), E0 = Number(ep);
      const hits = this.idx.items.filter((x) => x.m && x.m.id === tt && x.q && x.q.type === type && (type === 'movie' || (x.q.pack ? (x.q.s == null || x.q.s === S0) : (x.q.s === S0 && x.q.e === E0))));
      if (!hits.length) return [];
      const out = [];
      await Promise.all(hits.slice(0, 4).map(async (it) => {
        try {
          const fs = (await this.filesOf(it)).filter((f) => VIDEO_EXT.test(f.name || '') && !/(^|[\/\s._-])sample([\s._-]|\.[a-z0-9]+$)/i.test(f.name || ''));
          let f;
          if (type === 'movie') f = fs.slice().sort((a, b) => (b.size || 0) - (a.size || 0))[0];
          else f = fs.find((x) => { const p = safe(() => MkLan.parse(String(x.name)), null); return p && p.type === 'series' && p.s === S0 && p.e === E0; }) || (!it.q.pack && fs.length === 1 ? fs[0] : null);
          if (!f) return;
          const uk = `${this.svc}:${it.id}:${f.id != null ? f.id : f.name}`; let u = this.urls.get(uk);
          if (!u || Date.now() - u.t > 30 * 60e3) { MyCloud.svc = this.svc; u = { ...(await Vault.within(MyCloud.url(it, f), 12000, 'Your debrid service did not answer')), t: Date.now() }; if (u.url) this.urls.set(uk, u); }
          if (!u.url) return;
          out.push(this.stream(it, f, u));
        } catch (e) { count('cloud:source_fail'); }
      }));
      if (out.length) count(`cloud:source:${type}`);
      return out;
    },
    stream(it, f, u) {
      const file = String(f.name || it.name).split('/').pop(), lbl = safe(() => Vault.label(this.svc), '') || 'debrid';
      const st = { name: `Your cloud\n${lbl}`, title: `${file}${f.size ? `\n${fmtBytes(f.size)}` : ''}`, url: u.url, behaviorHints: { filename: file, videoSize: f.size || undefined, bingeGroup: `mkc-cloud-${this.svc}` }, _mycloud: true };
      if (u.rd) st._rd = u.rd; if (u.tb) st._tb = u.tb;
      const t = Telemetry.parse(st); t.cached = true; t.source = 'Your cloud'; t.headline = 'Your cloud'; t.score += 2500;
      return { ...st, _addon: 'Your cloud', _addonId: AID, _tel: t };
    },
    /* ---- Home rows and search: a built-in addon ---- */
    metas(type, q) {
      const seen = new Map();
      ((this.idx && this.idx.items) || []).forEach((x) => {
        if (!x.m || !x.q || x.q.type !== type) return;
        const o = seen.get(x.m.id), t = Date.parse(x.at || '') || 0;
        if (o) { o._t = Math.max(o._t, t); return; }
        seen.set(x.m.id, { id: x.m.id, type, name: x.m.name, poster: x.m.poster || '', background: x.m.background || '', releaseInfo: String(x.m.year || x.q.year || ''), _t: t });
      });
      let l = [...seen.values()];
      if (q) { const n = normTitle(q); l = l.filter((m) => normTitle(m.name).includes(n)); }
      return l.sort((a, b) => b._t - a._t || a.name.localeCompare(b.name));
    },
    manifest() {
      const has = (t) => ((this.idx && this.idx.items) || []).some((x) => x.m && x.q && x.q.type === t);
      return { id: AID, name: 'Your cloud', version: '1.0.0', description: 'Films and shows already in your debrid account.', types: ['movie', 'series'],
        catalogs: [has('movie') && { type: 'movie', id: 'cloud-movie', name: 'Films in your cloud', extra: [{ name: 'skip' }, { name: 'search' }] }, has('series') && { type: 'series', id: 'cloud-series', name: 'Series in your cloud', extra: [{ name: 'skip' }, { name: 'search' }] }].filter(Boolean),
        resources: [{ name: 'catalog' }] };
    },
    handlers() {
      return { catalog: async ({ type, extra }) => { await this.load(); const kids = safe(() => typeof Seats !== 'undefined' && Seats.kids(), false); const skip = Number(extra && extra.skip) || 0; return { metas: kids ? [] : this.metas(type, extra && extra.search).slice(skip, skip + 60) }; } };
    },
    mount(fresh) {
      if (typeof engine === 'undefined' || !engine.mountVirtual || !S.booted || engine.booting) return;
      const has = engine.addons.some((a) => a.baseUrl === ADDON), any = this.on() && this.idx && this.idx.items.some((x) => x.m);
      if (!any) { if (has) { engine.addons = engine.addons.filter((a) => a.baseUrl !== ADDON); engine.clearCache(); engine.emit && engine.emit('addons'); } return; }
      if (has && !fresh) return;
      engine.mountVirtual(this.manifest(), this.handlers(), { builtin: true });
      if (fresh && typeof renderHome === 'function' && S.view === 'home') safe(() => renderHome());
    },
    /* the key changed: forget the old account's sources */
    keyChanged() { this.idx = null; this.svc = ''; this.files.clear(); this.urls.clear(); this.load().then(() => { this.mount(true); if (this.on()) setTimeout(() => this.refresh(), 1500); }); },
    init() {
      const t = setInterval(() => { if (!S.booted || engine.booting) return; clearInterval(t); if (!this.on()) return; this.load().then(() => { this.mount(); setTimeout(() => this.refresh(), 6000); }); }, 400);
      // only while the app is open: new files in the account come in without a button
      setInterval(() => { if (this.on() && document.visibilityState === 'visible' && this.stale()) this.refresh(); }, 5 * 60e3);
    },
  };
  window.MkCloudSrc = C; C.parseItem = parseItem;
  try { C.init(); } catch (e) { console.warn('your cloud', e); }
})();
