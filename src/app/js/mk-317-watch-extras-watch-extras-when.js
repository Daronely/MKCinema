/* 3.17 watch extras: when a title counts as watched, a second subtitle language, the addon subtitle you chose stays on
   for the next episode, a fresh link when the one playing has run out, subtitles on trailers, mark a season or a series
   watched, intro and credits markers from your own Jellyfin or Emby server, Keep Home fresh, and Mixes (random episodes
   from the series on a list). Rollback: localStorage mkc:weOff=1 (the two in-place edits then read the old 95%). */
(function () {
  try { if (localStorage.getItem('mkc:weOff') === '1') return; } catch (e) { /* storage blocked: stay on */ }
  // ---- shared: settings rows ------------------------------------------------------------------------------------------
  const add = (id, after, rows) => {
    const sec = typeof SECTIONS !== 'undefined' && SECTIONS.find((x) => x && x.id === id); if (!sec || typeof sec.rows !== 'function') return;
    const r0 = sec.rows;
    sec.rows = function () {
      const a = r0.apply(this, arguments); if (!Array.isArray(a)) return a;
      if (a.some((r) => r && r.key === rows[0].key)) return a;
      const i = a.findIndex((r) => r && r.key === after); a.splice(i < 0 ? a.length : i + 1, 0, ...rows); return a;
    };
  };
  const feat = (k) => { try { Usage.add('feat', k); } catch (e) { /* counts off */ } };

  // ---- 1. when a title counts as watched (read by saveProgress through MkWatchAt) ----------------------------------------
  window.MkWatchAt = () => { const v = Number(CFG.watchedAt); return v >= 70 && v <= 99 ? v / 100 : 0.95; };
  add('playback', 'resume', [{ key: 'watchedAt', label: 'Counts as watched at', help: 'How far into a film or episode it is marked watched and leaves Continue watching. Lower it if the credits are long.', type: 'select', num: true, get: () => Number(CFG.watchedAt) || 95, options: [[80, '80%'], [85, '85%'], [90, '90%'], [95, '95%'], [98, '98%']] }]);

  // ---- 2 + 3. a second subtitle language, and the addon subtitle you chose stays on for the next episode ---------------
  const lang2 = () => { const v = CFG.subLang2; return v && v !== 'off' && v !== CFG.subLang ? v : ''; };
  const withLang = (l, fn) => { const keep = CFG.subLang; CFG.subLang = l; try { return fn(); } finally { CFG.subLang = keep; } };
  if (typeof SubRank === 'object' && SubRank.pick) {
    const pick = SubRank.pick.bind(SubRank);
    SubRank.pick0 = pick;
    SubRank.pick = function (list) {
      const i = pick(list); if (i >= 0 || !CFG.subLang || CFG.subLang === 'off') return i;
      const l = lang2(); if (!l) return i;
      const j = withLang(l, () => pick(list));
      if (j >= 0 && list[j]) { list[j]._mkL2 = true; feat('sublang2:used'); }
      return j;
    };
  }
  if (typeof MkvSubs === 'object' && MkvSubs.autoPick) {
    const ap = MkvSubs.autoPick.bind(MkvSubs);
    MkvSubs.autoPick = function () {
      ap();
      const l = lang2(); if (!l || P.subUserChoice || P.curSub >= 0 || (typeof SubMem !== 'undefined' && SubMem.get())) return;
      const cur = P.subs && P.subs[P.curSub]; if (cur) return;
      withLang(l, () => ap());
      const s = P.subs && P.subs[P.curSub]; if (s) s._mkL2 = true;
    };
  }
  if (typeof SubMem === 'object' && SubMem.save) {
    const sv = SubMem.save.bind(SubMem);
    SubMem.save = function (i) {
      sv(i);
      try {
        const id = this.id(), s = i >= 0 && P.subs ? P.subs[i] : null; if (!id || !s || CFG.subMemory === false) return;
        const all = this.all(); if (!all[id]) return;
        const own = s.kind === 'mkv' || s.kind === 'native' || s.kind === 'hls' || s.kind === 'mpv';
        all[id].addon = !own && s._addon ? String(s._addon) : ''; Store.set(this.KEY, all);
      } catch (e) { /* plain memory kept */ }
    };
  }
  // the addon subtitle remembered for this series, when it is in the list now and something else is on
  const carry = () => {
    try {
      if (typeof SubMem !== 'object' || P.subUserChoice || !P.subs) return false;
      const m = SubMem.get(); if (!m || m.off || !m.addon) return false;
      const want = langName(m.lang), cur = P.subs[P.curSub];
      if (cur && cur._addon === m.addon && langName(cur.lang) === want) return true;
      const i = P.subs.findIndex((s) => s && s._addon === m.addon && !s._tr && langName(s.lang) === want && !(s._mkv && s._mkv.forced));
      if (i < 0) return false;
      selectSub(i, { auto: true }); feat('subcarry:used'); return true;
    } catch (e) { return false; }
  };
  if (typeof autoPickSub === 'function') {
    const aps = autoPickSub;
    autoPickSub = function () {
      if (carry()) return;
      const cur = P.subs && P.subs[P.curSub];
      // a second-language pick steps aside as soon as a subtitle in your first language turns up
      if (cur && cur._mkL2 && !P.subUserChoice && typeof SubRank === 'object' && SubRank.pick0) {
        const i = SubRank.pick0(P.subs); if (i >= 0) { selectSub(i, { auto: true }); return; }
        return;
      }
      return aps.apply(this, arguments);
    };
  }
  add('subtitles', 'subLang', [{ key: 'subLang2', label: 'Second language', help: 'When no subtitle exists in your preferred language, one in this language comes on instead of a translated one. Yours takes over as soon as it turns up.', type: 'select', get: () => CFG.subLang2 || '', options: [['', 'None'], ...(typeof LANG_CHOICES !== 'undefined' ? LANG_CHOICES : [])] }]);

  // ---- 4. a fresh link when the one playing has run out (a film paused for hours) ----------------------------------------
  const Fresh = {
    busy: false,
    ok(s) {
      const m = P.ctx && P.ctx.meta;
      return !!(s && m && s.url && /^https?:/i.test(s.url) && s._addonId && !s._local && !s._cloud && !s._srv && !s._lan && !s._mycloud && !s.ytId && !s._handoff && !s._audioTry
        && !m._iptv && !/^iptv:/.test(String(m.id || '')) && !(s._tel && s._tel.isTrailer));
    },
    same(a, b) {
      if (!a || !b || a._addonId !== b._addonId) return false;
      const fa = (a.behaviorHints || {}).filename, fb = (b.behaviorHints || {}).filename;
      if (fa && fb) return fa === fb;
      if (a.infoHash && b.infoHash) return String(a.infoHash).toLowerCase() === String(b.infoHash).toLowerCase() && (a.fileIdx || 0) === (b.fileIdx || 0);
      const t = (s) => `${s.name || ''}\n${s.title || s.description || ''}`.trim();
      return !!t(a) && t(a) === t(b);
    },
    async get(s, at) {
      if (this.busy || s._mkFresh) return false;
      this.busy = true; s._mkFresh = true;
      const ctx = P.ctx;
      try {
        const id = ctx.video ? (ctx.video.id || videoIdFor(ctx.meta, ctx.video)) : ctx.meta.id;
        toast('Getting a fresh link for this copy…', 'info', 3000, 'freshlink');
        const r = await Promise.race([engine.fetchStreams(ctx.meta.type === 'series' ? 'series' : ctx.meta.type, id), new Promise((ok) => setTimeout(() => ok(null), 12000))]);
        if (P.ctx !== ctx || $('#player').hidden) return true;
        const n = r && Array.isArray(r.streams) ? r.streams.find((x) => this.same(x, s)) : null;
        if (!n || n.url === s.url) { feat('freshlink:none'); return false; }
        n._mkFresh = true;
        try { const L = ctx.streams; const k = Array.isArray(L) ? L.indexOf(s) : -1; if (k >= 0) L[k] = n; } catch (e) { /* list stays */ }
        try { MKLog.add('play', `fresh link from ${s._addon || 'addon'} at ${Math.round(at)} s`); } catch (e) { /* no log */ }
        feat('freshlink:ok');
        playStream(ctx, n, { startAt: at });
        return true;
      } catch (e) { return false; } finally { this.busy = false; }
    },
  };
  window.MkFresh = Fresh;
  if (typeof Failover === 'object' && Failover.next) {
    const nx = Failover.next;
    Failover.next = function (failed, reason, at) {
      const t = at != null ? at : pNow();
      if (Fresh.ok(failed) && failed._mkOn && !failed._mkFresh && !Fresh.busy && P.stream === failed && t > 5) {
        Fresh.get(failed, t).then((done) => { if (done) return; if (!nx.call(Failover, failed, reason, t)) playbackFailed(failed, reason); });
        return true;
      }
      return nx.apply(this, arguments);
    };
  }
  // after a long pause the link may have run out before the browser notices: ask for a fresh one right away
  let pausedAt = 0;
  video.addEventListener('pause', () => { pausedAt = Date.now(); });
  video.addEventListener('play', () => {
    const s = P.stream, idle = pausedAt ? Date.now() - pausedAt : 0; pausedAt = 0;
    if (idle < 30 * 60e3 || !Fresh.ok(s) || !s._mkOn || s._mkFresh || !isFinite(video.duration)) return;
    const t = video.currentTime || 0; if (t < 5) return;
    Fresh.get(s, t);
  });

  // ---- 5. subtitles on trailers (off unless chosen) ------------------------------------------------------------------------
  if (typeof MkTrClean === 'function') {
    const clean = MkTrClean;
    MkTrClean = function (pl) {
      try {
        if (CFG.trSubs === true && typeof TR !== 'undefined' && TR.yt && TR.yt === pl && pl.getOption) {
          const want = typeof SubLang !== 'undefined' ? SubLang.want() : '';
          const b = String(want || '').split('-')[0];
          const tl = pl.getOption('captions', 'tracklist') || [];
          const t = b && tl.find((x) => x && String(x.languageCode || '').split('-')[0] === b && !/asr/i.test(String(x.kind || '')))
            || b && tl.find((x) => x && String(x.languageCode || '').split('-')[0] === b);
          if (t) { pl.setOption('captions', 'track', { languageCode: t.languageCode }); return; }
          if (!tl.length) { try { pl.loadModule('captions'); } catch (e) { /* none */ } return; }
        }
      } catch (e) { /* fall back to no captions */ }
      return clean.apply(this, arguments);
    };
  }
  add('subtitles', 'subAuto', [{ key: 'trSubs', label: 'Subtitles on trailers', help: 'Trailers show subtitles in your preferred language when the trailer has them.', type: 'toggle', get: () => CFG.trSubs === true }]);

  // ---- 6. mark a season or the whole series watched (title page, next to Spoiler Guard) ----------------------------------
  const Seen = {
    aired(meta, season) {
      const now = Date.now();
      return (meta.videos || []).filter((v) => (season == null || Number(v.season) === Number(season)) && Number(v.season) > 0 && !(Date.parse(v.released || v.firstAired || '') > now));
    },
    imdb(m) { const x = String((m && (m.imdb_id || m.imdb || m.id)) || ''); return /^tt\d+$/.test(x) ? x : ''; },
    sync(meta, eps, on) {
      const imdb = this.imdb(meta); if (!imdb || !eps.length) return;
      const by = new Map(); eps.forEach((v) => { const s = Number(v.season); if (!by.has(s)) by.set(s, []); by.get(s).push({ number: Number(v.episode) }); });
      const body = { shows: [{ ids: { imdb }, seasons: [...by.entries()].map(([number, episodes]) => ({ number, episodes })) }] };
      const path = on ? '/sync/history' : '/sync/history/remove';
      try { if (typeof Trakt === 'object' && Trakt.on()) Trakt.api(path, { method: 'POST', body }).catch(() => {}); } catch (e) { /* not connected */ }
      try { if (typeof Simkl === 'object' && Simkl.on()) Simkl.api(path, { method: 'POST', body }).catch(() => {}); } catch (e) { /* not connected */ }
    },
    set(meta, eps, on) {
      const w = watchedMap(); let n = 0;
      eps.forEach((v) => {
        const id = videoIdFor(meta, v);
        if (on && !w[id]) { markWatched(id); if (S.progress[id]) delete S.progress[id]; n++; }
        else if (!on && w[id]) { delete w[id]; n++; }
      });
      if (!on) Store.set('watched', w);
      if (on && typeof Store === 'object') Store.set('progress', S.progress);
      this.sync(meta, eps, on); feat(on ? 'seen:mark' : 'seen:unmark');
      return n;
    },
    open(meta) {
      const season = D.season, eps = this.aired(meta, season), all = this.aired(meta, null);
      const done = (l) => l.length && l.every((v) => isWatched(videoIdFor(meta, v)));
      const sName = season === 0 ? 'Specials' : `Season ${season}`;
      X8.layer('seenLayer', { label: 'Watched', icon: 'check-check', eyebrow: 'Watched' });
      const box = X8.body('seenLayer');
      box.innerHTML = `<h2 class="rt-t">${esc(meta.name || '')}</h2>
        <div class="seen-acts">
          ${eps.length ? `<button class="btn ${done(eps) ? 'btn-ghost' : 'btn-prime'}" type="button" data-nav data-seen="${done(eps) ? 's0' : 's1'}"><i data-lucide="${done(eps) ? 'rotate-ccw' : 'check'}"></i>${esc(done(eps) ? `Mark ${sName} as unwatched` : `Mark ${sName} as watched`)}</button>` : ''}
          ${all.length ? `<button class="btn btn-ghost" type="button" data-nav data-seen="${done(all) ? 'a0' : 'a1'}"><i data-lucide="${done(all) ? 'rotate-ccw' : 'check-check'}"></i>${done(all) ? 'Mark the whole series as unwatched' : 'Mark the whole series as watched'}</button>` : ''}
        </div>
        <p class="tour-note">Only episodes that are already out. ${(typeof Trakt === 'object' && Trakt.on()) || (typeof Simkl === 'object' && Simkl.on()) ? 'Trakt and Simkl get it too.' : ''}</p>`;
      icons();
      $$('[data-seen]', box).forEach((b) => b.addEventListener('click', () => {
        const k = b.dataset.seen, list = k[0] === 's' ? eps : all, on = k[1] === '1';
        const n = this.set(meta, list, on);
        X8.close('seenLayer');
        toast(on ? `${k[0] === 's' ? sName : 'Whole series'} marked watched` : `${k[0] === 's' ? sName : 'Whole series'} marked unwatched`, 'ok', 2400, 'seen');
        if (n) { try { renderDetail(false); } catch (e) { /* page closed */ } }
      }));
      X8.open('seenLayer');
      if (IS_TV) setTimeout(() => { const f = $('[data-seen]', box); if (f) Nav.focus(f, true); }, 250);
    },
    place() {
      const m = typeof D !== 'undefined' && D.meta; const sg = $('#dSpoil');
      if (!m || m.type !== 'series' || !sg || $('#dSeen')) return;
      sg.insertAdjacentHTML('afterend', '<button class="chip sg-chip" type="button" id="dSeen" data-nav title="Mark as watched"><i data-lucide="check-check"></i>Watched</button>');
      icons();
      $('#dSeen').onclick = () => this.open(D.meta);
    },
  };
  window.MkSeen = Seen;
  if (typeof renderDetail === 'function') {
    const rd = renderDetail;
    renderDetail = function () { const r = rd.apply(this, arguments); try { Seen.place(); } catch (e) { /* page stays as it is */ } return r; };
  }

  // ---- 7. intro and credits markers from your own Jellyfin or Emby server -------------------------------------------------
  const SrvMarks = {
    async get(st) {
      const srv = (Servers.list() || []).find((x) => x && x.id === st._jfSid); if (!srv || !st._jfId) return null;
      const T = 1e7, id = encodeURIComponent(st._jfId);
      if (srv.kind !== 'emby') {
        try {
          const r = await Servers.json(`${srv.url}/MediaSegments/${id}?${Servers.jfQ(srv, 'includeSegmentTypes=Intro&includeSegmentTypes=Outro&includeSegmentTypes=Recap')}`);
          const L = (r && r.Items) || [], g = (t) => L.find((x) => x && x.Type === t);
          const i = g('Intro'), o = g('Outro');
          if (i || o) return { intro: i ? [i.StartTicks / T, i.EndTicks / T] : null, ed: o ? [o.StartTicks / T, o.EndTicks / T] : null };
        } catch (e) { /* older server: try the intro plugin */ }
        try {
          const r = await Servers.json(`${srv.url}/Episode/${id}/IntroTimestamps/v1?${Servers.jfQ(srv)}`);
          if (r && r.Valid && r.IntroEnd > r.IntroStart) return { intro: [r.IntroStart, r.IntroEnd], ed: null };
        } catch (e) { /* no plugin */ }
        return null;
      }
      try {
        const r = await Servers.json(`${srv.url}/Users/${encodeURIComponent(srv.user || '')}/Items/${id}?${Servers.jfQ(srv, 'Fields=Chapters')}`);
        const C = (r && r.Chapters) || [], at = (t) => { const c = C.find((x) => x && x.MarkerType === t); return c ? c.StartPositionTicks / T : null; };
        const a = at('IntroStart'), b = at('IntroEnd'), c = at('CreditsStart');
        if ((a != null && b > a) || c != null) return { intro: a != null && b > a ? [a, b] : null, ed: c != null ? [c, Infinity] : null };
      } catch (e) { /* none */ }
      return null;
    },
  };
  if (typeof Skip === 'object' && Skip.load) {
    const sl = Skip.load;
    Skip.load = async function (ctx) {
      const r = await sl.apply(this, arguments);
      try {
        const st = P.stream, tok = this.token;
        if (!ctx || !st || !st._jfId || P.ctx !== ctx) return r;
        const m = await SrvMarks.get(st); if (!m || tok !== this.token || P.stream !== st) return r;
        const cur = this.m || {};
        const next = { ...cur };
        if (m.intro && !cur.intro) next.intro = m.intro;
        if (m.ed && !cur.credits) { next.credits = m.ed[0]; next.ed = [m.ed[0], isFinite(m.ed[1]) ? m.ed[1] : (pDur() || m.ed[0] + 60)]; }
        if (next.intro !== cur.intro || next.credits !== cur.credits) { next.src = cur.src || st._srv || 'your server'; this.m = next; feat('srvmarks:used'); }
      } catch (e) { /* no markers */ }
      return r;
    };
  }

  // ---- 8. keep Home fresh: titles on your watchlist or half-watched stay out of the other Home rows ------------------------
  const freshOut = (id) => {
    if (CFG.homeFresh !== true || !id) return false;
    if ((S.watchlist || []).some((m) => m && m.id === id)) return true;
    return Object.values(S.progress || {}).some((p) => p && p.metaId === id);
  };
  if (typeof cardHTML === 'function') {
    const ch = cardHTML;
    cardHTML = function (m, opts) {
      const h = ch.apply(this, arguments);
      if (!m || !m.id || (opts && opts.progress) || !freshOut(m.id)) return h;
      return typeof h === 'string' ? h.replace(/^(\s*<div class="card)/, '$1 mk-fresh-out') : h;
    };
  }
  const applyFresh = () => document.documentElement.classList.toggle('mk-fresh', CFG.homeFresh === true);
  try { CFG_HOOKS.push((k) => { if (k === 'homeFresh') { applyFresh(); if (typeof rerender === 'function') { try { rerender(); } catch (e) { /* next visit */ } } } }); } catch (e) { /* applied on next start */ }
  applyFresh();
  add('home', 'homeWatched', [{ key: 'homeFresh', label: 'Hide saved and started titles from other rows', help: 'Titles on your watchlist or that you have started show only in My watchlist and Continue watching.', type: 'toggle', get: () => CFG.homeFresh === true }]);

  // ---- 9. Mixes: random episodes from the series on a list, one after another ------------------------------------------------
  const Mix = {
    KEY: 'mkMix',
    cur() { const q = Store.raw.get(this.KEY, null); return q && Array.isArray(q.items) && q.items.length > 1 && Date.now() - (q.at || 0) < 864e5 * 2 ? q : null; },
    on(meta, v) { const q = this.cur(); return !!(q && meta && v && q.vid && q.vid === videoIdFor(meta, v)); },
    series(tab) { try { return MkQueue.items(tab).filter((m) => m && m.id && m.type === 'series'); } catch (e) { return []; } },
    start(tab) {
      let items = this.series(tab).map((m) => ({ id: m.id, type: 'series', name: m.name, poster: m.poster || '' }));
      if (Seats.kids()) items = items.filter((m) => Seats.kidSafe(S.metas.get(m.id) || m));
      if (items.length < 2) { toast('Add at least two series to this list to mix them', 'info', 3200, 'mkmix'); return; }
      Store.raw.set(this.KEY, { tab, name: MkQueue.name(tab), items, last: '', at: Date.now() }); feat('mix:start');
      this.play();
    },
    async play() {
      const q = this.cur(); if (!q) return;
      const pool = q.items.filter((x) => x.id !== q.last), it = (pool.length ? pool : q.items)[Math.floor(Math.random() * (pool.length || q.items.length))];
      q.last = it.id; q.at = Date.now(); Store.raw.set(this.KEY, q);
      const req = ++playReq;
      let meta = { id: it.id, type: 'series', name: it.name, poster: it.poster };
      try { meta = remember({ ...meta, ...((await engine.fetchMeta('series', it.id)) || {}) }); } catch (e) { /* keep */ }
      if (req !== playReq) return;
      const v = window.MkShuffle ? MkShuffle.pick(meta) : null; if (!v) { toast(`${it.name || 'That series'} lists no episodes yet`, 'info', 2400, 'mkmix'); return; }
      toast(`Mix · ${meta.name || ''} · S${v.season} · E${v.episode}`, 'info', 2600, 'mkmix');
      const vid = videoIdFor(meta, v); q.vid = vid; Store.raw.set(this.KEY, q);
      let streams = []; try { ({ streams } = await engine.fetchStreams('series', vid)); } catch (e) { streams = []; }
      if (req !== playReq) return;
      const pick = pickBest(streams, PickMemo.opts(meta));
      if (!pick) { openDetail(meta, { videoId: vid }); return; }
      playStream({ meta, video: v, streams }, pick);
    },
    ended() {
      const ctx = P.ctx; if (!ctx || !this.on(ctx.meta, ctx.video) || (typeof Party !== 'undefined' && Party.code)) return;
      const q = this.cur();
      const box = document.createElement('div'); box.className = 'mk-qnext glass-solid'; let n = 8;
      box.innerHTML = `<span class="eyebrow"><i data-lucide="shuffle"></i>${esc(`Next in your mix: ${q.name}`)}</span><b>A random episode</b><div class="x8-acts"><button class="btn btn-prime btn-sm" type="button" data-nav data-q="go"><i data-lucide="play"></i>Play now <span class="tnum">${n}</span></button><button class="btn btn-ghost btn-sm" type="button" data-nav data-q="stop">Stop the mix</button></div>`;
      $('#stage').appendChild(box); icons(); if (IS_TV || Nav.kb) Nav.focus(box.querySelector('[data-q="go"]'), true);
      const end = () => { clearInterval(t); box.remove(); };
      const t = setInterval(() => { n--; const s = box.querySelector('.tnum'); if (s) s.textContent = n; if (n <= 0) { end(); this.play(); } }, 1000);
      box.addEventListener('click', (e) => { const b = e.target.closest('[data-q]'); if (!b) return; e.stopPropagation(); end(); if (b.dataset.q === 'go') this.play(); else { Store.raw.set(this.KEY, null); closePlayer(); toast('Mix stopped', 'info', 2400, 'mkmix'); } });
      video.addEventListener('play', end, { once: true });
    },
  };
  window.MkMix = Mix;
  if (typeof nextVideo === 'function') {
    const nv = nextVideo;
    // inside a mix the next one is another series, so the show's own "next episode" stays out of the way
    nextVideo = function (meta, v) { if (Mix.on(meta, v) && !(window.MkShuffle && MkShuffle.on(meta))) return null; return nv.apply(this, arguments); };
  }
  // the Library code (window.MkQueue) can arrive after Home in a lazy file: hook it as soon as it is there
  const hookMix = () => {
    if (!window.MkQueue || !MkQueue.html || MkQueue._mkMix) return;
    MkQueue._mkMix = true;
    const qh = MkQueue.html.bind(MkQueue);
    MkQueue.html = function (tab) {
      const h = qh(tab);
      return Mix.series(tab).length >= 2 ? `${h}<button type="button" class="btn btn-ghost btn-sm" data-nav data-mkmix="1"><i data-lucide="shuffle"></i>Mix episodes</button>` : h;
    };
    document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-mkmix]'); if (!b) return; try { Mix.start(Library.st.tab); } catch (x) { /* list closed */ } });
    video.addEventListener('ended', () => setTimeout(() => Mix.ended(), 300));
  };
  if (window.MkQueue) hookMix(); else addEventListener('mkc:lazy', hookMix, { once: true });
})();
