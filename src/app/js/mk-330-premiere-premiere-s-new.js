
/* 3.3.0 Premiere: MKCinema's new look (TV first; phones, tablets and computers follow in the same release).
   Home: the picture fills the screen and follows the highlighted title (built on Spotlight Home); the rows rise under a
   header that keeps the title's name, scores, best source and cast in view; a film-strip marker shows where you are.
   Title pages: full screen, with a scores line, the best source found, the cast with their faces, and the smaller actions
   as round buttons. After a while without a press, Home plays the highlighted title's trailer, silent, with nothing over it.
   Its CSS only applies under html.pv. */
const Premiere = {
  IDLE: 12000, TOP: 250, HERO: 440,
  cast: new Map(), shown: new Set(), idleT: 0, castT: 0, heroTok: 0,
  // the new look is the only look. The old layout stays in the file for one release, reachable only by support
  // (localStorage mkc:uiOld = 1), so a TV model that breaks can be fixed without an emergency build.
  on() { let old = false; try { old = localStorage.getItem('mkc:uiOld') === '1'; } catch (e) { old = false; } return !old; },
  // the parts made for a remote: the header that follows the highlight, the row marker, the idle trailer
  tv() { return this.on() && typeof IS_TV !== 'undefined' && IS_TV; },
  de: document.documentElement,
  tt(m) { const i = String((m && (m.imdb_id || m.id)) || '').split(':')[0]; return /^tt\d{5,10}$/.test(i) ? i : ''; },
  apply() {
    const on = this.on(), de = this.de;
    de.classList.toggle('pv', on);
    de.classList.toggle('pv-web', on && !this.tv());
    de.classList.toggle('pv-nums', on && !!CFG.pvRowNums);
    this.view();
    if (!on) { de.classList.remove('pv-rows', 'pv-tall'); this.away(null); this.stopTrailer(); }
    try { Spot.apply(); } catch (e) { /* Spotlight is optional */ }
    if (on && S.hero && S.hero.length) try { this.heroExtras(); } catch (e) { /* extras are optional */ }
    if (on && !$('#detail').hidden) try { this.decorate(); } catch (e) { /* extras are optional */ }
  },
  view() {
    this.de.classList.toggle('pv-home', this.on() && S.view === 'home');
    // computers, tablets, phones: the picture starts at the very top of the screen, under the floating menu
    if (this.on() && !this.tv() && S.view === 'home') requestAnimationFrame(() => {
      const v = document.getElementById('view-home'); if (!v) return;
      this.de.style.setProperty('--pv-lift', `${Math.max(0, Math.round(v.getBoundingClientRect().top + scrollY))}px`);
    });
  },
  // ---------- Home ----------
  rows() { const h = document.getElementById('homeRows'); return h ? [...h.children].filter((x) => x.querySelector('[data-nav], .card')) : []; },
  marked: new Set(),
  // everything above the highlighted block steps out of the way, so nothing shows through the header
  away(el, line) {
    // read every position first, then change classes once: mixing reads and writes makes slow TVs lay the page out again and again
    const next = new Set(), view = document.getElementById('view-home');
    if (el && view) {
      let node = el;
      while (node && node !== view && node.parentElement) {
        const par = node.parentElement;
        for (const c of par.children) {
          if (c === node || c.id === 'hero' || c.contains(el)) continue;
          if (c.getBoundingClientRect().bottom <= line + 2) next.add(c);
        }
        node = par;
      }
    }
    this.marked.forEach((x) => { if (!next.has(x)) x.classList.remove('pv-away'); });
    next.forEach((x) => { if (!this.marked.has(x)) x.classList.add('pv-away'); });
    this.marked = next;
  },
  strip(cur) {
    let s = document.getElementById('pvStrip');
    if (!s) { s = document.createElement('div'); s.id = 'pvStrip'; s.setAttribute('aria-hidden', 'true'); document.body.appendChild(s); }
    const rows = this.rows(), n = rows.length, at = rows.indexOf(cur); if (at < 0) { s.innerHTML = ''; return; }
    const from = Math.max(0, Math.min(at - 5, n - 12)), to = Math.min(n, from + 12);
    let h = ''; for (let i = from; i < to; i++) h += `<i${i === at ? ' class="cur"' : ''}></i>`;
    s.innerHTML = h;
    if (CFG.pvRowNums) {
      rows.forEach((r) => { const o = r.querySelector('.pv-of'); if (o) o.remove(); });
      const t = cur.querySelector('.row-title'); if (t) { const o = document.createElement('span'); o.className = 'pv-of'; o.textContent = `Row ${at + 1} of ${n}`; t.appendChild(o); }
    }
  },
  // the banner's round Watchlist button shows whether the title on screen is saved (a check) or not (a plus)
  ICO_PLUS: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg>',
  ICO_CHECK: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
  pillSync(m) {
    const b = document.querySelector('#ezbHeroPill button'); if (!b || !m || typeof inWatchlist !== 'function') return;
    const on = inWatchlist(m.id), want = on ? 'on' : 'off'; if (b.dataset.pvWl === want && b.dataset.pvId === m.id) return;
    b.dataset.pvWl = want; b.dataset.pvId = m.id; b.innerHTML = on ? this.ICO_CHECK : this.ICO_PLUS;
    b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.setAttribute('aria-label', on ? 'In watchlist' : 'Watchlist'); b.dataset.tip = on ? 'In watchlist' : 'Watchlist';
  },
  // ---------- picture framing ----------
  // A wide picture in a narrower box (a phone held upright, the TV's title page) only shows a slice of itself. Instead of
  // always the middle slice, the slice with the most going on (faces, people, colour, detail) is shown, so a person
  // standing at one side is not cut off. A small copy of the picture is read once; the answer is kept on the device.
  Focus: {
    map: null, wait: new Map(),
    load() { if (this.map) return; this.map = new Map(); try { const o = JSON.parse(localStorage.getItem('mkc:pvFocus') || '{}'); Object.keys(o).forEach((k) => this.map.set(k, o[k])); } catch (e) { /* none yet */ } },
    keep() { try { const o = {}; [...this.map.entries()].slice(-300).forEach(([k, v]) => { o[k] = v; }); localStorage.setItem('mkc:pvFocus', JSON.stringify(o)); } catch (e) { /* storage full or blocked */ } },
    key(u) { return String(u || '').replace(/^https?:\/\//, '').replace(/\/t\/p\/[a-z0-9]+\//, '/t/p/').replace(/\/(small|medium|large)\//, '/'); },
    small(u) { return /image\.tmdb\.org\/t\/p\//.test(u) ? u.replace(/\/t\/p\/[a-z0-9]+\//, '/t/p/w300/') : /images\.metahub\.space\/background\//.test(u) ? u.replace(/\/background\/[a-z]+\//, '/background/small/').replace('//images.metahub.space/', '//live.metahub.space/') /* 3.5.4 the redirect has no CORS header */ : u; },
    read(img) {
      const W = 96, H = Math.max(24, Math.round(W * img.naturalHeight / img.naturalWidth));
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data, L = new Float32Array(W * H), col = new Float32Array(W);
      for (let i = 0; i < W * H; i++) L[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
      for (let y = 1; y < H - 1; y++) {
        const wy = Math.max(0, 1 - Math.abs(y / H - 0.42) * 1.2);
        for (let x = 1; x < W - 1; x++) {
          const i = y * W + x, r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2], gx = L[i + 1] - L[i - 1], gy = L[i + W] - L[i - W];
          const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
          const skin = r > 95 && gg > 40 && b > 20 && r > gg && r > b && r - Math.min(gg, b) > 15 && Math.abs(r - gg) > 15 && mx - mn > 15 ? 1 : 0;
          col[x] += wy * (Math.sqrt(gx * gx + gy * gy) * 0.6 + skin * 60 + (L[i] > 40 ? 6 : 0));
        }
      }
      // the column weights are kept in 24 steps with the picture's shape; the slice is chosen per box later
      const out = []; for (let k = 0; k < 24; k++) { let s = 0; for (let x = k * 4; x < k * 4 + 4; x++) s += col[x]; out.push(Math.round(s)); }
      return { a: +(img.naturalWidth / img.naturalHeight).toFixed(3), c: out };
    },
    get(u) {
      this.load(); const k = this.key(u); if (this.map.has(k)) return Promise.resolve(this.map.get(k));
      if (this.wait.has(k)) return this.wait.get(k);
      const pr = new Promise((res) => {
        const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async';
        im.onload = () => { let v = null; try { v = this.read(im); } catch (e) { v = null; } if (v) { this.map.set(k, v); this.keep(); } this.wait.delete(k); res(v); };
        im.onerror = () => { this.wait.delete(k); res(null); };
        im.src = this.small(u);
      });
      this.wait.set(k, pr); return pr;
    },
    pos(v, boxA) {
      const frac = boxA / v.a; if (!(frac < 0.92)) return null;
      const n = v.c.length, w = Math.max(1, Math.round(n * frac)); let best = -1, at = 0, s = 0;
      for (let x = 0; x < w; x++) s += v.c[x];
      for (let x = 0; x + w <= n; x++) { if (x) s += v.c[x + w - 1] - v.c[x - 1]; if (s > best) { best = s; at = x; } }
      return n - w > 0 ? at / (n - w) : 0.5;
    },
    // only tall boxes (phones, tablets held upright) crop the sides; wide screens skip the picture reads
    wide() { return innerWidth >= innerHeight; },
    fit(img) {
      if (!img || !img.getAttribute || this.wide()) return; const u = img.currentSrc || img.src; if (!u || /^data:/.test(u)) return;
      const go = (v) => {
        if (!v || !img.isConnected || (img.currentSrc || img.src) !== u) return;
        const r = img.getBoundingClientRect(); if (!r.width || !r.height) return;
        const x = this.pos(v, r.width / r.height);
        img.style.objectPosition = x == null ? '' : `${Math.round(x * 100)}% top`;
      };
      this.load(); const k = this.key(u);
      if (this.map.has(k)) go(this.map.get(k)); else this.get(u).then(go);
      if (!img.dataset.pvFit) { img.dataset.pvFit = '1'; img.addEventListener('load', () => this.fit(img)); }
    },
  },
  // the banner label: new titles get a badge with MKCinema's own "new" icon; other titles show none
  NEW_ICO: '<svg class="pv-new" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7 3v18M17 3v18"/><path d="M12 7.6l1.2 3.2 3.2 1.2-3.2 1.2-1.2 3.2-1.2-3.2-3.2-1.2 3.2-1.2z" fill="currentColor" stroke="none"/></svg>',
  eyebrow(e) {
    if (!e || !this.on()) return;
    const isNew = !!e.querySelector('[data-lucide="sparkles"], svg.lucide-sparkles');
    if (isNew) { e.querySelectorAll('[data-lucide], svg.lucide').forEach((x) => x.remove()); if (!e.querySelector('.pv-new')) e.insertAdjacentHTML('afterbegin', this.NEW_ICO); }
    else if (!e.querySelector('.pv-new')) e.classList.remove('pv-isnew');
    if (isNew) e.classList.add('pv-isnew');
  },
  // a banner button is hidden while the rows are up: the banner comes back first, so the button can take the highlight
  before(el) {
    if (!this.tv() || !el || !el.closest || S.view !== 'home' || !this.de.classList.contains('pv-rows')) return;
    if (el.closest('#hero') || el.closest('.dock-wrap')) { this.de.classList.remove('pv-rows', 'pv-tall'); this.away(null); scrollTo({ top: 0, behavior: 'auto' }); }
  },
  focused(el) {
    if (!this.tv() || !el) return;
    if (S.view !== 'home') { this.deep(el); return; }
    const de = this.de, view = document.getElementById('view-home');
    if (el.closest('#hero') || el.closest('.dock-wrap')) {
      this.poke();
      if (de.classList.contains('pv-rows') || scrollY > 0) { de.classList.remove('pv-rows', 'pv-tall'); this.away(null); scrollTo({ top: 0, behavior: 'auto' }); }
      return;
    }
    if (!view || !view.contains(el)) return;
    this.poke();
    de.classList.add('pv-rows');
    // the part to line up: a row's title and its posters, or the innermost block around the highlight
    const h = document.getElementById('homeRows'), rail = el.closest('.rail');
    let block = rail || el.closest('#homeRows section, #homeRows .row') || el;
    if (!h.contains(block) && block === el) { while (block.parentElement && block.parentElement !== view) block = block.parentElement; }
    const head = rail && rail.parentElement ? rail.parentElement.querySelector(':scope > .row-head') : null;
    const rb = block.getBoundingClientRect(), hb = head && head.getBoundingClientRect();
    // its height runs to the bottom of the highlighted poster (rails carry extra room under them)
    const top = hb ? Math.min(hb.top, rb.top) : rb.top, bottom = rail ? Math.min(rb.bottom, el.getBoundingClientRect().bottom + 12) : rb.bottom;
    const r = { top, height: bottom - top }, avail = innerHeight - this.TOP;
    if (r.height > avail + 8) {
      // a block taller than the space under the header (a big promo): the header steps aside and the item is centred
      de.classList.add('pv-tall');
      const e = el.getBoundingClientRect(); scrollTo({ top: Math.max(0, scrollY + e.top - (innerHeight - e.height) / 2), behavior: 'auto' });
      this.away(el, 0);
    } else {
      de.classList.remove('pv-tall');
      scrollTo({ top: Math.max(0, scrollY + r.top - this.TOP), behavior: 'auto' });
      this.away(el, this.TOP);
    }
    const sec = h.contains(el) ? [...h.children].find((k) => k.contains(el)) : null;
    if (sec) this.strip(sec);
  },
  // the scores line, the best source we already know of, and the cast's faces under the title
  async scores(m, box) {
    if (!box) return; box.innerHTML = ''; const tok = box._sc = (box._sc || 0) + 1; /* 3.5.9 tv steady */
    const out = [];
    if (m.imdbRating) out.push(`<span class="pv-rate" title="IMDb"><img src="rate/imdb.svg" alt="IMDb">${esc(String(m.imdbRating))}</span>`);
    box.innerHTML = out.join('');
    if (typeof RateBadges !== 'object') return;
    const o = await RateBadges.get(m).catch(() => ({}));
    if (!box.isConnected || box.dataset.id !== m.id || box._sc !== tok) return;
    const more = RateBadges.ORDER.filter((k) => o[k]).map((k) => `<span class="pv-rate" title="${esc(RateBadges.NAME[k])}"><img src="rate/${k}.svg" alt="${esc(RateBadges.NAME[k])}">${esc(String(o[k]))}</span>`);
    if (more.length) box.insertAdjacentHTML('beforeend', more.join(''));
  },
  tech(m, box) {
    if (!box) return;
    let q = ''; try { q = engine.qualityCache.get(baseIdOf(m.id)) || ''; } catch (e) { q = ''; }
    const parts = String(q).split(' · ').filter(Boolean);
    box.innerHTML = parts.length ? `<span class="pv-lbl">Best stream found</span>${parts.map((p, i) => `<span class="pv-badge${i === 0 && p === '4K' ? ' k' : ''}" translate="no">${esc(p === 'DV' ? 'Dolby Vision' : p)}</span>`).join('')}` : '';
  },
  people(m) {
    const tt = this.tt(m); if (!tt || typeof People !== 'object') return Promise.resolve([]);
    if (!this.cast.has(tt)) {
      const p = (People.castCache.get(tt) || People.api('cast', { tt })).then((j) => (j && j.people) || []).catch(() => { this.cast.delete(tt); return []; });
      if (!People.castCache.has(tt)) People.castCache.set(tt, p.then((people) => ({ people })));
      this.cast.set(tt, p);
    }
    return this.cast.get(tt).then((l) => l.filter((x) => x && x.character !== undefined && x.name));
  },
  face(x, size) { return x.profile_path ? `${People.IMG}${size}${x.profile_path}` : ''; },
  async faces(m, box) {
    if (!box) return; box.innerHTML = '';
    const list = (await this.people(m)).slice(0, 12);
    if (!box.isConnected || box.dataset.id !== m.id || !list.length) return;
    const top = list.filter((x) => x.profile_path).slice(0, 4), names = list.slice(0, 2).map((x) => `<b translate="no">${esc(x.name)}</b>`);
    const more = list.length - 2;
    box.innerHTML = `${top.length ? `<span class="pv-faces">${top.map((x) => `<img src="${esc(this.face(x, 'w92'))}" alt="" decoding="async" loading="lazy">`).join('')}</span>` : ''}<span class="pv-names">${names.join(', ')}${more > 0 ? ` <span>and ${more} more</span>` : ''}</span>`;
  },
  heroExtras() {
    const m = S.hero[S.heroIdx], meta = document.getElementById('heroMeta'); if (!m || !meta) return;
    let r = document.getElementById('pvHeroRates');
    if (!r) {
      meta.insertAdjacentHTML('afterend', '<div class="pv-rates" id="pvHeroRates"></div><div class="pv-tech" id="pvHeroTech"></div>');
      const slot = document.querySelector('#hero .hero-desc-slot') || document.getElementById('heroDesc');
      if (slot) slot.insertAdjacentHTML('afterend', '<div class="pv-cast" id="pvHeroCast"></div>');
      r = document.getElementById('pvHeroRates');
    }
    try { document.querySelectorAll('#heroBg img').forEach((im) => this.Focus.fit(im)); if (!this.Focus.wide()) { const ah = () => (S.hero || []).slice(0, 8).forEach((x) => { const u = x && (x.background || x.bg); if (u) this.Focus.get(u); }); /*mk-321-fb*/ if (window.MkRow1 && !MkRow1.ok('focusAheadLate')) { if (!this.fq1) { this.fq1 = 1; MkRow1.then(() => { this.fq1 = 0; ah(); }); } } else ah(); } } catch (e) { /* framing is optional */ }
    this.pillSync(m);
    const tech = document.getElementById('pvHeroTech'), cast = document.getElementById('pvHeroCast');
    [r, tech, cast].forEach((b) => { if (b) b.dataset.id = m.id; });
    this.scores(m, r); this.tech(m, tech);
    // the cast is looked up only once the highlight rests on a title, so moving along a row asks nothing
    if (cast) { cast.innerHTML = ''; clearTimeout(this.castT); const tok = ++this.heroTok; this.castT = setTimeout(() => { if (tok === this.heroTok) this.faces(m, cast); }, 900); }
  },
  // ---------- title pages ----------
  ICO: ['dRate', 'dLine', 'dLists', 'dArt', 'dShare', 'dDl', 'dSplit', 'dShuffle'],
  decorate() {
    if (!this.on()) return;
    const panel = document.getElementById('detailPanel'), m = D.meta; if (!panel || !m) return;
    const body = panel.querySelector('.d-hero > .d-body'), line = body && body.querySelector('.metaline'); if (!line) return;
    if (!body.querySelector('.pv-rates')) {
      line.insertAdjacentHTML('afterend', `<div class="pv-rates" data-id="${esc(m.id)}"></div><div class="pv-tech" data-id="${esc(m.id)}"></div><p class="pv-desc"></p>`);
    }
    const rates = body.querySelector('.pv-rates'), tech = body.querySelector('.pv-tech'), desc = body.querySelector('.pv-desc');
    if (rates.dataset.id !== m.id || !rates.dataset.done) { rates.dataset.id = m.id; rates.dataset.done = '1'; this.scores(m, rates); }
    tech.dataset.id = m.id; this.tech(m, tech);
    const d = panel.querySelector('.d-grid .d-desc'); desc.textContent = d ? d.textContent : (m.description || '');
    // the smaller actions: round, named when highlighted
    body.querySelectorAll('.actions > .btn').forEach((b) => {
      const small = this.ICO.includes(b.id) || b.tagName === 'A';
      if (!small) return;
      const name = (b.getAttribute('aria-label') || b.textContent || '').trim(); if (!name) return;
      b.classList.add('pv-ico'); b.dataset.pvName = name; if (!b.getAttribute('aria-label')) b.setAttribute('aria-label', name);
    });
    this.castRow(m, panel);
    try { this.Focus.fit(panel.querySelector('.d-hero > img.bg')); } catch (e) { /* framing is optional */ }
  },
  async castRow(m, panel) {
    const more = panel.querySelector('#dMore'), host = more ? more.parentElement : panel.querySelector('.d-body:not(.d-hero .d-body)');
    if (!host || panel.querySelector('.pv-castsec[data-id="' + CSS.escape(m.id) + '"]')) return;
    panel.querySelectorAll('.pv-castsec').forEach((x) => x.remove());
    const list = (await this.people(m)).slice(0, 16);
    if (!list.length || D.meta !== m || !panel.isConnected || panel.querySelector('.pv-castsec')) return;
    const ini = (n) => String(n || '').split(/\s+/).map((w) => w[0] || '').slice(0, 2).join('').toUpperCase();
    const sec = document.createElement('section'); sec.className = 'pv-castsec'; sec.dataset.id = m.id;
    sec.innerHTML = `<h3 class="sec-title">Cast</h3><div class="pv-people">${list.map((x) => `<button class="pv-person" type="button" data-nav data-pvp="${esc(x.name)}"><span class="pv-ph">${x.profile_path ? `<img src="${esc(this.face(x, 'w185'))}" alt="" decoding="async" loading="lazy">` : `<span translate="no">${esc(ini(x.name))}</span>`}</span><b translate="no">${esc(x.name)}</b>${x.character ? `<small translate="no">${esc(x.character)}</small>` : ''}</button>`).join('')}</div>`;
    const at = panel.querySelector('#dMore'); if (at) at.before(sec); else host.appendChild(sec);
    sec.querySelectorAll('[data-pvp]').forEach((b) => { b.onclick = () => People.open(b.dataset.pvp, 'cast'); });
    if (typeof icons === 'function') icons();
  },
  // other pages: the header steps aside while the highlight is in the page, so it never sits on a row's title
  deep(el) {
    const de = this.de, page = el.closest('section.view');
    if (!page || el.closest('.dock-wrap')) { de.classList.remove('pv-deep'); return; }
    const block = el.closest('section.row, .row, .rail') || el, r = block.getBoundingClientRect();
    if (r.top < 12 && r.height < innerHeight - 24) scrollTo({ top: Math.max(0, scrollY + r.top - 12), behavior: 'auto' });
    // at the top of the page the header has room and stays; once the page moves it steps aside
    de.classList.toggle('pv-deep', scrollY > 24);
  },
  // ---------- idle trailer ----------
  poke() {
    clearTimeout(this.idleT);
    if (!this.tv() || this.de.classList.contains('pv-trail')) return;
    this.idleT = setTimeout(() => this.idle(), this.IDLE);
  },
  allowed() {
    return this.tv() && CFG.pvTrailer !== false && !CFG.reduceMotion
      && !matchMedia('(prefers-reduced-motion: reduce)').matches && S.view === 'home' && !document.body.classList.contains('layer-open')
      && $('#player').hidden && $('#detail').hidden && !engine.offline && /^https?:$/.test(location.protocol) && CFG.trailerMode !== 'link' && !document.hidden;
  },
  async idle() {
    if (!this.allowed()) return;
    const a = document.activeElement; if (!a || !(a.closest('#hero') || a.closest('#homeRows'))) return;
    const m = S.hero[S.heroIdx]; if (!m || this.shown.has(m.id)) return;
    let full = m;
    if (!(m.trailerStreams || []).length && !(m.trailers || []).length) { try { full = { ...m, ...((await engine.fetchMeta(m.type, m.id)) || {}) }; } catch (e) { full = m; } }
    if (!this.allowed() || S.hero[S.heroIdx] !== m) return;
    let apple = null;
    if (m.type === 'movie' && typeof AppleTrailer === 'object') apple = await Promise.race([AppleTrailer.find(full), sleep(2500).then(() => null)]).catch(() => null);
    const yt = ((full.trailerStreams || [])[0] || {}).ytId || ((full.trailers || [])[0] || {}).source || '';
    if (!this.allowed() || S.hero[S.heroIdx] !== m || (!apple && !/^[\w-]{6,20}$/.test(yt))) return;
    this.shown.add(m.id); this.trName = m.name || ''; this.play(apple, /^[\w-]{6,20}$/.test(yt) ? yt : '');
  },
  async play(apple, yt) {
    let box = document.getElementById('pvTrail');
    if (!box) { box = document.createElement('div'); box.id = 'pvTrail'; box.setAttribute('aria-hidden', 'true'); document.body.appendChild(box); }
    this.de.classList.add('pv-trail'); const tok = this.trTok = (this.trTok || 0) + 1;
    const fadeIn = () => { if (tok === this.trTok) this.de.classList.add('pv-trail-in'); };
    if (apple) {
      box.innerHTML = `<video muted playsinline autoplay preload="auto" src="${esc(apple.u)}"></video><span class="pv-tsrc"><b>${esc(this.trName || '')}</b>Trailer</span>`;
      const v = box.querySelector('video'); v.muted = true;
      // a file this TV can't play falls back to the YouTube trailer, when the title has one
      const fail = () => { if (tok !== this.trTok) return; if (yt) this.play(null, yt); else this.stopTrailer(); };
      v.addEventListener('playing', fadeIn, { once: true }); v.addEventListener('ended', () => this.stopTrailer(), { once: true }); v.addEventListener('error', fail, { once: true });
      v.play().catch(fail);
      return;
    }
    box.innerHTML = `<div id="pvTrailYt"></div><span class="pv-tsrc"><b>${esc(this.trName || '')}</b>Trailer</span>`;
    try {
      const YT = await loadYouTubeApi(); if (tok !== this.trTok) return;
      this.yt = new YT.Player('pvTrailYt', {
        host: 'https://www.youtube-nocookie.com', videoId: yt, width: '100%', height: '100%',
        playerVars: { autoplay: 1, mute: 1, controls: 0, disablekb: 1, fs: 0, rel: 0, playsinline: 1, iv_load_policy: 3, cc_load_policy: 0, origin: location.origin, widget_referrer: location.origin },
        events: {
          onReady: (e) => { try { e.target.mute(); e.target.playVideo(); } catch (err) { /* autoplay may be refused */ } },
          onStateChange: (e) => { if (e.data === 1) fadeIn(); if (e.data === 0) this.stopTrailer(); },
          onError: (e) => { this.lastErr = e && e.data; this.stopTrailer(); },
        },
      });
    } catch (e) { this.stopTrailer(); }
  },
  stopTrailer() {
    this.trTok = (this.trTok || 0) + 1;
    const de = this.de; if (!de.classList.contains('pv-trail')) return;
    de.classList.remove('pv-trail-in');
    setTimeout(() => {
      if (de.classList.contains('pv-trail-in')) return;
      de.classList.remove('pv-trail');
      try { if (this.yt && this.yt.destroy) this.yt.destroy(); } catch (e) { /* gone */ }
      this.yt = null; const b = document.getElementById('pvTrail'); if (b) b.innerHTML = '';
    }, 480);
  },
  // ---------- Settings › Appearance ----------
  settings() {
    const ap = typeof secById === 'function' && secById('appearance'); if (!ap || !IS_TV) return;
    const rows = ap.rows;
    ap.rows = () => {
      const r = typeof rows === 'function' ? rows() : rows;
      const at = r.findIndex((x) => x && x.group === 'Layout');
      const add = [{ group: 'Home' }];
      add.push(
        { key: 'pvTrailer', label: 'Autoplay trailers', help: 'After a few seconds without a button press, the highlighted title’s trailer plays without sound. Any button stops it. Off when Reduce motion is on.', type: 'toggle', get: () => CFG.pvTrailer !== false },
        { key: 'pvRowNums', label: 'Row numbers', help: 'Shows “Row 3 of 12” beside the highlighted row instead of the film-strip marker.', type: 'toggle', get: () => !!CFG.pvRowNums });
      return at < 0 ? [...r, ...add] : [...r.slice(0, at), ...add, ...r.slice(at)];
    };
  },
  init() {
    if (typeof CFG_DEFAULTS === 'object') Object.assign(CFG_DEFAULTS, { pvTrailer: true, pvRowNums: false });
    const bg = document.getElementById('heroBg'); if (bg && !document.getElementById('pvScrim')) bg.insertAdjacentHTML('afterend', '<div id="pvScrim" aria-hidden="true"></div>');
    const st = getComputedStyle(this.de);
    this.TOP = parseFloat(st.getPropertyValue('--pv-top')) || this.TOP;
    // Spotlight Home is always on in Premiere
    const so = Spot.on; Spot.on = function () { return Premiere.tv() || so.apply(this, arguments); };
    const f = Nav.focus; Nav.focus = function (el) { try { Premiere.before(el); } catch (e) { /* optional */ } const r = f.apply(this, arguments); try { Premiere.focused(el); } catch (e) { /* layout extras are optional */ } return r; };
    // Home drawn again with the same banner titles (after Watchlist, a sync, a language change) keeps the title on screen
    const shl = setHeroList; setHeroList = function () {
      let keep = null; try { const m = Premiere.on() && S.hero && S.hero[S.heroIdx]; if (m) keep = m.id; } catch (e) { keep = null; }
      Premiere.keepId = keep;
      try { return shl.apply(this, arguments); } finally { Premiere.keepId = null; }
    };
    const sh = showHero; showHero = function (i, dir) {
      let args = arguments;
      if (Premiere.keepId) {
        const k = (S.hero || []).findIndex((x) => x && x.id === Premiere.keepId); Premiere.keepId = null;
        if (k >= 0) { args = [k, dir]; const de = Premiere.de; de.classList.add('pv-noswap'); requestAnimationFrame(() => requestAnimationFrame(() => de.classList.remove('pv-noswap'))); }
      }
      const r = sh.apply(this, args); try { if (Premiere.on()) Premiere.heroExtras(); } catch (e) { /* optional */ } return r; };
    const g0 = go; go = function () { const r = g0.apply(this, arguments); try { Premiere.view(); Premiere.poke(); if (!Premiere.on() || S.view !== 'home') { Premiere.de.classList.remove('pv-rows', 'pv-tall', 'pv-deep', 'pv-free'); Premiere.away(null); } Premiere.stopTrailer(); } catch (e) { /* optional */ } return r; };
    const rs = renderStreamsPanel; renderStreamsPanel = function () { const r = rs.apply(this, arguments); try { if (Premiere.on() && D.meta) { const t = document.querySelector('#detailPanel .pv-tech'); if (t) Premiere.tech(D.meta, t); } } catch (e) { /* optional */ } return r; };
    // title pages draw themselves again often (full details, seasons, scores): add the extras after each draw
    const panel = document.getElementById('detailPanel');
    // decorated in the same step as the redraw (before the frame is painted), so the page is never drawn without its lines
    const eb = document.getElementById('heroEyebrow');
    if (eb) { this.eyebrow(eb); new MutationObserver(() => { if (this.ebBusy) return; this.ebBusy = true; try { this.eyebrow(eb); } finally { this.ebBusy = false; } }).observe(eb, { childList: true }); }
    if (panel) new MutationObserver(() => { if (!Premiere.on() || Premiere.busy) return; Premiere.busy = true; try { Premiere.decorate(); } catch (e) { /* optional */ } finally { Premiere.busy = false; } }).observe(panel, { childList: true });
    // any press stops a trailer (that press does nothing else), and every press restarts the wait
    addEventListener('keydown', (e) => {
      if (this.de.classList.contains('pv-trail')) { e.preventDefault(); e.stopImmediatePropagation(); this.stopTrailer(); this.poke(); return; }
      if (this.on()) this.poke();
    }, true);
    ['pointerdown', 'wheel'].forEach((t) => addEventListener(t, () => { if (this.de.classList.contains('pv-trail')) this.stopTrailer(); if (this.on()) this.poke(); }, { capture: true, passive: true }));
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.stopTrailer(); });
    CFG_HOOKS.push((k) => { if (k === 'pvRowNums' || k === 'look') this.apply(); if (k === 'pvTrailer' && CFG.pvTrailer === false) this.stopTrailer(); });
    // computers, tablets, phones: the menu floats over the picture, and gets its own backing once the page scrolls
    const sc = () => {
      this.de.classList.toggle('pv-scrolled', scrollY > 24);
      // TV Home moved by a mouse, touchpad or air remote (not the arrow keys): the banner words fade out so they never sit behind the rows
      this.de.classList.toggle('pv-free', this.tv() && S.view === 'home' && scrollY > 40 && !this.de.classList.contains('pv-rows'));
    };
    // 3.21 fast screens: once per frame (it read scrollY on every scroll event while the page was dirty). Off: mkc:pvRafOff=1
    { const pvOff = (function(){try{return localStorage.getItem("mkc:fastScreensOff")==="1"||localStorage.getItem("mkc:pvRafOff")==="1"}catch(e){return false}})(); let pvR = 0; addEventListener('scroll', pvOff ? sc : () => { if (!pvR) pvR = requestAnimationFrame(() => { pvR = 0; sc(); }); }, { passive: true }); } sc();
    // a picture that arrives or changes later (fuller details, better art) is framed when it loads
    document.addEventListener('load', (e) => { const t = e.target; if (t && t.tagName === 'IMG' && this.on() && t.matches('#heroBg img, #detailPanel .d-hero > img.bg')) try { this.Focus.fit(t); } catch (er) { /* optional */ } }, true);
    addEventListener('resize', () => { this.view(); try { document.querySelectorAll('#heroBg img, #detailPanel .d-hero > img.bg').forEach((im) => this.Focus.fit(im)); } catch (e) { /* optional */ } }, { passive: true });
    this.settings();
    this.apply();
    this.poke();
  },
};
try { Premiere.init(); } catch (e) { console.warn('Premiere', e); }
