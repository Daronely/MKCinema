
/* ---------------- 3.5.0 Your files: films and shows on a NAS (SMB or NFS) or a USB drive ----------------
   The Android, Android TV and Fire TV app (1.18.0+) reads the person's own shares and drives through its helper
   (MKAndroid.lan*, the Go package windows/lan): Settings › Your files › Add a folder. Every film and episode in the
   folder is found, matched to its title by name (Cinemeta), and then
   - shows up as the first source on that title, played by MKCinema's own player (UHD and HDR go to the TV as they are),
   - fills two Home rows, "Films in your files" and "Shows in your files", which search also looks through,
   - and anything it could not match can still be found and played from Browse.
   Browsers can't open SMB or NFS shares at all, so outside the app the section only says where it works.
   The folder list and passwords stay on this device; the file index lives in Cache Storage (it can be tens of
   thousands of files, too big for localStorage). */
(() => {
  const A = () => window.MKAndroid;
  const safe = (fn, d) => { try { return fn(); } catch (e) { return d; } };
  const can = () => safe(() => !!(A() && typeof A().lanAvailable === 'function' && A().lanAvailable()), false) || safe(() => !!(window.MKDesktop && MKDesktop.lan && MKDesktop.lan.start), false);
  const VIDEO = /\.(mkv|mp4|m4v|avi|mov|wmv|ts|m2ts|mts|webm|mpe?g|flv|ogv|3gp|divx)$/i;
  const KIND = { smb: 'Network share (SMB)', nfs: 'Network share (NFS)', dav: 'Cloud or WebDAV folder', dir: 'Drive on this device' };
  // on a TV the remote starts on the first folder, not on the close button
  const first = (b) => { safe(() => Nav.settle()); if (!IS_TV) return; const f = b.querySelector('.lan-item:not([disabled]), #lanUse, #lanFind, #lanPerm'); if (f) safe(() => (window.Nav && Nav.focus ? Nav.focus(f, true) : f.focus())); };
  const IDB = 'mkc-lan', ADDON = 'mkc-virtual://mkc.yourfiles', AID = 'mkc.yourfiles';

  /* ---------- names → titles ---------- */
  const JUNK = /[\s.([_-]+(?:2160p|1080p|1080i|720p|576p|480p|4k|uhd|hdr10\+?|hdr|dv|dovi|dolby[\s.]?vision|blu-?ray|bdrip|brrip|bdremux|remux|web-?dl|web-?rip|webrip|web|hdtv|dvdrip|dvd|hdrip|x26[45]|h\.?26[45]|hevc|avc|xvid|divx|aac\d?|ac3|e-?ac-?3|ddp?\d?|dts(?:-?hd)?|truehd|atmos|flac|10-?bit|8-?bit|proper|repack|extended|unrated|uncut|remastered|director'?s[\s.]cut|imax|multi|vostfr|subbed|dubbed|complete|nf|amzn|dsnp|hmax|atvp)(?=[\s.)\]_-]|$).*$/i;
  const tidy = (s) => String(s || '').replace(/\[[^\]]*\]|\{[^}]*\}/g, ' ').replace(/[._]+/g, ' ').replace(JUNK, '').replace(/\(\s*\)/g, ' ').replace(/\s+-\s*$/, '').replace(/\s+/g, ' ').trim();
  const SEASON_DIR = /^(?:season|series|staffel|saison|temporada|stagione|seizoen|sezon|s)[\s._-]*(\d{1,2})$/i;
  const GENERIC = /^(?:movie|film|video|main|title\d*|vts_\d+_\d+|\d{1,5}|sample|feature)$/i;
  const yearIn = (s) => { const m = String(s).match(/(?:^|[\s.([_-])((?:19|20)\d{2})(?=[\s.)\]_-]|$)/); return m ? { y: Number(m[1]), at: m.index } : null; };
  const parse = (p) => {
    const parts = p.split('/'), file = parts.pop(), base = file.replace(/\.[^.]+$/, '');
    const dirs = parts.filter((d) => !/^(bdmv|stream|video_ts|playlist)$/i.test(d));
    // a disc copy: BDMV/STREAM/00042.m2ts is named after the folder that holds BDMV
    const bd = /(^|\/)BDMV\/STREAM\//i.test(p);
    let m = base.match(/^(.*?)[\s._-]*\bS(\d{1,2})[\s._-]*E(\d{1,3})(?:[\s._-]*E?(\d{1,3}))?/i) || base.match(/^(.*?)[\s._-]+(\d{1,2})x(\d{2,3})\b/i);
    if (m) {
      let show = tidy(m[1]);
      if (!show) show = tidy(dirs.slice().reverse().find((d) => !SEASON_DIR.test(tidy(d))) || '');
      const yr = yearIn(show); if (yr && yr.at > 0) show = show.slice(0, yr.at).trim();
      return show ? { type: 'series', name: show, year: yr && yr.y, s: Number(m[2]), e: Number(m[3]) } : null;
    }
    const sd = dirs.length && tidy(dirs[dirs.length - 1]).match(SEASON_DIR);
    if (sd) { // Show/Season 2/05 - Title.mkv
      const em = base.match(/^(?:e|ep|episode)?[\s._-]*(\d{1,3})\b/i) || base.match(/\b(?:e|ep|episode)[\s._-]*(\d{1,3})\b/i);
      let show = tidy(dirs.slice(0, -1).reverse().find((d) => !SEASON_DIR.test(tidy(d))) || '');
      const yr = yearIn(show); if (yr && yr.at > 0) show = show.slice(0, yr.at).trim();
      if (em && show) return { type: 'series', name: show, year: yr && yr.y, s: Number(sd[1]), e: Number(em[1]) };
    }
    let src = bd || GENERIC.test(tidy(base)) ? (dirs[dirs.length - 1] || base) : base;
    let yr = yearIn(src);
    if (!yr && dirs.length && !bd) { const d = dirs[dirs.length - 1], dy = yearIn(d); if (dy && dy.at > 0) { src = d; yr = dy; } }
    let name = yr && yr.at > 0 ? src.slice(0, yr.at) : src;
    name = tidy(name).replace(/[\s(-]+$/, '');
    return name ? { type: 'movie', name, year: yr && yr.y } : null;
  };

  /* ---------- the index, in Cache Storage ---------- */
  const DB = {
    async open() { try { return await caches.open(IDB); } catch (e) { return null; } },
    async get(k, d) { const c = await this.open(); if (!c) return d; try { const r = await c.match(`https://mkc.local/lan/${k}`); return r ? await r.json() : d; } catch (e) { return d; } },
    async put(k, v) { const c = await this.open(); if (c) await c.put(`https://mkc.local/lan/${k}`, new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } })).catch(() => {}); },
    async del(k) { const c = await this.open(); if (c) await c.delete(`https://mkc.local/lan/${k}`).catch(() => {}); },
  };

  const Lan = {
    base: '', ready: null, idx: new Map(), loaded: null, busy: new Set(), prog: {},
    can,
    list() { return Store.raw.get('lanSrc', []) || []; },
    save(l) { Store.raw.set('lanSrc', l); },
    label(s) { return s.name || (s.kind === 'dav' && window.MkLib ? MkLib.davLabel(s) : s.kind === 'dir' ? String(s.share || '').split('/').pop() : `${s.host}${s.share ? ` › ${String(s.share).replace(/^\//, '')}` : ''}`); },

    /* ---- the helper ---- */
    async start() {
      if (this.base) return this.base;
      if (!can()) throw new Error('This needs the MKCinema app for Android, Android TV, Fire TV, Windows or Mac');
      const b = String((!safe(() => A().lanStart, null) && window.MKDesktop && MKDesktop.lan ? await MKDesktop.lan.start().catch((e) => `error: ${(e && e.message) || e}`) : safe(() => A().lanStart(), 'error: no helper')) || '');
      if (!/^http:\/\/127\.0\.0\.1:\d+\//.test(b)) throw new Error(b.replace(/^error:\s*/, '') === 'update the app' ? 'Update the MKCinema app to use your own files' : 'The app could not open its file helper. Try again');
      this.base = b; this.ready = null; return b;
    },
    host(h) { const x = String(h || '').trim().replace(/^(smb|nfs):\/\//i, '').replace(/^\\\\/, '').split(/[\\/]/)[0]; return safe(() => A().lanResolve(x), x) || x; },
    wire(s) { return { id: s.id, kind: s.kind, host: s.kind === 'dir' ? '' : s.kind === 'dav' ? String(s.host || '').trim() : this.host(s.host), share: s.share || '', user: s.user || '', pass: s.pass || '', domain: s.domain || '' }; },
    async call(ep, body, ms = 30000) {
      for (let i = 0; i < 2; i++) {
        const base = await this.start(), ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
        try {
          const r = await fetch(`${base}/${ep}`, { method: 'POST', body: JSON.stringify(body), signal: ctl.signal, cache: 'no-store' });
          const j = await r.json(); if (j && j.error) { const e = new Error(j.error); e.why = j.why; throw e; } return j;
        } catch (e) {
          if (e.why || i) throw e.name === 'AbortError' ? Object.assign(new Error('The server took too long to answer'), { why: 'unreachable' }) : e;
          this.base = ''; // the helper was stopped (the app was in the background): start it again once
        } finally { clearTimeout(t); }
      }
      return null;
    },
    // every saved place is told to the helper before a file address is handed to the player
    async ensure() {
      const base = await this.start();
      if (!this.ready) this.ready = Promise.all(this.list().map((s) => fetch(`${base}/add`, { method: 'POST', body: JSON.stringify(this.wire(s)) }).catch(() => null))).catch(() => null);
      await this.ready; return base;
    },
    fileUrl(base, s, p) { return `${base}/f/${encodeURIComponent(s.id)}/${(s.path ? `${s.path}/${p}` : p).split('/').map(encodeURIComponent).join('/')}`; },
    ls(s, path) { return this.call('ls', { src: this.wire(s), path: path || '' }, 30000); },

    /* ---- scanning and matching ---- */
    async load() {
      if (!this.loaded) this.loaded = Promise.all(this.list().map(async (s) => { const d = await DB.get(`idx-${s.id}`, null); if (d) this.idx.set(s.id, d); })).then(() => true);
      return this.loaded;
    },
    async match(q) {
      const memo = (this.memo = this.memo || (await DB.get('match', {})));
      const k = `${q.type}|${normTitle(q.name)}|${q.year || ''}`; if (k in memo) return memo[k];
      const cm = safe(() => engine.addons.find((a) => /cinemeta/i.test(a.baseUrl || '')).baseUrl, '') || 'https://v3-cinemeta.strem.io';
      let metas = [];
      try { const r = await fetch(`${cm}/catalog/${q.type}/top/search=${encodeURIComponent(q.name)}.json`); if (r.ok) metas = ((await r.json()) || {}).metas || []; } catch (e) { return null; } // offline: try again next scan
      const want = normTitle(q.name), yr = (m) => Number(String(m.releaseInfo || m.year || '').slice(0, 4)) || 0;
      const score = (m, i) => { const n = normTitle(m.name || ''); let sc = n === want ? 50 : n.startsWith(want) || want.startsWith(n) ? 20 : n.includes(want) ? 10 : 0; if (q.year && yr(m)) sc += Math.abs(yr(m) - q.year) === 0 ? 40 : Math.abs(yr(m) - q.year) === 1 ? 25 : -30; return sc - i; };
      const best = metas.filter((m) => /^tt\d+$/.test(m.id || m.imdb_id || '')).map((m, i) => [m, score(m, i)]).sort((a, b) => b[1] - a[1])[0];
      const hit = best && best[1] >= 15 ? { id: best[0].imdb_id || best[0].id, name: best[0].name, poster: best[0].poster || '', year: yr(best[0]) || undefined, background: best[0].background || '' } : false;
      memo[k] = hit; this.memoDirty = true; return hit;
    },
    async scan(s, quiet) {
      if (this.busy.has(s.id)) return;
      this.busy.add(s.id); this.prog[s.id] = { found: 0, done: 0, total: 0 }; this.paint();
      try {
        const r = await this.call('walk', { src: this.wire(s), path: s.path || '', media: window.MkLib ? 'all' : 'video', max: 60000 }, 10 * 60e3);
        const pre = s.path ? `${s.path}/` : ''; (r.files || []).forEach((f) => { if (pre && f.p.startsWith(pre)) f.p = f.p.slice(pre.length); });
        const files = (r.files || []).filter((f) => VIDEO.test(f.p) && !/(^|\/)(sample|trailers?|extras?|featurettes?)(\/|$)|[\s._-]sample\.[^.]+$/i.test(f.p) && !(f.size > 0 && f.size < 30e6 && !/\.(m2ts|ts)$/i.test(f.p)));
        // a disc copy keeps only its biggest stream (the film), not menus and extras
        const disc = new Map(); files.forEach((f) => { const m = f.p.match(/^(.*)\/BDMV\/STREAM\//i); if (m) { const o = disc.get(m[1]); if (!o || f.size > o.size) disc.set(m[1], f); } });
        const keep = files.filter((f) => { const m = f.p.match(/^(.*)\/BDMV\/STREAM\//i); return !m || disc.get(m[1]) === f; }).filter((f) => !/(^|\/)VIDEO_TS\//i.test(f.p));
        const old = new Map(((this.idx.get(s.id) || {}).files || []).map((f) => [f.p, f]));
        const out = keep.map((f) => { const o = old.get(f.p); return o && o.size === f.size && o.m !== undefined ? o : { p: f.p, size: f.size, mtime: f.mtime, q: parse(f.p) }; });
        const todo = new Map(); out.forEach((f) => { if (f.m === undefined && f.q) { const k = `${f.q.type}|${normTitle(f.q.name)}|${f.q.year || ''}`; if (!todo.has(k)) todo.set(k, f.q); } });
        const res = new Map(), keys = [...todo.keys()]; this.prog[s.id] = { found: out.length, done: 0, total: keys.length }; this.paint();
        let at = 0;
        await Promise.all([0, 1, 2, 3].map(async () => { for (let k; (k = keys[at++]) !== undefined;) { res.set(k, await this.match(todo.get(k))); this.prog[s.id].done++; if (this.prog[s.id].done % 10 === 0) this.paint(); } }));
        out.forEach((f) => { if (f.m !== undefined || !f.q) return; const v = res.get(`${f.q.type}|${normTitle(f.q.name)}|${f.q.year || ''}`); if (v !== null && v !== undefined) f.m = v; });
        const d = { at: Date.now(), files: out, more: !!r.more };
        if (window.MkLib) MkLib.extra(s, r.files || [], d);
        this.idx.set(s.id, d); await DB.put(`idx-${s.id}`, d);
        if (this.memoDirty) { this.memoDirty = false; await DB.put('match', this.memo); }
        const n = this.counts(s.id);
        if (!quiet) toast(`${this.label(s)}: ${n.films} films and ${n.eps} episodes${n.other ? `, ${n.other} not matched (see Browse)` : ''}${window.MkLib && (MkLib.counts(s.id).songs || MkLib.counts(s.id).books) ? `. ${MkLib.counts(s.id).songs} songs and ${MkLib.counts(s.id).books} books` : ''}`, 'ok', 6000, 'lan');
        this.mount(true);
      } catch (e) {
        if (!quiet) toast(`${this.label(s)}: ${e.message}`, 'err', 7000, 'lan');
      } finally { this.busy.delete(s.id); delete this.prog[s.id]; this.paint(); }
    },
    counts(id) {
      const f = ((this.idx.get(id) || {}).files) || [];
      return { films: f.filter((x) => x.m && x.q && x.q.type === 'movie').length, eps: f.filter((x) => x.m && x.q && x.q.type === 'series').length, other: f.filter((x) => !x.m).length };
    },
    all() { const out = []; this.list().forEach((s) => (((this.idx.get(s.id) || {}).files) || []).forEach((f) => out.push([s, f]))); return out; },

    /* ---- sources on a title ---- */
    stream(base, s, f) {
      const file = f.p.split('/').pop(), t = Telemetry.parse({ name: '', title: file, behaviorHints: { filename: file, videoSize: f.size } });
      const st = { name: `Your files\n${this.label(s)}`, title: `${file}\n${[fmtBytes(f.size), t.res, t.hdr || ''].filter(Boolean).join(' · ')}`, url: this.fileUrl(base, s, f.p), behaviorHints: { filename: file, videoSize: f.size, bingeGroup: `mkc-lan-${s.id}` }, _lan: true };
      if (window.MkLib) MkLib.subsFor(st, base, s, f);
      t.webReady = true; t.cached = true; t.source = 'Your files'; t.headline = 'Your files'; t.score += 2800;
      return { ...st, _addon: 'Your files', _addonId: AID, _tel: t };
    },
    async streams(type, id) {
      if (!this.list().length || (type !== 'movie' && type !== 'series') || !can()) return [];
      await this.load();
      const [tt, se, ep] = String(id).split(':'), hits = this.all().filter(([, f]) => f.m && f.m.id === tt && f.q && f.q.type === type && (type === 'movie' || (f.q.s === Number(se) && f.q.e === Number(ep))));
      if (!hits.length) return [];
      const base = await this.ensure();
      return hits.sort((a, b) => b[1].size - a[1].size).map(([s, f]) => this.stream(base, s, f));
    },

    /* ---- Home rows and search: a built-in addon ---- */
    metas(type, q) {
      const seen = new Map();
      this.all().forEach(([s, f]) => {
        if (!f.q || f.q.type !== type) return;
        const id = f.m ? f.m.id : `mklan:${type}:${s.id}:${type === 'series' ? normTitle(f.q.name) : f.p}`;
        const o = seen.get(id);
        if (o) { o._t = Math.max(o._t, f.mtime || 0); return; }
        seen.set(id, { id, type, name: f.m ? f.m.name : f.q.name, poster: f.m ? f.m.poster : '', background: f.m ? f.m.background : '', releaseInfo: String((f.m && f.m.year) || f.q.year || ''), _t: f.mtime || 0 });
      });
      let l = [...seen.values()];
      if (q) { const n = normTitle(q); l = l.filter((m) => normTitle(m.name).includes(n)); }
      return l.sort((a, b) => b._t - a._t || a.name.localeCompare(b.name));
    },
    manifest() {
      const has = (t) => this.all().some(([, f]) => f.q && f.q.type === t);
      return { id: AID, name: 'Your files', version: '1.0.0', description: 'Films and shows on your own NAS shares and drives.', types: ['movie', 'series'],
        catalogs: [has('movie') && { type: 'movie', id: 'lan-movie', name: 'Films in your files', extra: [{ name: 'skip' }, { name: 'search' }] }, has('series') && { type: 'series', id: 'lan-series', name: 'Shows in your files', extra: [{ name: 'skip' }, { name: 'search' }] }].filter(Boolean),
        resources: [{ name: 'catalog' }, { name: 'meta', types: ['movie', 'series'], idPrefixes: ['mklan:'] }, { name: 'stream', types: ['movie', 'series'], idPrefixes: ['mklan:'] }] };
    },
    unmatched(id) { const [, type, sid, ...rest] = String(id).split(':'), key = rest.join(':'); return this.all().filter(([s, f]) => s.id === sid && !f.m && f.q && f.q.type === type && (type === 'series' ? normTitle(f.q.name) === key : f.p === key)); },
    handlers() {
      return {
        catalog: async ({ type, extra }) => { await this.load(); const kids = safe(() => typeof Seats !== 'undefined' && Seats.kids(), false); const skip = Number(extra && extra.skip) || 0; return { metas: kids ? [] : this.metas(type, extra && extra.search).slice(skip, skip + 60) }; },
        meta: async ({ type, id }) => {
          await this.load(); const fs = this.unmatched(id); if (!fs.length) return {};
          const f0 = fs[0][1], meta = { id, type, name: f0.q.name, releaseInfo: f0.q.year ? String(f0.q.year) : '', description: `In your files: ${fs[0][0] ? this.label(fs[0][0]) : ''}` };
          if (type === 'series') meta.videos = fs.map(([, f]) => ({ id: `${id}:${f.q.s}:${f.q.e}`, season: f.q.s, episode: f.q.e, title: f.p.split('/').pop().replace(/\.[^.]+$/, ''), name: `Episode ${f.q.e}` })).sort((a, b) => a.season - b.season || a.episode - b.episode);
          return { meta };
        },
        stream: async ({ type, id }) => {
          await this.load(); const parts = String(id).split(':'); let se = null;
          if (type === 'series') { se = parts.splice(-2).map(Number); }
          let fs = this.unmatched(parts.join(':')); if (se) fs = fs.filter(([, f]) => f.q.s === se[0] && f.q.e === se[1]);
          if (!fs.length) return { streams: [] };
          const base = await this.ensure();
          return { streams: fs.map(([s, f]) => { const x = this.stream(base, s, f); delete x._addon; delete x._addonId; delete x._tel; return x; }) };
        },
      };
    },
    mount(fresh) {
      if (typeof engine === 'undefined' || !engine.mountVirtual || !S.booted || engine.booting) return;
      const has = engine.addons.some((a) => a.baseUrl === ADDON);
      if (!this.list().length || !can()) { if (has) { engine.addons = engine.addons.filter((a) => a.baseUrl !== ADDON); engine.clearCache(); engine.emit && engine.emit('addons'); } return; }
      if (has && !fresh) return;
      engine.mountVirtual(this.manifest(), this.handlers(), { builtin: true });
      if (fresh && typeof renderHome === 'function' && S.view === 'home') safe(() => renderHome());
    },

    /* ---- Settings › Your files ---- */
    section() {
      return { id: 'yourfiles', icon: 'hard-drive', label: 'Your files', intro: 'Play films, shows, music, audiobooks and books from your own NAS, cloud folders, a USB drive or this computer, in MKCinema’s own player. Films show up as the first source on their title and in two Home rows; music and audiobooks in Music; books in Library.', bind: () => this.bind(), rows: () => [
        { html: () => {
          if (!can()) return '<p class="tour-note">Network shares (SMB and NFS), cloud and WebDAV folders, and drives work in the MKCinema apps for Android, Android TV, Fire TV, Windows and Mac. Browsers can’t open network shares, so this isn’t available here. Books and comics on this device still open from Library › Books and comics. A Plex, Jellyfin or Emby server works everywhere (Settings › Media servers).</p>';
          const l = this.list();
          return `<div class="lan-srcs" id="lanRows">${l.map((s) => { const n = this.counts(s.id), p = this.prog[s.id];
            const sub = p ? (p.total ? `Matching titles · ${p.done} of ${p.total}` : 'Finding films in the folders…') : this.idx.has(s.id) ? `${n.films} films · ${n.eps} episodes${n.other ? ` · ${n.other} not matched` : ''}${window.MkLib && MkLib.counts(s.id).songs ? ` · ${MkLib.counts(s.id).songs} songs` : ''}${window.MkLib && MkLib.counts(s.id).books ? ` · ${MkLib.counts(s.id).books} books` : ''}` : 'Not checked yet';
            return `<div class="lan-src"><span class="seat-av srv-av"><i data-lucide="${s.kind === 'dir' ? 'usb' : 'hard-drive'}"></i></span><div class="lan-src-t"><b>${esc(this.label(s))}</b><small><span>${esc(KIND[s.kind])}</span> · <span>${esc(sub)}</span></small></div><div class="inrow lan-src-a">
              <button class="btn btn-ghost btn-sm" type="button" data-nav data-lanbrowse="${esc(s.id)}"><i data-lucide="folder-open"></i>Browse</button>
              <button class="btn btn-ghost btn-sm" type="button" data-nav data-lanscan="${esc(s.id)}" ${p ? 'disabled' : ''}><i data-lucide="refresh-cw"></i>Check again</button>
              <button class="btn btn-ghost btn-sm" type="button" data-nav data-landel="${esc(s.id)}"><i data-lucide="trash-2"></i>Remove</button></div></div>`; }).join('')}</div>
            <div class="inrow"><button class="btn btn-prime btn-sm" type="button" data-nav id="lanAddBtn"><i data-lucide="folder-plus"></i>Add a folder</button>${window.MkLib ? MkLib.sectionBtns() : ''}</div>
            <p class="tour-note">Works with Synology, QNAP, TrueNAS, Unraid, Windows and Mac sharing, Nextcloud and other WebDAV folders, and USB drives. For NFS, the NAS has to allow connections from non-privileged ports (Synology: NFS rule › “Allow connections from non-privileged ports”).</p>`;
        } },
      ] };
    },
    paint() {
      const rows = $('#lanRows'); if (!rows || $('#setBody') === null) return;
      clearTimeout(this.pt); this.pt = setTimeout(() => { if ($('#lanRows')) { safe(() => renderSettingsBody()); } }, 120);
    },
    bind() {
      const b = $('#setBody'); if (!b) return;
      const add = $("#lanAddBtn", b); if (add) add.onclick = () => this.openAdd();
      if (window.MkLib) MkLib.bindSection(b);
      $$('[data-lanscan]', b).forEach((x) => x.addEventListener('click', () => { const s = this.list().find((y) => y.id === x.dataset.lanscan); if (s) this.scan(s); }));
      $$('[data-lanbrowse]', b).forEach((x) => x.addEventListener('click', () => { const s = this.list().find((y) => y.id === x.dataset.lanbrowse); if (s) this.openBrowse(s, 'play'); }));
      $$('[data-landel]', b).forEach((x) => x.addEventListener('click', () => confirmTwice(x, async () => {
        const id = x.dataset.landel; this.save(this.list().filter((s) => s.id !== id)); this.idx.delete(id); await DB.del(`idx-${id}`); this.ready = null; this.mount(true); renderSettingsBody(); toast('Folder removed', 'ok');
      })));
    },

    /* ---- adding a folder ---- */
    openAdd() {
      X8.layer('lanAdd', { label: 'Add a folder', icon: 'folder-plus', eyebrow: 'Your files' });
      const b = X8.body('lanAdd'), st = { kind: 'smb', host: '', user: '', pass: '' };
      const paint = (msg = '') => {
        b.innerHTML = `<h3 class="x8-h">Where are your films?</h3>
          <div class="segc" role="radiogroup" aria-label="Where">${[['smb', 'NAS (SMB)'], ['nfs', 'NAS (NFS)'], ...(window.MkLib ? [['dav', 'Cloud (WebDAV)']] : []), ['dir', window.MkLib && MkLib.desk() ? 'This computer' : 'USB drive']].map(([v, t]) => `<button type="button" data-nav data-lk="${v}" class="${st.kind === v ? 'on' : ''}" role="radio" aria-checked="${st.kind === v}">${esc(t)}</button>`).join('')}</div>
          ${st.kind === 'dir' ? '<p class="sub">Pick the drive, then the folder with your films or shows.</p><div id="lanVols"></div>' : `<div class="x8-form">
            <label>${st.kind === 'dav' ? 'WebDAV address' : 'Address of your NAS or computer'}<input class="inp mono" id="lanHost" value="${esc(st.host)}" placeholder="${st.kind === 'dav' ? 'https://' : '192.168.1.20'}" spellcheck="false" autocomplete="off" inputmode="url"></label>
            ${st.kind === 'smb' || st.kind === 'dav' ? `<div class="x8-2"><label>User name (optional)<input class="inp mono" id="lanUser" value="${esc(st.user)}" autocomplete="off" spellcheck="false"></label><label>Password (optional)<input class="inp mono" id="lanPass" type="password" ${typeof SecretFill !== 'undefined' && !MkHz.off('lanPass') ? SecretFill.attr(st.pass) : `value="${esc(st.pass)}"`} autocomplete="off"><!--h321:lanPass--></label></div>` : ''}
          </div>
          <p class="tour-note">${st.kind === 'dav' ? 'Works with a NAS’s WebDAV service, Nextcloud and cloud drives that offer WebDAV. For Google Drive, OneDrive, Dropbox and 40 other cloud drives, run “rclone serve webdav” on a computer at home and type its address here.' : st.kind === 'smb' ? 'SMB works with any NAS and with folders shared from a Windows PC or a Mac. Use the same sign-in as there, or leave the user name empty for guest access.' : 'NFS needs no password. Allow this device’s address in the NAS’s NFS settings, with connections from non-privileged ports allowed.'}</p>
          <div class="actions"><button class="btn btn-prime" type="button" data-nav id="lanFind"><i data-lucide="search"></i>${st.kind === 'dav' ? 'Open' : 'Find shared folders'}</button></div>`}
          <p class="tour-note" id="lanMsg">${esc(msg)}</p>`;
        icons();
        $$('[data-lk]', b).forEach((x) => x.addEventListener('click', () => { read(); st.kind = x.dataset.lk; paint(); }));
        $$('.inp', b).forEach((el) => el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { const f = $('#lanFind', b); if (f) f.click(); } }));
        const find = $('#lanFind', b);
        if (find) find.onclick = async () => {
          read(); if (!st.host) { $('#lanMsg', b).textContent = st.kind === 'dav' ? 'Type the address first, like https://cloud.example.com/remote.php/dav/files/you' : 'Type the address first, like 192.168.1.20'; return; }
          find.disabled = true; $('#lanMsg', b).textContent = 'Asking your NAS…';
          const s = { id: '', kind: st.kind, host: st.host, share: '', user: st.user, pass: st.pass };
          try { const r = await this.ls(s, ''); if (s.kind === 'dav') this.walkPick(b, { ...s, id: `lan${Date.now().toString(36)}` }, ''); else this.pick(b, s, r.items || []); }
          catch (e) { paint(this.why(e)); }
        };
        if (st.kind === 'dir') this.vols(b);
      };
      const read = () => { const v = (id) => { const el = $(`#${id}`, b); return el ? el.value.trim() : null; }; const h = v('lanHost'), u = v('lanUser'); if (h != null) st.host = h; if (u != null) st.user = u; const p = $('#lanPass', b); if (p) st.pass = p.value; };
      paint(); X8.open('lanAdd');
    },
    why(e) {
      if (/unknown kind/i.test(String((e && e.message) || ''))) return 'Update the MKCinema app to add cloud and WebDAV folders.';
      return { login: 'Your NAS didn’t accept that user name and password.', denied: 'Your NAS refused access. Check that this user (or guests) may read that folder.', missing: 'That shared folder wasn’t found.',
        refused: 'Your NAS answered, but not over this kind of connection. Turn it on in the NAS’s file services, or try the other kind.', unreachable: 'Nothing answered at that address. Check that the NAS is on and on the same network as this device.' }[e.why] || e.message || 'That didn’t work. Try again';
    },
    // the shares (SMB) or exported folders (NFS) the server offers
    pick(b, s, items) {
      b.innerHTML = `<h3 class="x8-h">${s.kind === 'smb' ? 'Pick a shared folder' : 'Pick a shared folderd folder'}</h3><p class="sub">${esc(s.host)}</p>
        <div class="lan-list">${items.length ? items.map((it, i) => `<button class="lan-item" type="button" data-nav data-li="${i}"><i data-lucide="folder"></i><span>${esc(it.name.replace(/^\//, ''))}</span></button>`).join('') : '<p class="tour-note">Your NAS answered, but no shared folder is open to this sign-in.</p>'}</div>
        <div class="actions"><button class="btn btn-ghost" type="button" data-nav id="lanBack"><i data-lucide="arrow-left"></i>Back</button></div>`;
      icons();
      $$('[data-li]', b).forEach((x) => x.addEventListener('click', () => { const share = items[Number(x.dataset.li)].name; this.walkPick(b, { ...s, share, id: `lan${Date.now().toString(36)}` }, ''); }));
      $('#lanBack', b).onclick = () => { X8.close('lanAdd'); this.openAdd(); };
      first(b);
    },
    vols(b) {
      const box = $('#lanVols', b); if (!box) return;
      const show = async () => {
        const vols = (!safe(() => A().lanVolumes, null) && window.MKDesktop && MKDesktop.lan && MKDesktop.lan.volumes ? await MKDesktop.lan.volumes().catch(() => []) : safe(() => JSON.parse(A().lanVolumes() || '[]'), [])).filter((v) => v.path);
        box.innerHTML = `<div class="lan-list">${vols.map((v, i) => `<button class="lan-item" type="button" data-nav data-vi="${i}"><i data-lucide="${v.removable ? 'usb' : 'hard-drive'}"></i><span>${esc(v.name || (v.removable ? 'USB drive' : IS_TV ? 'This TV' : 'This phone'))}<small>${v.total > 0 ? esc(`${fmtBytes(v.total - v.free)} of ${fmtBytes(v.total)} used`) : esc(v.path)}</small></span></button>`).join('')}</div>${vols.some((v) => v.removable) ? '' : '<p class="tour-note">No USB drive found. Plug it in, wait a moment, then open this again.</p>'}`;
        icons();
        $$('[data-vi]', box).forEach((x) => x.addEventListener('click', () => { const v = vols[Number(x.dataset.vi)]; this.walkPick(b, { id: `lan${Date.now().toString(36)}`, kind: 'dir', host: '', share: v.path, name: v.name || (v.removable ? 'USB drive' : '') }, ''); }));
        first(box);
      };
      if ((!safe(() => A().lanPerm, null) && safe(() => !!(window.MKDesktop && MKDesktop.lan), false)) || safe(() => A().lanPerm(), false)) { show(); return; }
      box.innerHTML = '<p class="sub">MKCinema needs your OK to read films and music on this device’s drives. It only reads them, and only the folder you pick.</p><div class="actions"><button class="btn btn-prime" type="button" data-nav id="lanPerm"><i data-lucide="check"></i>Allow</button></div>';
      icons();
      $('#lanPerm', box).onclick = () => { window.MKLanPerm = (ok) => { window.MKLanPerm = null; if (ok) show(); else box.innerHTML = '<p class="tour-note">Without that OK the app can’t see the drive. You can allow it later in Android’s settings › Apps › MKCinema › Permissions.</p>'; }; safe(() => A().lanAsk()); };
    },
    // browse into the share or drive and pick the folder with the films (or browse to play, mode 'play')
    async walkPick(b, s, path, mode = 'pick') {
      b.innerHTML = '<div class="loading-row"><div class="spinner"></div></div>';
      let items; try { items = (await this.ls(s, (mode === 'play' && s.path ? `${s.path}/` : '') + path)).items || []; }
      catch (e) { b.innerHTML = `<p class="tour-note">${esc(this.why(e))}</p><div class="actions"><button class="btn btn-ghost" type="button" data-nav id="lanBack"><i data-lucide="arrow-left"></i>Back</button></div>`; icons(); $('#lanBack', b).onclick = () => (mode === 'play' ? X8.close('lanBrowse') : (X8.close('lanAdd'), this.openAdd())); return; }
      const dirs = items.filter((x) => x.dir && !/^[.@#$]/.test(x.name)), vids = items.filter((x) => !x.dir && (VIDEO.test(x.name) || (window.MkLib && MkLib.OTHER.test(x.name))));
      const crumbs = [mode === 'play' ? this.label(s) : s.kind === 'dav' && window.MkLib ? MkLib.davLabel(s) : s.kind === 'dir' ? (s.name || 'Drive') : String(s.share).replace(/^\//, ''), ...(path ? path.split('/') : [])];
      b.innerHTML = `<h3 class="x8-h">${mode === 'play' ? 'Browse' : 'Pick the folder with your films or shows'}</h3><p class="sub lan-crumbs">${crumbs.map(esc).join(' › ')}</p>
        <div class="lan-list">${path ? '<button class="lan-item" type="button" data-nav data-up><i data-lucide="corner-left-up"></i><span>Up one folder</span></button>' : ''}${dirs.map((d, i) => `<button class="lan-item" type="button" data-nav data-di="${i}"><i data-lucide="folder"></i><span>${esc(d.name)}</span></button>`).join('')}
        ${vids.map((v, i) => `<button class="lan-item lan-vid" type="button" data-nav ${mode === 'play' ? `data-vp="${i}"` : 'disabled'}><i data-lucide="${mode === 'play' ? 'play' : 'film'}"></i><span>${esc(v.name)}<small>${esc(fmtBytes(v.size))}</small></span></button>`).join('')}
        ${!dirs.length && !vids.length ? '<p class="tour-note">This folder is empty.</p>' : ''}</div>
        <div class="actions">${mode === 'pick' ? '<button class="btn btn-prime" type="button" data-nav id="lanUse"><i data-lucide="check"></i>Use this folder</button>' : ''}<button class="btn btn-ghost" type="button" data-nav id="lanBack"><i data-lucide="arrow-left"></i>Back</button></div>`;
      icons();
      $$('[data-di]', b).forEach((x) => x.addEventListener('click', () => this.walkPick(b, s, path ? `${path}/${dirs[Number(x.dataset.di)].name}` : dirs[Number(x.dataset.di)].name, mode)));
      const up = $('[data-up]', b); if (up) up.onclick = () => this.walkPick(b, s, path.split('/').slice(0, -1).join('/'), mode);
      $$('[data-vp]', b).forEach((x) => x.addEventListener('click', () => this.playFile(s, path ? `${path}/${vids[Number(x.dataset.vp)].name}` : vids[Number(x.dataset.vp)].name, vids[Number(x.dataset.vp)].size)));
      $('#lanBack', b).onclick = () => { if (path) this.walkPick(b, s, path.split('/').slice(0, -1).join('/'), mode); else if (mode === 'play') X8.close('lanBrowse'); else { X8.close('lanAdd'); this.openAdd(); } };
      const use = $('#lanUse', b);
      if (use) use.onclick = () => {
        const l = this.list(), src = { id: s.id, kind: s.kind, host: s.host, share: s.share, path, user: s.user || '', pass: s.pass || '', name: s.kind === 'dav' && window.MkLib ? MkLib.davName(s, path) : s.kind === 'dir' ? [s.name, path.split('/').pop()].filter(Boolean).join(' › ') || 'Drive' : `${s.host} › ${[String(s.share).replace(/^\//, ''), path].filter(Boolean).join('/')}` };
        if (l.some((x) => x.kind === src.kind && x.host === src.host && x.share === src.share && (x.path || '') === path)) { toast('That folder is already in Your files', 'info'); return; }
        this.save([...l, src]); this.ready = null; X8.close('lanAdd'); renderSettingsBody();
        toast(`Finding films in ${src.name}…`, 'info', 4000, 'lan'); this.scan(src);
      };
      first(b);
    },
    openBrowse(s, mode) {
      X8.layer('lanBrowse', { label: 'Browse', icon: 'folder-open', eyebrow: 'Your files' });
      X8.open('lanBrowse'); this.walkPick(X8.body('lanBrowse'), s, '', mode);
    },
    async playFile(s, p, size) {
      if (window.MkLib && MkLib.openFile(s, p, size)) return;
      try {
        const base = await this.ensure(), name = parse(p) || { name: p.split('/').pop() };
        const f = { p: s.path ? p.slice(s.path.length + 1) : p, size }, st = this.stream(base, s, f);
        st.url = this.fileUrl(base, { ...s, path: '' }, p);
        if (window.MkLib) await MkLib.subsNear(st, base, s, p);
        X8.close('lanBrowse'); safe(() => closeLayer('settings'));
        playStream({ type: 'movie', meta: { id: `mklan:file:${s.id}:${p}`, type: 'movie', name: name.name || p.split('/').pop(), poster: '' } }, st);
      } catch (e) { toast(e.message, 'err'); }
    },

    init() {
      if (typeof SECTIONS === 'undefined') return;
      const i = SECTIONS.findIndex((x) => x.id === 'servers'); SECTIONS.splice(i >= 0 ? i + 1 : SECTIONS.length, 0, this.section());
      const g = typeof SET_GROUPS !== 'undefined' && SET_GROUPS.find(([n]) => n === 'Watching'); if (g && !g[1].includes('yourfiles')) g[1].splice(Math.max(0, g[1].indexOf('servers') + 1), 0, 'yourfiles');
      if (typeof SET_BLURB === 'object') SET_BLURB.yourfiles = 'NAS shares and USB drives';
      // your own copy joins the sources on every title, before the addons have answered
      const fs = engine.fetchStreams.bind(engine);
      engine.fetchStreams = async function (type, id, onPartial) {
        const mine = Promise.all([Lan.streams(type, id).catch(() => []), window.MkCloudSrc ? MkCloudSrc.streams(type, id).catch(() => []) : []]).then(([a, b]) => [...a, ...b]); /* 3.12 cloud */
        let own = [], last = [];
        const wrap = onPartial ? (all, info) => { last = all; onPartial([...own, ...all], info); } : undefined;
        mine.then((l) => { own = l; if (l.length && onPartial) onPartial([...l, ...last], { addon: { manifest: { name: 'Your files', id: AID } }, ok: true, count: l.length }); });
        const r = await fs(type, id, wrap);
        own = await Promise.race([mine, new Promise((res) => setTimeout(() => res(own), 2500))]);
        return { ...r, streams: [...own, ...r.streams.filter((x) => !x._lan && !x._mycloud)].sort((x, y) => y._tel.score - x._tel.score) };
      };
      const boot = () => { if (!this.list().length || !can()) return; this.load().then(() => this.mount()); };
      const t = setInterval(() => { if (S.booted && !engine.booting) { clearInterval(t); boot(); } }, 400);
      // a scan a day keeps new films coming without a button (only while the app is open)
      setTimeout(() => { if (!can()) return; this.list().forEach((s) => { const d = this.idx.get(s.id); if (!d || Date.now() - d.at > 20 * 3600e3) this.scan(s, true); }); }, 45000);
    },
  };
  window.MkLan = Lan; Lan.parse = parse;
  try { Lan.init(); } catch (e) { console.warn('your files', e); }
})();
