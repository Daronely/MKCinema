
/* 3.4.0 True Minimalist mode (html.tm). Opt-in in Settings › Appearance. Home becomes one card per group
   (My list, Streaming services, Networks, Universes, Studios, Decades, Genres...) that you move through left and right.
   A group opens a calm page of logo tiles; a tile opens that service, network, universe or studio's own page.
   Clock and an optional weather chip (Open-Meteo: free, no key, no account; place chosen by the person) sit top left.
   Glass: real blur only on parts that never scroll, on phones and computers with full graphics. TVs, Snappy (html.lite)
   and everything that scrolls get the flat glass (tint + light edge, no blur).
   Hooks for later patches: html.tm while on, window.TrueMin.on(), CFG.tmOn. Kids seats keep the usual Home. */
(function () {
  'use strict';
  if (window.TrueMin) return;
  const D = document.documentElement;
  const IMG = 'https://image.tmdb.org/t/p/';
  const ART = { lib: '/8sNiAPPYU14PUepFNeSNGUTiHW.jpg', svc: '/iHSwvRVsRyxpX7FE7GbviaDvgGZ.jpg', ch: '/nO7EzksrBzlNpAg5rgv8HzaBIkx.jpg' };
  const E = (s) => (typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`));
  const q = (s, r) => (r || document).querySelector(s);
  const qa = (s, r) => [...(r || document).querySelectorAll(s)];
  const HAS_CFG = () => typeof CFG !== 'undefined' && !!CFG;
  const HAS_NAV = () => typeof Nav !== 'undefined' && !!Nav;
  const tv = () => typeof IS_TV !== 'undefined' && IS_TV;
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || (HAS_CFG() && CFG.reduceMotion === true);
  const SV = {
    l: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>',
    r: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>',
    find: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>',
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14"/></svg>',
  };

  /* ---------- weather: Open-Meteo, only after the person turns it on and picks a place ---------- */
  const WX = {
    K: 'mkc:tmWx',
    get() { try { return JSON.parse(localStorage.getItem(this.K) || 'null') || {}; } catch (e) { return {}; } },
    put(o) { try { localStorage.setItem(this.K, JSON.stringify(o)); } catch (e) { /* private window: shown until reload */ } this.mem = o; },
    unit() { const u = HAS_CFG() && CFG.tmUnit; return u === 'c' || u === 'f' ? u : /-(US|LR|MM)\b/i.test(navigator.language || '') ? 'f' : 'c'; },
    // ~11 km: enough for the weather, never a home address
    round(n) { return Math.round(Number(n) * 10) / 10; },
    word(c) {
      if (c === 0) return 'Clear sky'; if (c <= 2) return 'Partly cloudy'; if (c === 3) return 'Cloudy'; if (c <= 48) return 'Fog';
      if (c <= 57) return 'Drizzle'; if (c <= 67 || (c >= 80 && c <= 82)) return 'Rain'; if (c <= 77 || c === 85 || c === 86) return 'Snow'; return 'Storm';
    },
    icon(c, day) {
      const p = 'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';
      const cloud = '<path d="M17.5 19H8a5 5 0 1 1 1.3-9.83A6 6 0 0 1 20.9 12 3.5 3.5 0 0 1 17.5 19z"/>';
      let b;
      if (c === 0) b = day === 0 ? '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>' : '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>';
      else if (c >= 51 && c <= 82 && !(c >= 71 && c <= 77)) b = `${cloud.replace('19H', '15H').replace('3.5 3.5 0 0 1 17.5 19', '3.5 3.5 0 0 1 17.5 15')}<path d="M9 18l-1 2.5M13 18l-1 2.5M17 18l-1 2.5"/>`;
      else if ((c >= 71 && c <= 77) || c === 85 || c === 86) b = `${cloud.replace('19H', '15H').replace('3.5 3.5 0 0 1 17.5 19', '3.5 3.5 0 0 1 17.5 15')}<path d="M9 19h.01M13 20h.01M17 19h.01"/>`;
      else if (c >= 95) b = `${cloud.replace('19H', '15H').replace('3.5 3.5 0 0 1 17.5 19', '3.5 3.5 0 0 1 17.5 15')}<path d="m13 15-2 3.5h3L12 22"/>`;
      else b = cloud;
      return `<svg viewBox="0 0 24 24" ${p} aria-hidden="true">${b}</svg>`;
    },
    busy: null,
    async refresh(force) {
      const o = this.get(); if (!(HAS_CFG() && CFG.tmWeather === true) || o.lat == null) { TM.paintWx(); return; }
      const u = this.unit();
      if (!force && o.at && Date.now() - o.at < 30 * 60e3 && o.u === u) { TM.paintWx(); return; }
      if (this.busy) return this.busy;
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${o.lat}&longitude=${o.lon}&current=temperature_2m,weather_code,is_day&timezone=auto${u === 'f' ? '&temperature_unit=fahrenheit' : ''}`;
      this.busy = fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status)))).then((j) => {
        const c = j && j.current; if (!c) return;
        this.put({ ...this.get(), t: Math.round(c.temperature_2m), c: c.weather_code, day: c.is_day, u, at: Date.now() });
      }).catch(() => { /* the chip keeps the last reading, or stays away */ }).finally(() => { this.busy = null; TM.paintWx(); });
      return this.busy;
    },
    async place(name) {
      name = String(name || '').trim(); if (!name) { this.put({}); TM.paintWx(); return; }
      try {
        const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&format=json&name=${encodeURIComponent(name)}`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
        const j = await r.json(); const g = j && j.results && j.results[0];
        if (!g) { if (typeof toast === 'function') toast('That place was not found. Try a nearby city.', 'info', 3200); return; }
        this.put({ lat: this.round(g.latitude), lon: this.round(g.longitude), name: g.name });
        this.refresh(true);
      } catch (e) { if (typeof toast === 'function') toast('The weather could not be reached. Try again in a moment.', 'info', 3200); }
    },
    here() {
      if (!navigator.geolocation) { if (typeof toast === 'function') toast('This device cannot share its location. Type a city instead.', 'info', 3200); return; }
      navigator.geolocation.getCurrentPosition((p) => {
        this.put({ lat: this.round(p.coords.latitude), lon: this.round(p.coords.longitude), name: '' });
        if (HAS_CFG() && CFG.tmWeather !== true && typeof setCfg === 'function') setCfg('tmWeather', true);
        this.refresh(true);
      }, () => { if (typeof toast === 'function') toast('Location was not shared. Type a city instead.', 'info', 3200); }, { maximumAge: 6 * 3600e3, timeout: 15000, enableHighAccuracy: false });
    },
  };

  const TM = {
    i: 0, groups: [], g: null, from: '', clockT: 0, wxT: 0, built: false,
    on() { return !!(HAS_CFG() && CFG.tmOn === true) && !(typeof Seats !== 'undefined' && Seats.kids && Seats.kids()); },

    /* ---------- the groups ---------- */
    list() {
      const out = [{ id: 'lib', name: 'My list', art: IMG + 'w1280' + ART.lib, go: () => go('library') }];
      if (typeof Networks !== 'undefined') {
        out.push({ id: 'svc', name: 'Streaming services', art: IMG + 'w1280' + ART.svc, tiles: () => Networks.LIST.map(([id, name]) => ({ id, name, logo: `net/${id}.svg`, white: 1, open: () => Networks.open(id) })) });
        if (Networks.chLoad) out.push({ id: 'ch', name: 'Networks', art: IMG + 'w1280' + ART.ch, tiles: () => Networks.chLoad().then((l) => l.map((c) => ({ id: c.id, name: c.name, logo: `net/ch/${c.logo}`, white: c.f ? 2 : 1, open: () => Networks.open(`ch:${c.id}`) }))) });
      }
      if (typeof Universes !== 'undefined') {
        out.push({ id: 'uni', name: 'Universes', art: IMG + 'w1280/7RyHsO4yDXtBv1zUU3mTpHeQ0d5.jpg', tiles: async () => {
          const j = await Universes.loadHome(); const l = (j && j.universes) || (Universes.data || []).slice(0, 30);
          return l.map((u) => ({ id: u.id, name: u.name, logo: u.logo ? `${IMG}w300${u.logo}` : '', white: 0, open: () => Universes.open(u.id) }))
            .concat([{ id: '__all', name: 'All universes', all: 1, open: () => Universes.open(null) }]);
        } });
      }
      if (typeof Browse !== 'undefined' && Browse.ROWS) {
        Browse.ROWS.filter((r) => !r.posters).forEach((r) => out.push({ id: `br-${r.id}`, name: r.title, art: '', br: r.id, tiles: async () => {
          await Browse.load(); return Browse.tiles(r.id).map((t) => ({ id: t.id, name: t.name, logo: t.logo ? `${Browse.IMG}w300${t.logo}` : '', white: t.m === 0 ? 0 : 1, open: () => Browse.open(r.id, t.id) }))
            .concat([{ id: '__all', name: 'See all', all: 1, open: () => Browse.open(r.id, '') }]);
        } }));
      }
      return out;
    },
    // Browse groups take their picture from their first tile once the list has loaded
    async arts() {
      if (typeof Browse === 'undefined') return;
      try { await Browse.load(); } catch (e) { return; }
      let ch = false;
      this.groups.forEach((g) => { if (g.br && !g.art) { const t = (Browse.tiles(g.br) || []).find((x) => x.art); if (t) { g.art = `${Browse.IMG}w1280${t.art}`; ch = true; } } });
      if (ch && this.built) { this.paintCards(); this.bg(); }
    },

    /* ---------- Home ---------- */
    mount() {
      if (this.built) return;
      const home = q('#view-home'), app = q('#app'); if (!home || !app) return;
      const el = document.createElement('div'); el.id = 'tmHome';
      el.innerHTML = `<div class="tm-top"><div class="tm-clock" id="tmClock" translate="no"></div><div class="tm-wx tm-g" id="tmWx" hidden></div><span class="tm-sp"></span>`
        + `<button type="button" class="tm-ib tm-g" id="tmSearch" data-nav aria-label="Search" title="Search">${SV.find}</button>`
        + `<button type="button" class="tm-ib tm-g" id="tmMenu" data-nav aria-label="Menu" title="Menu">${SV.menu}</button></div>`
        + `<div class="tm-car" id="tmCar"></div><div class="tm-dots" id="tmDots" aria-hidden="true"></div>`
        + `<button type="button" class="tm-arr tm-g tm-arr-l" tabindex="-1" aria-label="Previous">${SV.l}</button><button type="button" class="tm-arr tm-g tm-arr-r" tabindex="-1" aria-label="Next">${SV.r}</button>`;
      // outside the Home view: views move while they change, which would carry a fixed layer with them
      app.prepend(el);
      const dp = document.createElement('button'); dp.type = 'button'; dp.id = 'tmDeep'; dp.className = 'tm-back tm-g'; dp.setAttribute('data-nav', ''); dp.setAttribute('aria-label', 'Back'); dp.title = 'Back'; dp.innerHTML = SV.l;
      dp.onclick = () => { const g = this.groups.find((x) => x.id === this.from); if (g && g.tiles) this.group(g); else this.home(); };
      app.prepend(dp);
      const bg = document.createElement('div'); bg.id = 'tmBg'; bg.setAttribute('aria-hidden', 'true'); bg.innerHTML = '<i></i><i></i>'; document.body.prepend(bg);
      const sec = document.createElement('section'); sec.className = 'view'; sec.id = 'view-tmg';
      const last = qa('main .wrap > section.view').pop(); if (last) last.after(sec); else home.after(sec);
      q('#tmSearch').onclick = () => { const b = q('#ezbSearch') || q('#openPalette'); if (b) b.click(); };
      q('#tmMenu').onclick = (e) => { /*mk-3121 tm menu*/ let old = false; try { old = localStorage.getItem('mkc:tmMenuOld') === '1'; } catch (x) { /* storage off */ }
        if (!old && e) e.stopPropagation(); // the page's "click outside closes the Menu" must not see this click
        if (!old && window.MKEasy && typeof MKEasy.toggle === 'function' && q('#ezbMenuB')) { MKEasy.toggle(e && e.currentTarget); return; }
        const b = q('#ezbMenuB') || q('#sideBtn'); if (b) b.click(); };
      q('.tm-arr-l', el).onclick = () => this.move(-1);
      q('.tm-arr-r', el).onclick = () => this.move(1);
      this.swipe(q('#tmCar'));
      this.groups = this.list(); this.built = true;
      this.paintCards(); this.arts();
      if (tv()) setTimeout(() => { if (D.classList.contains('tm-v-home')) { const c = q(`#tmCar [data-tmg="${this.i}"]`); if (c && HAS_NAV()) Nav.focus(c, true); } }, 400);
    },
    paintCards() {
      const car = q('#tmCar'); if (!car) return;
      if (this.i >= this.groups.length) this.i = 0;
      car.innerHTML = this.groups.map((g, k) => `<button type="button" class="tm-card" data-nav data-tmg="${k}" aria-label="${E(g.name)}">${g.art ? `<img class="tm-art" src="${E(g.art)}" alt="" decoding="async" draggable="false"${Math.abs(k - this.i) > 2 ? ' loading="lazy"' : ''}>` : ''}<span class="tm-name${g.id === 'br-based' ? ' tm-more' : ''}">${E(g.name)}</span></button>`).join('');
      qa('.tm-card', car).forEach((b) => {
        b.addEventListener('click', () => { const k = +b.dataset.tmg; if (k === this.i) this.open(this.groups[k]); else this.to(k); });
        b.addEventListener('focus', () => { const k = +b.dataset.tmg; if (k !== this.i) this.to(k, true); });
      });
      q('#tmDots').innerHTML = this.groups.map((g, k) => `<i${k === this.i ? ' class="on"' : ''}></i>`).join('');
      this.place();
    },
    // positions are written in one pass: read the card width once, then set transforms
    place() {
      const car = q('#tmCar'); if (!car) return;
      const cards = qa('.tm-card', car); if (!cards.length) return;
      const cw = cards[0].offsetWidth || 600, gap = Math.max(18, cw * 0.06), sc = 0.78;
      cards.forEach((c, k) => {
        let o = k - this.i; const n = cards.length; if (n >= 5) { if (o > n / 2) o -= n; else if (o < -n / 2) o += n; } // the ring wraps, so the last group sits left of the first
        const a = Math.abs(o), s = Math.sign(o);
        const x = o === 0 ? 0 : s * (cw / 2 + gap + (cw * sc) / 2) + (a > 1 ? s * (a - 1) * (cw * sc + gap) : 0);
        c.style.transform = `translate(-50%,-50%) translateX(${x.toFixed(1)}px) scale(${o === 0 ? 1 : sc})`;
        c.style.opacity = o === 0 ? '1' : a === 1 ? '.5' : a === 2 ? '.22' : '0';
        c.classList.toggle('on', o === 0); c.classList.toggle('far', a > 2);
        c.tabIndex = o === 0 ? 0 : -1;
      });
      qa('#tmDots i').forEach((d, k) => d.classList.toggle('on', k === this.i));
    },
    to(k, fromFocus) {
      const n = this.groups.length; if (!n) return;
      this.i = (k + n) % n; this.place(); this.bg();
      if (!fromFocus) { const c = q(`#tmCar [data-tmg="${this.i}"]`); if (c && (tv() || (HAS_NAV() && Nav.kb))) { if (HAS_NAV()) Nav.focus(c, true); else c.focus({ preventScroll: true }); } }
    },
    move(d) { this.to(this.i + d); },
    bg() {
      const b = q('#tmBg'); if (!b) return; const g = this.g && D.classList.contains('tm-v-tmg') ? this.g : this.groups[this.i]; const u = g && g.art;
      const [a, c] = qa('i', b), cur = b._f ? c : a, nxt = b._f ? a : c;
      if (!u) { a.style.opacity = c.style.opacity = '0'; return; }
      if (cur.dataset.u === u && cur.style.opacity === '1') return;
      nxt.style.backgroundImage = `url("${u}")`; nxt.dataset.u = u; nxt.style.opacity = '1'; cur.style.opacity = '0'; b._f = !b._f;
    },
    swipe(el) {
      let x0 = null, y0 = 0;
      el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; x0 = e.clientX; y0 = e.clientY; }, { passive: true });
      el.addEventListener('pointerup', (e) => {
        if (x0 == null) return; const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { this.swiped = Date.now(); this.move(dx < 0 ? 1 : -1); }
      }, { passive: true });
      // a swipe must not also open the card under the finger
      el.addEventListener('click', (e) => { if (this.swiped && Date.now() - this.swiped < 400) { e.stopPropagation(); e.preventDefault(); } }, true);
    },
    open(g) { if (!g) return; if (g.go) { this.from = ''; g.go(); return; } this.group(g); },

    /* ---------- a group's tiles ---------- */
    async group(g) {
      this.g = g; this.from = g.id;
      const box = q('#view-tmg'); if (!box) return;
      box.innerHTML = `<div class="tm-head"><button type="button" class="tm-back tm-g" data-nav aria-label="Back" title="Back">${SV.l}</button><h1 class="page-title tm-h1">${E(g.name)}</h1></div><div class="tm-tiles" id="tmTiles"><div class="tm-wait"></div></div>`;
      q('.tm-back', box).onclick = () => this.home();
      go('tmg'); this.bg();
      let tiles = [];
      try { tiles = await g.tiles(); } catch (e) { tiles = null; }
      if (this.g !== g || S.view !== 'tmg') return;
      const grid = q('#tmTiles');
      if (!tiles || !tiles.length) { grid.innerHTML = '<div class="empty">This list did not load. Try again in a moment.</div>'; return; }
      grid.innerHTML = tiles.map((t, k) => `<button type="button" class="tm-tile${t.all ? ' tm-all' : ''}" data-nav data-tmt="${k}" aria-label="${E(t.name)}">${t.logo ? `<img src="${E(t.logo)}" alt="" loading="lazy" decoding="async" draggable="false" class="tm-w${t.white || 0}">` : `<span>${E(t.name)}</span>`}</button>`).join('');
      qa('.tm-tile', grid).forEach((b) => {
        const t = tiles[+b.dataset.tmt];
        b.onclick = () => { this.from = g.id; t.open(); };
        const im = b.querySelector('img'); if (im) im.onerror = () => { im.replaceWith(Object.assign(document.createElement('span'), { textContent: t.name })); };
      });
      if (tv() || (HAS_NAV() && Nav.kb)) { const f = grid.querySelector('.tm-tile'); if (f && HAS_NAV()) Nav.focus(f, true); }
    },
    home() {
      this.g = null; go('home');
      if (tv() || (HAS_NAV() && Nav.kb)) setTimeout(() => { const c = q(`#tmCar [data-tmg="${this.i}"]`); if (c && HAS_NAV()) Nav.focus(c, true); }, 30);
    },

    /* ---------- clock + weather ---------- */
    // clock: style (thin, bold, classic, digital), colour, size and 12/24 hour, all on this device's settings
    CK: {
      COLORS: { white: '#f5f3ef', gold: '#d8c29a', ice: '#bfe3ff', rose: '#ffb8c6', mint: '#aef0d2', amber: '#ffcf70' },
      SIZES: { s: 0.75, m: 1, l: 1.4, xl: 1.9 },
      // seven segments a..g for each digit (digital style)
      SEG: ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'],
      P: { a: '9,3 51,3 43,12 17,12', b: '54,6 54,47 45,42 45,14', c: '54,53 54,94 45,86 45,58', d: '9,97 51,97 43,88 17,88', e: '6,53 15,58 15,86 6,94', f: '6,6 15,14 15,42 6,47', g: '10,50 18,45 42,45 50,50 42,55 18,55' },
    },
    h24() {
      const v = HAS_CFG() ? CFG.tmClock24 : '';
      if (v === '24') return true; if (v === '12') return false;
      try { const hc = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hourCycle; return hc === 'h23' || hc === 'h24'; } catch (e) { return false; }
    },
    timeText() {
      const d = new Date(); let h = d.getHours(); const m = String(d.getMinutes()).padStart(2, '0');
      h = this.h24() ? String(h).padStart(2, '0') : String(h % 12 || 12);
      return `${h}:${m}`;
    },
    digital(t) {
      const K = this.CK;
      return t.split('').map((ch) => {
        if (ch === ':') return '<svg class="tm-seg tm-colon" viewBox="0 0 20 100" aria-hidden="true"><rect x="5" y="28" width="10" height="10" rx="1.5"/><rect x="5" y="62" width="10" height="10" rx="1.5"/></svg>';
        const on = K.SEG[+ch] || '';
        return `<svg class="tm-seg" viewBox="0 0 60 100" aria-hidden="true">${Object.keys(K.P).map((k) => `<polygon points="${K.P[k]}"${on.includes(k) ? '' : ' class="off"'}/>`).join('')}</svg>`;
      }).join('');
    },
    clockLook() {
      const st = (HAS_CFG() && CFG.tmClockStyle) || 'thin', col = this.CK.COLORS[(HAS_CFG() && CFG.tmClockColor) || 'white'] || this.CK.COLORS.white;
      const sz = this.CK.SIZES[(HAS_CFG() && CFG.tmClockSize) || 'm'] || 1;
      D.style.setProperty('--tm-ck', col); D.style.setProperty('--tm-cks', String(sz)); D.dataset.tmck = st;
      return st;
    },
    clockHTML() {
      const st = this.clockLook(), t = this.timeText();
      return st === 'digital' ? `<span class="tm-dig" role="img" aria-label="${t}">${this.digital(t)}</span>` : E(t);
    },
    paintClock() {
      const html = this.clockHTML();
      const p = q('#tmCPrev'); if (p) p.innerHTML = html;
      const c = q('#tmClock'); if (!c) return;
      const show = !(HAS_CFG() && CFG.tmClock === false);
      c.hidden = !show; if (!show) return;
      if (c._t !== html) { c.innerHTML = html; c._t = html; }
    },
    paintWx() {
      const w = q('#tmWx'); if (!w) return; const o = WX.get();
      const show = HAS_CFG() && CFG.tmWeather === true && o.t != null && o.u === WX.unit();
      w.hidden = !show; if (!show) return;
      w.innerHTML = `${WX.icon(o.c, o.day)}<b translate="no">${E(o.t)}°</b><span>${E(WX.word(o.c))}</span>`;
    },
    tick() {
      clearTimeout(this.clockT);
      if (!D.classList.contains('tm') || S.view !== 'home' || document.hidden) return;
      this.paintClock();
      this.clockT = setTimeout(() => this.tick(), 60e3 - (Date.now() % 60e3) + 50);
    },

    /* ---------- on / off and view changes ---------- */
    apply() {
      const on = this.on();
      D.classList.toggle('tm', on);
      // real glass only where it is cheap: never on TVs or in Snappy mode
      D.classList.toggle('tm-glass', on && !tv() && !D.classList.contains('lite') && !(HAS_CFG() && CFG.blur === false));
      D.classList.toggle('tm-still', on && still());
      if (on) { this.mount(); if (this.built) this.paintCards(); }
      this.view();
    },
    view() {
      const on = D.classList.contains('tm'), v = typeof S !== 'undefined' ? S.view : '';
      D.classList.toggle('tm-v-home', on && v === 'home');
      D.classList.toggle('tm-v-tmg', on && v === 'tmg');
      // a service, network, universe or studio page opened from a group: the same calm frame, Back returns to the tiles
      D.classList.toggle('tm-deep', on && !!this.from && ['network', 'universe', 'browse'].includes(v));
      if (!on && v === 'tmg') { go('home'); return; }
      if (on && v === 'home') {
        this.g = null; this.place(); this.bg(); this.tick(); this.paintWx();
        clearTimeout(this.wxT); if (HAS_CFG() && CFG.tmWeather === true) { WX.refresh(); this.wxT = setTimeout(() => WX.refresh(), 30 * 60e3); }
      }
      if (on && v !== 'home' && v !== 'tmg' && !['network', 'universe', 'browse', 'library'].includes(v)) this.from = '';
    },
    keys(e) {
      if (!D.classList.contains('tm') || S.view !== 'home' || e.altKey || e.ctrlKey || e.metaKey) return;
      if (document.body.classList.contains('layer-open') || D.classList.contains('ezb-menu-open') || (q('#player') && !q('#player').hidden)) return;
      const a = document.activeElement, inCar = !!(a && a.closest && a.closest('#tmCar'));
      const loose = !a || a === document.body || a === D;
      // 3.25.3 issue #461 (Google TV): focus can sit on the top buttons (#tmMenu, #tmSearch) or any other
      // element outside the carousel that is not the body. Left/Right used to fall through to the page's
      // Nav, which cannot move this carousel (the side cards are tabIndex -1), so the remote looked dead
      // while Up/Down still worked. Outside the carousel the carousel is the only thing Left/Right can
      // mean, so move it wherever focus is; only a text box keeps its arrows.
      const typing = !!(a && a.tagName !== 'SELECT' && (/^(INPUT|TEXTAREA)$/.test(a.tagName) && !/^(button|checkbox|radio|range)$/.test(a.type || '')));
      if (!inCar && !loose && typing) return;
      if (!inCar && !loose && a.isContentEditable) return;
      const rtl = getComputedStyle(D).direction === 'rtl';
      const card = () => q(`#tmCar [data-tmg="${this.i}"]`);
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault(); e.stopImmediatePropagation();
        if (!inCar && !loose) { const c = card(); if (c && HAS_NAV()) Nav.focus(c, true); } // bring the highlight with the move, as Up/Down do
        if (loose && HAS_NAV() && !tv()) Nav.kbOn();
        this.move((e.key === 'ArrowRight') !== rtl ? 1 : -1);
      } else if (e.key === 'ArrowDown') { e.preventDefault(); e.stopImmediatePropagation(); if (!inCar) { if (HAS_NAV() && !tv()) Nav.kbOn(); const c = card(); if (c && HAS_NAV()) Nav.focus(c, true); } }
      else if (e.key === 'ArrowUp' && inCar) { e.preventDefault(); e.stopImmediatePropagation(); const m = q('#tmMenu'); if (m && m.offsetParent && HAS_NAV()) Nav.focus(m, true); }
      else if (e.key === 'Enter' && loose) { e.preventDefault(); e.stopImmediatePropagation(); this.open(this.groups[this.i]); }
    },
    settings() {
      try {
        const ap = typeof secById === 'function' && secById('appearance'); if (!ap) return;
        const rows = ap.rows;
        ap.rows = () => [
          { group: 'True Minimalist mode' },
          { key: 'tmOn', label: 'True Minimalist mode', help: 'A calm Home with one card per group: services, networks, universes, studios, decades and more. Move left or right, pick a group, then a service or studio, then a film. Turn it off for the usual Home.', type: 'toggle', get: () => CFG.tmOn === true, set: (v) => setCfg('tmOn', !!v) },
          { key: 'tmClock', label: 'Clock', help: 'The time in the top corner of the minimalist Home.', type: 'toggle', get: () => CFG.tmClock !== false, set: (v) => { setCfg('tmClock', !!v); this.paintClock(); } },
          { html: () => `<div class="tm-cprev-wrap"><div class="tm-clock tm-cprev" id="tmCPrev" translate="no">${(() => { try { return this.clockHTML(); } catch (e) { return ''; } })()}</div></div>` },
          { key: 'tmClockStyle', label: 'Clock style', help: '', type: 'select', options: [['thin', 'Thin'], ['bold', 'Bold'], ['classic', 'Elegant'], ['digital', 'Digital']], get: () => CFG.tmClockStyle || 'thin', set: (v) => { setCfg('tmClockStyle', v); this.paintClock(); } },
          { key: 'tmClockColor', label: 'Clock color', help: '', type: 'select', options: [['white', 'White'], ['gold', 'Gold'], ['ice', 'Ice blue'], ['rose', 'Rose'], ['mint', 'Mint green'], ['amber', 'Amber']], get: () => CFG.tmClockColor || 'white', set: (v) => { setCfg('tmClockColor', v); this.paintClock(); } },
          { key: 'tmClockSize', label: 'Clock size', help: '', type: 'select', options: [['s', 'Small'], ['m', 'Medium'], ['l', 'Large'], ['xl', 'Extra large']], get: () => CFG.tmClockSize || 'm', set: (v) => { setCfg('tmClockSize', v); this.paintClock(); } },
          { key: 'tmClock24', label: 'Hour format', help: '', type: 'select', options: [['', 'Match this device'], ['12', '12-hour'], ['24', '24-hour']], get: () => CFG.tmClock24 || '', set: (v) => { setCfg('tmClock24', v); this.paintClock(); } },
          { key: 'tmWeather', label: 'Weather', help: 'The weather where you choose, from Open-Meteo. Off until you turn it on. Only a rounded spot (about 10 km) is sent, never your address, and it stays on this device.', type: 'toggle', get: () => CFG.tmWeather === true, set: (v) => { setCfg('tmWeather', !!v); if (v) WX.refresh(true); else this.paintWx(); } },
          { key: 'tmPlace', label: 'Weather place', help: 'Type a city or town.', type: 'text', get: () => WX.get().name || '', set: (v) => WX.place(v) },
          /* 3.5.4 the Android app (phones, Fire TV) has no location permission, so the button could only fail there */...(window.MKAndroid ? [] : [{ key: 'tmHere', label: 'Use this device’s location', help: 'Asks this device once for a rough location. You can say no and type a city instead.', type: 'button', text: 'Use location', icon: 'map-pin', run: () => WX.here() }]),
          { key: 'tmUnit', label: 'Temperature', help: '', type: 'select', options: [['c', '°C'], ['f', '°F']], get: () => WX.unit(), set: (v) => { setCfg('tmUnit', v); WX.refresh(true); } },
          { html: () => '<p class="tm-credit"><span>Weather data</span>: <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer" translate="no">Open-Meteo.com (CC BY 4.0)</a></p>' },
          ...rows()];
      } catch (e) { /* settings keep their old rows */ }
    },
    init() {
      const og = window.go;
      if (typeof og === 'function') window.go = function () { const r = og.apply(this, arguments); try { TM.view(); } catch (e) { /* the page still changes */ } return r; };
      const ob = window.back;
      if (typeof ob === 'function') window.back = function () {
        try {
          const quiet = D.classList.contains('tm') && !document.body.classList.contains('layer-open') && (!q('#player') || q('#player').hidden) && !D.classList.contains('ezb-menu-open') && (!q('#detail') || q('#detail').hidden);
          if (quiet && S.view === 'tmg') { TM.home(); return; }
          if (quiet && TM.from && ['network', 'universe', 'browse'].includes(S.view)) { const g = TM.groups.find((x) => x.id === TM.from); if (g && g.tiles) { TM.group(g); return; } }
        } catch (e) { /* the usual Back */ }
        return ob.apply(this, arguments);
      };
      // the usual Home and the top menu are hidden here: a highlight sent to them (after a panel closes) lands on the current card
      if (HAS_NAV() && typeof Nav.focus === 'function') {
        const of = Nav.focus;
        Nav.focus = function (el) {
          try {
            if (el && el.closest && D.classList.contains('tm-v-home') && !el.closest('#tmHome') && el.closest('#app') && (el.closest('#view-home, .dock-wrap, footer.foot') || !el.getClientRects().length)) {
              const c = q(`#tmCar [data-tmg="${TM.i}"]`); if (c) arguments[0] = c;
            }
          } catch (e) { /* the usual focus */ }
          return of.apply(this, arguments);
        };
      }
      addEventListener('keydown', (e) => this.keys(e), true);
      addEventListener('resize', () => { if (D.classList.contains('tm')) requestAnimationFrame(() => this.place()); }, { passive: true });
      document.addEventListener('visibilitychange', () => { if (!document.hidden && D.classList.contains('tm-v-home')) { this.tick(); WX.refresh(); } });
      if (typeof CFG_HOOKS !== 'undefined') CFG_HOOKS.push((k) => { if (k === 'tmOn' || k === 'blur' || k === 'reduceMotion') this.apply(); if (k === 'tmUnit') this.paintWx(); if (/^tmClock/.test(k)) this.paintClock(); });
      this.settings();
      if (location.hash === '#tmg') try { history.replaceState(null, '', '#home'); } catch (e) { /* sandboxed */ }
      this.apply();
      if (typeof S !== 'undefined' && S.view === 'tmg') go('home');
      // seats change (a kids seat keeps the usual Home)
      setInterval(() => { const on = this.on(); if (on !== D.classList.contains('tm')) this.apply(); }, 4000);
    },
  };
  window.TrueMin = { on: () => D.classList.contains('tm'), apply: () => TM.apply(), weather: WX, _tm: TM };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => TM.init()); else TM.init();
})();
