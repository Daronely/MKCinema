
/* 3.13.2 title extras: the original title under the heading (when it differs), a season header with its own poster
   above the episodes, and a "Because you watched …" row on Home after Your Picks. Data from TMDB: the viewer's own key
   when saved, else MKCinema's tmdb-person function (action `extra` from v13, `recs` already there). When the function is
   older or TMDB has nothing, the page simply looks as before. Rollback: localStorage mkc:teOff=1. */
(function () {
  try { if (localStorage.getItem('mkc:teOff') === '1') return; } catch (e) { /* storage blocked: stay on */ }
  const IMG = 'https://image.tmdb.org/t/p/';
  const ttOf = (m) => { const t = String((m && (m.imdb_id || m.id)) || '').split(':')[0]; return /^tt\d{5,10}$/.test(t) ? t : ''; };
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const lang = () => { try { return People.lang(); } catch (e) { return 'en-US'; } };
  const relay = (a, p) => (typeof People !== 'undefined' && People.relay ? People.relay(a, p) : Promise.resolve(null));
  const own = () => { try { return !!TMDB.key(); } catch (e) { return false; } };
  const memo = new Map();
  async function fetchExtra(tt) {
    if (own()) {
      try {
        const f = await TMDB.find(tt), mv = f && (f.movie_results || [])[0], tv = f && (f.tv_results || [])[0];
        if (mv || tv) {
          const k = mv ? 'movie' : 'tv', d = await TMDB.get(`${k}/${(mv || tv).id}`, { language: lang() });
          if (d) return { kind: k, orig: d.original_title || d.original_name || '', olang: d.original_language || '',
            seasons: (d.seasons || []).map((s) => ({ n: s.season_number, name: s.name || '', poster: s.poster_path || '', air: s.air_date || '', eps: s.episode_count || 0, overview: s.overview || '' })) };
        }
      } catch (e) { /* MKCinema's lookup below */ }
    }
    return relay('extra', { tt });
  }
  function extra(tt) {
    if (!memo.has(tt)) {
      const p = fetchExtra(tt).catch(() => null); memo.set(tt, p);
      p.then((v) => { if (!v) setTimeout(() => { if (memo.get(tt) === p) memo.delete(tt); }, 10 * 60e3); });
      if (memo.size > 120) memo.delete(memo.keys().next().value);
    }
    return memo.get(tt);
  }
  const ready = (tt) => { const p = memo.get(tt); return p && p._v; };
  const keep = (tt, p) => p.then((v) => { p._v = v || null; return v; });

  /* ---- original title ---- */
  function origLine(m, x) {
    const box = $('#detailPanel .logo3d'); if (!box || $('#detailPanel .d-orig')) return;
    if (!x || !x.orig || norm(x.orig) === norm(m.name)) return;
    const p = document.createElement('p'); p.className = 'd-orig'; p.setAttribute('translate', 'no'); p.title = x.orig;
    if (/^[a-z]{2}$/.test(x.olang || '')) p.lang = x.olang;
    p.textContent = x.orig; box.after(p);
  }
  /* ---- season header ---- */
  function seasonHead(m, x) {
    const eps = $('#dEps'); if (!eps || D.meta !== m) return;
    let h = $('#dSeasHead');
    const s = x && (x.seasons || []).find((v) => Number(v.n) === Number(D.season));
    if (!s || !s.poster) { if (h) h.hidden = true; return; }
    if (!h) { h = document.createElement('div'); h.id = 'dSeasHead'; h.className = 'd-seas'; eps.before(h); }
    if (h.dataset.k === `${m.id}:${s.n}`) { h.hidden = false; return; }
    h.dataset.k = `${m.id}:${s.n}`; h.hidden = false;
    const y = String(s.air || '').slice(0, 4), nEp = Number(s.eps) || 0;
    const sub = [y, nEp ? (nEp === 1 ? '1 episode' : `${nEp} episodes`) : ''].filter(Boolean).join(' · ');
    const label = s.name || (Number(s.n) === 0 ? 'Specials' : `Season ${s.n}`);
    const ov = CFG.spoilerGuard ? '' : String(s.overview || '').trim();
    h.innerHTML = `<div class="ds-po"><img alt="" decoding="async" loading="lazy" src="${esc(`${IMG}w185${s.poster}`)}"></div><div class="ds-t"><b translate="no">${esc(label)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}${ov ? `<p translate="no">${esc(ov)}</p>` : ''}</div>`;
    const im = h.querySelector('img'); const on = () => im.classList.add('on');
    if (im.complete && im.naturalWidth) on(); else { im.addEventListener('load', on, { once: true }); im.addEventListener('error', () => { h.hidden = true; }, { once: true }); }
  }
  function paint() {
    const m = D.meta, tt = ttOf(m); if (!m || !tt || m._iptv) return;
    const now = ready(tt);
    if (now !== undefined) { origLine(m, now); if (m.type === 'series') seasonHead(m, now); return; }
    keep(tt, extra(tt)).then((x) => { if (D.meta !== m) return; origLine(m, x); if (m.type === 'series') seasonHead(m, x); if (x && (() => { /* 3.20.1 once per title */ let on = true; try { on = localStorage.getItem('mkc:countOnceOff') !== '1'; } catch (e) { /* on */ } const sn = window.__mk3201te = window.__mk3201te || new Set(); if (on && sn.has(tt)) return false; sn.add(tt); return true; })()) { try { Usage.add('feat', `title_extra:${x.orig && norm(x.orig) !== norm(m.name) ? 'orig' : 'same'}`); } catch (e) { /* counts off */ } } });
  }
  if (typeof renderDetail === 'function') {
    const rd = renderDetail;
    renderDetail = function () { const r = rd.apply(this, arguments); try { paint(); } catch (e) { /* page works without it */ } return r; };
  }
  if (typeof Seasons === 'object' && typeof Seasons.swap === 'function') {
    const sw = Seasons.swap;
    Seasons.swap = function () { const r = sw.apply(this, arguments); try { paint(); } catch (e) { /* page works without it */ } return r; };
  }

  /* ---- "Because you watched …" on Home ---- */
  const BYW = { memo: new Map(), job: 0 };
  BYW.anchor = function () {
    let w = {}; try { w = watchedMap(); } catch (e) { return ''; }
    const ids = Object.keys(w).sort((a, b) => w[b] - w[a]);
    for (const id of ids.slice(0, 40)) { const t = ttOf({ id }); if (t) return t; }
    return '';
  };
  BYW.render = async function () {
    const rows = $('#homeRows'); if (!rows) return;
    const old = $('#bywRow'), job = ++this.job;
    let kids = false; try { kids = typeof Seats !== 'undefined' && Seats.kids(); } catch (e) { /* no seats */ }
    const tt = this.anchor();
    if (kids || !tt || (typeof Layout !== 'undefined' && !Layout.shows('picks'))) { if (old) old.remove(); return; }
    if (!this.memo.has(tt)) { const p = relay('recs', { tt, n: '20' }).catch(() => null); this.memo.set(tt, p); p.then((v) => { p._v = v; if (!v) this.memo.delete(tt); }); }
    const pr = this.memo.get(tt), cached = pr._v !== undefined;
    const j = await pr; if (job !== this.job || !rows.isConnected) return;
    const a = j && j.anchor;
    let seen = new Set(); try { seen = Recs.seen(); } catch (e) { /* none */ }
    const list = ((j && j.results) || []).map((x) => { try { return Recs.fromTmdb(x); } catch (e) { return null; } }).filter((m) => m && m.id && m.id !== tt && !seen.has(m.id));
    if (!a || !a.name || list.length < 6) { const o = $('#bywRow'); if (o) o.remove(); return; }
    const sec = rowShell(`Because you watched ${a.name}`, '', { id: 'bywRow' });
    const html = list.map((m) => cardHTML(m)).join('');
    const prev = $('#bywRow');
    if (prev && prev.dataset.k === tt) return; // already there; keep the scroll position
    sec.dataset.k = tt;
    // its place in Home's row order: right after Your Picks (rank 6), so after Top 10 and the top catalogs
    const seriesFirst = (() => { try { return /^series/.test(Layout.get().focus || ''); } catch (e) { return false; } })();
    const rk = (el) => { try { return SimpleHome.rank(el, seriesFirst); } catch (e) { return 20; } };
    const next = [...rows.children].find((el) => el !== prev && el.matches('section, .row, [id]') && rk(el) > 6.5) || null;
    // never push what is on screen down: a fresh answer only goes in when its place is below the screen (else next visit)
    const at = next ? next.getBoundingClientRect().top : rows.getBoundingClientRect().bottom;
    if (!cached && !prev && at < innerHeight) return;
    if (prev) prev.replaceWith(sec); else rows.insertBefore(sec, next);
    fillRail(sec, html);
    try { /* 3.20.1 once per anchor title */ const sn = window.__mk3201by = window.__mk3201by || new Set(); let on1 = true; try { on1 = localStorage.getItem('mkc:countOnceOff') !== '1'; } catch (e) { /* on */ } if (!on1 || !sn.has(tt)) { sn.add(tt); Usage.add('feat', 'byw:shown'); } } catch (e) { /* counts off */ }
  };
  window.MkBecause = BYW;
  if (typeof SimpleHome === 'object' && typeof SimpleHome.rank === 'function') {
    const rank = SimpleHome.rank;
    SimpleHome.rank = function (sec) { return sec && sec.id === 'bywRow' ? 6.5 : rank.apply(this, arguments); };
  }
  if (typeof renderHome === 'function') {
    const rh = renderHome;
    // a known answer goes in at once (before the catalogs arrive, so nothing moves); a new one is asked after Home is drawn
    renderHome = function () { const r = rh.apply(this, arguments); try { const p = BYW.memo.get(BYW.anchor()); if (p && p._v) BYW.render().catch(() => {}); } catch (e) { /* later */ } Promise.resolve(r).then(() => setTimeout(() => BYW.render().catch(() => {}), 50)); return r; };
  }
})();
