'use strict';
/* 3.7 live plus */
/* ---------- 1. Films and episodes from your TV service join the sources of every title ----------
   An Xtream login's Movies and Series are matched to MKCinema's own titles (name and year, or the TMDB number the
   service gives), so a film or episode your service carries shows in that title's source list like any other source.
   One copy per service: with two services you choose between them in the list. The service's list is read once a
   day, kept short on the device, and only when a title page asks. Adult categories are always left out, and nothing
   is looked up on a kids seat. */
(() => {
  const safe = (fn, d) => { try { return fn(); } catch (e) { console.warn('3.7 tv service', e); return d; } };
  if (typeof Channels === 'undefined' || typeof engine === 'undefined' || !window.MkXtream) return;
  const C = Channels, Xt = window.MkXtream;
  if (typeof CFG_DEFAULTS === 'object') CFG_DEFAULTS.tvSrc = true;
  if (!('tvSrc' in CFG)) CFG.tvSrc = true;
  const arr = (x) => (Array.isArray(x) ? x : x && typeof x === 'object' ? Object.values(x) : []);
  const ADULT = /\b(adult|adults|xxx|porn|18\s*\+|\+\s*18|erotic|for adults)\b/i;
  // "EN - The Matrix (1999) [4K]" -> name "the matrix", year 1999
  const LEAD = [/^\s*(\[[^\]]{1,16}\]|\([^)]{1,16}\)|\|[^|]{1,16}\|)\s*[-:|»]?\s*/, /^\s*[A-Z0-9+]{2,4}(-[A-Z0-9+]{1,4})?\s+[-|:»]\s+/, /^\s*[A-Z]{2,3}\s*[:|»]\s*/];
  const TAIL = /\s*(\[[^\]]*\]|\((?!(19|20)\d{2}\))[^)]*\)|\b(4k|uhd|fhd|hd|sd|hevc|h265|x265|1080p|720p|2160p|multi|multi-?sub|vostfr|dubbed|subbed)\b)\s*$/i;
  const parse = (raw, y0) => {
    let s = String(raw || '').trim();
    for (let i = 0; i < 2; i++) LEAD.forEach((re) => { s = s.replace(re, ''); });
    for (let i = 0; i < 4; i++) s = s.replace(TAIL, '');
    let y = Number(String(y0 || '').slice(0, 4)) || 0;
    const m = s.match(/\s*[([]?\s*((19|20)\d{2})\s*[)\]]?\s*$/);
    if (m && s.length - m[0].length > 0) { if (!y) y = Number(m[1]); s = s.slice(0, s.length - m[0].length); }
    return { k: normTitle(s), y };
  };
  const yearOf = (m) => Number(String((m && (m.year || m.releaseInfo || m.released)) || '').slice(0, 4)) || 0;
  const near = (a, b) => !a || !b || Math.abs(a - b) <= 1;

  const TvSrc = {
    AID: 'mkc.tvsrc', idx: new Map(), busy: new Map(), eps: new Map(),
    on() { return CFG.tvSrc !== false && !safe(() => typeof Seats !== 'undefined' && Seats.kids(), false); },
    lists() { return C.lists().filter((l) => l && l.kind === 'xtream' && l.server && l.user); },
    // one compact list per service: [key, year, id, ext, tmdb, name]; read again after a day
    sig(l) { return `${l.id}-${hash(`${l.server}|${l.user}`).toString(36)}`; },
    async index(l) {
      const id = this.sig(l), have = this.idx.get(id); if (have && Date.now() - have.at < 20 * 3600e3) return have;
      if (this.busy.has(id)) return this.busy.get(id);
      const p = (async () => {
        const text = await C.cached(id, 'vodidx', !!have, async () => {
          const [vc, sc, mv, sr] = await Promise.all([
            Xt.api(l, 'get_vod_categories').catch(() => []), Xt.api(l, 'get_series_categories').catch(() => []),
            Xt.api(l, 'get_vod_streams').catch(() => []), Xt.api(l, 'get_series').catch(() => [])]);
          const bad = new Set([...arr(vc), ...arr(sc)].filter((c) => ADULT.test(String(c && c.category_name))).map((c) => String(c.category_id)));
          const ok = (x) => x && !bad.has(String(x.category_id)) && !ADULT.test(String(x.name || ''));
          const m = arr(mv).filter((x) => ok(x) && x.stream_id != null).map((x) => { const q = parse(x.name, x.year || x.releaseDate || x.releasedate); return [q.k, q.y, x.stream_id, String(x.container_extension || 'mp4'), String(x.tmdb || x.tmdb_id || ''), String(x.name || '')]; }).filter((r) => r[0]);
          const s = arr(sr).filter((x) => ok(x) && x.series_id != null).map((x) => { const q = parse(x.name, x.year || x.releaseDate || x.releasedate); return [q.k, q.y, x.series_id, '', String(x.tmdb || x.tmdb_id || ''), String(x.name || '')]; }).filter((r) => r[0]);
          return JSON.stringify({ m, s });
        });
        let j = { m: [], s: [] }; try { j = JSON.parse(text); } catch (e) { /* a broken copy: empty until the next read */ }
        const map = (rows) => { const by = new Map(), tm = new Map(); rows.forEach((r) => { if (!by.has(r[0])) by.set(r[0], []); by.get(r[0]).push(r); if (r[4] && r[4] !== '0') tm.set(r[4], r); }); return { by, tm }; };
        const d = { at: Date.now(), mv: map(j.m || []), sr: map(j.s || []), n: (j.m || []).length + (j.s || []).length };
        this.idx.set(id, d); return d;
      })().finally(() => this.busy.delete(id));
      this.busy.set(id, p);
      return p;
    },
    find(part, meta) {
      const tm = String(meta.moviedb_id || meta.tmdb_id || ''), y = yearOf(meta);
      if (tm && part.tm.has(tm)) return part.tm.get(tm);
      const names = [meta.name, ...(Array.isArray(meta.aliases) ? meta.aliases : [])].map((n) => normTitle(n)).filter(Boolean);
      for (const k of names) { const hit = (part.by.get(k) || []).find((r) => near(r[1], y)); if (hit) return hit; }
      return null;
    },
    // a page on https can't play http:// itself: the Android app plays it, the computer apps' helper fetches it, or
    // the person's own MKCinema server; otherwise the copy is left out rather than shown and failing
    async playable(u) {
      if (!X8.mixedBlocked(u) || (C.nat && C.nat())) return u;
      if (window.MkTvPass && MkTvPass.want()) { const b = await MkTvPass.start(); if (b) return MkTvPass.url(u); }
      if (S.proxy && typeof proxify === 'function') return proxify(u);
      return '';
    },
    stream(l, raw, url, ext, sub) {
      const file = `${raw}.${ext}`;
      const t = Telemetry.parse({ name: l.name, title: raw, behaviorHints: { filename: file } });
      t.source = l.name; t.headline = l.name;
      return { name: `${l.name}\nYour TV service`, title: `${sub || raw}\n${String(ext).toUpperCase()}`, url, behaviorHints: { filename: file, bingeGroup: `mkc-tvsrc-${l.id}` }, _addon: l.name, _addonId: this.AID, _tvsrc: l.id, _tel: t };
    },
    async episodes(l, sid) {
      const k = `${l.id}|${sid}`;
      if (!this.eps.has(k)) this.eps.set(k, Xt.api(l, 'get_series_info', `&series_id=${encodeURIComponent(sid)}`).catch(() => { this.eps.delete(k); return null; }));
      return this.eps.get(k);
    },
    async streams(type, id) {
      if (!this.on() || (type !== 'movie' && type !== 'series')) return [];
      const ls = this.lists(); if (!ls.length) return [];
      const [tt, se, ep] = String(id).split(':'); if (!/^tt\d+$/.test(tt) || (type === 'series' && !(Number(se) >= 0 && Number(ep) > 0))) return [];
      let meta = S.metas.get(tt);
      if (!meta || !meta.name || (!yearOf(meta) && !meta.moviedb_id)) { try { meta = { ...(meta || {}), ...((await Promise.race([engine.fetchMeta(type, tt), new Promise((r) => setTimeout(() => r(null), 5000))])) || {}) }; } catch (e) { /* what we have */ } }
      if (!meta || !meta.name) return [];
      const out = await Promise.all(ls.map(async (l) => {
        try {
          const d = await this.index(l);
          if (type === 'movie') {
            const r = this.find(d.mv, meta); if (!r) return null;
            const url = await this.playable(Xt.path(l, 'movie', r[2], r[3])); if (!url) return null;
            return this.stream(l, r[5], url, r[3]);
          }
          const r = this.find(d.sr, meta); if (!r) return null;
          const j = await this.episodes(l, r[2]); const e = j && arr((j.episodes || {})[String(Number(se))]).find((x) => Number(x.episode_num) === Number(ep));
          if (!e || e.id == null) return null;
          const ext = String(e.container_extension || 'mp4'), url = await this.playable(Xt.path(l, 'series', e.id, ext)); if (!url) return null;
          return this.stream(l, `${r[5]} S${String(se).padStart(2, '0')}E${String(ep).padStart(2, '0')}`, url, ext, `${r[5]} · S${se} E${ep}${e.title ? ` · ${e.title}` : ''}`);
        } catch (e) { return null; }
      }));
      return out.filter(Boolean);
    },
    init() {
      const fs = engine.fetchStreams.bind(engine);
      engine.fetchStreams = async function (type, id, onPartial) {
        if (!TvSrc.on() || !TvSrc.lists().length) return fs(type, id, onPartial);
        const mine = TvSrc.streams(type, id).catch(() => []);
        let own = [], last = [];
        const wrap = onPartial ? (all, info) => { last = all; onPartial(own.length ? [...all, ...own] : all, info); } : undefined;
        mine.then((l) => { own = l; if (l.length && onPartial) onPartial([...last, ...l], { addon: { manifest: { name: 'Your TV service', id: TvSrc.AID } }, ok: true, count: l.length }); });
        const r = await fs(type, id, wrap);
        own = await Promise.race([mine, new Promise((res) => setTimeout(() => res(own), 2500))]);
        if (!own.length) return r;
        return { ...r, streams: [...r.streams.filter((x) => !x._tvsrc), ...own].sort((x, y) => y._tel.score - x._tel.score) };
      };
    },
  };
  window.MkTvSrc = TvSrc; TvSrc.parse = parse;
  safe(() => TvSrc.init());
})();
/* ---------- 2. The guide: find a show, reminders, filters, your own channel numbers, sound timing per channel,
   and catch-up for any past hour ---------- */
(() => {
  const safe = (fn, d) => { try { return fn(); } catch (e) { console.warn('3.7 guide', e); return d; } };
  if (typeof Channels === 'undefined' || typeof X8 === 'undefined') return;
  const C = Channels;
  if (typeof CFG_DEFAULTS === 'object') CFG_DEFAULTS.chFilt = null;
  const hm = (t) => new Date(t).toLocaleTimeString(appLocale(), { hour: '2-digit', minute: '2-digit' });
  const dayOf = (t) => { const d = new Date(t), td = new Date(); const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(td.getFullYear(), td.getMonth(), td.getDate())) / 864e5); return diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : diff === -1 ? 'Yesterday' : d.toLocaleDateString(appLocale(), { weekday: 'short', day: 'numeric', month: 'short' }); };
  const listOfCh = (c) => C.lists().find((l) => l.id === c.list) || null;
  const guideData = (l) => (l && l.kind === 'all' ? (C._mg && C._mg.d) : l && C.data.get(l.id)) || null;
  const curList = () => { const f = String(S.tvFilter || ''); return f.startsWith('iptv:') ? C.listOf(f.slice(5)) : null; };
  const canReplay = (c) => { const l = listOfCh(c); return !!(l && l.kind === 'xtream' && c.archive > 0 && c.xid != null && typeof C.xtPast === 'function'); };

  /* ---- reminders: a card when a show you picked starts, with Watch ---- */
  const Remind = {
    K: 'mkc:chRemind',
    all() { try { const v = JSON.parse(localStorage.getItem(this.K) || '[]'); return Array.isArray(v) ? v.filter((r) => r && r.end > Date.now()) : []; } catch (e) { return []; } },
    save(l) { try { localStorage.setItem(this.K, JSON.stringify(l.slice(-80))); } catch (e) { /* storage full */ } },
    has(c, p) { return this.all().some((r) => r.url === c.url && r.start === p.start); },
    toggle(c, p) {
      const l = this.all(), hit = l.find((r) => r.url === c.url && r.start === p.start);
      if (hit) { this.save(l.filter((r) => r !== hit)); toast(`No reminder for ${p.title}`, 'info', 2600, 'chrem'); }
      else {
        l.push({ id: `m${Date.now().toString(36)}`, url: c.url, list: c.list, ch: c.name, logo: c.logo || '', title: p.title, start: p.start, end: p.end });
        this.save(l);
        toast(`We’ll remind you when ${p.title} starts (${dayOf(p.start) === 'Today' ? '' : `${dayOf(p.start)} `}${hm(p.start)}).`, 'ok', 4500, 'chrem');
        safe(() => { if (!IS_TV && window.Notification && Notification.permission === 'default') Notification.requestPermission().catch(() => {}); });
      }
      safe(() => { if (window.MkRec) MkRec.paint(true); });
    },
    tick() {
      const t = Date.now(), l = this.all(); let ch = false;
      l.forEach((r) => { if (!r.done && r.start - 30e3 <= t && t < r.end) { r.done = true; ch = true; this.fire(r); } });
      if (ch || l.length !== (safe(() => JSON.parse(localStorage.getItem(this.K) || '[]').length, 0))) this.save(l);
    },
    async chan(r) {
      let c = C.all().find((x) => x.url === r.url);
      if (!c && C.loadAll) { await C.loadAll(6000); c = C.all().find((x) => x.url === r.url); }
      return c || null;
    },
    fire(r) {
      safe(() => { if (document.hidden && window.Notification && Notification.permission === 'granted') { const n = new Notification(r.title, { body: `Starting now on ${r.ch}`, icon: r.logo || undefined, tag: `mkrem-${r.id}` }); n.onclick = () => { window.focus(); this.chan(r).then((c) => c && C.tune(c)); n.close(); }; } });
      let el = $('#mkRemind'); if (el) el.remove();
      document.body.insertAdjacentHTML('beforeend', `<div id="mkRemind" class="mk-rem" role="alert">${r.logo ? `<img src="${esc(r.logo)}" alt="" referrerpolicy="no-referrer" data-gone>` : '<i data-lucide="bell-ring"></i>'}<span class="mk-rem-tx"><small>Starting now</small><b>${esc(r.title)}</b><em>${esc(r.ch)}</em></span><span class="mk-rem-act"><button class="btn btn-prime btn-sm" type="button" data-nav id="mkRemW"><i data-lucide="play"></i>Watch</button><button class="btn btn-ghost btn-sm" type="button" data-nav id="mkRemX">Not now</button></span></div>`);
      el = $('#mkRemind'); icons();
      const back = document.activeElement, close = () => { if (!el.isConnected) return; el.classList.remove('on'); setTimeout(() => el.remove(), 300); safe(() => { if (IS_TV && back && back.isConnected && el.contains(document.activeElement)) Nav.focus(back, true); }); };
      requestAnimationFrame(() => el.classList.add('on'));
      $('#mkRemW').onclick = async () => { close(); const c = await this.chan(r); if (c) C.tune(c); else toast(`${r.ch} isn’t in your playlists any more.`, 'err', 4000); };
      $('#mkRemX').onclick = close;
      setTimeout(close, 90000);
      safe(() => { if (IS_TV) Nav.focus($('#mkRemW'), true); });
    },
    html() {
      const l = this.all().filter((r) => !r.done).sort((a, b) => a.start - b.start); if (!l.length) return '';
      return `<div class="rm-sec"><p class="rec-sec">Reminders</p>${l.map((r) => `<div class="rec-row">${r.logo ? `<img src="${esc(r.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-gone>` : ''}<span class="rec-tx"><b>${esc(r.title)}</b><small>${esc(r.ch)} · ${esc(dayOf(r.start))} ${esc(hm(r.start))}</small></span><span class="rec-act"><button class="btn btn-ghost btn-sm" type="button" data-nav data-rmx="${esc(r.id)}"><i data-lucide="bell-off"></i>Cancel</button></span></div>`).join('')}</div>`;
    },
    init() {
      setInterval(() => safe(() => this.tick()), 15000); setTimeout(() => safe(() => this.tick()), 4000);
      if (!window.MkRec) return;
      // the Record sheet for a later show gets "Remind me"
      const of = MkRec.offer.bind(MkRec);
      MkRec.offer = function (c, prog) {
        const r = of(c, prog);
        safe(() => {
          if (!c || !prog || !(prog.start > Date.now())) return;
          const b = X8.body('recNew'), a = b && b.querySelector('.actions'); if (!a || $('#recRem', b)) return;
          a.insertAdjacentHTML('beforeend', `<button class="btn btn-ghost" type="button" data-nav id="recRem"><i data-lucide="${Remind.has(c, prog) ? 'bell-off' : 'bell'}"></i>${Remind.has(c, prog) ? 'No reminder' : 'Remind me'}</button>`);
          icons(); $('#recRem').onclick = () => { X8.close('recNew'); Remind.toggle(c, prog); };
        });
        return r;
      };
      // Live TV › Recordings lists the reminders too
      const pt = MkRec.paint.bind(MkRec);
      MkRec.paint = function () {
        const r = pt.apply(this, arguments);
        safe(() => {
          const b = X8.body('recList'); if (!b || !b.querySelector('.x8-h')) return;
          const old = b.querySelector('.rm-sec'), h = Remind.html();
          if (old) { if (old.outerHTML.replace(/\s+/g, '') === h.replace(/\s+/g, '')) return; old.remove(); }
          if (!h) return;
          const notes = b.querySelectorAll(':scope > p.tour-note'), saved = [...b.querySelectorAll(':scope > p.rec-sec')].find((x) => /^(In this browser|On this device)$/.test(x.textContent.trim())), at = saved || notes[notes.length - 1];
          if (at) at.insertAdjacentHTML('beforebegin', h); else b.insertAdjacentHTML('beforeend', h);
          const empty = b.querySelector(':scope > .empty'); if (empty) empty.remove();
          icons();
          $$('[data-rmx]', b).forEach((x) => x.addEventListener('click', () => { Remind.save(Remind.all().filter((y) => y.id !== x.dataset.rmx)); MkRec.paint(true); }));
        });
        return r;
      };
    },
  };
  window.MkRemind = Remind;

  /* ---- find a show: what the guide lists, earlier, now and later ---- */
  const Shows = {
    find(l, q) {
      const d = guideData(l); if (!d || !d.epg || !d.epg.size) return [];
      const hid = safe(() => C.hiddenSet(), new Set()), t = Date.now(), out = [];
      d.channels.forEach((c) => {
        if (hid.has(C.key(c))) return;
        (d.epg.get(C.key(c)) || []).forEach((p) => {
          if (!p || p.none || !normTitle(`${p.title} ${p.sub || ''}`).includes(q)) return;
          const when = p.end <= t ? 'past' : p.start <= t ? 'now' : 'later';
          if (when === 'past' && !canReplay(c)) return;
          out.push({ c, p, when });
        });
      });
      const rank = { now: 0, later: 1, past: 2 };
      return out.sort((a, b) => rank[a.when] - rank[b.when] || (a.when === 'past' ? b.p.start - a.p.start : a.p.start - b.p.start)).slice(0, 24);
    },
    paint() {
      const l = curList(), box = $('#chRes'); if (!l || !box || (C.st.mode || 'live') !== 'live') return;
      const old = $('.lp-shows', box); if (old) old.remove();
      const q = normTitle(C.st.q || ''); if (q.length < 3) return;
      const hits = this.find(l, q); if (!hits.length) return;
      const tag = { now: 'On now', later: 'Later', past: 'Earlier' };
      box.insertAdjacentHTML('afterbegin', `<div class="lp-shows"><p class="rec-sec">Shows in the guide</p><div class="xt-list">${hits.map((h, i) => `<button class="xt-row lp-show ${h.when}" type="button" data-nav data-lps="${i}">${h.c.logo ? `<img src="${esc(h.c.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-gone>` : ''}<span><b>${esc(h.p.title)}</b><small>${esc(h.c.name)} · ${esc(dayOf(h.p.start))} ${esc(hm(h.p.start))}–${esc(hm(h.p.end))}${Remind.has(h.c, h.p) ? ' · 🔔' : ''}</small></span><span class="xt-when">${tag[h.when]}</span></button>`).join('')}</div></div>`);
      $$('[data-lps]', box).forEach((b) => b.addEventListener('click', () => {
        const h = hits[Number(b.dataset.lps)]; if (!h) return;
        if (h.when === 'now') return C.tune(h.c);
        if (h.when === 'past') { const l2 = listOfCh(h.c), d2 = l2 && C.data.get(l2.id); if (l2 && d2) C.xtPast(l2, d2, h.c); return; }
        if (window.MkRec) MkRec.offer(h.c, h.p); else Remind.toggle(h.c, h.p);
      }));
    },
  };
  window.MkShows = Shows;

  /* ---- guide filters: channels with listings only, one country or language ---- */
  const L2 = { UK: 'GB', ENG: 'en', FRA: 'fr', FRE: 'fr', GER: 'de', DEU: 'de', SPA: 'es', ESP: 'es', ITA: 'it', POR: 'pt', ARA: 'ar', TUR: 'tr', POL: 'pl', RUS: 'ru', NLD: 'nl', DUT: 'nl', SWE: 'sv', NOR: 'no', DAN: 'da', FIN: 'fi', GRE: 'el', HIN: 'hi', URD: 'ur', JPN: 'ja', KOR: 'ko', ROU: 'ro', RUM: 'ro', HUN: 'hu', CZE: 'cs', ALB: 'sq', VIE: 'vi', THA: 'th', HEB: 'he', PER: 'fa', FAS: 'fa', BEN: 'bn', TAM: 'ta', TEL: 'te', MAL: 'ml', PUN: 'pa', IND: 'IN', USA: 'US', CAN: 'CA', AUS: 'AU', IRL: 'IE', PAK: 'PK', BRA: 'BR', MEX: 'MX', ARG: 'AR', CHN: 'CN', LAT: 'LATAM', EXYU: 'EXYU', AFR: 'AFRICA' };
  const names = {};
  const Filt = {
    get() { const v = CFG.chFilt; return v && typeof v === 'object' ? { epg: !!v.epg, lang: String(v.lang || '') } : { epg: false, lang: '' }; },
    set(v) { setCfg('chFilt', v.epg || v.lang ? v : null); },
    norm(x) { const u = String(x || '').toUpperCase(); return L2[u] && L2[u].length > 2 ? L2[u] : u; },
    raw(c) {
      const tryOn = (s) => { const m = String(s || '').match(/^\s*[[(|]?\s*([A-Za-z]{2,4})\s*[\])|]?\s*(?:[:|\-–»]|\s{1,3}[-|]\s)/) || String(s || '').match(/^\s*[[(|]\s*([A-Za-z]{2,4})\s*[\])|]/); return m ? m[1] : ''; };
      return tryOn(c._on || c.name) || tryOn(c.group) || String(c.group || '').trim().match(/^([A-Z]{2,4})$/)?.[1] || '';
    },
    code(c) {
      const r = this.raw(c).toUpperCase(); if (!r) return '';
      const m = L2[r]; if (m) return m.length === 2 ? m.toUpperCase() : m;
      return r.length === 2 && this.label(r) !== r ? r : '';
    },
    label(code) {
      if (names[code]) return names[code];
      let n = code;
      safe(() => {
        if (code === 'LATAM') n = 'Latin America'; else if (code === 'EXYU') n = 'Ex-Yugoslavia'; else if (code === 'AFRICA') n = 'Africa';
        else if (code.length === 2) {
          const reg = new Intl.DisplayNames(appLocale() ? [appLocale()] : undefined, { type: 'region' }).of(code === 'UK' ? 'GB' : code);
          const lng = new Intl.DisplayNames(appLocale() ? [appLocale()] : undefined, { type: 'language' }).of(code.toLowerCase());
          n = reg && reg !== code && reg !== (code === 'UK' ? 'GB' : code) ? reg : lng && lng.toLowerCase() !== code.toLowerCase() ? lng : code;
        }
      });
      names[code] = n; return n;
    },
    codes(d) {
      const n = new Map(); (d.channels || []).forEach((c) => { const k = this.code(c); if (k) n.set(k, (n.get(k) || 0) + 1); });
      return [...n.entries()].filter(([, v]) => v >= 3).sort((a, b) => b[1] - a[1]).slice(0, 24);
    },
    tag() { const f = this.get(); return [f.lang && this.label(f.lang), f.epg && 'With a guide'].filter(Boolean).join(' · '); },
    open(l) {
      const d = guideData(l); if (!d) return;
      const cs = this.codes(d), f = this.get();
      X8.layer('chFilt', { label: 'Filter channels', icon: 'filter', eyebrow: 'Live TV' });
      const b = X8.body('chFilt');
      const paint = () => {
        const g = this.get();
        b.innerHTML = `<h3 class="x8-h">Filter channels</h3>
          <div class="rt-form">
            <div><span class="sub">Channels</span><div class="segc" role="radiogroup"><button type="button" data-nav data-fe="0" class="${g.epg ? '' : 'on'}">All channels</button><button type="button" data-nav data-fe="1" class="${g.epg ? 'on' : ''}">Only with a guide</button></div></div>
            ${cs.length > 1 ? `<div><span class="sub">Country or language</span><div class="segc lp-langs" role="radiogroup"><button type="button" data-nav data-fl="" class="${g.lang ? '' : 'on'}">Everything</button>${cs.map(([k]) => `<button type="button" data-nav data-fl="${esc(k)}" class="${g.lang === k ? 'on' : ''}">${esc(this.label(k))}</button>`).join('')}</div></div>` : '<p class="tour-note">This playlist doesn’t mark its channels with a country or language.</p>'}
          </div>
          <p class="tour-note">Kept on all your devices. Channel up and down follow the filter too.</p>
          <div class="actions"><button class="btn btn-prime" type="button" data-nav data-x8close>Done</button></div>`;
        icons();
        $$('[data-fe]', b).forEach((x) => x.addEventListener('click', () => { this.set({ ...this.get(), epg: x.dataset.fe === '1' }); paint(); C.st.page = 1; C.renderGuide(); }));
        $$('[data-fl]', b).forEach((x) => x.addEventListener('click', () => { this.set({ ...this.get(), lang: x.dataset.fl }); paint(); C.st.page = 1; C.renderGuide(); }));
      };
      void f; paint(); X8.open('chFilt');
    },
    button(l) {
      const bar = $('#epg .ch-bar'); if (!bar || $('#lpFilt', bar) || (C.st.mode || 'live') !== 'live') return;
      const t = this.tag();
      const ref = $('#chRefresh', bar);
      const html = `<button class="btn btn-ghost btn-sm lp-filt ${t ? 'on' : ''}" type="button" data-nav id="lpFilt" title="Filter channels"><i data-lucide="filter"></i><span>${t ? esc(t) : 'Filter'}</span></button>`;
      if (ref) ref.insertAdjacentHTML('beforebegin', html); else bar.insertAdjacentHTML('beforeend', html);
      icons(); $('#lpFilt').onclick = () => this.open(l);
    },
  };
  window.MkChFilt = Filt;

  /* ---- your own channel numbers ---- */
  const Num = {
    apply(d) {
      if (!d || !Array.isArray(d.channels)) return d;
      const e = C.get().edits || {}, sig = JSON.stringify(e);
      if (d._nmA === d.channels && d._nmN === d.channels.length && d._nmS === sig && window.MkLs3 && MkLs3.on()) return d;   // 3.10.7: unchanged
      d._nmA = d.channels; d._nmN = d.channels.length; d._nmS = sig;
      d.channels.forEach((c) => { if (c._ono == null) c._ono = c.no || 0; const x = e[C.key(c)]; c.no = (x && Number(x.no)) || c._ono; });
      return d;
    },
    ask(c) {
      X8.layer('chNum', { label: 'Channel number', icon: 'hash', eyebrow: 'Channel' });
      const b = X8.body('chNum'), cur = (C.get().edits || {})[C.key(c)] || {};
      b.innerHTML = `<h3 class="x8-h">${esc(c.name)}</h3>
        <div class="rt-form"><label>Number<input class="inp" id="cnNo" data-nav type="number" inputmode="numeric" min="1" max="99999" value="${esc(String(cur.no || c.no || ''))}" placeholder="${esc(String(c._ono || ''))}"></label></div>
        <p class="tour-note">Type this number on the remote to jump to the channel.</p>
        <div class="actions"><button class="btn btn-prime" type="button" data-nav id="cnSave"><i data-lucide="check"></i>Save</button><button class="btn btn-ghost" type="button" data-nav id="cnReset"><i data-lucide="undo-2"></i>Back to the playlist’s</button></div>`;
      icons(); X8.open('chNum');
      const put = (no) => {
        const d = C.get(), e = { ...(d.edits || {}) }, k = C.key(c), x = { ...(e[k] || {}) };
        if (no) x.no = no; else delete x.no;
        if (Object.keys(x).length) e[k] = x; else delete e[k];
        d.edits = e; C.save(d); C.data.forEach((dd) => this.apply(dd)); if (C._mg) C._mg.sig = '';
        X8.close('chNum'); safe(() => { if (S.view === 'tv') C.renderGuide(); });
      };
      $('#cnSave').onclick = () => {
        const n = Math.round(Number($('#cnNo').value)); if (!(n >= 1 && n <= 99999)) { toast('Type a number from 1 to 99999', 'err', 3000); return; }
        const clash = C.all().find((x) => x !== c && x.list === c.list && x.no === n);
        put(n); toast(clash ? `${c.name} is now number ${n}. ${clash.name} has it too: the first one in the list wins.` : `${c.name} is now number ${n}.`, clash ? 'info' : 'ok', clash ? 5500 : 2500);
      };
      $('#cnReset').onclick = () => { put(0); toast('Back to the playlist’s number', 'ok', 2200); };
    },
  };

  /* ---- sound timing remembered per channel (browser player) ---- */
  const Sync = {
    restoring: false,
    init() {
      if (typeof AudioSync === 'undefined' || !window.MkChAv) return;
      const set0 = AudioSync.set.bind(AudioSync);
      AudioSync.set = async function (ms) {
        const r = await set0(ms);
        safe(() => { if (Sync.restoring || CFG.chAvMemo === false) return; const k = MkChAv.key(); if (k) MkChAv.put(k, { d: AudioSync.ms || 0 }); });
        return r;
      };
      const ps = playStream;
      playStream = function (ctx) {
        const r = ps.apply(this, arguments);
        safe(() => {
          const c = ctx && ctx.meta && ctx.meta._iptv; if (!c || CFG.chAvMemo === false) return;
          const want = Number((MkChAv.all()[C.key(c)] || {}).d) || 0; if (!want) return;
          let n = 0;
          const step = () => safe(() => {
            if (++n > 30 || !P.ctx || P.ctx.meta._iptv !== c) return;
            if (video.paused || video.readyState < 3) { setTimeout(step, 700); return; }
            if (AudioSync.ms === want) return;
            if (!AudioSync.wire()) return;   // this channel's sound can't be moved here (no CORS): leave it
            Sync.restoring = true; AudioSync.set(want).finally(() => { Sync.restoring = false; });
          });
          setTimeout(step, 1200);
        });
        return r;
      };
    },
  };

  /* ---- catch-up: any past hour, also on channels whose guide lists nothing ---- */
  const Hours = {
    at(d, ms) {
      const tz = d && d.xt && d.xt.server_info && d.xt.server_info.timezone;
      const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(ms));
      const g = (k) => (f.find((y) => y.type === k) || {}).value;
      return `${g('year')}-${g('month')}-${g('day')}:${g('hour') === '24' ? '00' : g('hour')}-${g('minute')}`;
    },
    add(l, d, c) {
      const b = X8.body('xtPast'); if (!b || $('.lp-hours', b) || !c || !(c.archive > 0)) return;
      const h = b.querySelector('.x8-h'); if (!h || h.textContent !== c.name || $('.status-line', b)) return;
      const H = 3600e3, top = Math.floor(Date.now() / H) * H - H, from = Date.now() - c.archive * 864e5;
      const days = []; for (let t = top; t >= from; t -= H) { const k = new Date(t).toDateString(); let dd = days.find((x) => x.k === k); if (!dd) days.push(dd = { k, t, hs: [] }); dd.hs.push(t); }
      if (!days.length) return;
      let cur = 0;
      b.insertAdjacentHTML('beforeend', '<div class="lp-hours"></div>');
      const box = $('.lp-hours', b);
      const paint = () => {
        box.innerHTML = `<p class="rec-sec">Pick an hour</p><p class="tour-note">Any hour this channel kept, also when the guide lists nothing.</p>
          <div class="segc" role="radiogroup" style="flex-wrap:wrap">${days.map((x, i) => `<button type="button" data-nav data-lhd="${i}" class="${i === cur ? 'on' : ''}">${esc(dayOf(x.t))}</button>`).join('')}</div>
          <div class="lp-hgrid">${days[cur].hs.slice().reverse().map((t) => `<button class="btn btn-ghost btn-sm" type="button" data-nav data-lhh="${t}">${esc(hm(t))}</button>`).join('')}</div>`;
        $$('[data-lhd]', box).forEach((x) => x.addEventListener('click', () => { cur = Number(x.dataset.lhd); paint(); safe(() => { if (IS_TV) Nav.focus($(`[data-lhd="${cur}"]`, box), true); }); }));
        $$('[data-lhh]', box).forEach((x) => x.addEventListener('click', () => {
          const s = Number(x.dataset.lhh), Xt = window.MkXtream;
          const url = `${Xt.base(l)}/timeshift/${Xt.seg(l.user)}/${Xt.seg(l.pass)}/60/${this.at(d, s)}/${encodeURIComponent(String(c.xid))}.${C.nat() ? 'ts' : 'm3u8'}`;
          const meta = { id: `xtv:${l.id}:c${c.xid}:${Math.floor(s / 1000)}`, type: 'tv', name: `${c.name} ${dayOf(s)} ${hm(s)}`, poster: c.logo, logo: c.logo, background: c.logo, genres: [c.name] };
          const st = { name: l.name, title: meta.name, url, _addon: 'Channels', _list: l.id, behaviorHints: {} };
          st._tel = Telemetry.parse(st);
          X8.close('xtPast'); C.playAny(st, remember(meta), `${c.name} · ${dayOf(s)} ${hm(s)}`);
        }));
      };
      paint();
    },
  };

  /* ---- wiring ---- */
  safe(() => {
    const ld = C.load;
    C.load = async function () { return Num.apply(await ld.apply(this, arguments)); };
  });
  safe(() => {
    const pk = C.pick;
    C.pick = function (d) {
      const out = pk.apply(this, arguments), f = Filt.get();
      if ((!f.epg && !f.lang) || this.st.group === '⊘') return out;
      return out.filter((c) => (!f.epg || (d.epg && (d.epg.get(this.key(c)) || []).length)) && (!f.lang || Filt.code(c) === f.lang));
    };
  });
  safe(() => {
    const rg = C.renderGuide;
    C.renderGuide = async function () {
      const r = await rg.apply(this, arguments);
      safe(() => { const l = curList(); if (!l || S.view !== 'tv' || l.kind === 'stalker' && (this.st.mode || 'live') !== 'live') return; Filt.button(l); Shows.paint(); });
      return r;
    };
  });
  safe(() => {
    const menu = C.menu;
    C.menu = function (c) {
      const r = menu.apply(this, arguments);
      safe(() => {
        const b = X8.body('chMenu'), box = b && b.querySelector('.lt-menu'); if (!box || $('[data-act3]', box)) return;
        const row = (act, icon, t) => `<button class="xt-row" type="button" data-nav data-act3="${act}"><i data-lucide="${icon}"></i><span><b>${t}</b></span></button>`;
        const edit = box.querySelector('[data-act2="edit"]'), html = `${row('num', 'hash', 'Change number')}${canReplay(c) ? row('past', 'history', 'Catch-up') : ''}`;
        if (edit) edit.insertAdjacentHTML('afterend', html); else box.insertAdjacentHTML('beforeend', html);
        icons();
        $$('[data-act3]', b).forEach((x) => x.addEventListener('click', () => { X8.close('chMenu'); if (x.dataset.act3 === 'num') Num.ask(c); else { const l = listOfCh(c), d = l && C.data.get(l.id); if (l && d) C.xtPast(l, d, c); } }));
      });
      return r;
    };
  });
  safe(() => {
    if (typeof C.xtPast !== 'function') return;
    const xp = C.xtPast;
    C.xtPast = async function (l, d, c) { const r = await xp.apply(this, arguments); safe(() => Hours.add(l, d, c)); return r; };
  });
  safe(() => Remind.init());
  safe(() => Sync.init());
  CFG_HOOKS.push((k) => { if (k === 'chFilt') safe(() => { if (S.view === 'tv' && curList()) { C.st.page = 1; C.renderGuide(); } }); });
})();
/* ---------- 3. Recordings: your own extra time, record shows by a word, rename a recording; settings ---------- */
(() => {
  const safe = (fn, d) => { try { return fn(); } catch (e) { console.warn('3.7 rec', e); return d; } };
  if (typeof Channels === 'undefined' || typeof X8 === 'undefined') return;
  const C = Channels;
  if (typeof CFG_DEFAULTS === 'object') Object.assign(CFG_DEFAULTS, { recEarly: 1, recLate: 2 });
  ['recEarly', 'recLate'].forEach((k) => { if (!(k in CFG)) CFG[k] = CFG_DEFAULTS[k]; });

  /* ---- start early, keep going after: the guide's times are rarely exact (sport runs over) ---- */
  const Pad = {
    early() { return Math.max(0, Math.min(30, Number(CFG.recEarly) || 0)); },
    late() { return Math.max(0, Math.min(120, Number(CFG.recLate) || 0)); },
    pre() { return this.early() * 60e3; },
    post() { return this.late() * 60e3; },
    // the Android app adds its own minute before and two after: hand it the rest
    nat(x) { return { ...x, start: x.start - (this.pre() - 60e3), end: x.end + (this.post() - 120e3) }; },
    say(nat) {
      const e = this.early(), l = this.late();
      if (e === 1 && l === 2) return nat ? 'The app starts a minute early and stops two minutes late, even if it’s closed then.' : 'MKCinema starts a minute early and stops two minutes late. Keep it open in a tab at that time.';
      return nat ? `The app starts ${e} min early and stops ${l} min late, even if it’s closed then.` : `MKCinema starts ${e} min early and stops ${l} min late. Keep it open in a tab at that time.`;
    },
  };
  window.MkRecPad = Pad;

  /* ---- record every show on a channel whose title has a word in it ---- */
  const Words = {
    K: 'mkc:recWords',
    all() { try { const v = JSON.parse(localStorage.getItem(this.K) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } },
    save(l) { try { localStorage.setItem(this.K, JSON.stringify(l.slice(0, 40))); } catch (e) { /* storage full */ } },
    progs(c, w) { const d = C.data.get(c.list), t = Date.now(); return ((d && d.epg && d.epg.get(C.key(c))) || []).filter((p) => p && !p.none && p.start > t + 60e3 && p.start < t + 2 * 864e5 && normTitle(`${p.title} ${p.sub || ''}`).includes(w)); },
    scan() {
      if (!window.MkRec || (MkRec.oldApp && MkRec.oldApp())) return 0;
      const rules = this.all(); if (!rules.length) return 0;
      const chans = C.all(); let n = 0;
      rules.forEach((r) => {
        const c = chans.find((x) => x.url === r.url); if (!c) return;
        this.progs(c, r.w).slice(0, 12).forEach((p) => {
          if (!MkRec.plans().some((x) => x.url === c.url && x.start === p.start)) safe(() => MkRec.plan(c, p, true));
          if (MkRec.plans().some((x) => x.url === c.url && x.start === p.start)) n++;
        });
      });
      return n;
    },
    ask(c) {
      X8.layer('recWord', { label: 'Record by a word', icon: 'text-search', eyebrow: 'Recording' });
      const b = X8.body('recWord');
      b.innerHTML = `<h3 class="x8-h">Record shows on ${esc(c.name)}</h3>
        <div class="rt-form"><label>A word or words in the title<input class="inp" id="rwWord" data-nav autocomplete="off" placeholder="Premier League" maxlength="60"></label></div>
        <p class="tour-note" id="rwHint">Every show on this channel with these words in its title records, now and from every new guide.</p>
        <div class="actions"><button class="btn btn-prime" type="button" data-nav id="rwGo"><span class="rec-dot"></span>Record them</button></div>`;
      icons(); X8.open('recWord');
      const inp = $('#rwWord'), hint = $('#rwHint');
      inp.addEventListener('input', debounce(() => safe(() => {
        const w = normTitle(inp.value); if (w.length < 3) { hint.textContent = 'Every show on this channel with these words in its title records, now and from every new guide.'; return; }
        const n = this.progs(c, w).length;
        hint.textContent = n === 1 ? '1 show in the guide has it now.' : n ? `${n} shows in the guide have it now.` : 'Nothing in the guide has it yet. It records as soon as a show does.';
      }), 250));
      $('#rwGo').onclick = () => {
        const word = inp.value.trim().slice(0, 60), w = normTitle(word);
        if (w.length < 3) { toast('Type at least three letters', 'err', 3000); return; }
        const l = this.all(); if (l.some((r) => r.url === c.url && r.w === w)) { X8.close('recWord'); toast('That word already records on this channel.', 'info', 3500); return; }
        l.push({ id: `w${Date.now().toString(36)}`, url: c.url, ch: c.name, logo: c.logo || '', w, word });
        this.save(l); X8.close('recWord');
        const n = this.scan();
        toast(n ? `Shows with “${word}” on ${c.name} will record (${n} set now).` : `Shows with “${word}” on ${c.name} will record as soon as the guide lists one.`, 'ok', 5500, 'rec');
      };
    },
    html() {
      const l = this.all(); if (!l.length) return '';
      return `<div class="kw-sec"><p class="rec-sec">By a word</p>${l.map((r) => `<div class="rec-row">${r.logo ? `<img src="${esc(r.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-gone>` : ''}<span class="rec-tx"><b>“${esc(r.word)}”</b><small>${esc(r.ch)}</small></span><span class="rec-act"><button class="btn btn-ghost btn-sm" type="button" data-nav data-rwx="${esc(r.id)}"><i data-lucide="x"></i>Stop</button></span></div>`).join('')}</div>`;
    },
  };
  window.MkRecWords = Words;

  /* ---- rename a recording kept in this browser ---- */
  const Ren = {
    ask(id) {
      let l = []; try { l = JSON.parse(localStorage.getItem('mkc:recs') || '[]'); } catch (e) { l = []; }
      const x = Array.isArray(l) && l.find((y) => y && y.id === id); if (!x) return;
      X8.layer('recRen', { label: 'Rename', icon: 'pencil', eyebrow: 'Recording' });
      const b = X8.body('recRen');
      b.innerHTML = `<h3 class="x8-h">Rename recording</h3><div class="rt-form"><label>Name<input class="inp" id="rrName" data-nav autocomplete="off" maxlength="100" value="${esc(x.name || '')}"></label></div>
        <div class="actions"><button class="btn btn-prime" type="button" data-nav id="rrGo"><i data-lucide="check"></i>Save</button></div>`;
      icons(); X8.open('recRen');
      $('#rrGo').onclick = () => {
        const v = $('#rrName').value.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, 100);
        if (!v) { toast('Type a name', 'err', 2500); return; }
        x.name = v; try { localStorage.setItem('mkc:recs', JSON.stringify(l)); } catch (e) { /* storage full */ }
        X8.close('recRen'); safe(() => MkRec.paint(true)); toast('Recording renamed', 'ok', 2000);
      };
    },
  };

  safe(() => {
    if (!window.MkRec) return;
    const pt = MkRec.paint.bind(MkRec);
    MkRec.paint = function () {
      const r = pt.apply(this, arguments);
      safe(() => {
        const b = X8.body('recList'); if (!b || !b.querySelector('.x8-h')) return;
        const old = b.querySelector('.kw-sec'), h = Words.html();
        if (!(old && old.outerHTML.replace(/\s+/g, '') === h.replace(/\s+/g, ''))) {
          if (old) old.remove();
          if (h) {
            const notes = b.querySelectorAll(':scope > p.tour-note'), saved = [...b.querySelectorAll(':scope > p.rec-sec')].find((x) => /^(In this browser|On this device)$/.test(x.textContent.trim())), at = saved || notes[notes.length - 1];
            if (at) at.insertAdjacentHTML('beforebegin', h); else b.insertAdjacentHTML('beforeend', h);
            const empty = b.querySelector(':scope > .empty'); if (empty) empty.remove();
            $$('[data-rwx]', b).forEach((x) => x.addEventListener('click', () => { Words.save(Words.all().filter((y) => y.id !== x.dataset.rwx)); MkRec.paint(true); }));
          }
        }
        $$('[data-rsave]', b).forEach((s) => {
          const act = s.parentElement; if (!act || act.querySelector('[data-rren]')) return;
          s.insertAdjacentHTML('afterend', `<button class="btn btn-ghost btn-sm" type="button" data-nav data-rren="${esc(s.dataset.rsave)}" aria-label="Rename" title="Rename"><i data-lucide="pencil"></i><span class="rr-t">Rename</span></button>`);
          act.querySelector('[data-rren]').addEventListener('click', (e) => Ren.ask(e.currentTarget.dataset.rren));
        });
        icons();
      });
      return r;
    };
    setInterval(() => safe(() => Words.scan()), 10 * 60e3);
    setTimeout(() => safe(() => Words.scan()), 21000);
  });

  // the channel menu: Record shows by a word
  safe(() => {
    const menu = C.menu;
    C.menu = function (c) {
      const r = menu.apply(this, arguments);
      safe(() => {
        if (!window.MkRec || (c && c.stb)) return;
        const b = X8.body('chMenu'), box = b && b.querySelector('.lt-menu'); if (!box || $('[data-act4]', box)) return;
        const at = box.querySelector('[data-act2="rect"]'), html = `<button class="xt-row" type="button" data-nav data-act4="word"><i data-lucide="text-search"></i><span><b>Record shows by a word</b></span></button>`;
        if (at) at.insertAdjacentHTML('afterend', html); else box.insertAdjacentHTML('beforeend', html);
        icons();
        $('[data-act4]', box).addEventListener('click', () => { X8.close('chMenu'); Words.ask(c); });
      });
      return r;
    };
  });

  // Settings › Playback › Live TV
  safe(() => {
    const pb = typeof secById === 'function' && secById('playback'); if (!pb) return;
    const rows = pb.rows;
    pb.rows = () => {
      const l = rows(), i = l.findIndex((x) => x && x.key === 'clockShow');
      const add = [
        { key: 'tvSrc', label: 'Films and series from your TV service', help: 'When your TV service (Xtream login) has a film or episode, it shows in that title’s sources like any other. Adult categories are always left out.', type: 'toggle', get: () => CFG.tvSrc !== false },
        { key: 'recEarly', label: 'Start recordings early', help: 'For recordings set from the guide.', type: 'select', options: [['1', '1 minute'], ['2', '2 minutes'], ['5', '5 minutes'], ['10', '10 minutes'], ['15', '15 minutes']], get: () => String(Pad.early() || 1), set: (v) => setCfg('recEarly', Number(v) || 1) },
        { key: 'recLate', label: 'Keep recording after the end', help: 'Games and live shows often run over.', type: 'select', options: [['2', '2 minutes'], ['5', '5 minutes'], ['10', '10 minutes'], ['15', '15 minutes'], ['30', '30 minutes'], ['60', '1 hour']], get: () => String(Pad.late() || 2), set: (v) => setCfg('recLate', Number(v) || 2) },
      ];
      if (i >= 0) l.splice(i + 1, 0, ...add); else l.push({ group: 'Live TV' }, ...add);
      return l;
    };
  });
})();
