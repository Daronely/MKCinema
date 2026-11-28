'use strict';
/* 3.0.1 highest rated */
/* ---------------- 3.0.1 Highest rated: an opt-in order on Movies and Series, for all of it or inside a genre and year ----------------
   A "Sort" choice next to the year on the Movies and Series pages. "Usual order" (the catalog's own order) stays the default and
   is what every visit starts with. "Highest rated" lists films or series by viewer score, best first, with a vote floor so titles
   rated by only a handful of people never top it. The list comes from TMDB (through MKCinema's tmdb-person function, or the viewer's
   own TMDB key when they saved one), follows the genre chip and the year, and keeps going with Load more. Kids seats get family
   titles only. */
const RatedSort = {
  st: { movie: '', series: '' },
  key: (type) => (type === 'series' ? 'series' : 'movie'),
  on(type) { return this.st[this.key(type)] === 'top'; },
  // the genre names catalogs use (Cinemeta's and most others) -> TMDB genres (g) or, where TMDB has no such genre, story keywords (kw)
  MAP: {
    movie: { action: { g: '28' }, adventure: { g: '12' }, animation: { g: '16' }, biography: { kw: '5565' }, comedy: { g: '35' }, crime: { g: '80' },
      documentary: { g: '99' }, drama: { g: '18' }, family: { g: '10751' }, fantasy: { g: '14' }, history: { g: '36' }, horror: { g: '27' },
      music: { g: '10402' }, musical: { g: '10402' }, mystery: { g: '9648' }, romance: { g: '10749' }, 'sci-fi': { g: '878' }, 'science fiction': { g: '878' },
      sport: { kw: '6075' }, sports: { kw: '6075' }, thriller: { g: '53' }, war: { g: '10752' }, western: { g: '37' } },
    series: { action: { g: '10759' }, adventure: { g: '10759' }, 'action & adventure': { g: '10759' }, animation: { g: '16' }, biography: { kw: '5565' },
      comedy: { g: '35' }, crime: { g: '80' }, documentary: { g: '99' }, drama: { g: '18' }, family: { g: '10751' }, fantasy: { g: '10765' },
      history: { kw: '282633' }, horror: { kw: '315058' }, kids: { g: '10762' }, mystery: { g: '9648' }, news: { g: '10763' }, 'reality-tv': { g: '10764' },
      reality: { g: '10764' }, romance: { kw: '9840' }, 'sci-fi': { g: '10765' }, 'sci-fi & fantasy': { g: '10765' }, soap: { g: '10766' },
      sport: { kw: '6075' }, sports: { kw: '6075' }, 'talk-show': { g: '10767' }, talk: { g: '10767' }, 'game-show': { kw: '4325' },
      thriller: { kw: '316362' }, war: { g: '10768' }, 'war & politics': { g: '10768' }, western: { g: '37' } },
  },
  genre(type, name) { return name ? this.MAP[this.key(type)][String(name).trim().toLowerCase()] || null : {}; },
  // the year menu's value (y2024 = that year, d1990 = that decade) as a first and last year
  years(y) { if (!y) return null; const n = Number(y.slice(1)); return y[0] === 'd' ? [n, n + 9] : [n, n]; },
  kids() { try { return typeof Seats !== 'undefined' && Seats.kids && Seats.kids(); } catch (e) { return false; } },
  /* ---- the choice, next to the year menu ---- */
  bar(type) {
    const c = document.getElementById('discCatalog'); if (!c) return;
    const after = document.getElementById('discYear') || c;
    let s = document.getElementById('discSort');
    if (!s) {
      after.insertAdjacentHTML('afterend', `<select class="sel" id="discSort" data-nav aria-label="Sort"><option value="">Usual order</option><option value="top">Highest rated</option></select>`);
      s = document.getElementById('discSort');
      s.addEventListener('change', () => { this.st[this.key(S.disc.type)] = s.value; renderDiscover(S.disc.type); });
    } else if (s.previousElementSibling !== after) after.after(s);
    s.value = this.on(type) ? 'top' : ''; s.classList.toggle('on', this.on(type));
  },
  head(type) {
    const D = S.disc, hub = document.getElementById('hubTop'), rows = document.getElementById('mvhRows'), all = document.querySelector('#view-discover .mvh-all');
    if (hub) hub.hidden = true;
    if (rows) rows.hidden = true;
    if (!all) return;
    const y = YearF.get(type), what = [D.genre, y ? Top10.yearWords(y) : ''].filter(Boolean).join(' ');
    all.hidden = false;
    all.innerHTML = `<h2>Highest rated</h2><small>${what ? `${esc(what)} · ` : ''}<span>Best viewer scores first. Titles with only a few votes are left out.</span></small>`;
  },
  /* ---- one page of the ranked list (20 titles) ---- */
  q(kind, gm, y) {
    const q = { kind, n: '20', sort: 'top', era: '1' };
    if (gm.g) q.g = gm.g;
    if (gm.kw) q.kw = gm.kw;
    const yr = this.years(y); if (yr) { q.yf = String(yr[0]); q.yt = String(yr[1]); }
    if (this.kids()) q.fam = '1';
    return q;
  },
  // the same list straight from TMDB, for viewers who saved their own TMDB key (mirrors tmdb-person v10's discover)
  async direct(p, page) {
    const kind = p.kind, lang = (() => { try { return People.lang(); } catch (e) { return 'en-US'; } })();
    const q = { language: lang, include_adult: 'false', page: String(page), sort_by: 'vote_average.desc' };
    if (p.g) q.with_genres = p.g;
    if (p.kw) q.with_keywords = p.kw;
    if (kind === 'tv') q.without_genres = ['10767', '10763', '10766', '10764', '10762'].filter((x) => x !== p.g).join(',');
    const dk = kind === 'tv' ? 'first_air_date' : 'primary_release_date';
    if (p.yf) { q[`${dk}.gte`] = `${p.yf}-01-01`; q[`${dk}.lte`] = `${p.yt}-12-31`; }
    if (p.fam && kind === 'movie') { q.certification_country = 'US'; q['certification.lte'] = 'PG'; }
    q['vote_count.gte'] = this.floor(kind, !!p.kw, p.yf ? Number(p.yt) - Number(p.yf) : 99);
    const j = await TMDB.get(`discover/${kind}`, q);
    const rows = ((j && j.results) || []).filter((x) => x && !x.adult).slice(0, 20);
    const ids = await Promise.all(rows.map((x) => TMDB.get(`${kind}/${x.id}/external_ids`).catch(() => null)));
    return rows.map((x, i) => ({ ...x, kind, imdb_id: (ids[i] && ids[i].imdb_id) || '' })).filter((x) => /^tt\d{5,10}$/.test(x.imdb_id));
  },
  // fewest votes a title needs: high for the whole catalog, lower for one year or decade (a year has far fewer votes to go round)
  floor(kind, kw, span) {
    if (span < 1) return kind === 'tv' ? '100' : '300';
    if (span < 10) return kind === 'tv' ? '150' : '500';
    return kind === 'tv' ? (kw ? '200' : '700') : (kw ? '600' : '2000');
  },
  async page(p, page) {
    if (typeof TMDB !== 'undefined' && TMDB.key && TMDB.key()) return this.direct(p, page);
    const j = await MetaBackup.relay('discover', { ...p, page: String(page) });
    if (!j) throw new Error('No connection to the ratings list');
    return (j.results || []).map((x) => ({ ...x, kind: p.kind }));
  },
  GN: { 28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime', 99: 'Documentary', 18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History', 27: 'Horror',
    10402: 'Music', 9648: 'Mystery', 10749: 'Romance', 878: 'Sci-Fi', 53: 'Thriller', 10752: 'War', 37: 'Western', 10759: 'Action', 10765: 'Sci-Fi', 10768: 'War', 10762: 'Kids',
    10764: 'Reality-TV', 10767: 'Talk-Show', 10766: 'Soap', 10763: 'News' },
  meta(x, type) {
    const img = 'https://image.tmdb.org/t/p/', d = String(x.release_date || x.first_air_date || '');
    return { id: x.imdb_id, type, name: x.title || x.name || '', poster: x.poster_path ? `${img}w342${x.poster_path}` : '', background: x.backdrop_path ? `${img}w1280${x.backdrop_path}` : '',
      releaseInfo: d.slice(0, 4), year: d.slice(0, 4), description: x.overview || '',
      genres: [...new Set((x.genre_ids || []).map((g) => this.GN[g]).filter(Boolean))], _score: Number(x.vote_average) || 0, _votes: Number(x.vote_count) || 0 };
  },
  card(m) {
    const sc = m._score ? `<span class="badge-r rs-sc" title="Viewer score"><i><svg class="st-ic" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.4L12 17.4l-5.8 3 1.1-6.4L2.6 9.4l6.5-.9z"/></svg></i>${m._score.toFixed(1)}</span>` : '';
    return cardHTML(m).replace('<div class="layer l2">', `<div class="layer l2">${sc}`);
  },
  async load(fresh) {
    const D = S.disc; if (D.loading && !fresh) return; D.loading = true; const token = ++D.token;
    const more = document.getElementById('discMore'), grid = document.getElementById('discGrid'); if (more) more.hidden = true;
    const type = this.key(D.type), kind = type === 'series' ? 'tv' : 'movie';
    try {
      if (fresh) { D.rp = 0; D.done = false; grid.dataset.ax = 'poster'; }
      const gm = this.genre(type, D.genre);
      if (!gm) { grid.innerHTML = `<div class="empty">${esc(`Highest rated is not ready for ${D.genre} yet. Pick another genre, or Usual order.`)}</div>`; D.done = true; return; }
      const p = this.q(kind, gm, YearF.get(type));
      const seen = new Set(fresh ? [] : [...grid.querySelectorAll('[data-card]')].map((c) => c.dataset.id));
      const add = [];
      // two pages at a time (40 titles), the way the catalog grid fills a screen
      for (let k = 0; k < 2 && !D.done && D.rp < 25; k++) {
        const l = await this.page(p, ++D.rp); if (token !== D.token) return;
        let fresh2 = 0;
        l.forEach((x) => { const m = this.meta(x, type); if (m.id && !seen.has(m.id)) { seen.add(m.id); fresh2++; if (Top10.kidOk(m)) add.push(m); } });
        // an empty page, or one that only repeats (a function without paging), is the end of the list
        if (!l.length || !fresh2) D.done = true;
      }
      if (D.rp >= 25) D.done = true;
      if (fresh) grid.innerHTML = '';
      grid.insertAdjacentHTML('beforeend', add.map((m) => this.card(m)).join(''));
      if (!grid.querySelector('[data-card]')) grid.innerHTML = `<div class="empty">${esc('Nothing rated here yet. Try another year or genre.')}</div>`;
      if (more) more.hidden = !!D.done;
      icons();
      if (typeof queueWall === 'function') queueWall();
    } catch (e) {
      if (token === D.token) {
        if (fresh) grid.innerHTML = '';
        grid.insertAdjacentHTML('beforeend', `<div class="empty">${esc('The highest rated list did not load. Check your connection and try again.')} <button class="btn btn-ghost btn-sm" type="button" data-nav id="rsRetry">Try again</button></div>`);
        const b = document.getElementById('rsRetry'); if (b) b.onclick = () => { b.parentElement.remove(); D.loading = false; if (fresh) D.rp = 0; else D.rp = Math.max(0, (D.rp || 1) - 1); this.load(fresh); };
      }
    } finally { if (token === D.token) D.loading = false; }
  },
  init() {
    if (typeof renderDiscover !== 'function' || typeof loadDiscover !== 'function') return;
    const rd = renderDiscover, ld = loadDiscover;
    renderDiscover = function (type) {
      try { RatedSort.bar(type); } catch (e) { console.warn('rated bar', e); }
      const r = rd.apply(this, arguments);
      try { const t = S.disc.type, all = document.querySelector('#view-discover .mvh-all'); RatedSort.bar(t); if (all) all.classList.toggle('rs-on', RatedSort.on(t)); if (RatedSort.on(t)) RatedSort.head(t); } catch (e) { console.warn('rated head', e); }
      return r;
    };
    loadDiscover = function (cat, fresh) {
      return cat && RatedSort.on(S.disc.type) ? RatedSort.load(fresh) : ld.apply(this, arguments);
    };
    COMMANDS.push({ label: 'Highest rated films', icon: 'star', run: () => { RatedSort.st.movie = 'top'; go('movie'); } },
      { label: 'Highest rated series', icon: 'star', run: () => { RatedSort.st.series = 'top'; go('series'); } });
  },
};
RatedSort.init();
