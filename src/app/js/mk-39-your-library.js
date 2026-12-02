'use strict';
/* 3.9 your library */
/* 3.9 Your library, part 1: more places for Your files, and what's in them
   - Your files works in the Windows and Mac apps too (MKDesktop.lan, the same helper as Android), with folders on the
     computer and its drives, network shares and WebDAV.
   - Cloud and WebDAV folders: a NAS's WebDAV service, Nextcloud, cloud drives that offer WebDAV, and any cloud drive
     rclone knows through `rclone serve webdav` on a computer at home.
   - Subtitles next to a film (Film.en.srt, Film.srt) come with it, in their language.
   - Fix a match: when a film or show was matched to the wrong title (or none), pick the right one.
   - One scan finds films and shows, music, audiobooks, and books and comics. Music and audiobooks go to Music, books and
     comics to the reader (part 3). Nothing leaves the person's own server and device. */
(() => {
  const safe = (fn, d) => { try { return fn(); } catch (e) { return d; } };
  const L = () => window.MkLan;
  const AUDIO = /\.(mp3|flac|m4a|m4b|aac|ogg|oga|opus|wav|wma|aiff?|alac|ape|wv)$/i, BOOK = /\.(epub|pdf|cbz)$/i, SUB = /\.(srt|vtt|ass|ssa)$/i;
  const COVER = /(^|\/)(cover|folder|front|albumart)\.(jpe?g|png)$/i;
  const SPOKEN = /(^|\/)(audio[\s._-]?books?|hörbücher|hoerbuecher|livres?[\s._-]audio|audiolibros?|audiolivros?|audiolibri|luisterboeken|spoken[\s._-]word)(\/|$)/i;
  const dirOf = (p) => p.split('/').slice(0, -1).join('/'), fileOf = (p) => p.split('/').pop(), stem = (n) => n.replace(/\.[^.]+$/, '');
  // a subtitle's language from its name: Film.en.srt, Film.eng.forced.srt, Film.English.srt, Film.pt-BR.srt
  const CODES = (() => {
    const m = {}; Object.entries(typeof LANGS === 'object' ? LANGS : {}).forEach(([k, v]) => { const n = v.toLowerCase(); if (k.length === 3 && !m[n]) m[n] = k; });
    Object.entries(typeof LANGS === 'object' ? LANGS : {}).forEach(([k, v]) => { if (!m[k]) m[k] = k.length === 3 ? k : m[v.toLowerCase()] || k; });
    Object.assign(m, { en: 'eng', es: 'spa', fr: 'fre', de: 'ger', it: 'ita', pt: 'por', 'pt-br': 'pob', ptbr: 'pob', ru: 'rus', ja: 'jpn', ko: 'kor', zh: 'chi', ar: 'ara', hi: 'hin', nl: 'dut', pl: 'pol', tr: 'tur', sv: 'swe', no: 'nor', nb: 'nor', da: 'dan', fi: 'fin', el: 'gre', he: 'heb', cs: 'cze', hu: 'hun', ro: 'rum', vi: 'vie', th: 'tha', id: 'ind', uk: 'ukr', bg: 'bul', hr: 'hrv', sr: 'srp', español: 'spa', castellano: 'spa', français: 'fre', deutsch: 'ger', italiano: 'ita', português: 'por', brazilian: 'pob' });
    return m;
  })();
  const TAG = /^(forced|sdh|cc|hi|full|default|subs?)$/i;
  const toks = (n) => stem(fileOf(n)).toLowerCase().split(/[\s._-]+/).filter(Boolean);
  // Film.2016.en.srt belongs to Film.2016.1080p.mkv: the subtitle's name without its language is the start of the film's
  const subBase = (sub) => { const t = toks(sub); while (t.length > 1 && (CODES[t[t.length - 1]] || TAG.test(t[t.length - 1]))) t.pop(); return t.join('.'); };
  const belongs = (video, sub) => { const v = toks(video).join('.'), b = subBase(sub); return !!b && (v === b || v.startsWith(`${b}.`) || b.startsWith(v)); };
  const subLang = (sub) => {
    const t = toks(sub); if (t.slice(-2).join('-') === 'pt-br') return { l: 'pob' };
    for (const x of t.slice(-3).reverse()) { if (CODES[x] && t.length > 1) return { l: CODES[x], forced: t.includes('forced') }; }
    return { l: t.length === 1 && CODES[t[0]] ? CODES[t[0]] : '', forced: t.includes('forced') };
  };
  const tidyTrack = (n) => stem(n).replace(/^\s*(?:\d{1,2}[\s._-])?\d{1,3}(?:\s*[.)_-]\s*|\s+)/, '').replace(/_/g, ' ').trim() || stem(n);

  const MkLib = {
    AUDIO, BOOK, SUB, SPOKEN, OTHER: /\.(mp3|flac|m4a|m4b|aac|ogg|oga|opus|wav|wma|aiff?|epub|pdf|cbz)$/i,
    desk: () => safe(() => !!(window.MKDesktop && MKDesktop.lan && MKDesktop.lan.start), false),
    davLabel(s) { const u = safe(() => new URL(/:\/\//.test(s.host) ? s.host : `http://${s.host}`), null); return u ? u.host : String(s.host || 'WebDAV'); },
    davName(s, path) { return [this.davLabel(s), path].filter(Boolean).join(' › '); },

    /* ---- after a scan: subtitles on each video, the music, audiobooks and books, wrong matches put right ---- */
    extra(s, raw, d) {
      // paths from the helper start at the source's own folder; the index keeps them relative to it
      const pre = s.path ? `${s.path}/` : '', rel = (p) => (pre && p.startsWith(pre) ? p.slice(pre.length) : p);
      const all = raw.map((f) => ({ ...f, p: rel(f.p) }));
      const subs = new Map(); all.filter((f) => SUB.test(f.p)).forEach((f) => { const k = dirOf(f.p); if (!subs.has(k)) subs.set(k, []); subs.get(k).push(f.p); });
      d.files.forEach((f) => {
        const near = subs.get(dirOf(f.p)) || [];
        const mine = near.filter((x) => belongs(f.p, x)).slice(0, 12);
        // one film alone in its folder takes any subtitle in that folder (Film/English.srt)
        const lone = !mine.length && d.files.filter((y) => dirOf(y.p) === dirOf(f.p)).length === 1 ? near.slice(0, 12) : [];
        const l = mine.length ? mine : lone;
        if (l.length) f.subs = l.map((x) => ({ p: x, ...subLang(x) })); else delete f.subs;
      });
      d.covers = {}; all.filter((f) => COVER.test(f.p)).forEach((f) => { d.covers[dirOf(f.p)] = f.p; });
      d.audio = all.filter((f) => AUDIO.test(f.p)).map((f) => ({ p: f.p, size: f.size, mtime: f.mtime }));
      d.books = all.filter((f) => BOOK.test(f.p)).map((f) => ({ p: f.p, size: f.size, mtime: f.mtime }));
    },
    // Film.srt beside a video played from Browse
    async subsNear(st, base, s, p) {
      try {
        const dir = dirOf(p), items = ((await L().ls({ ...s, path: '' }, dir)).items || []).filter((x) => !x.dir && SUB.test(x.name));
        const mine = items.filter((x) => belongs(p, x.name));
        if (mine.length) st.subtitles = mine.slice(0, 12).map((x, i) => ({ id: `lan${i}`, url: L().fileUrl(base, { ...s, path: '' }, dir ? `${dir}/${x.name}` : x.name), lang: subLang(x.name).l || 'und' }));
      } catch (e) { /* plays without them */ }
    },
    subsFor(st, base, s, f) {
      if (!f.subs || !f.subs.length) return;
      st.subtitles = f.subs.map((x, i) => ({ id: `lan${i}`, url: L().fileUrl(base, s, x.p), lang: x.l || 'und' }));
    },
    // Browse: music plays in Music, books open in the reader
    openFile(s, p) {
      if (AUDIO.test(p)) {
        const t = this.track({ ...s, path: '' }, p); safe(() => X8.close('lanBrowse')); safe(() => closeLayer('settings'));
        Music.play([t], 0, 'Your files'); setTimeout(() => safe(() => Music.openNow()), 300); return true;
      }
      if (BOOK.test(p) && window.MkRead) { safe(() => X8.close('lanBrowse')); safe(() => closeLayer('settings')); MkRead.open({ kind: 'lan', sid: s.id, p, root: true, name: fileOf(p) }); return true; }
      return false;
    },

    /* ---- music and audiobooks from the index ---- */
    track(s, p, extra = {}) {
      const parts = p.split('/'), file = parts.pop(), album = parts[parts.length - 1] || '', artist = parts.length > 1 ? parts[parts.length - 2] : '';
      const n = tidyTrack(file), dash = n.split(/\s+-\s+/);
      const t = dash.length > 1 && !artist ? dash.slice(1).join(' - ') : n;
      return { id: `lan:${s.id}:${s.path ? `${s.path}/` : ''}${p}`, kind: 'lan', sid: s.id, p: (s.path ? `${s.path}/` : '') + p, t, a: (dash.length > 1 && !artist ? dash[0] : artist) || album || 'Your files', al: album, fromName: 'Your files', ...extra };
    },
    async resolve(t) {
      const s = L().list().find((x) => x.id === t.sid); if (!s) return null;
      const base = await L().ensure(); return { url: L().fileUrl(base, { ...s, path: '' }, t.p), from: 'Your files' };
    },
    cover(s, d, dir) { const c = d.covers && (d.covers[dir] || d.covers[dirOf(dir)]); return c ? `lanart:${s.id}:${c}` : ''; },
    // album art from the helper needs its address of this run; tiles ask for it once
    async art(key) {
      const m = String(key || '').match(/^lanart:([^:]+):(.+)$/); if (!m) return key;
      const s = L().list().find((x) => x.id === m[1]); if (!s) return '';
      try { const base = await L().ensure(); return L().fileUrl(base, s, m[2]); } catch (e) { return ''; }
    },
    groups(kind) {
      const out = new Map();
      L().list().forEach((s) => {
        const d = L().idx.get(s.id); if (!d || !d.audio) return;
        d.audio.forEach((f) => {
          const spoken = SPOKEN.test(`${s.path || ''}/${f.p}`) || /\.m4b$/i.test(f.p);
          if ((kind === 'books') !== spoken) return;
          const dir = dirOf(f.p), k = `${s.id}|${dir}`;
          if (!out.has(k)) { const parts = dir.split('/'); out.set(k, { k, sid: s.id, dir, t: parts[parts.length - 1] || L().label(s), a: parts.length > 1 ? parts[parts.length - 2] : '', art: this.cover(s, d, dir), files: [], at: 0 }); }
          const g = out.get(k); g.spoken = kind === 'books'; g.files.push(f); g.at = Math.max(g.at, f.mtime || 0);
        });
      });
      // an audiobook in one .m4b file per book: each file is its own book
      const list = [...out.values()];
      if (kind === 'books') list.slice().forEach((g) => { if (g.files.length > 1 && g.files.every((f) => /\.m4b$/i.test(f.p))) { out.delete(g.k); g.files.forEach((f) => out.set(`${g.k}|${f.p}`, { ...g, k: `${g.k}|${f.p}`, t: stem(fileOf(f.p)), files: [f] })); } });
      return [...out.values()].map((g) => ({ ...g, files: g.files.sort((a, b) => a.p.localeCompare(b.p, undefined, { numeric: true })) })).sort((a, b) => b.at - a.at || a.t.localeCompare(b.t));
    },
    tracksOf(g) { const s = L().list().find((x) => x.id === g.sid); return s ? g.files.map((f) => this.track(s, f.p, g.spoken ? { lart: g.art, book: g.k } : { lart: g.art })) : []; },
    booksList() {
      const out = []; L().list().forEach((s) => { const d = L().idx.get(s.id); if (d && d.books) d.books.forEach((f) => out.push({ sid: s.id, p: (s.path ? `${s.path}/` : '') + f.p, name: stem(fileOf(f.p)), size: f.size, at: f.mtime || 0, fmt: (f.p.match(/\.([^.]+)$/) || [])[1].toUpperCase() })); });
      return out.sort((a, b) => b.at - a.at);
    },
    counts(id) { const d = L().idx.get(id) || {}; return { songs: (d.audio || []).length, books: (d.books || []).length }; },

    /* ---- Fix a match ---- */
    sectionBtns() { return L().list().length ? '<button class="btn btn-ghost btn-sm" type="button" data-nav id="lanFixBtn"><i data-lucide="wand-sparkles"></i>Fix a wrong title</button>' : ''; },
    bindSection(b) { const x = $('#lanFixBtn', b); if (x) x.onclick = () => this.openFix(); },
    titles() {
      const seen = new Map();
      L().all().forEach(([s, f]) => {
        if (!f.q) return; const k = `${f.q.type}|${normTitle(f.q.name)}|${f.q.year || ''}`;
        const o = seen.get(k) || { k, q: f.q, m: f.m || null, n: 0, file: f.p }; o.n++; seen.set(k, o);
      });
      return [...seen.values()].sort((a, b) => (a.m ? 1 : 0) - (b.m ? 1 : 0) || a.q.name.localeCompare(b.q.name));
    },
    openFix(filter = '') {
      X8.layer('lanFix', { label: 'Fix a wrong title', icon: 'wand-sparkles', eyebrow: 'Your files' });
      const b = X8.body('lanFix'), all = this.titles();
      // the shell (and its text box) is built once; typing only redraws the list, so the TV keyboard never closes
      b.innerHTML = `<h3 class="x8-h">Which one is wrong?</h3><p class="sub">Pick a film or show from your files, then the right title.</p>
        <input class="inp" id="lanFixQ" type="search" placeholder="Filter" value="${esc(filter)}" autocomplete="off" aria-label="Filter"><div id="lanFixL"></div>`;
      const qi = $('#lanFixQ', b), box = $('#lanFixL', b);
      const paint = () => {
        const q = normTitle(filter), l = all.filter((x) => !q || normTitle(x.q.name).includes(q) || (x.m && normTitle(x.m.name).includes(q))).slice(0, 80);
        box.innerHTML = `<div class="lan-list lan-fix">${l.map((x, i) => `<button class="lan-item" type="button" data-nav data-fx="${i}"><i data-lucide="${x.q.type === 'series' ? 'tv' : 'film'}"></i><span>${esc(x.q.name)}${x.q.year ? ` (${x.q.year})` : ''}<small>${x.m ? `Shown as ${esc(x.m.name)}${x.m.year ? ` (${x.m.year})` : ''}` : 'Not matched'}${x.q.type === 'series' ? ` · ${x.n} ${x.n === 1 ? 'episode' : 'episodes'}` : ''}</small></span></button>`).join('') || '<p class="tour-note">Nothing in your files yet.</p>'}</div>`;
        icons();
        $$('[data-fx]', box).forEach((x) => x.addEventListener('click', () => this.pickTitle(b, l[Number(x.dataset.fx)], () => { X8.close('lanFix'); })));
      };
      qi.addEventListener('keydown', (e) => { if (!/^Arrow(Up|Down)$|^Escape$|^Back/.test(e.key)) e.stopPropagation(); });
      qi.addEventListener('input', () => { clearTimeout(this.fq); this.fq = setTimeout(() => { filter = qi.value; paint(); }, 250); });
      paint(); X8.open('lanFix');
      if (IS_TV) setTimeout(() => { const f = $('[data-fx]', b); if (f && !$('#lanFixT', b)) safe(() => Nav.focus(f, true)); }, 120);
    },
    async pickTitle(b, item, done) {
      let term = item.q.name, seq = 0;
      const run = async () => {
        const my = ++seq; // a slow earlier search must not replace a newer one
        b.innerHTML = `<h3 class="x8-h">The right title for “${esc(item.q.name)}”</h3><p class="sub lan-crumbs">${esc(item.file)}</p>
          <form class="lan-fixf" id="lanFixF"><input class="inp" id="lanFixT" type="search" value="${esc(term)}" autocomplete="off" aria-label="Title"><button class="btn btn-ghost btn-sm" type="submit" data-nav><i data-lucide="search"></i>Search</button></form>
          <div class="lan-list" id="lanFixR"><div class="loading-row"><div class="spinner"></div></div></div>
          <div class="actions"><button class="btn btn-ghost" type="button" data-nav id="lanFixBack"><i data-lucide="arrow-left"></i>Back</button>${item.m ? '<button class="btn btn-ghost" type="button" data-nav id="lanFixNone"><i data-lucide="unlink"></i>Not this, show the file name</button>' : ''}</div>`;
        icons();
        const t = $('#lanFixT', b); t.addEventListener('keydown', (e) => { if (!/^Arrow(Up|Down)$|^Escape$|^Back/.test(e.key)) e.stopPropagation(); });
        $('#lanFixF', b).onsubmit = (e) => { e.preventDefault(); term = t.value.trim() || term; run(); };
        $('#lanFixBack', b).onclick = () => this.openFix();
        const none = $('#lanFixNone', b); if (none) none.onclick = () => this.setMatch(item, null).then(done);
        let metas = [];
        const cm = safe(() => engine.addons.find((a) => /cinemeta/i.test(a.baseUrl || '')).baseUrl, '') || 'https://v3-cinemeta.strem.io';
        const types = [item.q.type, item.q.type === 'movie' ? 'series' : 'movie'];
        for (const ty of types) { try { const r = await fetch(`${cm}/catalog/${ty}/top/search=${encodeURIComponent(term)}.json`); if (r.ok) metas = metas.concat((((await r.json()) || {}).metas || []).filter((m) => /^tt\d+$/.test(m.imdb_id || m.id || '')).slice(0, ty === item.q.type ? 12 : 4).map((m) => ({ ...m, type: ty }))); } catch (e) { /* offline */ } }
        const box = $('#lanFixR', b); if (!box || my !== seq) return;
        const yr = (m) => String(m.releaseInfo || m.year || '').slice(0, 4);
        box.innerHTML = metas.map((m, i) => `<button class="lan-item lan-fixm" type="button" data-nav data-fm="${i}">${m.poster ? `<img src="${esc(m.poster)}" alt="" loading="lazy">` : '<i data-lucide="film"></i>'}<span>${esc(m.name)}${yr(m) ? ` (${yr(m)})` : ''}<small>${m.type === 'series' ? 'Series' : 'Film'}</small></span></button>`).join('') || '<p class="tour-note">Nothing found. Try fewer words, or the original title.</p>';
        icons();
        $$('[data-fm]', box).forEach((x) => x.addEventListener('click', () => { const m = metas[Number(x.dataset.fm)]; this.setMatch(item, { id: m.imdb_id || m.id, name: m.name, poster: m.poster || '', year: Number(yr(m)) || undefined, background: m.background || '' }, m.type).then(done); }));
        if (IS_TV) { const f = $('[data-fm]', box) || $('#lanFixBack', b); if (f) safe(() => Nav.focus(f, true)); }
      };
      run();
    },
    async setMatch(item, m, type) {
      const lan = L(), memo = lan.memo || {}; lan.memo = memo;
      memo[item.k] = m; // the same name never gets matched wrongly again, here or in the next scan
      if (m && type && type !== item.q.type) memo[`${type}|${item.k.split('|').slice(1).join('|')}`] = m;
      for (const s of lan.list()) {
        const d = lan.idx.get(s.id); if (!d) continue; let ch = false;
        d.files.forEach((f) => { if (f.q && `${f.q.type}|${normTitle(f.q.name)}|${f.q.year || ''}` === item.k) { if (m) { f.m = m; if (type && type !== f.q.type) f.q.type = type; } else delete f.m; ch = true; } });
        if (ch) await safe(() => caches.open('mkc-lan').then((c) => c.put(`https://mkc.local/lan/idx-${s.id}`, new Response(JSON.stringify(d), { headers: { 'Content-Type': 'application/json' } }))), null);
      }
      await safe(() => caches.open('mkc-lan').then((c) => c.put('https://mkc.local/lan/match', new Response(JSON.stringify(memo), { headers: { 'Content-Type': 'application/json' } }))), null);
      safe(() => engine.clearCache()); lan.mount(true);
      toast(m ? `${item.q.name} now shows as ${m.name}` : `${item.q.name} shows by its file name`, 'ok', 3600, 'lanfix');
    },
  };
  window.MkLib = MkLib;
})();
/* 3.9 Your library, part 2: Music gets your own music, audiobooks and podcasts
   - Music › Library › Your files: albums from your folders (Artist/Album/01 Song.flac), with cover.jpg art.
   - Audiobooks from your files (folders named Audiobooks, or .m4b files): each file is a chapter, and the book picks
     up where you stopped.
   - Music › Podcasts: find any podcast (Apple's public podcast directory), follow it, new episodes on top. Episodes
     play from the podcast's own feed and remember where you stopped. Feeds a site won't hand to web pages go through
     MKCinema's feed reader, which keeps nothing.
   - In Now playing: speed (0.75x to 2x), back 15 s and ahead 30 s for spoken word, and Edit in Up next to move or
     remove songs. */
(() => {
  if (typeof Music === 'undefined') return;
  const safe = (fn, d) => { try { return fn(); } catch (e) { return d; } };
  const kids = () => safe(() => typeof Seats !== 'undefined' && Seats.kids(), false);
  const spoken = (t) => !!t && (t.kind === 'pod' || !!t.book);
  const ago = (t) => { if (!t) return ''; return new Date(t).toLocaleDateString(typeof appLocale === 'function' ? appLocale() : undefined, { month: 'short', day: 'numeric', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); };
  const mins = (s) => { s = Math.round(Number(s) || 0); if (!s) return ''; const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? `${h} h ${m} min` : `${m} min`; };
  const hms = (v) => { v = String(v || '').trim(); if (/^\d+$/.test(v)) return Number(v); const p = v.split(':').map(Number); return p.some(isNaN) ? 0 : p.reduce((a, b) => a * 60 + b, 0); };
  const hsh = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); };

  const Listen = {
    RATES: [1, 1.25, 1.5, 1.75, 2, 0.75],
    pos() { return Store.get('listenPos', {}) || {}; },
    rate(t) { const r = Store.get('listenRate', {}) || {}; return Number(r[spoken(t) ? 'spoken' : 'music']) || 1; },
    setRate(t, v) { const r = Store.get('listenRate', {}) || {}; r[spoken(t) ? 'spoken' : 'music'] = v; Store.set('listenRate', r); },
    async ready() { if (window.MkLan && MkLan.list().length) await MkLan.load().catch(() => null); },

    /* ---- playback hooks (Music.start, Music.tick) ---- */
    onStart(t, a) {
      const r = this.rate(t); a.defaultPlaybackRate = r; a.playbackRate = r;
      const p = this.pos()[t.id];
      if (spoken(t) && p && p.at > 5 && !p.done) {
        const go = () => { if (Music.cur === t && isFinite(a.duration) && p.at < a.duration - 10) a.currentTime = p.at; };
        if (a.readyState >= 1) go(); else a.addEventListener('loadedmetadata', go, { once: true });
      }
      if (t.book) { const b = Store.get('listenBook', {}) || {}; b[t.book] = t.id; Store.set('listenBook', b); }
      if (t.lart && !t.art && window.MkLib) MkLib.art(t.lart).then((u) => { if (u && Music.cur === t) { t.art = u; Music.paintAll(); Music.session(); } });
    },
    tick(t, a) {
      if (!spoken(t) || !a || !isFinite(a.duration) || a.duration < 60) return;
      const now = Date.now(); if (now - (this.saved || 0) < 5000) return; this.saved = now;
      const l = this.pos(), done = a.currentTime > a.duration - 30;
      l[t.id] = { at: Math.round(a.currentTime), d: Math.round(a.duration), done, t: now };
      const keys = Object.keys(l); if (keys.length > 600) keys.sort((x, y) => l[x].t - l[y].t).slice(0, keys.length - 600).forEach((k) => delete l[k]);
      Store.set('listenPos', l);
    },
    // Now playing: speed, skip buttons for spoken word, and editing Up next
    now(box, M) {
      const t = M.cur; if (!t || t.kind === 'radio') return;
      // spoken word has no lyrics: drop that tab and show Up next in its place
      const lt = spoken(t) && $('[data-mntab="lyrics"]', box);
      if (lt) {
        const pans = $$('.mu-npan', box);
        if (M.nowTab === 'lyrics' && pans[1]) { pans[0].hidden = true; pans[1].hidden = false; const nx = $('[data-mntab="next"]', box); if (nx) nx.classList.add('on'); }
        lt.remove();
      }
      const chips = $('.mu-now-chips', box);
      if (chips) chips.insertAdjacentHTML('beforeend', `<button class="mu-chip" type="button" data-nav data-mnrate><i data-lucide="gauge"></i>${this.rate(t) === 1 ? 'Speed' : `${this.rate(t)}×`}</button>`);
      const ctl = $('.mu-ctl', box);
      if (ctl && spoken(t)) {
        ctl.insertAdjacentHTML('afterbegin', '<button class="ibtn mu-skip" type="button" data-nav data-mnback15 aria-label="Back 15 seconds"><i data-lucide="rotate-ccw"></i><small>15</small></button>');
        ctl.insertAdjacentHTML('beforeend', '<button class="ibtn mu-skip" type="button" data-nav data-mnfwd30 aria-label="Ahead 30 seconds"><i data-lucide="rotate-cw"></i><small>30</small></button>');
      }
      const tabs = $$('.mu-npan', box), up = tabs[1];
      if (up && M.q.length > M.qi + 1) {
        up.insertAdjacentHTML('afterbegin', `<div class="mu-qhead"><button class="mu-chip${this.edit ? ' on' : ''}" type="button" data-nav data-mqedit><i data-lucide="${this.edit ? 'check' : 'pencil'}"></i>${this.edit ? 'Done' : 'Edit'}</button></div>`);
        if (this.edit) $$('.mu-list > li', up).forEach((li, i) => li.insertAdjacentHTML('beforeend', `<span class="mu-qtools"><button class="ibtn" type="button" data-nav data-mqup="${i}" aria-label="Move up" ${i ? '' : 'disabled'}><i data-lucide="arrow-up"></i></button><button class="ibtn" type="button" data-nav data-mqdn="${i}" aria-label="Move down" ${M.qi + 1 + i < M.q.length - 1 ? '' : 'disabled'}><i data-lucide="arrow-down"></i></button><button class="ibtn" type="button" data-nav data-mqx="${i}" aria-label="Remove"><i data-lucide="x"></i></button></span>`));
      }
    },
    bindNow(box, M) {
      const on = (sel, fn) => $$(sel, box).forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); fn(b); }));
      on('[data-mnrate]', () => { const t = M.cur, r = this.rate(t), n = this.RATES[(this.RATES.indexOf(r) + 1) % this.RATES.length]; this.setRate(t, n); const a = M.el(); a.defaultPlaybackRate = n; a.playbackRate = n; toast(`Speed ${n}×`, 'ok', 1400, 'mrate'); M.paintNow(); if (IS_TV) safe(() => Nav.focus($('[data-mnrate]'), true)); });
      on('[data-mnback15]', () => { const a = M.el(); a.currentTime = Math.max(0, a.currentTime - 15); });
      on('[data-mnfwd30]', () => { const a = M.el(); if (isFinite(a.duration)) a.currentTime = Math.min(a.duration - 1, a.currentTime + 30); });
      const keep = (sel) => { M.paintNow(); if (IS_TV) { const f = $(sel) || $('[data-mqedit]'); if (f) safe(() => Nav.focus(f, true)); } };
      on('[data-mqedit]', () => { this.edit = !this.edit; keep('[data-mqedit]'); });
      const at = (b, k) => M.qi + 1 + Number(b.dataset[k]);
      on('[data-mqup]', (b) => { const i = at(b, 'mqup'); if (i <= M.qi + 1) return; [M.q[i - 1], M.q[i]] = [M.q[i], M.q[i - 1]]; keep(`[data-mqup="${Number(b.dataset.mqup) - 1}"]`); });
      on('[data-mqdn]', (b) => { const i = at(b, 'mqdn'); if (i >= M.q.length - 1) return; [M.q[i + 1], M.q[i]] = [M.q[i], M.q[i + 1]]; keep(`[data-mqdn="${Number(b.dataset.mqdn) + 1}"]`); });
      on('[data-mqx]', (b) => { M.q.splice(at(b, 'mqx'), 1); if (M.q.length <= M.qi + 1) this.edit = false; keep(`[data-mqx="${b.dataset.mqx}"]`); });
    },

    /* ---- Library › Your files and Audiobooks ---- */
    tileArt(art, ic) { return art ? `<img data-lanart="${esc(art)}" alt="" decoding="async" hidden><i data-lucide="${ic}"></i>` : `<i data-lucide="${ic}"></i>`; },
    libHTML() {
      if (!window.MkLib || !window.MkLan || !MkLan.list().length) return '';
      const al = MkLib.groups('music'), bk = MkLib.groups('books');
      this.al = al; this.bk = bk;
      const tile = (g, i, k, ic, sub) => `<button class="mu-tile" type="button" data-nav data-${k}="${i}" title="${esc(g.t)}"><span class="mu-art">${this.tileArt(g.art, ic)}</span><b>${esc(g.t)}</b><small>${esc(sub(g))}</small></button>`;
      return (al.length ? `<section class="row mu-row"><div class="row-head"><h2 class="row-title">Your files</h2></div><div class="rail mu-rail">${al.slice(0, 60).map((g, i) => tile(g, i, 'mlanalb', 'disc-3', (x) => x.a || `${x.files.length} songs`)).join('')}</div></section>` : '')
        + (bk.length ? `<section class="row mu-row"><div class="row-head"><h2 class="row-title">Audiobooks</h2></div><div class="rail mu-rail">${bk.slice(0, 60).map((g, i) => tile(g, i, 'mlanbook', 'book-headphones', (x) => this.bookSub(x))).join('')}</div></section>` : '');
    },
    bookSub(g) {
      const last = (Store.get('listenBook', {}) || {})[g.k]; if (!last) return g.files.length > 1 ? `${g.files.length} chapters` : g.a || '';
      const i = g.files.findIndex((f) => last.endsWith(`/${f.p}`) || last.endsWith(`:${f.p}`)); return i >= 0 && g.files.length > 1 ? `Chapter ${i + 1} of ${g.files.length}` : 'Started';
    },
    // the folder's cover on every song or chapter, so Up next shows it too
    async withArt(tr, key) { const u = key && window.MkLib ? await MkLib.art(key).catch(() => '') : ''; if (u) tr.forEach((t) => { if (!t.art) t.art = u; }); return tr; },
    async arts(box) {
      const imgs = $$('img[data-lanart]', box); if (!imgs.length || !window.MkLib) return;
      for (const im of imgs) { const u = await MkLib.art(im.dataset.lanart); if (!u) continue; im.onload = () => { im.hidden = false; const i = im.nextElementSibling; if (i && i.tagName !== 'IMG') i.remove(); }; im.src = u; im.removeAttribute('data-lanart'); }
    },
    async page_lanalb(p) {
      const g = (this.al || MkLib.groups('music'))[p.id]; if (!g) return Music.tab_library();
      const tr = await this.withArt(MkLib.tracksOf(g), g.art), s = Music.put(tr);
      return `<button class="mu-back" type="button" data-nav data-mback><i data-lucide="arrow-left"></i><span>Library</span></button>
        <section class="mu-ahead alb"><span class="mu-aimg sq">${this.tileArt(g.art, 'disc-3')}</span><div><span class="mu-eye">Your files</span><h1>${esc(g.t)}</h1><p>${esc([g.a, `${tr.length} ${tr.length === 1 ? 'song' : 'songs'}`].filter(Boolean).join(' · '))}</p><div class="inrow"><button class="mu-cta" type="button" data-nav data-mset="${s}" data-mi="0"><i data-lucide="play"></i>Play</button><button class="btn btn-ghost btn-sm" type="button" data-nav data-mshuf="${s}"><i data-lucide="shuffle"></i>Shuffle</button></div></div></section>
        <section class="mu-sec">${Music.list(tr, s, { num: true })}</section>`;
    },
    async page_lanbook(p) {
      const g = (this.bk || MkLib.groups('books'))[p.id]; if (!g) return Music.tab_library();
      const tr = await this.withArt(MkLib.tracksOf(g), g.art), s = Music.put(tr), last = (Store.get('listenBook', {}) || {})[g.k], li = Math.max(0, tr.findIndex((x) => x.id === last)), pos = this.pos();
      tr.forEach((x, i) => { x.t = tr.length > 1 ? `${i + 1}. ${x.t}` : x.t; const q = pos[x.id]; x.al = q ? (q.done ? 'Listened' : `${mins(q.at)} in`) : ''; });
      return `<button class="mu-back" type="button" data-nav data-mback><i data-lucide="arrow-left"></i><span>Library</span></button>
        <section class="mu-ahead alb"><span class="mu-aimg sq">${this.tileArt(g.art, 'book-headphones')}</span><div><span class="mu-eye">Audiobook</span><h1>${esc(g.t)}</h1><p>${esc([g.a, tr.length > 1 ? `${tr.length} chapters` : ''].filter(Boolean).join(' · '))}</p><div class="inrow"><button class="mu-cta" type="button" data-nav data-mset="${s}" data-mi="${last ? li : 0}"><i data-lucide="play"></i>${last ? 'Resume' : 'Play'}</button>${last && li ? `<button class="btn btn-ghost btn-sm" type="button" data-nav data-mset="${s}" data-mi="0"><i data-lucide="skip-back"></i>From the start</button>` : ''}</div></div></section>
        <section class="mu-sec">${Music.list(tr, s, { num: false })}</section>`;
    },

    /* ---- Podcasts ---- */
    follows() { return Store.get('pods', []) || []; },
    saveFollows(l) { Store.set('pods', l.slice(0, 200)); },
    isF(feed) { return this.follows().some((x) => x.feed === feed); },
    fromIt(r) { return r && r.feedUrl ? { feed: r.feedUrl, t: r.collectionName || r.trackName, a: r.artistName || '', art: Music.big(r.artworkUrl600 || r.artworkUrl100, 600), g: r.primaryGenreName || '', ex: r.collectionExplicitness === 'explicit' || r.trackExplicitness === 'explicit' } : null; },
    async search(term) {
      const r = await Music.j(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=podcast&entity=podcast&limit=30&country=${Music.cc()}${kids() ? '&explicit=No' : ''}`);
      return (r.results || []).map((x) => this.fromIt(x)).filter((x) => x && !(kids() && x.ex));
    },
    async top() {
      const r = await Music.j(`https://itunes.apple.com/${Music.cc()}/rss/toppodcasts/limit=30${kids() ? '/explicit=false' : ''}/json`).catch(() => null);
      const ids = [].concat((r && r.feed && r.feed.entry) || []).map((e) => e.id && e.id.attributes && e.id.attributes['im:id']).filter(Boolean).slice(0, 30);
      if (!ids.length) return [];
      const l = await Music.j(`https://itunes.apple.com/lookup?id=${ids.join(',')}&country=${Music.cc()}`).catch(() => ({ results: [] }));
      return (l.results || []).map((x) => this.fromIt(x)).filter((x) => x && !(kids() && x.ex));
    },
    mem: new Map(),
    async feed(url, fresh) {
      const c = this.mem.get(url); if (c && !fresh && Date.now() - c.at < 30 * 60e3) return c.v;
      const F = window.MkFeeds && MkFeeds.Feeds; if (!F) throw new Error('Podcasts need an internet connection');
      const xml = await F.text(url), d = new DOMParser().parseFromString(xml, 'text/xml');
      if (d.getElementsByTagName('parsererror').length) throw new Error('That podcast’s feed could not be read');
      const ch = d.querySelector('channel'); if (!ch) throw new Error('That podcast’s feed could not be read');
      const kid = (el, n) => [...el.children].find((x) => x.localName === n || x.nodeName === n);
      const txt = (el, n) => { const x = el && kid(el, n); return x ? x.textContent.trim() : ''; };
      const img = (el) => { const i = [...el.children].find((x) => x.localName === 'image' && x.getAttribute('href')); if (i) return i.getAttribute('href'); const j = kid(el, 'image'); return j ? txt(j, 'url') : ''; };
      const art = img(ch), name = txt(ch, 'title'), who = [...ch.children].find((x) => x.localName === 'author') ? [...ch.children].find((x) => x.localName === 'author').textContent.trim() : '';
      const eps = [...ch.children].filter((x) => x.localName === 'item').map((it) => {
        const enc = kid(it, 'enclosure'); const u = enc && enc.getAttribute('url'); if (!u || !/^https?:/i.test(u)) return null;
        const type = (enc.getAttribute('type') || '').toLowerCase(); if (type && !/audio|mpeg|mp4|m4a|x-m4a|octet/.test(type)) return null;
        const dur = [...it.children].find((x) => x.localName === 'duration'), exp = [...it.children].find((x) => x.localName === 'explicit');
        const guid = txt(it, 'guid') || u, at = Date.parse(txt(it, 'pubDate')) || 0;
        const desc = (window.MkFeeds && MkFeeds.Feeds.plain) ? MkFeeds.Feeds.plain(txt(it, 'description') || [...it.children].filter((x) => x.localName === 'summary').map((x) => x.textContent).join(' ')) : '';
        return { id: `pod:${hsh(url)}:${hsh(guid)}`, kind: 'pod', t: txt(it, 'title') || 'Episode', a: name, art: img(it) || art, src: u.replace(/^http:\/\//i, 'https://'), dur: hms(dur && dur.textContent), at, pod: url, ex: exp && /yes|true|explicit/i.test(exp.textContent), d: desc.slice(0, 400), fromName: name };
      }).filter(Boolean).filter((e) => !(kids() && e.ex)).sort((x, y) => y.at - x.at).slice(0, 300);
      const v = { t: name, a: who, art, eps, d: (window.MkFeeds && MkFeeds.Feeds.plain) ? MkFeeds.Feeds.plain(txt(ch, 'description')).slice(0, 600) : '' };
      this.mem.set(url, { at: Date.now(), v }); return v;
    },
    epSub(e) {
      const p = this.pos()[e.id];
      return [ago(e.at), p ? (p.done ? 'Played' : `${mins(Math.max(0, (p.d || e.dur) - p.at))} left`) : mins(e.dur)].filter(Boolean).join(' · ');
    },
    epList(eps, set) {
      return `<ol class="mu-list mu-eps">${eps.map((e, i) => { const p = this.pos()[e.id]; return `<li><button class="mu-li${Music.cur && Music.cur.id === e.id ? ' now' : ''}${p && p.done ? ' done' : ''}" type="button" data-nav data-mset="${set}" data-mi="${i}"><span class="mu-n">${p && p.done ? '<i data-lucide="check"></i>' : ''}</span><span class="mu-th">${e.art ? `<img src="${esc(e.art)}" alt="" loading="lazy" decoding="async">` : '<i data-lucide="podcast"></i>'}</span><span class="mu-tt"><b>${esc(e.t)}</b><small>${esc(e.a)}</small></span><span class="mu-d">${esc(this.epSub(e))}</span></button></li>`; }).join('')}</ol>`;
    },
    podTile(x, i, set) { return `<button class="mu-tile" type="button" data-nav data-mpod="${set}" data-mi="${i}" title="${esc(x.t)}"><span class="mu-art">${x.art ? `<img src="${esc(x.art)}" alt="" loading="lazy" decoding="async">` : '<i data-lucide="podcast"></i>'}</span><b>${esc(x.t)}</b><small>${esc(x.a)}</small></button>`; },
    async tab_pods() {
      const term = this.pq || '', fl = this.follows();
      if (term.trim().length > 1) {
        const r = await this.search(term).catch(() => null), s = Music.put(r || []);
        if (!r) return `${this.form(term)}<p class="tour-note mu-note">The podcast directory is busy. Try again in a minute.</p>`;
        return `${this.form(term)}${r.length ? `<section class="mu-sec"><h2 class="row-title">Podcasts</h2><div class="mu-grid">${r.map((x, i) => this.podTile(x, i, s)).join('')}</div></section>` : '<p class="tour-note mu-note">Nothing found. Try another spelling.</p>'}`;
      }
      // the newest episodes of what you follow (each feed at most every 30 minutes)
      const feeds = await Promise.all(fl.slice(0, 24).map((f) => this.feed(f.feed).catch(() => null)));
      const fresh = []; feeds.forEach((v) => { if (v) fresh.push(...v.eps.slice(0, 3)); });
      fresh.sort((a, b) => b.at - a.at); const nw = fresh.filter((e) => !(this.pos()[e.id] || {}).done).slice(0, 20), ns = Music.put(nw);
      const fs = Music.put(fl), top = fl.length ? [] : await this.top().catch(() => []), ts = Music.put(top);
      return `${this.form(term)}
        ${nw.length ? `<section class="mu-sec"><h2 class="row-title">New episodes</h2>${this.epList(nw, ns)}</section>` : ''}
        ${fl.length ? Music.row('Following', fl, fl.map((x, i) => this.podTile(x, i, fs)).join('')) : '<p class="tour-note mu-note"><i data-lucide="podcast"></i> Find a podcast and press Follow. New episodes show up here, and each one remembers where you stopped.</p>'}
        ${top.length ? `<section class="mu-sec"><h2 class="row-title">Popular podcasts</h2><div class="mu-grid">${top.map((x, i) => this.podTile(x, i, ts)).join('')}</div></section>` : ''}
        <p class="tour-note mu-note">Podcasts from Apple’s public podcast directory, played from each podcast’s own feed.</p>`;
    },
    form(term) { return `<form class="mu-search" data-mpform><i data-lucide="search"></i><input id="muPq" type="search" placeholder="Find a podcast" value="${esc(term)}" autocomplete="off" enterkeyhint="search" data-nav></form>`; },
    async page_pod(p) {
      const v = await this.feed(p.feed, true), eps = v.eps, s = Music.put(eps), on = this.isF(p.feed);
      this.cur = { feed: p.feed, t: v.t || p.t, a: v.a || p.a, art: v.art || p.art };
      return `<button class="mu-back" type="button" data-nav data-mback><i data-lucide="arrow-left"></i><span>Podcasts</span></button>
        <section class="mu-ahead alb"><span class="mu-aimg sq">${this.cur.art ? `<img src="${esc(this.cur.art)}" alt="">` : '<i data-lucide="podcast"></i>'}</span><div><span class="mu-eye">Podcast</span><h1>${esc(this.cur.t)}</h1><p>${esc([this.cur.a, `${eps.length} episodes`].filter(Boolean).join(' · '))}</p>
          <div class="inrow">${eps.length ? `<button class="mu-cta" type="button" data-nav data-mset="${s}" data-mi="0"><i data-lucide="play"></i>Latest episode</button>` : ''}<button class="btn btn-ghost btn-sm${on ? ' on' : ''}" type="button" data-nav data-mpfol><i data-lucide="${on ? 'check' : 'plus'}"></i>${on ? 'Following' : 'Follow'}</button></div>
          ${v.d ? `<p class="mu-pdesc">${esc(v.d)}</p>` : ''}</div></section>
        <section class="mu-sec">${eps.length ? this.epList(eps, s) : '<p class="tour-note mu-note">This podcast has no episodes that play here.</p>'}</section>`;
    },

    /* ---- Music.bind hook ---- */
    bind(box, on) {
      on('[data-mlanalb]', (b) => { const g = (this.al || [])[Number(b.dataset.mlanalb)]; Music.open({ k: 'lanalb', id: Number(b.dataset.mlanalb), title: g ? g.t : 'Your files' }); });
      on('[data-mlanbook]', (b) => { const g = (this.bk || [])[Number(b.dataset.mlanbook)]; Music.open({ k: 'lanbook', id: Number(b.dataset.mlanbook), title: g ? g.t : 'Audiobook' }); });
      on('[data-mpod]', (b) => { const x = (Music.sets[b.dataset.mpod] || [])[Number(b.dataset.mi)]; if (x) Music.open({ k: 'pod', feed: x.feed, t: x.t, a: x.a, art: x.art, title: x.t }); });
      on('[data-mpfol]', () => {
        const c = this.cur; if (!c) return; const l = this.follows(), has = l.some((x) => x.feed === c.feed);
        this.saveFollows(has ? l.filter((x) => x.feed !== c.feed) : [{ feed: c.feed, t: c.t, a: c.a, art: c.art }, ...l]);
        toast(has ? `Stopped following ${c.t}` : `Following ${c.t}`, 'ok', 2000, 'mpod'); Music.render();
      });
      $$('form[data-mpform]', box).forEach((f) => f.addEventListener('submit', (e) => { e.preventDefault(); this.pq = $('#muPq').value.trim(); Music.render(); }));
      this.arts(box);
    },
    init() {
      if (!Music.TABS.some((x) => x[0] === 'pods')) Music.TABS.splice(Math.max(0, Music.TABS.findIndex((x) => x[0] === 'radio') + 1), 0, ['pods', 'Podcasts', 'podcast']);
      Music.tab_pods = () => this.tab_pods();
      Music.page_pod = (p) => this.page_pod(p);
      Music.page_lanalb = (p) => this.page_lanalb(p);
      Music.page_lanbook = (p) => this.page_lanbook(p);
      if (typeof COMMANDS !== 'undefined') COMMANDS.push({ label: 'Podcasts', icon: 'podcast', run: () => { go('music'); Music.goTab('pods'); } });
    },
  };
  window.MkListen = Listen;
  try { Listen.init(); } catch (e) { console.warn('listen', e); }
})();
/* 3.9 Your library, part 3: a reader for books and comics
   EPUB books, PDF files and CBZ comics, from Your files or opened from this device. Pages turn with a tap or swipe,
   the arrow keys, or Left and Right on a TV remote; Up shows the bar. Each book opens where you stopped.
   The libraries load only when a book is opened: JSZip (EPUB, CBZ) and PDF.js (PDF), from cdnjs. Books are drawn by
   MKCinema itself, never as a web page of their own: scripts, frames and outside links inside a book are dropped. */
(() => {
  const safe = (fn, d) => { try { return fn(); } catch (e) { return d; } };
  const LIB = { zip: 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js', pdf: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', pdfw: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js' };
  const loaded = {};
  const script = (u) => loaded[u] || (loaded[u] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = u; s.async = true; s.crossOrigin = 'anonymous'; s.onload = res; s.onerror = () => { delete loaded[u]; rej(new Error('The reader could not load. Check the connection and try again.')); }; document.head.appendChild(s); }));
  const nat = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
  const IMG = /\.(jpe?g|png|gif|webp|avif|bmp)$/i;
  const kindOf = (name) => (/\.epub$/i.test(name) ? 'epub' : /\.pdf$/i.test(name) ? 'pdf' : /\.cbz$/i.test(name) ? 'cbz' : /\.cbr$/i.test(name) ? 'cbr' : '');

  const Read = {
    at() { return Store.get('reading', {}) || {}; },
    keyOf(src) { return src.kind === 'lan' ? `lan:${src.sid}:${src.p}` : `file:${src.name}:${src.size || 0}`; },
    save(patch) {
      if (!this.k) return; const l = this.at(); l[this.k] = { ...(l[this.k] || {}), ...patch, name: this.name, kind: this.type, src: this.src.kind === 'lan' ? { kind: 'lan', sid: this.src.sid, p: this.src.p, name: this.src.name } : { kind: 'file', name: this.src.name }, t: Date.now() };
      const keys = Object.keys(l); if (keys.length > 200) keys.sort((x, y) => l[x].t - l[y].t).slice(0, keys.length - 200).forEach((k) => delete l[k]);
      Store.set('reading', l);
    },
    async bytes(src) {
      if (src.file) return src.file.arrayBuffer();
      const s = MkLan.list().find((x) => x.id === src.sid); if (!s) throw new Error('That folder is no longer in Your files');
      const base = await MkLan.ensure(), r = await fetch(MkLan.fileUrl(base, { ...s, path: '' }, src.p));
      if (!r.ok) throw new Error(r.status === 404 ? 'That book is no longer in the folder' : `The server answered ${r.status}`);
      return r.arrayBuffer();
    },

    /* ---- the reader layer ---- */
    async open(src) {
      const type = kindOf(src.name || src.p || '');
      if (type === 'cbr') { toast('CBR comics can’t be opened here yet. Save them as CBZ (zip) and they open.', 'err', 5200, 'read'); return; }
      if (!type) { toast('That file is not a book or comic MKCinema can open', 'err', 3600, 'read'); return; }
      this.close(true);
      this.src = src; this.type = type; this.k = this.keyOf(src); this.name = (src.name || '').replace(/\.[^.]+$/, ''); this.tok = (this.tok || 0) + 1;
      const tok = this.tok;
      X8.layer('reader', { label: 'Reader', full: true }); $('#reader').classList.add('rd-on');
      X8.onClose.reader = () => this.close(true, true);
      const b = X8.body('reader');
      b.innerHTML = `<div class="rd" data-type="${type}"><div class="rd-bar"><button class="ibtn" type="button" data-nav data-rdclose aria-label="Close"><i data-lucide="x"></i></button><b class="rd-t">${esc(this.name)}</b><span class="rd-sp"></span><span class="rd-n" id="rdN"></span>${type === 'epub' ? '<button class="ibtn" type="button" data-nav data-rdsize="-1" aria-label="Smaller text"><i data-lucide="a-arrow-down"></i></button><button class="ibtn" type="button" data-nav data-rdsize="1" aria-label="Larger text"><i data-lucide="a-arrow-up"></i></button>' : ''}${type === 'epub' ? '<button class="ibtn" type="button" data-nav data-rdtoc aria-label="Chapters"><i data-lucide="list"></i></button>' : ''}</div>
        <div class="rd-stage" id="rdStage" tabindex="-1" data-nav><div class="loading-row"><div class="spinner"></div></div></div>
        <button class="rd-zone rd-prev" type="button" tabindex="-1" aria-label="Previous page"></button><button class="rd-zone rd-next" type="button" tabindex="-1" aria-label="Next page"></button>
        <div class="rd-prog"><span id="rdFill"></span></div><div class="rd-toc" id="rdToc" hidden></div></div>`;
      icons(); X8.open('reader'); this.bar(true);
      const on = (sel, fn) => $$(sel, b).forEach((x) => x.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); fn(x); }));
      on('[data-rdclose]', () => X8.close('reader'));
      on('.rd-prev', () => this.turn(-1)); on('.rd-next', () => this.turn(1));
      on('[data-rdsize]', (x) => this.size(Number(x.dataset.rdsize)));
      on('[data-rdtoc]', () => this.toc());
      const st = $('#rdStage', b); let x0 = null, y0 = 0;
      st.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; });
      st.addEventListener('pointerup', (e) => { if (x0 == null) return; const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) this.turn(dx < 0 ? 1 : -1); else if (Math.abs(dx) < 8 && Math.abs(dy) < 8) this.bar(); });
      this.keys = (e) => this.key(e); addEventListener('keydown', this.keys, true);
      this.rs = () => { clearTimeout(this.rt); this.rt = setTimeout(() => this.relayout(), 200); }; addEventListener('resize', this.rs);
      try {
        const buf = await this.bytes(src); if (tok !== this.tok) return;
        if (type === 'cbz') await this.cbz(buf); else if (type === 'pdf') await this.pdf(buf); else await this.epub(buf);
      } catch (e) {
        if (tok !== this.tok) return;
        st.innerHTML = `<div class="rd-err"><i data-lucide="book-x"></i><p>${esc(e.message || 'This book could not be opened.')}</p></div>`; icons();
      }
      if (IS_TV) safe(() => Nav.focus(st, true));
    },
    close(quiet, fromLayer) {
      if (!this.src) return;
      removeEventListener('keydown', this.keys, true); removeEventListener('resize', this.rs);
      (this.urls || []).forEach((u) => safe(() => URL.revokeObjectURL(u))); this.urls = [];
      safe(() => this.pdfDoc && this.pdfDoc.destroy()); this.pdfDoc = null; this.zip = null; this.src = null; this.tok++;
      if (!fromLayer) safe(() => X8.close('reader'));
      if (window.MkRead && S.view === 'library') safe(() => this.libRow());
    },
    bar(show) {
      const r = $('#reader .rd'); if (!r) return;
      const on = show == null ? !r.classList.contains('bar') : show; r.classList.toggle('bar', on);
      clearTimeout(this.bt); if (on && !IS_TV) this.bt = setTimeout(() => r.classList.remove('bar'), 3500);
    },
    key(e) {
      if (!this.src || !$('#reader') || $('#reader').hidden) return;
      const inBar = e.target && e.target.closest && e.target.closest('.rd-bar, .rd-toc');
      if (inBar) { if (e.key === 'ArrowDown' && !e.target.closest('.rd-toc')) { e.preventDefault(); e.stopPropagation(); this.bar(false); safe(() => Nav.focus($('#rdStage'), true)); } return; }
      const k = e.key;
      if (k === 'ArrowRight' || k === 'PageDown' || k === ' ' || k === 'MediaFastForward') { e.preventDefault(); e.stopPropagation(); this.turn(1); }
      else if (k === 'ArrowLeft' || k === 'PageUp' || k === 'MediaRewind') { e.preventDefault(); e.stopPropagation(); this.turn(-1); }
      else if (k === 'ArrowUp' || k === 'Enter') { e.preventDefault(); e.stopPropagation(); this.bar(true); const f = $('#reader [data-rdclose]'); if (IS_TV && f) safe(() => Nav.focus(f, true)); else if (f) f.focus(); }
      else if (k === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); this.bar(false); }
    },
    paintN(i, n, label) {
      const el = $('#rdN'); if (el) el.textContent = label || (n ? `${i + 1} / ${n}` : '');
      const f = $('#rdFill'); if (f) f.style.transform = `scaleX(${n ? (i + 1) / n : 0})`;
    },

    /* ---- comics: one picture per page ---- */
    async cbz(buf) {
      await script(LIB.zip); const zip = await JSZip.loadAsync(buf);
      this.pages = Object.values(zip.files).filter((f) => !f.dir && IMG.test(f.name) && !/(^|\/)(__macosx|\.)/i.test(f.name)).sort((a, b) => nat(a.name, b.name));
      if (!this.pages.length) throw new Error('This comic has no pages MKCinema can show.');
      this.urls = []; this.cache = new Map(); this.i = Math.min(this.pages.length - 1, Number((this.at()[this.k] || {}).i) || 0);
      $('#rdStage').innerHTML = '<div class="rd-pic"><img id="rdImg" alt=""></div>'; await this.showPic();
    },
    async pic(i) {
      if (this.cache.has(i)) return this.cache.get(i);
      const p = this.pages[i].async('blob').then((b) => { const u = URL.createObjectURL(b); this.urls.push(u); return u; }); this.cache.set(i, p); return p;
    },
    async showPic() {
      const i = this.i, n = this.pages.length, tok = this.tok, u = await this.pic(i); if (tok !== this.tok) return;
      const img = $('#rdImg'); if (img) { img.src = u; img.alt = `Page ${i + 1}`; }
      this.paintN(i, n); this.save({ i, n });
      [i + 1, i + 2, i - 1].filter((x) => x >= 0 && x < n).forEach((x) => this.pic(x)); // the next pages are ready before you turn
      if (this.cache.size > 14) [...this.cache.keys()].filter((x) => Math.abs(x - i) > 5).forEach((x) => { this.cache.get(x).then((v) => { safe(() => URL.revokeObjectURL(v)); }); this.cache.delete(x); });
    },

    /* ---- PDF: each page drawn to fit the screen ---- */
    async pdf(buf) {
      await script(LIB.pdf);
      const lib = window.pdfjsLib; if (!lib) throw new Error('The PDF reader could not load.');
      if (!lib.GlobalWorkerOptions.workerSrc) {
        // the page may only start workers from its own address, so the worker is fetched once and run from a blob
        const w = await fetch(LIB.pdfw).then((r) => (r.ok ? r.text() : Promise.reject(new Error('The PDF reader could not load.'))));
        lib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([w], { type: 'text/javascript' }));
      }
      this.pdfDoc = await lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
      this.i = Math.min(this.pdfDoc.numPages - 1, Number((this.at()[this.k] || {}).i) || 0);
      $('#rdStage').innerHTML = '<div class="rd-pic"><canvas id="rdCv"></canvas></div>'; await this.showPdf();
    },
    async showPdf() {
      const tok = ++this.ptok || (this.ptok = 1), d = this.pdfDoc; if (!d) return;
      const page = await d.getPage(this.i + 1); if (tok !== this.ptok || !this.pdfDoc) return;
      const st = $('#rdStage'), cv = $('#rdCv'); if (!st || !cv) return;
      const v0 = page.getViewport({ scale: 1 }), sc = Math.min(st.clientWidth / v0.width, st.clientHeight / v0.height), dpr = Math.min(2, devicePixelRatio || 1);
      const vp = page.getViewport({ scale: sc * dpr });
      cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height); cv.style.width = `${Math.floor(vp.width / dpr)}px`; cv.style.height = `${Math.floor(vp.height / dpr)}px`;
      if (this.task) safe(() => this.task.cancel());
      this.task = page.render({ canvasContext: cv.getContext('2d'), viewport: vp });
      await this.task.promise.catch(() => null);
      this.paintN(this.i, d.numPages); this.save({ i: this.i, n: d.numPages });
    },

    /* ---- EPUB: chapters drawn as columns, one screen per page ---- */
    async epub(buf) {
      await script(LIB.zip); const zip = this.zip = await JSZip.loadAsync(buf);
      const xml = async (p) => { const f = zip.file(p); if (!f) throw new Error('This EPUB is missing a part.'); return new DOMParser().parseFromString(await f.async('text'), 'application/xml'); };
      const cont = await xml('META-INF/container.xml'), rf = cont.querySelector('rootfile'); if (!rf) throw new Error('This EPUB could not be read.');
      const opfPath = rf.getAttribute('full-path'), dir = opfPath.includes('/') ? opfPath.replace(/[^/]+$/, '') : '';
      const opf = await xml(opfPath), items = {};
      [...opf.getElementsByTagNameNS('*', 'item')].forEach((it) => { items[it.getAttribute('id')] = { href: this.join(dir, it.getAttribute('href')), type: it.getAttribute('media-type') || '', props: it.getAttribute('properties') || '' }; });
      this.spine = [...opf.getElementsByTagNameNS('*', 'itemref')].map((r) => items[r.getAttribute('idref')]).filter((x) => x && /html/.test(x.type)).map((x) => x.href);
      if (!this.spine.length) throw new Error('This EPUB has no chapters.');
      const t = opf.getElementsByTagNameNS('*', 'title')[0]; if (t && t.textContent.trim()) { this.name = t.textContent.trim(); const el = $('#reader .rd-t'); if (el) el.textContent = this.name; }
      // chapter names from the table of contents (EPUB 3 nav, else EPUB 2 NCX)
      this.names = {};
      try {
        const nav = Object.values(items).find((x) => /\bnav\b/.test(x.props));
        if (nav) { const d = await xml(nav.href), nd = nav.href.replace(/[^/]+$/, ''); [...d.getElementsByTagNameNS('*', 'a')].forEach((a) => { const h = this.join(nd, (a.getAttribute('href') || '').split('#')[0]); if (h && !this.names[h]) this.names[h] = a.textContent.trim(); }); }
        else { const ncx = Object.values(items).find((x) => /ncx/.test(x.type)); if (ncx) { const d = await xml(ncx.href), nd = ncx.href.replace(/[^/]+$/, ''); [...d.getElementsByTagNameNS('*', 'navPoint')].forEach((np) => { const c = np.getElementsByTagNameNS('*', 'content')[0], l = np.getElementsByTagNameNS('*', 'text')[0]; const h = c && this.join(nd, (c.getAttribute('src') || '').split('#')[0]); if (h && l && !this.names[h]) this.names[h] = l.textContent.trim(); }); } }
      } catch (e) { /* no table of contents: chapters are numbered */ }
      const at = this.at()[this.k] || {};
      this.ch = Math.min(this.spine.length - 1, Number(at.ch) || 0); this.urls = [];
      $('#rdStage').innerHTML = '<div class="rd-flow" id="rdFlow"><div class="rd-cols" id="rdCols"></div></div>';
      await this.chapter(this.ch, Number(at.f) || 0);
    },
    join(dir, href) {
      const parts = (dir + decodeURIComponent(String(href || ''))).split('/'), out = [];
      parts.forEach((p) => { if (p === '..') out.pop(); else if (p !== '.' && p !== '') out.push(p); }); return out.join('/');
    },
    // the chapter's own markup, without anything that runs or loads from outside; pictures come from the book itself
    async clean(path) {
      const f = this.zip.file(path); if (!f) return '<p></p>';
      const doc = new DOMParser().parseFromString(await f.async('text'), /\.x?html?$/i.test(path) && !/\.html?$/i.test(path) ? 'application/xhtml+xml' : 'text/html');
      const body = doc.body || doc.getElementsByTagName('body')[0]; if (!body) return '<p></p>';
      body.querySelectorAll('script,iframe,object,embed,form,input,button,link,style,meta,base,audio,video,source,frame,frameset').forEach((x) => x.remove());
      const dir = path.replace(/[^/]+$/, '');
      for (const el of body.querySelectorAll('*')) {
        [...el.attributes].forEach((a) => { const n = a.name.toLowerCase(); if (n.startsWith('on') || n === 'style' || n === 'class' || n === 'id' || n === 'srcset' || (n === 'href' && /^\s*javascript:/i.test(a.value))) el.removeAttribute(a.name); });
        if (el.tagName.toLowerCase() === 'a') { el.removeAttribute('href'); el.removeAttribute('target'); }
        const isImg = /^(img|image)$/i.test(el.localName);
        if (isImg) {
          const at = el.localName.toLowerCase() === 'image' ? [...el.attributes].find((a) => /href$/i.test(a.name)) : el.getAttributeNode('src');
          const p = at ? this.join(dir, at.value.split('#')[0]) : '', zf = p && this.zip.file(p);
          if (zf) { const u = URL.createObjectURL(await zf.async('blob')); this.urls.push(u); if (el.localName.toLowerCase() === 'image') { const img = doc.createElement('img'); img.setAttribute('src', u); img.setAttribute('alt', ''); el.closest('svg') ? el.closest('svg').replaceWith(img) : el.replaceWith(img); } else el.setAttribute('src', u); }
          else el.remove();
        }
      }
      return body.innerHTML;
    },
    async chapter(ch, frac = 0, fromEnd = false) {
      const tok = this.tok; this.ch = ch; this.np = null; this.pg = null;
      const cols = $('#rdCols'); if (!cols) return;
      cols.innerHTML = await this.clean(this.spine[ch]); if (tok !== this.tok) return;
      cols.style.setProperty('--fsx', String((Number(Store.get('readSize', 100)) || 100) / 100));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      await Promise.all([...cols.querySelectorAll('img')].map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; setTimeout(r, 1500); }))));
      this.measure();
      this.pg = fromEnd ? this.np - 1 : Math.min(this.np - 1, Math.round(frac * this.np));
      this.place(false);
    },
    measure() {
      const fl = $('#rdFlow'), cols = $('#rdCols'); if (!fl || !cols) return;
      this.w = fl.clientWidth; cols.style.columnWidth = `${this.w}px`;
      this.np = Math.max(1, Math.round(cols.scrollWidth / this.w));
    },
    place(anim = true) {
      const cols = $('#rdCols'); if (!cols) return;
      cols.classList.toggle('rd-anim', anim && !CFG.reduceMotion);
      cols.style.transform = `translateX(${-this.pg * this.w}px)`;
      const name = this.names[this.spine[this.ch]] || `Chapter ${this.ch + 1}`;
      this.paintN(this.ch * 1 + this.pg / this.np, this.spine.length, `${name} · ${this.pg + 1} / ${this.np}`);
      const f = $('#rdFill'); if (f) f.style.transform = `scaleX(${(this.ch + (this.pg + 1) / this.np) / this.spine.length})`;
      this.save({ ch: this.ch, f: this.np > 1 ? this.pg / this.np : 0 });
    },
    relayout() {
      if (this.type === 'epub' && this.spine) { const fr = this.np > 1 ? this.pg / this.np : 0; this.measure(); this.pg = Math.min(this.np - 1, Math.round(fr * this.np)); this.place(false); }
      else if (this.type === 'pdf') this.showPdf();
    },
    size(d) {
      const v = Math.max(70, Math.min(200, (Number(Store.get('readSize', 100)) || 100) + d * 10)); Store.set('readSize', v);
      const fr = this.np > 1 ? this.pg / this.np : 0; const cols = $('#rdCols'); if (cols) cols.style.setProperty('--fsx', String(v / 100));
      requestAnimationFrame(() => { this.measure(); this.pg = Math.min(this.np - 1, Math.round(fr * this.np)); this.place(false); });
    },
    toc() {
      const box = $('#rdToc'); if (!box) return;
      if (!box.hidden) { box.hidden = true; return; }
      box.innerHTML = `<div class="lan-list">${this.spine.map((h, i) => `<button class="lan-item${i === this.ch ? ' on' : ''}" type="button" data-nav data-rdch="${i}"><span>${esc(this.names[h] || `Chapter ${i + 1}`)}</span></button>`).join('')}</div>`;
      box.hidden = false;
      $$('[data-rdch]', box).forEach((x) => x.addEventListener('click', (e) => { e.stopPropagation(); box.hidden = true; this.chapter(Number(x.dataset.rdch), 0); safe(() => Nav.focus($('#rdStage'), true)); }));
      const on = $('[data-rdch].on', box) || $('[data-rdch]', box); if (on) { on.scrollIntoView({ block: 'center' }); if (IS_TV) safe(() => Nav.focus(on, true)); else on.focus(); }
    },
    turn(d) {
      if (!this.src) return;
      if (this.type === 'cbz') { const n = this.i + d; if (n < 0 || n >= this.pages.length) return this.edge(d); this.i = n; this.showPic(); return; }
      if (this.type === 'pdf') { const n = this.i + d; if (!this.pdfDoc || n < 0 || n >= this.pdfDoc.numPages) return this.edge(d); this.i = n; this.showPdf(); return; }
      if (!this.spine || this.np == null || this.pg == null) return; // still laying out the chapter
      const n = this.pg + d;
      if (n >= 0 && n < this.np) { this.pg = n; this.place(); return; }
      const c = this.ch + d; if (c < 0 || c >= this.spine.length) return this.edge(d);
      this.chapter(c, 0, d < 0);
    },
    edge(d) { toast(d > 0 ? 'The end' : 'This is the first page', 'info', 1400, 'read'); if (d > 0) this.save({ done: true }); },

    /* ---- Library: Books and comics ---- */
    pick() {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.epub,.pdf,.cbz,application/epub+zip,application/pdf';
      inp.onchange = () => { const f = inp.files && inp.files[0]; if (f) this.open({ kind: 'file', file: f, name: f.name, size: f.size }); };
      inp.click();
    },
    libRow() {
      const root = $('#libRows'); if (!root || safe(() => Seats.kids(), false)) { const o = $('#libRead'); if (o) o.remove(); return; }
      const mine = window.MkLib && window.MkLan ? MkLib.booksList() : [], at = this.at();
      const recent = Object.entries(at).filter(([, v]) => v.src && v.src.kind === 'lan').sort((a, b) => b[1].t - a[1].t).slice(0, 12);
      const seen = new Set(recent.map(([k]) => k)), rest = mine.filter((b) => !seen.has(`lan:${b.sid}:${b.p}`)).slice(0, 40);
      const prog = (v) => (v ? (v.done ? 'Finished' : v.n ? `Page ${(v.i || 0) + 1} of ${v.n}` : v.ch != null ? `Chapter ${(v.ch || 0) + 1}` : '') : '');
      const ic = (k) => ({ epub: 'book-open', pdf: 'file-text', cbz: 'book-image' }[k] || 'book');
      const tile = (b, v, i, k) => `<button class="rd-tile" type="button" data-nav data-${k}="${i}"><span class="rd-cover"><i data-lucide="${ic((b.fmt || b.kind || '').toLowerCase())}"></i></span><b>${esc(b.name)}</b><small>${esc(prog(v) || b.fmt || '')}</small></button>`;
      let sec = $('#libRead'); if (!sec) { sec = document.createElement('section'); sec.id = 'libRead'; sec.className = 'row rd-row'; }
      sec.innerHTML = `<div class="row-head"><h2 class="row-title">Books and comics</h2></div>
        <div class="rail rd-rail">${recent.map(([k, v], i) => tile({ name: v.name, kind: v.kind }, v, i, 'rdr')).join('')}${rest.map((b, i) => tile(b, at[`lan:${b.sid}:${b.p}`], i, 'rdm')).join('')}<button class="rd-tile" type="button" data-nav id="rdOpenBtn"><span class="rd-cover rd-add"><i data-lucide="plus"></i></span><b>Open a book</b><small>From this device</small></button>${!recent.length && !rest.length ? '<p class="tour-note rd-empty">Read EPUB books, PDF files and CBZ comics. Open one from this device, or add a folder with books in Settings › Your files.</p>' : ''}</div>`;
      const lib = $('#libX'); if (lib && lib.nextSibling !== sec) lib.after(sec); else if (!sec.parentNode) root.appendChild(sec);
      icons();
      $('#rdOpenBtn', sec).onclick = () => this.pick();
      $$('[data-rdr]', sec).forEach((x) => x.addEventListener('click', () => { const v = recent[Number(x.dataset.rdr)][1]; this.open({ ...v.src }); }));
      $$('[data-rdm]', sec).forEach((x) => x.addEventListener('click', () => { const b = rest[Number(x.dataset.rdm)]; this.open({ kind: 'lan', sid: b.sid, p: b.p, name: `${b.name}.${b.fmt.toLowerCase()}` }); }));
    },
    init() {
      if (typeof COMMANDS !== 'undefined') COMMANDS.push({ label: 'Open a book or comic', icon: 'book-open', run: () => this.pick() });
    },
  };
  window.MkRead = Read;
  try { Read.init(); } catch (e) { console.warn('reader', e); }
})();
