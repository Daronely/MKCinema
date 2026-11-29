
/* 3.0.5 iPhone downloads: the iPhone and iPad app (a page saved to the Home Screen) has no download manager, so films are
   saved here, in this app's own storage on the device, in 4 MB pieces. iPhone pauses a page that isn't on screen, so a
   download runs while MKCinema is open and picks up from the last saved piece the next time. Only servers that let web
   pages read their files (CORS) can be saved; others say so at once. Saved MP4 files play in the browser's player; MKV
   and others play through the play-anything engine, which reads the saved file instead of the network. */
const IosDl = {
  CH: 4 * 1048576,
  recs: null, cur: '', ctl: null, live: {}, last: 0, free: -1, lock: null, blobUrl: '',
  on() { return !IS_TV && PLATFORM === 'ios' && !!window.indexedDB && !!window.ReadableStream && typeof fetch === 'function'; },
  here() { return /iPad/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && !/iPhone/.test(navigator.userAgent)) ? 'this iPad' : 'this iPhone'; },
  /* ---- storage: IndexedDB "mkc-dl": recs {id,...}, parts [id, n] -> Blob ---- */
  dbP: null,
  db() {
    return this.dbP || (this.dbP = new Promise((res, rej) => {
      const q = indexedDB.open('mkc-dl', 1);
      q.onupgradeneeded = () => { const d = q.result; if (!d.objectStoreNames.contains('recs')) d.createObjectStore('recs', { keyPath: 'id' }); if (!d.objectStoreNames.contains('parts')) d.createObjectStore('parts'); };
      q.onsuccess = () => res(q.result);
      q.onerror = () => { this.dbP = null; rej(q.error || new Error('storage isn’t available')); };
    }));
  },
  async op(store, mode, fn) {
    const d = await this.db();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode), r = fn(t.objectStore(store)); let out;
      if (r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => res(out);
      t.onerror = t.onabort = () => rej(t.error || new Error('storage error'));
    });
  },
  range(id) { return IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]); },
  async load() { if (!this.recs) { try { this.recs = (await this.op('recs', 'readonly', (s) => s.getAll())) || []; } catch (e) { this.recs = []; } } return this.recs; },
  save(r) { return this.op('recs', 'readwrite', (s) => s.put(r)); },
  async room() {
    try { const e = await navigator.storage.estimate(); if (e && e.quota) this.free = Math.max(0, e.quota - (e.usage || 0)); } catch (e) { /* unknown */ }
    return this.free;
  },
  async blob(id) {
    const r = (await this.load()).find((x) => x.id === id);
    const parts = await this.op('parts', 'readonly', (s) => s.getAll(this.range(id)));
    if (!parts || !parts.length) throw new Error('the file is missing');
    return new Blob(parts, { type: (r && r.type) || 'video/mp4' });
  },
  /* ---- the download itself ---- */
  why(e, got) {
    if (e && e.name === 'QuotaExceededError') return 'not enough free space';
    if (e && e.http) return e.http === 416 ? '' : `the link stopped working (error ${e.http}). Debrid links expire: download it again`;
    return got ? '' : 'this server doesn’t let MKCinema save its files on this device. Pick another source';
  },
  async pull(r, res) {
    const ctl = this.ctl;
    let from = (r.n || 0) * this.CH;
    if (!res) {
      const h = Object.assign({}, r.headers || {}); if (from) h.Range = `bytes=${from}-`;
      res = await fetch(r.url, { headers: h, signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    }
    if (res.status === 416 && from && r.size > 0 && from >= r.size) { r.done = true; r.got = r.size; return; }
    if (!res.ok) { const e = new Error(`HTTP ${res.status}`); e.http = res.status; throw e; }
    if (from && res.status === 200) { // the server started over from the beginning: so do we
      await this.op('parts', 'readwrite', (s) => s.delete(this.range(r.id))); r.n = 0; from = 0;
    }
    const cr = res.headers.get('content-range') || '', m = cr.match(/\/(\d+)\s*$/), len = Number(res.headers.get('content-length')) || 0;
    const total = m ? Number(m[1]) : len ? from + len : 0;
    if (total > 0) r.size = total;
    if (!r.type) { const ct = res.headers.get('content-type') || ''; r.type = /video|matroska|mp4/i.test(ct) ? ct.split(';')[0] : /\.(mp4|m4v|mov)$/i.test(r.file) ? 'video/mp4' : 'video/x-matroska'; }
    await this.save(r);
    const rd = res.body.getReader();
    let buf = [], have = 0;
    const flush = async (all) => {
      while (have >= this.CH || (all && have > 0)) {
        const b = new Blob(buf), piece = b.slice(0, Math.min(this.CH, have));
        await this.op('parts', 'readwrite', (s) => s.put(piece, [r.id, r.n]));
        r.n = (r.n || 0) + 1;
        const rest = b.slice(piece.size); buf = rest.size ? [rest] : []; have = rest.size;
        from += piece.size; r.got = from; await this.save(r);
      }
    };
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      buf.push(value); have += value.length; this.live[r.id] = from + have; this.last = Date.now();
      if (have >= this.CH) await flush(false);
    }
    await flush(true);
    if (r.size > 0 && from < r.size) throw new Error('the connection broke');
    r.done = true; r.size = from; r.got = from; r.err = '';
  },
  async run() {
    if (this.cur || document.hidden) return;
    const r = (await this.load()).filter((x) => !x.done && !x.failed).sort((a, b) => a.created - b.created)[0];
    if (!r || this.cur) return;
    this.go(r, null);
  },
  async go(r, res) {
    this.cur = r.id; this.last = Date.now(); this.awake(true);
    if (!res) this.ctl = new AbortController();
    try { await this.pull(r, res); }
    catch (e) {
      const why = e && e.name === 'AbortError' ? '' : this.why(e, (r.n || 0) > 0 || (this.live[r.id] || 0) > 0);
      if (why) { r.failed = true; r.err = why; r.n = 0; r.got = 0; try { await this.op('parts', 'readwrite', (s) => s.delete(this.range(r.id))); } catch (e2) { /* freed later */ } }
    }
    delete this.live[r.id];
    if (this.recs && this.recs.includes(r)) { try { await this.save(r); } catch (e) { r.failed = true; r.err = 'not enough free space'; } }
    this.cur = ''; this.ctl = null; this.awake(false);
    if (navigator.onLine && !document.hidden) setTimeout(() => this.run(), r.failed || r.done ? 300 : 4000);
  },
  awake(on) {
    try {
      if (on && !this.lock && navigator.wakeLock && !document.hidden) navigator.wakeLock.request('screen').then((l) => { this.lock = l; l.addEventListener('release', () => { this.lock = null; }); }).catch(() => {});
      if (!on && this.lock) { this.lock.release().catch(() => {}); this.lock = null; }
    } catch (e) { /* no wake lock here */ }
  },
  api() {
    const self = this;
    return {
      platform: 'ios', native: false, here: this.here(),
      async start(o) {
        const free = await self.room(), need = Number(o.size) || 0;
        if (need > 0 && free >= 0 && free < need + 268435456) throw new Error(`it needs ${fmtBytes(need)} and only ${fmtBytes(free)} of space is left here`);
        try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* fine */ }
        await self.load();
        // the first request now, so a server that won't let the app save its files says so in the list right away
        const ctl = new AbortController(); let res;
        try { res = await fetch(o.url, { headers: o.headers || {}, signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); }
        catch (e) { throw new Error(self.why(e, 0)); }
        if (!res.ok) { try { ctl.abort(); } catch (e) { /* gone */ } throw new Error(`the link answered ${res.status}. Pick another source`); }
        const r = { id: `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, url: o.url, headers: o.headers || {}, file: o.file || 'MKCinema.mkv', meta: o.meta || {}, size: need || -1, got: 0, n: 0, created: Date.now(), type: '' };
        self.recs.push(r); await self.save(r);
        if (self.cur) { try { ctl.abort(); } catch (e) { /* queued */ } return r.id; }
        self.ctl = ctl; self.go(r, res);
        return r.id;
      },
      async list() {
        const all = await self.load(); self.room();
        return all.map((r) => ({
          id: r.id, meta: r.meta, file: r.file, created: r.created, size: r.size > 0 ? r.size : -1,
          got: r.done ? r.size : Math.max(r.got || 0, self.live[r.id] || 0),
          state: r.done ? 'done' : r.failed ? 'failed' : self.cur === r.id ? 'running' : document.hidden ? 'paused' : 'queued',
          err: r.failed ? r.err : self.cur === r.id ? '' : (r.n ? 'Paused. It continues while MKCinema is open' : ''),
        })).sort((a, b) => b.created - a.created);
      },
      async remove(id) {
        if (self.cur === id && self.ctl) { try { self.ctl.abort(); } catch (e) { /* gone */ } }
        await self.load(); self.recs = self.recs.filter((r) => r.id !== id);
        await self.op('parts', 'readwrite', (s) => s.delete(self.range(id)));
        await self.op('recs', 'readwrite', (s) => s.delete(id));
        return true;
      },
      url: async (id) => URL.createObjectURL(await self.blob(id)),
      open: null, folder: null,
    };
  },
  init() {
    if (!this.on() || Offline.api) return;
    const st = Offline.setup; Offline.setup = () => this.api();
    try { Offline.init(); } finally { Offline.setup = st; }
    if (!Offline.api) return;
    // saved films: MP4 in the browser's own player, MKV and others through the engine reading the saved file
    const play = Offline.play.bind(Offline);
    Offline.play = async function (r) {
      if (!Offline.api || Offline.api.platform !== 'ios') return play(r);
      const ctx = this.ctxOf(r), pr = S.progress[(r.meta || {}).key], startAt = pr && pr.t > 20 && pr.d && pr.t < pr.d * 0.95 ? pr.t : 0;
      let blob; try { blob = await IosDl.blob(r.id); } catch (e) { toast('This download could not open', 'err'); return; }
      const mp4 = /\.(mp4|m4v|mov)$/i.test(r.file || '') || /mp4/i.test(blob.type);
      if (IosDl.blobUrl) { try { URL.revokeObjectURL(IosDl.blobUrl); } catch (e) { /* gone */ } IosDl.blobUrl = ''; }
      const url = mp4 ? (IosDl.blobUrl = URL.createObjectURL(blob)) : new URL(`__mkdl/${encodeURIComponent(r.id)}/${encodeURIComponent(r.file || 'film.mkv')}`, location.href).href;
      P.force = true;
      playStream(ctx, { url, name: 'Downloaded', title: `${(r.meta || {}).name || ''}\n${fmtBytes(r.size || 0)}`, _local: true, _blob: mp4 ? undefined : blob, _dl: r.id, _addon: `On ${Offline.api.here}`, behaviorHints: { filename: r.file || '' } }, { startAt });
    };
    // the Download sheet: room left here and a reminder to keep the app open
    if (typeof DlSheet !== 'undefined') {
      const keep = () => `<small class="dls-keep"><i data-lucide="smartphone"></i><span>${this.free >= 0 ? `<span>${fmtBytes(this.free)} of space left on ${esc(this.here())}.</span> ` : ''}<span>Keep MKCinema open while it downloads.</span></span></small>`;
      const pl = DlSheet.paintList.bind(DlSheet);
      DlSheet.paintList = function (msg) { pl(msg); const b = this.el && $('.dls-body', this.el); if (b && $('[data-dlsi]', b) && !$('.dls-keep', b)) { b.insertAdjacentHTML('afterbegin', `<div class="dlx-where">${keep()}</div>`); icons(); } };
      const pp = DlSheet.paintProg.bind(DlSheet);
      DlSheet.paintProg = function (first) {
        pp(first); const g = this.el && $('.dls-prog', this.el); if (!g) return;
        const r = Offline.recs.find((x) => String(x.id) === this.recId), k = $('.dls-keep', g), busy = !!(r && r.state !== 'done' && r.state !== 'failed');
        if (busy && !k) { g.insertAdjacentHTML('beforeend', keep()); icons(); } else if (!busy && k) k.remove();
      };
      const op = DlSheet.open.bind(DlSheet);
      DlSheet.open = function (btn) { IosDl.room(); return op(btn); };
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.awake(false); else { this.awake(!!this.cur); this.run(); } });
    addEventListener('online', () => this.run());
    // a read that stopped (iPhone paused the page, the network dropped) starts again from the last saved piece
    setInterval(() => { if (this.cur && this.ctl && Date.now() - this.last > 25000) { try { this.ctl.abort(); } catch (e) { /* gone */ } } }, 5000);
    setTimeout(() => this.run(), 2500);
  },
};
IosDl.init();
