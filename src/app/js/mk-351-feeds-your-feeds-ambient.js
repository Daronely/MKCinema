
/* 3.5.1 Your feeds, Ambient extras and source control (the owner 2026-11-30, from requests on Reddit)
   1. News ticker: a slim line of headlines along the bottom of Home from feeds you add (any RSS or Atom link, or a
      suggested one), plus an optional Headlines row. Off by default. Kids seats never see it.
   2. Your YouTube channels: add channels by link or @name (or import your subscriptions file from Google Takeout); their
      newest videos show in a row on Home and play in YouTube's own player inside MKCinema. YouTube's branding stays.
   3. Ambient Mode: films from Home, from your list, or popular films and series; each can show its story and rating.
   4. A Live TV channel from Ambient Mode and when the TV wakes up (or every time MKCinema opens), per device.
   5. Addon diagnostics from your own use (speed, answers, sources, errors per addon) and more source rules: addon order,
      sources on or off per addon, preferred words, codecs to avoid, at most N sources per addon.
   Feeds are read straight from the site; only when a site refuses web pages does the request go through MKCinema's feed
   reader (feed-relay), which keeps nothing. Diagnostics stay on this device. */
(() => {
  'use strict';
  if (typeof CFG === 'undefined' || typeof SECTIONS === 'undefined' || typeof engine === 'undefined') return;
  const DEFS = { fdTicker: false, fdHome: false, fdSaver: false, fdSpeed: 'normal', fdFeeds: [], ytChans: [], ytHome: true, srOrder: [], srOff: [], srPrefer: '', srCodec: '', srCap: 0 };
  if (typeof CFG_DEFAULTS === 'object') Object.keys(DEFS).forEach((k) => { if (!(k in CFG_DEFAULTS)) CFG_DEFAULTS[k] = DEFS[k]; });
  Object.keys(DEFS).forEach((k) => { if (!(k in CFG) || CFG[k] == null) CFG[k] = Array.isArray(DEFS[k]) ? DEFS[k].slice() : DEFS[k]; });
  const ok = (fn, d) => { try { return fn(); } catch (e) { return d; } };
  const kids = () => ok(() => typeof Seats !== 'undefined' && Seats.kids(), false);
  const still = () => !!CFG.reduceMotion || ok(() => matchMedia('(prefers-reduced-motion: reduce)').matches, false);
  const tm = () => document.documentElement.classList.contains('tm');
  const arr = (v) => (Array.isArray(v) ? v : []);
  const hostOf = (u) => ok(() => new URL(u).host.replace(/^www\./, ''), '');
  const ago = (t) => {
    if (!t) return ''; const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    return new Date(t).toLocaleDateString(typeof appLocale === 'function' ? appLocale() : undefined, { month: 'short', day: 'numeric' });
  };
  const timed = (url, ms, opts = {}) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); return fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', ...opts, signal: c.signal }).finally(() => clearTimeout(t)); };

  /* ================= feeds: read, parse, remember ================= */
  const Feeds = {
    SUGGEST: [
      ['BBC News', 'https://feeds.bbci.co.uk/news/rss.xml'], ['BBC World', 'https://feeds.bbci.co.uk/news/world/rss.xml'],
      ['NPR News', 'https://feeds.npr.org/1001/rss.xml'], ['The Guardian', 'https://www.theguardian.com/world/rss'],
      ['Al Jazeera', 'https://www.aljazeera.com/xml/rss/all.xml'], ['DW News', 'https://rss.dw.com/rdf/rss-en-all'],
      ['Variety', 'https://variety.com/feed/'], ['Deadline', 'https://deadline.com/feed/'], ['The Verge', 'https://www.theverge.com/rss/index.xml'],
    ],
    TTL: 15 * 60e3, MAX: 15, mem: new Map(), busy: new Map(), refused: new Set(),
    list() { return arr(CFG.fdFeeds).filter((f) => f && typeof f.u === 'string').slice(0, this.MAX); },
    looks: (t) => /<(rss|feed|rdf:RDF)[\s>]/i.test(String(t || '').slice(0, 4000)),
    relay() { const c = ok(() => (typeof Account !== 'undefined' && Account.config && Account.config()) || {}, {}); return { url: String(c.url || '').replace(/\/+$/, ''), key: c.anonKey || '' }; },
    async text(url) {
      const h = hostOf(url);
      if (!this.refused.has(h) && !(typeof X8 !== 'undefined' && X8.mixedBlocked(url))) {
        try { const r = await timed(url, 8000); if (r.ok) { const t = await r.text(); if (this.looks(t)) return t; throw new Error('not a feed'); } } catch (e) { this.refused.add(h); }
      }
      const { url: b, key } = this.relay(); if (!b) throw new Error('Feeds need an internet connection');
      const r = await timed(`${b}/functions/v1/feed-relay?u=${encodeURIComponent(url)}`, 15000, { headers: { apikey: key } });
      if (!r.ok) { let m = ''; try { m = (await r.json()).error; } catch (e) { /* no reason given */ } throw new Error(m || `The feed answered ${r.status}`); }
      return r.text();
    },
    plain(s) {
      s = String(s || ''); if (/[<&]/.test(s)) s = ok(() => new DOMParser().parseFromString(s, 'text/html').body.textContent, s.replace(/<[^>]+>/g, ' '));
      return s.replace(/\s+/g, ' ').trim();
    },
    parse(xml, src) {
      const d = new DOMParser().parseFromString(xml, 'text/xml');
      if (d.getElementsByTagName('parsererror').length) throw new Error('That address is not an RSS or Atom feed');
      const kid = (el, name) => [...el.children].find((c) => c.localName === name);
      const any = (el, name) => el.getElementsByTagNameNS('*', name)[0] || null;
      const root = d.documentElement, ch = kid(root, 'channel') || root;
      const title = this.plain((kid(ch, 'title') || {}).textContent);
      const nodes = [...d.getElementsByTagNameNS('*', 'item'), ...d.getElementsByTagNameNS('*', 'entry')];
      const items = nodes.slice(0, 40).map((n) => {
        const t = this.plain((kid(n, 'title') || {}).textContent); if (!t) return null;
        const links = [...n.children].filter((c) => c.localName === 'link');
        const al = links.find((l) => l.getAttribute('href') && (!l.getAttribute('rel') || l.getAttribute('rel') === 'alternate')) || links.find((l) => l.getAttribute('href'));
        let link = al ? al.getAttribute('href') : (links[0] && links[0].textContent.trim()) || (kid(n, 'guid') || {}).textContent || '';
        if (!/^https?:\/\//i.test(link)) link = '';
        const dt = (kid(n, 'pubDate') || kid(n, 'published') || kid(n, 'updated') || kid(n, 'date') || {}).textContent;
        const th = any(n, 'thumbnail'), mc = [...n.getElementsByTagNameNS('*', 'content')].find((c) => c.getAttribute('url') && /image|jpe?g|png|webp/i.test(`${c.getAttribute('medium')}${c.getAttribute('type')}${c.getAttribute('url')}`));
        const enc = [...n.children].find((c) => c.localName === 'enclosure' && /^image\//.test(c.getAttribute('type') || ''));
        let img = (th && th.getAttribute('url')) || (mc && mc.getAttribute('url')) || (enc && enc.getAttribute('url')) || '';
        if (!/^https:\/\//i.test(img)) img = '';
        const vid = any(n, 'videoId'); const yt = vid && /^[\w-]{11}$/.test(vid.textContent.trim()) ? vid.textContent.trim() : '';
        const desc = this.plain((kid(n, 'description') || kid(n, 'summary') || any(n, 'description') || {}).textContent).slice(0, 400);
        return { t: t.slice(0, 220), link, at: Date.parse(dt || '') || 0, img, yt, desc, src };
      }).filter(Boolean);
      return { title, items };
    },
    /* one feed: memory first, then this device's copy, then the network (at most every 15 minutes) */
    async get(url, name, fresh) {
      const m = this.mem.get(url); if (m && !fresh && Date.now() - m.at < this.TTL) return m;
      if (this.busy.has(url)) return this.busy.get(url);
      const p = (async () => {
        try {
          const f = this.parse(await this.text(url), name || hostOf(url));
          const v = { at: Date.now(), title: f.title, items: f.items.map((i) => ({ ...i, src: name || f.title || hostOf(url) })) };
          this.mem.set(url, v); this.keep(); return v;
        } finally { this.busy.delete(url); }
      })();
      this.busy.set(url, p); return p;
    },
    keep() { clearTimeout(this.kt); this.kt = setTimeout(() => { const o = {}; for (const [u, v] of this.mem) o[u] = { at: v.at, title: v.title, items: v.items.slice(0, 20) }; ok(() => Store.raw.set('fdCache', o)); }, 1500); },
    restore() { const o = ok(() => Store.raw.get('fdCache', {}), {}) || {}; Object.entries(o).forEach(([u, v]) => { if (v && Array.isArray(v.items)) this.mem.set(u, { ...v, at: Math.min(v.at || 0, Date.now() - this.TTL + 20e3) }); }); },
    /* every feed the person added, newest headline first */
    async all(fresh) {
      const got = await Promise.all(this.list().map((f) => this.get(f.u, f.n, fresh).then((v) => v.items).catch(() => (this.mem.get(f.u) || {}).items || [])));
      const seen = new Set(); return got.flat().filter((i) => { const k = i.t.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => b.at - a.at);
    },
    cached() { const seen = new Set(); return this.list().flatMap((f) => (this.mem.get(f.u) || {}).items || []).filter((i) => !seen.has(i.t) && seen.add(i.t)).sort((a, b) => b.at - a.at); },
    async add(u, n) {
      u = String(u || '').trim(); if (!u) return;
      if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
      if (!ok(() => new URL(u), null)) throw new Error('That is not a web address');
      if (this.list().some((f) => f.u === u)) throw new Error('That feed is already in your list');
      if (this.list().length >= this.MAX) throw new Error(`You can add up to ${this.MAX} feeds`);
      const v = await this.get(u, n, true);
      if (!v.items.length) throw new Error('That feed has no headlines right now');
      setCfg('fdFeeds', [...this.list(), { u, n: (n || v.title || hostOf(u)).slice(0, 60) }]);
      this.mem.set(u, { ...v, items: v.items.map((i) => ({ ...i, src: (n || v.title || hostOf(u)).slice(0, 60) })) });
      return v;
    },
    remove(u) { setCfg('fdFeeds', this.list().filter((f) => f.u !== u)); this.mem.delete(u); this.keep(); },
    open(i) {
      if (!i) return;
      if (i.yt) { if (typeof openTrailer === 'function') openTrailer(i.yt); return; }
      if (!i.link) return;
      if (!IS_TV) { window.open(i.link, '_blank', 'noopener'); return; }
      // a TV has no good browser: the story stays on the phone, by its QR code
      X8.layer('fdRead', { label: 'Headline', icon: 'newspaper', eyebrow: i.src || 'News' });
      let qr = ''; try { qr = QR.svg(i.link); } catch (e) { qr = ''; }
      X8.body('fdRead').innerHTML = `<div class="fd-read"><div><h3 class="x8-h">${esc(i.t)}</h3>${i.desc ? `<p class="sub">${esc(i.desc)}</p>` : ''}<p class="fd-read-src">${esc(i.src || '')}${i.at ? ` · ${esc(ago(i.at))}` : ''}</p></div>
        ${qr ? `<figure class="fd-qr">${qr}<figcaption>Scan with your phone to read it</figcaption></figure>` : ''}</div>`;
      X8.open('fdRead'); icons();
    },
  };

  /* ================= the ticker ================= */
  const Ticker = {
    el: null, sig: '', items: [], fadeT: 0, fi: 0, at: 0,
    want() {
      if (!CFG.fdTicker || kids() || !Feeds.list().length) return false;
      if (document.body.classList.contains('saver-on')) return !!CFG.fdSaver;
      const b = document.body.classList, dt = $('#detail');
      if (b.contains('locked') || b.contains('intro-on') || (dt && !dt.hidden) || ok(() => typeof X8 !== 'undefined' && X8.top(), null)) return false;
      return typeof S !== 'undefined' && S.view === 'home' && !!$('#player') && $('#player').hidden;
    },
    build() {
      const el = document.createElement('div'); el.id = 'fdTick'; el.className = 'fd-tick'; el.hidden = true; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Headlines');
      el.innerHTML = '<span class="fd-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 11a9 9 0 0 1 9 9M4 4a16 16 0 0 1 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="5" cy="19" r="1.6" fill="currentColor"/></svg></span><div class="fd-vp"><div class="fd-track"></div></div>';
      el.addEventListener('click', (e) => { const a = e.target.closest('[data-fdi]'); if (!a) return; e.preventDefault(); Feeds.open(this.items[Number(a.dataset.fdi)]); });
      document.body.appendChild(el); return (this.el = el);
    },
    paint() {
      const el = this.el || this.build(), tr = $('.fd-track', el);
      const list = Feeds.cached().slice(0, 30); this.items = list;
      const one = still() || tm();
      el.classList.toggle('fd-one', one);
      el.style.setProperty('--fd-tm', tm() ? 1 : 0);
      const sig = `${one}|${CFG.fdSpeed}|${list.map((i) => i.t).join('|')}`; if (sig === this.sig) return; this.sig = sig;
      clearInterval(this.fadeT);
      if (!list.length) { tr.innerHTML = '<span class="fd-it fd-wait">Loading headlines…</span>'; return; }
      const item = (i, n) => `<a class="fd-it" href="${esc(i.link || '#')}" data-fdi="${n}" tabindex="-1" rel="noopener"${i.link ? '' : ' aria-disabled="true"'}><b translate="no">${esc(i.src || '')}</b>${esc(i.t)}</a>`;
      if (one) {
        this.fi = 0; tr.style.animation = 'none'; tr.innerHTML = item(list[0], 0);
        this.fadeT = setInterval(() => {
          const it = $('.fd-it', tr); if (!it) return; it.classList.add('out');
          setTimeout(() => { this.fi = (this.fi + 1) % this.items.length; tr.innerHTML = item(this.items[this.fi], this.fi); }, 420);
        }, 7000);
        return;
      }
      const run = list.map(item).join('<i class="fd-sep" aria-hidden="true"></i>');
      tr.innerHTML = `<span class="fd-run">${run}<i class="fd-sep" aria-hidden="true"></i></span><span class="fd-run" aria-hidden="true">${run}<i class="fd-sep"></i></span>`;
      requestAnimationFrame(() => {
        const w = ($('.fd-run', tr) || {}).offsetWidth || 1000, pps = { slow: 38, normal: 62, fast: 96 }[CFG.fdSpeed] || 62;
        tr.style.animation = 'none'; void tr.offsetWidth; tr.style.setProperty('--fd-w', `${w}px`); tr.style.animation = `fd-roll ${Math.round(w / pps)}s linear infinite`;
      });
    },
    // where it sits: the bottom of the screen, above a phone's tab bar, inside Ambient Mode while that shows
    place() {
      const el = this.el; if (!el) return;
      const sv = $('#saver'), inSaver = document.body.classList.contains('saver-on') && sv && !sv.hidden;
      if (inSaver && el.parentNode !== sv) sv.appendChild(el); else if (!inSaver && el.parentNode !== document.body) document.body.appendChild(el);
      let lift = 0;
      if (!inSaver) ['#mtabs', '#mkPill', '#mkPillTog'].forEach((q) => { const t = $(q); if (!t) return; const r = t.getBoundingClientRect(); if (!r.width || getComputedStyle(t).visibility === 'hidden') return; if (r.height && r.top > innerHeight * 0.6) lift = Math.max(lift, Math.round(innerHeight - r.top + 6)); });
      el.style.setProperty('--fd-lift', `${lift}px`); el.classList.toggle('fd-float', lift > 0);
      // the assistant's round button moves up just enough to clear the ticker
      const fab = $('#mikoFab');
      if (fab && !inSaver) { const was = parseFloat(document.documentElement.style.getPropertyValue('--fd-fab')) || 0, fr = fab.getBoundingClientRect(), tr = el.getBoundingClientRect();
        if (fr.width && tr.height) {
          // in True Minimalist mode it also clears the page dots that sit just above the ticker
          let top = tr.top; const dots = document.documentElement.classList.contains('tm') && $('.tm-dots');
          if (dots) { const dr = dots.getBoundingClientRect(); if (dr.height && dr.top > innerHeight * 0.6 && fr.left < dr.right && fr.right > dr.left) top = Math.min(top, dr.top); }
          const need = Math.min(0, Math.round(top - 8 - (fr.bottom - was))); document.documentElement.style.setProperty('--fd-fab', `${need}px`);
        } }
      el.classList.toggle('fd-in-saver', !!inSaver);
      document.documentElement.classList.toggle('fd-saver-tick', !!inSaver && !el.hidden); // old TV engines drop body:has() rules
    },
    tick() {
      const on = this.want(), html = document.documentElement;
      if (!on) { if (this.el && !this.el.hidden) { this.el.hidden = true; clearInterval(this.fadeT); this.sig = ''; } html.classList.contains('fd-on') && html.classList.remove('fd-on'); html.classList.remove('fd-saver-tick'); return; }
      if (!this.el) this.build();
      const was = this.el.hidden; this.el.hidden = false; html.classList.toggle('fd-on', !document.body.classList.contains('saver-on'));
      this.place(); this.paint();
      if (was || Date.now() - this.at > Feeds.TTL) { this.at = Date.now(); Feeds.all().then(() => { this.sig = ''; this.paint(); }).catch(() => {}); }
    },
    init() { setInterval(() => this.tick(), 1000); addEventListener('resize', () => this.place()); },
  };

  /* ================= Home rows: Headlines, From your channels ================= */
  const YT = {
    MAX: 40,
    list() { return arr(CFG.ytChans).filter((c) => c && /^UC[\w-]{22}$/.test(c.id)).slice(0, this.MAX); },
    feed: (id) => `https://www.youtube.com/feeds/videos.xml?channel_id=${id}`,
    async resolve(q) {
      q = String(q || '').trim(); if (!q) throw new Error('Type a channel link or @name');
      const { url: b, key } = Feeds.relay(); if (!b) throw new Error('This needs an internet connection');
      const r = await timed(`${b}/functions/v1/feed-relay?yt=${encodeURIComponent(q)}`, 15000, { headers: { apikey: key } });
      const j = await r.json().catch(() => ({})); if (!r.ok || !j.id) throw new Error(j.error || 'No YouTube channel found');
      return j;
    },
    async add(q) {
      const j = await this.resolve(q);
      if (this.list().some((c) => c.id === j.id)) throw new Error('That channel is already in your list');
      if (this.list().length >= this.MAX) throw new Error(`You can add up to ${this.MAX} channels`);
      setCfg('ytChans', [...this.list(), { id: j.id, n: String(j.name || 'YouTube channel').slice(0, 60) }]); return j;
    },
    remove(id) { setCfg('ytChans', this.list().filter((c) => c.id !== id)); Feeds.mem.delete(this.feed(id)); },
    // Google Takeout › YouTube › subscriptions.csv: Channel Id, Channel Url, Channel Title
    importCsv(text) {
      const have = new Set(this.list().map((c) => c.id)), add = [];
      String(text || '').split(/\r?\n/).forEach((line) => {
        const m = /^(UC[\w-]{22}),[^,]*,(.*)$/.exec(line.trim()); if (!m || have.has(m[1])) return;
        have.add(m[1]); add.push({ id: m[1], n: m[2].replace(/^"|"$/g, '').replace(/""/g, '"').slice(0, 60) || 'YouTube channel' });
      });
      const room = Math.max(0, this.MAX - this.list().length), took = add.slice(0, room);
      if (took.length) setCfg('ytChans', [...this.list(), ...took]);
      return { added: took.length, left: add.length - took.length };
    },
    async videos() {
      const chans = this.list(); if (!chans.length) return [];
      const got = await Promise.all(chans.map((c) => Feeds.get(this.feed(c.id), c.n).then((v) => v.items.slice(0, 4)).catch(() => [])));
      return got.flat().filter((i) => i.yt).sort((a, b) => b.at - a.at).slice(0, 30);
    },
  };
  const Rows = {
    card(i, n, kind) {
      const img = i.yt ? `https://i.ytimg.com/vi/${i.yt}/mqdefault.jpg` : i.img;
      const pic = img ? `<img src="${esc(img)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-nofb="1">` : `<span class="fd-noimg" translate="no">${esc(i.src || '')}</span>`;
      return `<div class="card wide fd-card${img ? '' : ' fd-plain'}" tabindex="0" role="button" data-nav data-fdc="${kind}:${n}" aria-label="${esc(i.t)}">
        <div class="card-inner"><div class="layer l0">${pic}</div><div class="layer l1"></div><div class="layer l2">
          ${i.yt ? '<span class="fd-yt" translate="no" aria-label="YouTube"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="4" fill="#FF0033"/><path d="M10 9v6l5.2-3z" fill="#fff"/></svg>YouTube</span>' : ''}
          <div class="info fd-info"><div class="pills"><span class="pill" translate="no">${esc(i.src || '')}</span>${i.at ? `<span class="pill">${esc(ago(i.at))}</span>` : ''}</div><div class="card-title">${esc(i.t)}</div></div></div></div></div>`;
    },
    bind(sec, items, kind) {
      sec.addEventListener('click', (e) => { const c = e.target.closest('[data-fdc]'); if (!c) return; e.preventDefault(); e.stopPropagation(); Feeds.open(items[Number(c.dataset.fdc.split(':')[1])]); }, true);
      sec.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.keyCode !== 13 && e.keyCode !== 23) return; const c = e.target.closest('[data-fdc]'); if (!c) return; e.preventDefault(); e.stopPropagation(); Feeds.open(items[Number(c.dataset.fdc.split(':')[1])]); }, true);
    },
    async paint(rows) {
      if (!rows || kids()) return;
      const anchor = () => $('#cwRow', rows) || $('#srvRow', rows);
      const put = (sec) => { const a = anchor(); if (a) a.after(sec); else rows.prepend(sec); };
      if (CFG.ytHub && CFG.ytHome !== false && YT.list().length && !$('#ytRow', rows)) {
        const sec = rowShell('From your channels', '', { id: 'ytRow' }); sec.dataset.rk = 'ytchans'; put(sec);
        YT.videos().then((v) => { if (!sec.isConnected) return; if (!v.length) { sec.remove(); return; } fillRail(sec, v.map((i, n) => this.card(i, n, 'yt')).join('')); this.bind(sec, v, 'yt'); }).catch(() => sec.remove());
      }
      if (CFG.fdHome && Feeds.list().length && !$('#fdRow', rows)) {
        const sec = rowShell('Headlines', '', { id: 'fdRow' }); sec.dataset.rk = 'headlines'; put(sec);
        Feeds.all().then((v) => { v = v.slice(0, 24); if (!sec.isConnected) return; if (!v.length) { sec.remove(); return; } fillRail(sec, v.map((i, n) => this.card(i, n, 'fd')).join('')); this.bind(sec, v, 'fd'); }).catch(() => sec.remove());
      }
    },
    // Home draws its rows more than once (boot, seat change, settings): each new set of rows gets ours once
    seen: new WeakSet(),
    check() {
      const rows = $('#homeRows'), f = rows && rows.firstElementChild; if (!f || this.seen.has(f)) return;
      if (!(CFG.fdHome && Feeds.list().length) && !(CFG.ytHub && CFG.ytHome !== false && YT.list().length)) return;
      this.seen.add(f); try { this.paint(rows); } catch (e) { console.warn('3.5.1 rows', e); }
      if (rows.firstElementChild) this.seen.add(rows.firstElementChild);
    },
    init() { setInterval(() => { if (typeof S !== 'undefined' && S.view === 'home') this.check(); }, 1000); },
  };

  /* ================= Ambient Mode: films from, story and rating ================= */
  const Amb = {
    FROM: [['home', 'Home and my list'], ['list', 'My list only'], ['popular', 'Popular films and series']],
    pop: [], popAt: 0,
    async popular() {
      if (this.pop.length && Date.now() - this.popAt < 6 * 3600e3) return this.pop;
      const get = (t) => timed(`https://v3-cinemeta.strem.io/catalog/${t}/top.json`, 10000).then((r) => r.json()).then((j) => arr(j.metas).map((m) => ({ ...m, type: m.type || t }))).catch(() => []);
      const [a, b] = await Promise.all([get('movie'), get('series')]), out = [];
      for (let i = 0; i < 40; i++) { if (a[i]) out.push(a[i]); if (b[i]) out.push(b[i]); }
      this.pop = out.filter((m) => m && m.id && m.background && (!kids() || ok(() => Seats.kidSafe(m), false))); this.popAt = Date.now();
      return this.pop;
    },
    cfg() { return typeof AmbStudio !== 'undefined' ? AmbStudio.cfg() : {}; },
    init() {
      if (typeof AmbStudio === 'undefined' || typeof Saver === 'undefined') return;
      const clean = AmbStudio.clean.bind(AmbStudio);
      AmbStudio.clean = (a) => { const r = clean(a), s = a && typeof a === 'object' ? a : {}; r.from = this.FROM.some((x) => x[0] === s.from) ? s.from : 'home'; r.info = s.info === true; return r; };
      if (this.cfg().from === 'popular') this.popular();
      const pool = Saver.pool.bind(Saver);
      Saver.pool = function () {
        const a = Amb.cfg(), base = pool();
        if (a.src === 'mine' && base.some((m) => m.photo)) return base;
        const photos = base.filter((m) => m.photo);
        if (a.from === 'list') { const l = arr(S.watchlist).filter((m) => m && metaBg(m)); if (l.length >= 2) return l.concat(photos); }
        if (a.from === 'popular') { if (Amb.pop.length >= 2) return Amb.pop.concat(photos); Amb.popular(); }
        return base;
      };
      // the story and rating sit under the title; a title without them asks its addon once
      const prep = Saver.prep.bind(Saver);
      Saver.prep = async function (m) {
        const sc = await prep(m); if (!sc || !sc.front || m.photo || !Amb.cfg().info) return sc;
        let full = m;
        if (!m.description || !m.imdbRating) {
          const hit = [...arr(S.hero), ...arr(S.watchlist), ...Amb.pop].find((x) => x && x.id === m.id && x.description);
          if (hit) full = { ...m, ...hit };
          else if (m.type && m.id) full = { ...m, ...(await Promise.race([engine.fetchMeta(m.type, m.id).catch(() => null), new Promise((r) => setTimeout(() => r(null), 4000))]) || {}) };
        }
        const hud = $('.sv-hud', sc.front);
        if (hud && full.imdbRating && !m.imdbRating) hud.insertAdjacentHTML('afterbegin', `<span class="sv-pill"><b class="sv-imdb">IMDb</b> ${esc(full.imdbRating)}</span>`);
        const d = String(full.description || '').replace(/\s+/g, ' ').trim();
        if (hud && d) hud.insertAdjacentHTML('afterend', `<p class="sv-desc">${esc(d.length > 260 ? `${d.slice(0, 257).replace(/\s+\S*$/, '')}…` : d)}</p>`);
        sc.front.classList.add('sv-info');
        return sc;
      };
      // two more choices in Ambient Studio, right under Show
      const render = AmbStudio.render.bind(AmbStudio);
      AmbStudio.render = function () {
        render(); const d = this.draft; if (!d) return;
        const g = $(`#${this.ID} .as-ctl .ls-grp`); if (!g) return;
        g.insertAdjacentHTML('afterend', `${d.src === 'mine' ? '' : `<div class="ls-grp"><h3>Films from</h3>${this.chips('from', Amb.FROM, d.from || 'home')}</div>`}<div class="ls-grp"><h3>Summary and rating</h3>${this.chips('info', [['0', 'Off'], ['1', 'On']], d.info ? '1' : '0')}</div>`);
      };
      const act = AmbStudio.act.bind(AmbStudio);
      AmbStudio.act = function (k0) {
        const i = k0.indexOf(':'), k = k0.slice(0, i), v = k0.slice(i + 1);
        if (k === 'from' && this.draft) { this.draft.from = v; if (v === 'popular') Amb.popular(); this.refresh(k0); return; }
        if (k === 'info' && this.draft) { this.draft.info = v === '1'; this.refresh(k0); return; }
        return act(k0);
      };
    },
  };

  /* ================= a Live TV channel from Ambient Mode and when the TV wakes ================= */
  const Wake = {
    WHEN: [['saver', 'From Ambient Mode (OK plays it)'], ['wake', 'Also when the TV wakes up'], ['open', 'Also every time MKCinema opens']],
    get() { const v = ok(() => Store.raw.get('lvWake', null), null); return v && typeof v === 'object' && v.k ? v : null; },
    set(v) { ok(() => Store.raw.set('lvWake', v)); this.native(); Keys.native(); },
    // Android TV app 1.18.1+: the app itself brings MKCinema back on the channel when the TV wakes from standby
    hasNative() { return IS_TV && typeof window.MKAndroid !== 'undefined' && typeof MKAndroid.wakeSet === 'function'; },
    native() { if (!this.hasNative()) return null; const w = this.get(), on = !!(w && (w.when === 'wake' || w.when === 'open'));
      try { return JSON.parse(MKAndroid.wakeSet(JSON.stringify({ on, name: on ? w.n || '' : '' })) || '{}'); } catch (e) { return null; } },
    nativeState() { if (!this.hasNative()) return null; try { return JSON.parse(MKAndroid.wakeGet() || '{}'); } catch (e) { return null; } },
    when() { return (this.get() || {}).when || 'saver'; },
    async find(k) {
      if (typeof Channels === 'undefined') return null;
      await Channels.loadMerged().catch(() => null);
      for (const d of Channels.data.values()) { const c = (d.channels || []).find((x) => Channels.key(x) === k); if (c) return c; }
      return null;
    },
    async play(why) {
      const w = this.get(); if (!w || kids()) return false;
      if (Date.now() - (this.lastPlay || 0) < 20e3) return false; this.lastPlay = Date.now();
      if (Keys.pending) return false; // a channel button or shortcut just asked for its own channel
      const c = await this.find(w.k);
      if (!c) { toast(`${w.n || 'Your channel'} is not in your playlists any more. Choose another in Settings › Home.`, 'info', 5000); return false; }
      if (typeof Saver !== 'undefined' && Saver.isOpen) Saver.close();
      if (typeof MKLog !== 'undefined') MKLog.add('info', `Live TV from ${why}`);
      Channels.tune(c); return true;
    },
    async pick(done) {
      if (typeof Channels === 'undefined' || !Channels.lists().length) { toast('Add a Live TV playlist first (Live TV › Add your own playlist).', 'info', 4500); return; }
      X8.layer('lvWakePick', { label: 'Choose a channel', icon: 'radio-tower', eyebrow: 'Live TV' });
      const b = X8.body('lvWakePick'); b.innerHTML = '<p class="sub">Loading your channels…</p>'; X8.open('lvWakePick');
      await Channels.loadMerged().catch(() => null);
      const all = [...Channels.data.values()].flatMap((d) => d.channels || []), favs = Channels.favs(), rec = Channels.recentKeys ? Channels.recentKeys() : [];
      const seen = new Set(), pickd = [];
      const push = (c) => { const k = Channels.key(c); if (!c || seen.has(k)) return; seen.add(k); pickd.push(c); };
      all.filter((c) => favs.has(Channels.key(c))).forEach(push); rec.forEach((k) => push(all.find((c) => Channels.key(c) === k))); all.forEach(push);
      const cur = (this.get() || {}).k;
      const draw = (q) => {
        const low = String(q || '').toLowerCase(), list = pickd.filter((c) => !low || String(c.name || '').toLowerCase().includes(low)).slice(0, 120);
        $('#lvwList', b).innerHTML = list.length ? list.map((c) => `<button type="button" class="lvw-ch${Channels.key(c) === cur ? ' on' : ''}" data-nav data-lvw="${esc(Channels.key(c))}">${c.logo ? `<img src="${esc(c.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-nofb="1">` : '<i data-lucide="tv"></i>'}<span translate="no">${esc(c.name || '')}</span>${favs.has(Channels.key(c)) ? '<i data-lucide="star" class="lvw-fav"></i>' : ''}</button>`).join('') : '<p class="sub">No channel with that name.</p>';
        icons();
      };
      b.innerHTML = `<h3 class="x8-h">Which channel?</h3><p class="sub">Your favourites come first, then the channels you watched last.</p>
        <input class="inp lvw-q" id="lvwQ" placeholder="Find a channel" spellcheck="false" aria-label="Find a channel"><div class="lvw-list" id="lvwList"></div>`;
      draw(''); $('#lvwQ', b).addEventListener('input', (e) => draw(e.target.value));
      b.onclick = (e) => {
        const t = e.target.closest('[data-lvw]'); if (!t) return;
        const c = pickd.find((x) => Channels.key(x) === t.dataset.lvw); if (!c) return;
        X8.close('lvWakePick');
        if (done) { done(c); return; }
        this.set({ k: Channels.key(c), n: c.name || '', when: this.when() }); toast(`${c.name} is your channel`, 'ok'); if (!$('#settings').hidden) renderSettingsBody();
      };
      if (IS_TV) setTimeout(() => { const f = $('[data-lvw]', b); if (f) Nav.focus(f, true); }, 80);
    },
    init() {
      if (typeof Saver !== 'undefined') {
        // OK in Ambient Mode plays the channel instead of opening the film
        const watch = Saver.watch.bind(Saver);
        Saver.watch = function () { if (Wake.get() && !kids()) { Wake.play('Ambient Mode'); return; } return watch.apply(this, arguments); };
        const open = Saver.open.bind(Saver);
        Saver.open = function () {
          const r = open.apply(this, arguments), w = Wake.get();
          setTimeout(() => {
            const el = Saver.el; if (!el || !w || kids()) return;
            const h = $('.sv-hint', el); if (h) { const spans = $$('span', h); const s = spans.find((x) => /Watch$/.test(x.textContent)); const t = `${IS_TV ? 'OK' : 'Enter'} ${w.n || 'Live TV'}`; if (s) s.textContent = t; else h.insertAdjacentHTML('beforeend', `<span>${esc(t)}</span>`); }
            $$('.sv-watch', el).forEach((x) => x.classList.add('sv-live'));
          }, 60);
          return r;
        };
        const swap = Saver.swap && Saver.swap.bind(Saver);
        if (swap) Saver.swap = function (sc) { const w = Wake.get(); if (w && sc && sc.front && !kids()) { const x = $('.sv-watch', sc.front); if (x) x.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16v11H4zM9 3l3 3 3-3" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg><span>Press ${IS_TV ? 'OK' : 'Enter'} for </span><b translate="no">${esc(w.n || 'Live TV')}</b>`; } return swap.apply(this, arguments); };
      }
      // the TV went to sleep with MKCinema open (or MKCinema was away 10 minutes): back on the channel
      let away = 0;
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) { away = Date.now(); return; }
        const w = this.get(), gone = away ? Date.now() - away : 0; away = 0;
        if (!w || (w.when !== 'wake' && w.when !== 'open') || gone < 10 * 60e3 || this.hasNative()) return;
        if ($('#player') && !$('#player').hidden) return;
        setTimeout(() => this.play('the TV waking up'), 600);
      });
      this.native(); // the Android TV app learns the choice again after an update
      // every time MKCinema opens
      const w = this.get();
      if (w && w.when === 'open') {
        let tries = 0; const go1 = () => { if (typeof S !== 'undefined' && S.booted) { setTimeout(() => this.play('MKCinema opening'), 900); return; } if (++tries < 60) setTimeout(go1, 500); };
        go1();
      }
    },
    rows() {
      const w = this.get();
      return [
        { key: 'lvWake', label: 'Live TV channel', help: 'A channel from your playlists that Ambient Mode starts when you press OK, and, if you like, when the TV wakes up. Set on each device.', type: 'button', text: w ? w.n || 'Change' : 'Choose', icon: 'radio-tower', run: () => this.pick() },
        ...(w ? [
          { key: 'lvWakeWhen', label: 'When it starts', type: 'select', options: this.WHEN, get: () => this.when(), set: (v) => { const x = this.get(); if (x) this.set({ ...x, when: v }); } },
          ...(() => { const n = (w.when === 'wake' || w.when === 'open') && this.nativeState(); return n && n.needsPerm && !n.canOpen ? [
            { key: 'lvWakePerm', label: 'Open over other apps', help: 'Lets MKCinema come to the front on your channel when the TV wakes, even if the TV shows its own home screen first. Turn on MKCinema in the list that opens.', type: 'button', text: 'Allow', icon: 'external-link',
              run: () => { let ok1 = false; try { ok1 = MKAndroid.wakePerm(); } catch (e) { ok1 = false; } if (!ok1) toast('This TV has no such setting. Your channel still starts when MKCinema was open as the TV went to sleep.', 'info', 6000); } },
          ] : []; })(),
          { key: 'lvWakeOff', label: 'No channel', help: 'OK in Ambient Mode opens the film again.', type: 'button', text: 'Remove', icon: 'x', run: () => { this.set(null); renderSettingsBody(); toast('Ambient Mode opens films again', 'ok'); } },
        ] : []),
      ];
    },
  };


  /* ================= Live TV channels on remote buttons ================= */
  const Keys = {
    SLOTS: ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'red', 'green', 'yellow', 'blue'],
    COLOUR: { red: 'Red button', green: 'Green button', yellow: 'Yellow button', blue: 'Blue button' },
    CODES: { 403: 'red', 404: 'green', 405: 'yellow', 406: 'blue', ColorF0Red: 'red', ColorF1Green: 'green', ColorF2Yellow: 'yellow', ColorF3Blue: 'blue' },
    label(b) { if (this.COLOUR[b]) return this.COLOUR[b]; if (/^kc:/.test(b)) { const x = this.get()[b]; return `Remote button: ${(x && x.lb) || b.slice(3)}`; } return `Button ${b}`; },
    // Android TV app 1.18.1+: channel buttons from anywhere on the TV (KeyService, Android's accessibility settings)
    app() { return typeof window.MKAndroid !== 'undefined' && typeof MKAndroid.keySvc === 'function'; },
    svc(on) {
      if (!this.app()) return false;
      if (on === undefined) { try { on = !!JSON.parse(MKAndroid.keySvc() || '{}').on; } catch (e) { on = false; } }
      const was = this.svcOn; this.svcOn = !!on;
      if (was !== undefined && was !== this.svcOn && $('#settings') && !$('#settings').hidden && $('#setBody [data-key="lvKeySvc"], #setBody .lvk-svc')) renderSettingsBody();
      if (this.svcOn && this.wantLearn) { const go = this.wantLearn; this.wantLearn = null; X8.close('lvKeyAllow'); setTimeout(go, 400); }
      return this.svcOn;
    },
    allow(then) {
      this.wantLearn = then || null;
      X8.layer('lvKeyAllow', { label: 'Buttons everywhere', icon: 'keyboard', eyebrow: 'Live TV' });
      const b = X8.body('lvKeyAllow');
      b.innerHTML = `<div class="lvk-allow"><h3 class="x8-h">Let your buttons work everywhere</h3>
        <p class="sub">Android lets an app notice remote buttons while another app is on screen only through its accessibility settings.</p>
        <p class="sub">MKCinema then listens only for the buttons you gave a channel. Every other button goes straight through to the TV, and nothing is saved or sent anywhere.</p>
        <p class="sub">In the list that opens, choose <b>MKCinema channel buttons</b>, turn it on and confirm. Then press Back to come back here.</p>
        <div class="lvk-acts"><button type="button" class="btn btn-prime" data-nav data-lvka="go"><i data-lucide="external-link"></i><span>Open accessibility settings</span></button><button type="button" class="btn btn-ghost" data-nav data-lvka="no"><span>Not now</span></button></div></div>`;
      X8.open('lvKeyAllow'); icons();
      b.onclick = (e) => {
        const t = e.target.closest('[data-lvka]'); if (!t) return;
        if (t.dataset.lvka === 'no') { this.wantLearn = null; X8.close('lvKeyAllow'); return; }
        let ok1 = false; try { ok1 = MKAndroid.keyPerm(); } catch (e2) { ok1 = false; }
        if (!ok1) toast('This TV has no accessibility settings MKCinema can open. Look for Accessibility in the TV’s own settings.', 'info', 6000);
      };
      if (IS_TV) setTimeout(() => { const f = $('[data-lvka="go"]', b); if (f) Nav.focus(f, true); }, 80);
    },
    // "press the button now": KeyService reports the next press as learned(slot, label)
    learn(c) {
      if (!this.svc()) { this.allow(() => this.learn(c)); return; }
      let ok1 = false; try { ok1 = MKAndroid.keyLearn(); } catch (e) { ok1 = false; }
      if (!ok1) { this.allow(() => this.learn(c)); return; }
      X8.layer('lvKeyLearn', { label: 'Press the button', icon: 'keyboard', eyebrow: c.name || 'Live TV' });
      X8.body('lvKeyLearn').innerHTML = `<div class="lvk-learn"><div class="lvk-pulse" aria-hidden="true"></div><h3 class="x8-h">Press the button you want on your remote</h3><p class="sub">Any button except Back, Home, OK, the arrows, volume and power. Waiting 20 seconds.</p></div>`;
      X8.open('lvKeyLearn'); icons();
      clearTimeout(this.learnT);
      this.onLearn = (slot, lb) => {
        clearTimeout(this.learnT); this.onLearn = null; X8.close('lvKeyLearn');
        const m = this.get(); m[slot] = { k: Channels.key(c), n: c.name || '', lb: this.COLOUR[slot] ? '' : lb }; this.put(m);
        toast(`${this.label(slot)}: ${c.name}`, 'ok'); if (!$('#settings').hidden) renderSettingsBody();
      };
      this.learnT = setTimeout(() => { this.onLearn = null; X8.close('lvKeyLearn'); toast('No button press came in. Try again.', 'info'); }, 20e3);
    },
    learned(slot, lb) { if (this.onLearn) this.onLearn(String(slot), String(lb || '')); return 1; },
    get() { const v = ok(() => Store.raw.get('lvKeys', null), null); return v && typeof v === 'object' ? v : {}; },
    put(m) { ok(() => Store.raw.set('lvKeys', m)); this.native(); },
    native() {
      if (typeof window.MKAndroid === 'undefined' || typeof MKAndroid.chSync !== 'function') return;
      const m = this.get(), list = [...this.SLOTS, ...Object.keys(m).filter((b) => /^kc:\d+$/.test(b))].filter((b) => m[b] && m[b].k).map((b) => ({ k: m[b].k, n: m[b].n || '', b }));
      const w = Wake.get(); if (w && !list.some((x) => x.k === w.k)) list.push({ k: w.k, n: w.n || '', b: '' });
      try { MKAndroid.chSync(JSON.stringify(list)); } catch (e) { /* older app */ }
    },
    // a button in MKCinema, or a channel link from outside (mkcinema://channel, Android TV app 1.18.1+)
    async open(k, n) {
      if (kids()) return 0;
      this.pending = true; Wake.lastPlay = Date.now();
      try {
        let c = await Wake.find(k);
        if (!c && n && typeof Channels !== 'undefined') { const low = String(n).toLowerCase(); for (const d of Channels.data.values()) { c = (d.channels || []).find((x) => String(x.name || '').toLowerCase() === low); if (c) break; } }
        if (!c) { toast(`${n || 'That channel'} is not in your playlists any more. Give the button another channel in Settings › Music and Live TV.`, 'info', 5000); return 0; }
        if (typeof Saver !== 'undefined' && Saver.isOpen) Saver.close();
        if (typeof MKLog !== 'undefined') MKLog.add('info', 'Live TV from a channel button');
        Channels.tune(c); return 1;
      } finally { setTimeout(() => { this.pending = false; }, 1500); }
    },
    press(b) { const x = this.get()[b]; if (!x || !x.k) return 0; this.open(x.k, x.n); return 1; },
    add() {
      Wake.pick((c) => {
        const m = this.get(), free = this.SLOTS.filter((b) => !m[b]);
        X8.layer('lvKeyPick', { label: 'Which button?', icon: 'keyboard', eyebrow: c.name || 'Live TV' });
        const b = X8.body('lvKeyPick');
        b.innerHTML = `<h3 class="x8-h">Which button?</h3><p class="sub">Number buttons work on Home and in menus. Colour buttons work everywhere in MKCinema, also during a film.</p>
          <div class="lvw-list lvk-list">${this.app() ? `<button type="button" class="lvw-ch lvk-b lvk-any" data-nav data-lvk="any"><b class="lvk-n"><i data-lucide="keyboard"></i></b><span>Another button on my remote</span></button>` : ''}${(free.length ? free : this.SLOTS).map((x) => `<button type="button" class="lvw-ch lvk-b lvk-${x}" data-nav data-lvk="${x}"><b class="lvk-n">${x.length === 1 ? x : ''}</b><span>${esc(this.label(x))}</span>${m[x] ? `<small translate="no">${esc(m[x].n || '')}</small>` : ''}</button>`).join('')}</div>`;
        X8.open('lvKeyPick'); icons();
        b.onclick = (e) => {
          const t = e.target.closest('[data-lvk]'); if (!t) return;
          if (t.dataset.lvk === 'any') { X8.close('lvKeyPick'); this.learn(c); return; }
          const mm = this.get(); mm[t.dataset.lvk] = { k: Channels.key(c), n: c.name || '' }; this.put(mm);
          X8.close('lvKeyPick'); toast(`${this.label(t.dataset.lvk)}: ${c.name}`, 'ok'); if (!$('#settings').hidden) renderSettingsBody();
        };
        if (IS_TV) setTimeout(() => { const f = $('[data-lvk]', b); if (f) Nav.focus(f, true); }, 80);
      });
    },
    rows() {
      const g = typeof SetTidy !== 'undefined' && SetTidy.PLAN && SetTidy.PLAN.media && SetTidy.PLAN.media.find(([n]) => n === 'Live TV buttons');
      if (g) Object.keys(this.get()).forEach((b) => { const k = `lvKey_${b.replace(':', '')}`; if (!g[1].includes(k)) g[1].splice(g[1].indexOf('lvKeyAdd'), 0, k); });
      const m = this.get(), have = [...this.SLOTS, ...Object.keys(m).filter((b) => /^kc:\d+$/.test(b))].filter((b) => m[b] && m[b].k), app = this.app(), on = app && this.svc();
      return [
        { group: 'Live TV buttons' },
        ...have.map((b) => ({ key: `lvKey_${b.replace(':', '')}`, label: this.label(b), help: m[b].n || '', type: 'button', text: 'Remove', icon: 'x', run: () => { const mm = this.get(); delete mm[b]; this.put(mm); renderSettingsBody(); } })),
        { key: 'lvKeyAdd', label: 'Give a channel a button', help: 'Press the button and MKCinema switches straight to that channel. Number buttons work on Home and in menus, colour buttons work everywhere in MKCinema. Set on each device.', type: 'button', text: 'Choose', icon: 'plus', run: () => this.add() },
        ...(app ? [{ key: 'lvKeySvc', label: 'Buttons work everywhere on the TV', help: on ? 'On. Your channel buttons also work on the TV’s home screen and in other apps. Turn it off in the TV’s accessibility settings.' : 'Off. Your channel buttons work only inside MKCinema. Turn this on and they also work on the TV’s home screen and in other apps, with no extra app to install.', type: 'button', text: on ? 'Settings' : 'Turn on', icon: on ? 'settings' : 'power', run: () => (on ? MKAndroid.keyPerm() : this.allow()) }] : []),
        ...(IS_TV && !app ? [{ key: 'lvKeyOut', html: () => `<div class="srv-box fd-box lvk-how"><b>From anywhere on your TV</b><small>In the MKCinema app for Android TV, Google TV and Fire TV, your channel buttons can also work on the TV’s home screen and in other apps.</small></div>` }] : []),
      ];
    },
    init() {
      document.addEventListener('keydown', (e) => {
        const t = e.target; if (t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName || '') || t.isContentEditable)) return;
        const col = this.CODES[e.key] || this.CODES[e.keyCode];
        let b = col;
        if (!b && /^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
          // numbers only where they mean nothing else: not in the player (seek, channel numbers), menus or the jump list
          const pl = $('#player'), jump = $('#mkJump');
          if ((pl && !pl.hidden) || (typeof X8 !== 'undefined' && X8.top && X8.top()) || ($('#settings') && !$('#settings').hidden) || (jump && !jump.hidden) || document.body.classList.contains('locked')) return;
          b = e.key;
        }
        if (!b || !this.get()[b]) return;
        e.preventDefault(); e.stopImmediatePropagation(); this.press(b);
      }, true);
      this.native(); this.svc();
    },
  };

  /* ================= addon diagnostics, from this device's own use ================= */
  const Diag = {
    KEY: 'adDiag', DAYS: 14, CAP: 60, db: null, sid: 0,
    RES: { stream: 's', catalog: 'c', meta: 'm', subtitles: 'u' },
    V: { good: ['Healthy', 'check-circle-2'], slow: ['Slow', 'clock'], flaky: ['Unreliable', 'alert-triangle'], down: ['Not answering', 'x-circle'], setup: ['Needs setup', 'key-round'], empty: ['Rarely has sources', 'circle-dashed'], idle: ['Not enough use yet', 'circle'], off: ['Sources off', 'power'] },
    RANK: { down: 0, setup: 1, flaky: 2, slow: 3, empty: 4, good: 5, off: 6, idle: 7 },
    KEYRX: /(invalid|wrong|expired|missing|bad)[^\n]{0,14}(api[\s_-]?)?(key|token)|unauthori[sz]ed|\b401\b|not (logged|signed) in|(subscription|premium)[^\n]{0,14}(expired|required)|configure (the |this |your )?addon/i,
    k: (a) => hash(String(a.baseUrl || a.manifest && a.manifest.id || '')).toString(36),
    load() { if (!this.db) { const d = ok(() => Store.raw.get(this.KEY, {}), {}); this.db = d && typeof d === 'object' && !Array.isArray(d) ? d : {}; } return this.db; },
    save() { clearTimeout(this.st); this.st = setTimeout(() => ok(() => Store.raw.set(this.KEY, this.db)), 3000); },
    code(e) {
      const m = String((e && e.message) || e || '');
      return /timed? ?out|abort/i.test(m) ? 'to' : /HTTP 4\d\d/.test(m) ? (/HTTP 40[13]/.test(m) ? 'key' : 'h4') : /HTTP 5\d\d/.test(m) ? 'h5' : /JSON/i.test(m) ? 'json' : 'net';
    },
    note(a, res, ms, okk, r, e) {
      if (!a || a.virtual || !a.manifest) return;
      if (okk && ms < 25) return;   // answered from the app's own short cache: says nothing about the addon
      const d = this.load(), key = this.k(a), now = Date.now(), cut = now - this.DAYS * 864e5;
      const row = d[key] || (d[key] = { n: '', h: '', ev: [] });
      row.n = String(a.manifest.name || '').slice(0, 60); row.h = hostOf(a.baseUrl);
      let n = -1, code = okk ? '' : this.code(e);
      if (okk && res === 'stream') {
        const list = arr(r && r.streams); n = list.length;
        if (n && n <= 2 && list.every((s) => this.KEYRX.test(`${s.name || ''} ${s.title || ''} ${s.description || ''}`))) { code = 'key'; n = 0; }
      }
      row.ev.push([now, this.RES[res] || 'o', Math.round(ms), okk && code !== 'key' ? 1 : 0, n, code, res === 'stream' ? this.sid : 0]);
      row.ev = row.ev.filter((x) => x[0] > cut).slice(-this.CAP);
      this.save();
    },
    stats(row) {
      const ev = row.ev || [], st = ev.filter((x) => x[1] === 's'), use = st.length >= 3 ? st : ev;
      const okd = use.filter((x) => x[3]), ms = okd.map((x) => x[2]).sort((a, b) => a - b);
      const q = (p) => (ms.length ? ms[Math.min(ms.length - 1, Math.floor(p * ms.length))] : 0);
      const counts = st.filter((x) => x[3] && x[4] >= 0).map((x) => x[4]);
      const last = ev[ev.length - 1] || null, lastBad = [...ev].reverse().find((x) => !x[3]) || null;
      return { total: use.length, okRate: use.length ? okd.length / use.length : 1, med: q(0.5), p90: q(0.9), to: use.filter((x) => x[5] === 'to').length,
        avg: counts.length ? counts.reduce((a, b) => a + b, 0) / counts.length : -1, emptyRate: counts.length ? counts.filter((c) => !c).length / counts.length : 0, counts: counts.length,
        last, lastBad, streams: st.length, recentFail: use.slice(-3).length === 3 && use.slice(-3).every((x) => !x[3]), keyBad: !!(st.length && st[st.length - 1][5] === 'key') };
    },
    // how often this addon was the last to answer a search, and late enough to hold it up
    holdUp(key) {
      const d = this.load(), by = new Map();
      Object.entries(d).forEach(([k, row]) => (row.ev || []).forEach((x) => { if (x[1] !== 's' || !x[6]) return; const s = by.get(x[6]) || []; s.push([k, x[2]]); by.set(x[6], s); }));
      let n = 0, of = 0; by.forEach((s) => { if (s.length < 2) return; of++; const w = s.reduce((a, b) => (b[1] > a[1] ? b : a)); const nx = s.filter((x) => x !== w).reduce((a, b) => Math.max(a, b[1]), 0); if (w[0] === key && w[1] > 4000 && w[1] - nx > 2500) n++; });
      return { n, of };
    },
    verdict(a, s) {
      if (arr(CFG.srOff).includes(a.manifest.name)) return 'off';
      if (s.total < 3) return 'idle';
      if (s.keyBad) return 'setup';
      if (s.recentFail && s.okRate < 0.6) return 'down';
      if (s.okRate < 0.85) return 'flaky';
      if (s.med > 6000 || s.p90 > 12000 || s.to >= 3) return 'slow';
      if (s.counts >= 5 && s.emptyRate > 0.7) return 'empty';
      return 'good';
    },
    sec: (ms) => `${Math.max(0.1, ms / 1000).toFixed(ms < 10000 ? 1 : 0)} s`,
    why(c) { return { to: 'It took too long to answer', h4: 'It refused the request', h5: 'Its server had an error', key: 'It says your key or account has a problem', json: 'It sent something that is not addon data', net: 'It could not be reached' }[c] || 'It failed'; },
    advice(v, a, s, hu) {
      const name = a.manifest.name;
      if (v === 'setup') return 'Open its setup page and check the key or account it uses, then install the new link.';
      if (v === 'down') return `${name} has not answered lately. If it keeps failing, turn it off so searches finish sooner.`;
      if (v === 'flaky') return 'It fails now and then. Moving it down keeps your better addons first.';
      if (v === 'slow') return hu.n >= 2 ? `Every search waits for it. Turning its sources off makes searches about ${this.sec(Math.max(0, s.med - 2000))} faster.` : 'It answers slowly. Moving it down keeps quicker addons first.';
      if (v === 'empty') return 'It rarely finds anything for what you watch. You could turn its sources off.';
      if (v === 'idle') return 'Use MKCinema for a while and this fills in.';
      if (v === 'off') return 'MKCinema does not ask it for sources. Its catalogs and other parts still work.';
      return 'Fast and dependable for what you watch.';
    },
    addons() { return (engine.addons || []).filter((a) => a && !a.virtual && a.manifest && a.enabled); },
    report() {
      const d = this.load();
      return this.addons().map((a) => { const key = this.k(a), row = d[key] || { ev: [] }, s = this.stats(row), v = this.verdict(a, s); return { a, key, s, v, hu: this.holdUp(key) }; })
        .sort((x, y) => this.RANK[x.v] - this.RANK[y.v] || y.s.med - x.s.med);
    },
    card(r) {
      const { a, s, v, hu } = r, [label, ic] = this.V[v], srcs = engine.supports(a, 'stream', 'movie', 'tt1375666') || engine.supports(a, 'stream', 'series', 'tt0903747:1:1') || arr(CFG.srOff).includes(a.manifest.name);
      const facts = s.total ? [s.med ? `Answers in ${this.sec(s.med)}` : '', `${Math.round(s.okRate * 100)}% of ${s.total} requests worked`, s.avg >= 0 ? (Math.round(s.avg) === 1 ? '1 source on average' : `${Math.round(s.avg)} sources on average`) : ''].filter(Boolean) : [];
      const acts = [
        srcs ? `<button class="btn btn-ghost btn-sm" type="button" data-nav data-dgx="src" data-n="${esc(a.manifest.name)}"><i data-lucide="${arr(CFG.srOff).includes(a.manifest.name) ? 'power' : 'power-off'}"></i>${arr(CFG.srOff).includes(a.manifest.name) ? 'Sources on' : 'Sources off'}</button>` : '',
        srcs && (v === 'slow' || v === 'flaky' || v === 'empty') ? `<button class="btn btn-ghost btn-sm" type="button" data-nav data-dgx="down" data-n="${esc(a.manifest.name)}"><i data-lucide="arrow-down"></i>Move down</button>` : '',
        v === 'setup' && !IS_TV ? `<button class="btn btn-ghost btn-sm" type="button" data-nav data-dgx="setup" data-b="${esc(a.baseUrl)}"><i data-lucide="external-link"></i>Open its setup page</button>` : '',
      ].join('');
      return `<div class="dgx-card dgx-v-${v}"><div class="dgx-top">${a.manifest.logo ? `<img class="dgx-logo" src="${esc(a.manifest.logo)}" alt="" referrerpolicy="no-referrer" data-nofb="1">` : `<span class="dgx-logo">${esc((a.manifest.name || '?').slice(0, 2).toUpperCase())}</span>`}
        <div class="dgx-name"><b translate="no">${esc(a.manifest.name)}</b><small>${esc(facts.join(' · ') || 'No requests yet')}</small></div><span class="hc-pill dgx-pill"><i data-lucide="${ic}"></i>${esc(label)}</span></div>
        ${hu.n >= 2 && v !== 'off' ? `<p class="dgx-hold">Held up ${hu.n} of your last ${hu.of} searches</p>` : ''}
        ${s.lastBad && v !== 'good' && v !== 'off' ? `<p class="dgx-err">Last problem ${esc(ago(s.lastBad[0]))}: ${esc(this.why(s.lastBad[5]))}</p>` : ''}
        <p class="dgx-adv">${esc(this.advice(v, a, s, hu))}</p>${acts ? `<div class="inrow dgx-acts">${acts}</div>` : ''}</div>`;
    },
    open() {
      X8.layer('adDiag', { label: 'Diagnostics for each addon', icon: 'gauge', eyebrow: 'Addons', wide: true });
      this.draw(); X8.open('adDiag');
      if (IS_TV) setTimeout(() => { const f = $('#adDiag [data-nav]'); if (f) Nav.focus(f, true); }, 80);
    },
    draw() {
      const b = X8.body('adDiag'); if (!b) return;
      const rep = this.report(), used = rep.filter((r) => r.v !== 'idle'), bad = rep.filter((r) => this.RANK[r.v] <= 4);
      const head = !used.length ? ['circle', 'Not enough use yet', 'Open a few films or episodes and this page shows how each addon does.'] : bad.length ? ['alert-triangle', `${bad.length} of ${used.length} addons need a look`, bad.map((r) => `${r.a.manifest.name}: ${this.V[r.v][0]}`).join(' · ')] : ['check-circle-2', `All ${used.length} addons are doing well`, 'Quick answers and working sources.'];
      b.innerHTML = `<h3 class="x8-h">Diagnostics for each addon</h3>
        <p class="sub">How each addon has done for you over the last ${this.DAYS} days: speed, answers, sources and errors, from what this ${IS_TV ? 'TV' : 'device'} asked. It stays on this ${IS_TV ? 'TV' : 'device'}.</p>
        <div class="hc-sum dgx-sum dgx-t-${bad.length ? 'bad' : used.length ? 'good' : 'idle'}"><i data-lucide="${head[0]}"></i><div><b>${esc(head[1])}</b><small>${esc(head[2])}</small></div></div>
        <div class="dgx-list">${rep.map((r) => this.card(r)).join('')}</div>
        <div class="actions dgx-foot"><button class="btn btn-ghost" type="button" data-nav data-dgx="rules"><i data-lucide="sliders-horizontal"></i>Source rules</button>${typeof AddonHealth !== 'undefined' ? '<button class="btn btn-ghost" type="button" data-nav data-dgx="check"><i data-lucide="activity"></i>Run a full check</button>' : ''}<button class="btn btn-ghost" type="button" data-nav data-dgx="clear"><i data-lucide="trash-2"></i>Clear history</button></div>`;
      icons();
      b.onclick = (e) => {
        const x = e.target.closest('[data-dgx]'); if (!x) return; const k = x.dataset.dgx;
        if (k === 'src') { SrcMgr.flipOff(x.dataset.n); this.draw(); return; }
        if (k === 'down') { SrcMgr.toBottom(x.dataset.n); toast(`${x.dataset.n} moved down for sources`, 'ok'); this.draw(); return; }
        if (k === 'setup') { window.open(`${x.dataset.b}/configure`, '_blank', 'noopener'); return; }
        if (k === 'check') { X8.close('adDiag'); AddonHealth.open(); return; }
        if (k === 'rules') { X8.close('adDiag'); openSettings('rules'); return; }
        if (k === 'clear') Gate.ask({ icon: 'trash-2', eyebrow: 'Diagnostics for each addon', title: 'Clear the history?', yes: 'Clear', no: 'Keep', html: 'The numbers start again from now. Your addons and settings stay as they are.' }).then((y) => { if (y === true) { this.db = {}; ok(() => Store.raw.set(this.KEY, {})); this.draw(); } });
      };
    },
    init() {
      const call = engine.call.bind(engine);
      engine.call = async function (a, res, type, id, extra) {
        const t0 = performance.now();
        try { const r = await call(a, res, type, id, extra); try { Diag.note(a, res, performance.now() - t0, true, r); } catch (e) { /* never break a request */ } return r; }
        catch (e) { try { Diag.note(a, res, performance.now() - t0, false, null, e); } catch (e2) { /* never break a request */ } throw e; }
      };
      // a card under "Check my addons" on the Addons screen
      if (typeof AddonHealth !== 'undefined') {
        const draw = AddonHealth.draw.bind(AddonHealth);
        AddonHealth.draw = function () {
          const r = draw.apply(this, arguments), run = $('#hcRun');
          if (run && !$('#dgxRun')) {
            run.insertAdjacentHTML('afterend', '<button class="mkd-find hc-run dgx-run" type="button" data-nav id="dgxRun"><span class="mkd-find-ic hc-ic"><i data-lucide="gauge"></i></span><span class="mkd-find-t"><b>Diagnostics for each addon</b><small>Speed, answers and errors for each addon, from your own use</small></span><i data-lucide="chevron-right"></i></button>');
            $('#dgxRun').onclick = () => Diag.open(); icons();
          }
          return r;
        };
      }
      if (typeof COMMANDS !== 'undefined') COMMANDS.push({ label: 'Diagnostics for each addon', icon: 'gauge', run: () => Diag.open() });
    },
  };

  /* ================= source manager: addon order, sources per addon, preferred words, codecs, a cap ================= */
  const SrcMgr = {
    names() { return [...new Set((engine.addons || []).filter((a) => a && a.manifest && !a.virtual && (a.manifest.resources || []).some((r) => (typeof r === 'string' ? r : r && r.name) === 'stream')).map((a) => a.manifest.name))]; },
    order() { const n = this.names(), o = arr(CFG.srOrder).filter((x) => n.includes(x)); return [...o, ...n.filter((x) => !o.includes(x))]; },
    flipOff(name) { const s = new Set(arr(CFG.srOff)); s.has(name) ? s.delete(name) : s.add(name); setCfg('srOff', [...s]); toast(s.has(name) ? `${name} is no longer asked for sources` : `${name} gives sources again`, 'ok'); },
    move(name, by) { const o = this.order(), i = o.indexOf(name), j = i + by; if (i < 0 || j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; setCfg('srOrder', o); },
    toBottom(name) { const o = this.order().filter((x) => x !== name); o.push(name); setCfg('srOrder', o); },
    words() { return String(CFG.srPrefer || '').split(',').map((w) => w.trim().toLowerCase()).filter(Boolean); },
    custom() { return arr(CFG.srOrder).length || this.words().length || CFG.srCodec || Number(CFG.srCap) > 0; },
    adjust(list) {
      if (!Array.isArray(list) || !list.length || !this.custom()) return list;
      const o = arr(CFG.srOrder), w = this.words(), cod = CFG.srCodec;
      list.forEach((s) => {
        const t = s && s._tel; if (!t || t.isTrailer || s._srv) return;
        if (s._mk351 == null) s._mk351 = t.score; let sc = s._mk351;
        const i = o.indexOf(s._addon); if (i >= 0) sc += Math.max(0, 90 - i * 20);
        if (w.length) { const txt = [s.name, s.title, s.description, s.behaviorHints && s.behaviorHints.filename].filter(Boolean).join(' ').toLowerCase(); sc += Math.min(2, w.filter((x) => txt.includes(x)).length) * 80; }
        if (cod && t.codec && ((cod === 'hevc' && t.codec === 'HEVC') || (cod === 'av1' && t.codec === 'AV1') || (cod === 'both' && (t.codec === 'HEVC' || t.codec === 'AV1')))) sc -= 220;
        t.score = sc;
      });
      return list.sort((x, y) => ((y._tel && y._tel.score) || 0) - ((x._tel && x._tel.score) || 0));
    },
    init() {
      // an addon whose sources are off is not asked at all, so searches finish sooner
      const sup = engine.supports.bind(engine);
      engine.supports = function (a, res) { if (res === 'stream' && a && a.manifest && !a.virtual && arr(CFG.srOff).includes(a.manifest.name)) return false; return sup.apply(this, arguments); };
      const fs = engine.fetchStreams.bind(engine);
      engine.fetchStreams = async function (type, id, onPartial) {
        Diag.sid = (Diag.sid + 1) % 1e9 || 1;
        const r = await fs(type, id, onPartial);
        try { if (r && Array.isArray(r.streams)) SrcMgr.adjust(r.streams); } catch (e) { /* keep the addon order */ }
        return r;
      };
      if (typeof visibleStreams === 'function') {
        const vis = visibleStreams;
        visibleStreams = function () {
          const list = vis.apply(this, arguments), cap = Number(CFG.srCap) || 0;
          if (!cap || !Array.isArray(list)) return list;
          const per = new Map();
          return list.filter((s) => { if (!s || s._srv || !s._addon || (s._tel && s._tel.isTrailer)) return true; const n = (per.get(s._addon) || 0) + 1; per.set(s._addon, n); return n <= cap; });
        };
      }
      if (typeof CFG_HOOKS !== 'undefined') CFG_HOOKS.push((key) => { if (/^sr(Order|Off|Prefer|Codec|Cap)$/.test(key)) { ok(() => engine.clearCache()); if ($('#detail') && !$('#detail').hidden && typeof D !== 'undefined' && D.meta && typeof loadDetailStreams === 'function') loadDetailStreams(); } });
    },
    html() {
      const o = this.order(), off = new Set(arr(CFG.srOff)), rep = new Map(Diag.report().map((r) => [r.a.manifest.name, r]));
      if (!o.length) return '<p class="tour-note">Install an addon that gives sources and you can order it here.</p>';
      return `<div class="srv-box srm-box"><b>Addon order for sources</b><small>Sources from addons higher up come first. An addon with its sources off is not asked at all, so searches finish sooner.</small>
        <div class="seat-rows">${o.map((n, i) => { const r = rep.get(n), sp = r && r.s.total >= 3 && r.v !== 'off' ? `<span class="srm-sp dgx-v-${r.v}">${esc([r.s.med ? Diag.sec(r.s.med) : '', Diag.V[r.v][0]].filter(Boolean).join(' · '))}</span>` : ''; return `<div class="seat-row srm-row${off.has(n) ? ' srm-off' : ''}"><span class="seat-av srv-av tnum">${i + 1}</span><div><b translate="no">${esc(n)}</b>${sp}</div>
          <div class="inrow"><button class="ibtn" type="button" data-nav data-srm="up" data-n="${esc(n)}" aria-label="Move up"${i ? '' : ' disabled'}><i data-lucide="arrow-up"></i></button><button class="ibtn" type="button" data-nav data-srm="down" data-n="${esc(n)}" aria-label="Move down"${i < o.length - 1 ? '' : ' disabled'}><i data-lucide="arrow-down"></i></button>
          <button class="switch${off.has(n) ? '' : ' on'}" type="button" role="switch" aria-checked="${!off.has(n)}" data-nav data-srm="off" data-n="${esc(n)}" aria-label="Sources from ${esc(n)}"></button></div></div>`; }).join('')}</div></div>`;
    },
    bind() {
      const b = $('#setBody'); if (!b) return;
      $$('[data-srm]', b).forEach((x) => x.addEventListener('click', () => {
        const n = x.dataset.n, k = x.dataset.srm;
        if (k === 'off') this.flipOff(n); else this.move(n, k === 'up' ? -1 : 1);
        renderSettingsBody();
        const f = $(`#setBody [data-srm="${k}"][data-n="${CSS.escape(n)}"]`) || $(`#setBody [data-srm="off"][data-n="${CSS.escape(n)}"]`);
        if (f) { if (IS_TV && typeof Nav !== 'undefined') Nav.focus(f, true); else f.focus({ preventScroll: true }); }
      }));
    },
    rows() {
      return [
        { key: 'srAddons', html: () => this.html() },
        { key: 'srDiagBtn', label: 'Diagnostics for each addon', help: 'How fast each addon answers, how often it works and how many sources it finds, from your own use.', type: 'button', text: 'Show diagnostics', icon: 'gauge', run: () => Diag.open() },
        { key: 'srCap', label: 'Limit sources per addon', help: 'Keeps the best few from each addon, so one addon with hundreds of links doesn’t bury the others.', type: 'select', num: true, options: [[0, 'No limit'], [5, '5'], [10, '10'], [20, '20']], get: () => Number(CFG.srCap) || 0 },
        { key: 'srPrefer', label: 'Preferred words', help: 'Sources whose name has any of these move up, like REMUX, IMAX or a release group you trust. Separate words with commas.', type: 'text', get: () => CFG.srPrefer || '', set: (v) => setCfg('srPrefer', v.trim()) },
        { key: 'srCodec', label: 'Video formats to avoid', help: 'Moves these down, for a TV or stick that stutters on them. They still play when nothing else is there.', type: 'select', options: [['', 'No preference'], ['hevc', 'HEVC (H.265)'], ['av1', 'AV1'], ['both', 'HEVC and AV1']] },
      ];
    },
  };

  /* ================= Settings › News and channels ================= */
  const Set1 = {
    feedsHTML() {
      const l = Feeds.list(), have = new Set(l.map((f) => f.u)), sug = Feeds.SUGGEST.filter(([, u]) => !have.has(u));
      return `<div class="srv-box fd-box"><b>Your feeds</b><small>Any news site, blog or club that offers an RSS or Atom feed. Paste its address, or add a suggested one.</small>
        ${l.length ? `<div class="seat-rows">${l.map((f) => `<div class="seat-row"><span class="seat-av srv-av"><i data-lucide="rss"></i></span><div><b translate="no">${esc(f.n || hostOf(f.u))}</b><small>${esc(hostOf(f.u))}</small></div><div class="inrow"><button class="btn btn-ghost btn-sm" type="button" data-nav data-fdx="rm" data-u="${esc(f.u)}"><i data-lucide="x"></i>Remove</button></div></div>`).join('')}</div>` : ''}
        <div class="inrow fd-add"><input class="inp" id="fdUrl" placeholder="Feed address (https://…)" spellcheck="false" autocomplete="off" inputmode="url" aria-label="Feed address"><button class="btn btn-prime btn-sm" type="button" data-nav data-fdx="add"><i data-lucide="plus"></i>Add</button></div>
        <p class="fd-msg" id="fdMsg" role="status" aria-live="polite"></p>
        ${sug.length && l.length < Feeds.MAX ? `<div class="ls-chips fd-sug">${sug.map(([n, u]) => `<button class="chip" type="button" data-nav data-fdx="sug" data-u="${esc(u)}" data-n="${esc(n)}" translate="no"><i data-lucide="plus"></i>${esc(n)}</button>`).join('')}</div>` : ''}</div>`;
    },
    ytHTML() {
      const l = YT.list();
      return `<div class="srv-box fd-box"><b>Your YouTube channels</b><small>The newest videos from these channels show in a row on Home and play in YouTube’s own player. Add a channel by its link or @name${IS_TV ? '' : ', or bring all your subscriptions from Google Takeout (YouTube › subscriptions.csv)'}.</small>
        ${l.length ? `<div class="seat-rows fd-yt-list">${l.map((c) => `<div class="seat-row"><span class="seat-av srv-av fd-yt-av"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="4" fill="#FF0033"/><path d="M10 9v6l5.2-3z" fill="#fff"/></svg></span><div><b translate="no">${esc(c.n)}</b></div><div class="inrow"><button class="btn btn-ghost btn-sm" type="button" data-nav data-fdx="ytrm" data-id="${esc(c.id)}"><i data-lucide="x"></i>Remove</button></div></div>`).join('')}</div>` : ''}
        <div class="inrow fd-add"><input class="inp" id="ytQ" placeholder="@channel or channel link" spellcheck="false" autocomplete="off" aria-label="YouTube channel"><button class="btn btn-prime btn-sm" type="button" data-nav data-fdx="ytadd"><i data-lucide="plus"></i>Add</button>${IS_TV ? '' : '<button class="btn btn-ghost btn-sm" type="button" data-nav data-fdx="ytcsv"><i data-lucide="upload"></i>Import subscriptions</button>'}</div>
        <p class="fd-msg" id="ytMsg" role="status" aria-live="polite"></p></div>`;
    },
    section() {
      return { id: 'feeds', icon: 'rss', label: 'News and channels', intro: 'Headlines from the feeds you choose and new videos from your YouTube channels, on Home. Nothing here shows until you turn it on.', bind: () => this.bind(), rows: () => [
        { group: 'Headlines' },
        { key: 'fdTicker', label: 'News ticker', help: 'A slim line of headlines along the bottom of Home. In True Minimalist mode, and with Reduce motion, one headline shows at a time.', type: 'toggle' },
        { key: 'fdSpeed', label: 'Ticker speed', type: 'seg', options: [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']] },
        { key: 'fdSaver', label: 'Headlines in Ambient Mode', help: 'The headlines also scroll along the bottom of Ambient Mode.', type: 'toggle' },
        { key: 'fdHome', label: 'Headlines row on Home', help: `The newest stories as cards on Home. ${IS_TV ? 'OK shows a code to read the story on your phone.' : 'Opening one takes you to the story on its own site.'}`, type: 'toggle' },
        { key: 'fdFeedsBox', html: () => this.feedsHTML() },
        { group: 'Your YouTube channels' },
        { key: 'ytHome', label: 'Newest videos row on Home', help: 'A row of the newest videos from your channels.', type: 'toggle', get: () => CFG.ytHome !== false },
        { key: 'ytBox', html: () => this.ytHTML() },
        { group: 'Your own server' },
        { key: 'fdSrv', label: 'Plex, Jellyfin and Emby', help: 'The newest films and shows on your own server have their own row on Home, On your server.', type: 'button', text: 'Media servers', icon: 'server', run: () => openSettings('servers') },
      ] };
    },
    msg(id, t, bad) { const m = $(`#${id}`); if (m) { m.textContent = t; m.classList.toggle('bad', !!bad); } },
    refocus(sel) { setTimeout(() => { const f = $(`#setBody ${sel}`); if (f) { if (IS_TV && typeof Nav !== 'undefined') Nav.focus(f, true); else f.focus({ preventScroll: true }); } }, 30); },
    bind() {
      const b = $('#setBody'); if (!b) return;
      const enter = (inp, k) => { const i = $(inp, b); if (i) i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const t = $(`[data-fdx="${k}"]`, b); if (t) t.click(); } }); };
      enter('#fdUrl', 'add'); enter('#ytQ', 'ytadd');
      $$('[data-fdx]', b).forEach((x) => x.addEventListener('click', async () => {
        const k = x.dataset.fdx;
        if (k === 'rm') { Feeds.remove(x.dataset.u); renderSettingsBody(); this.refocus('#fdUrl'); return; }
        if (k === 'ytrm') { YT.remove(x.dataset.id); renderSettingsBody(); this.refocus('#ytQ'); return; }
        if (k === 'ytcsv') {
          const i = document.createElement('input'); i.type = 'file'; i.accept = '.csv,text/csv'; i.hidden = true;
          i.addEventListener('change', async () => { const f = i.files[0]; i.remove(); if (!f) return; const r = YT.importCsv(await f.text()); renderSettingsBody(); this.msg('ytMsg', r.added ? `Added ${r.added} channels${r.left ? `. ${r.left} more did not fit (${YT.MAX} at most).` : '.'}` : 'No new channels in that file. Use subscriptions.csv from Google Takeout.', !r.added); });
          document.body.appendChild(i); i.click(); return;
        }
        if (x.disabled) return; x.disabled = true;
        try {
          if (k === 'add' || k === 'sug') {
            const u = k === 'sug' ? x.dataset.u : ($('#fdUrl', b) || {}).value; this.msg('fdMsg', 'Reading the feed…');
            await Feeds.add(u, k === 'sug' ? x.dataset.n : ''); renderSettingsBody(); this.msg('fdMsg', 'Added.');
            if (!CFG.fdTicker && !CFG.fdHome) this.msg('fdMsg', 'Added. Turn on the News ticker or the Headlines row to see it.');
            this.refocus(k === 'sug' ? '.fd-sug [data-fdx]' : '#fdUrl');
          } else if (k === 'ytadd') {
            this.msg('ytMsg', 'Finding the channel…'); const j = await YT.add(($('#ytQ', b) || {}).value); renderSettingsBody(); this.msg('ytMsg', `Added ${j.name || 'the channel'}.`); this.refocus('#ytQ');
          }
        } catch (e) { this.msg(k === 'ytadd' ? 'ytMsg' : 'fdMsg', String(e && e.message || e), true); }
        finally { x.disabled = false; }
      }));
      SrcMgr.bind();
    },
    init() {
      SECTIONS.splice(SECTIONS.findIndex((s) => s.id === 'home') + 1, 0, this.section());
      if (typeof SET_GROUPS !== 'undefined') { const g = SET_GROUPS.find(([n]) => n === 'You'); if (g && !g[1].includes('feeds')) g[1].splice(g[1].indexOf('home') + 1, 0, 'feeds'); }
      if (typeof SET_BLURB !== 'undefined') SET_BLURB.feeds = 'News ticker, your feeds, your YouTube channels';
      if (typeof SetTidy !== 'undefined' && SetTidy.PLAN) {
        const am = (SetTidy.PLAN.home || []).find(([n]) => n === 'Ambient Mode'); if (am) am[1].push('lvWake', 'lvWakeWhen', 'lvWakePerm', 'lvWakeOff');
        if (SetTidy.PLAN.media) { const lv = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'red', 'green', 'yellow', 'blue'].map((b) => `lvKey_${b}`); const i = SetTidy.PLAN.media.findIndex(([n]) => n === 'Live TV'); SetTidy.PLAN.media.splice(i < 0 ? 0 : i + 1, 0, ['Live TV buttons', [...lv, 'lvKeyAdd', 'lvKeySvc', 'lvKeyOut']]); }
        if (SetTidy.PLAN.rules) SetTidy.PLAN.rules.unshift(['Addons for sources', ['srAddons', 'srDiagBtn', 'srCap']]), SetTidy.PLAN.rules.push(['Preferences', ['srPrefer', 'srCodec']]);
      }
      scAddRows('home', 'saverAfter', () => Wake.rows());
      scAddRows('rules', null, () => SrcMgr.rows());
      scAddRows('media', null, () => Keys.rows());
      const rules = SECTIONS.find((s) => s.id === 'rules');
      if (rules) { const b0 = rules.bind; rules.bind = () => { if (b0) b0(); SrcMgr.bind(); }; }
      if (typeof CFG_HOOKS !== 'undefined') CFG_HOOKS.push((key) => {
        if (/^(fdFeeds|fdHome|ytChans|ytHome)$/.test(key)) { const rows = $('#homeRows'); if (rows) { ['#fdRow', '#ytRow'].forEach((s) => { const x = $(s, rows); if (x) x.remove(); }); Rows.paint(rows); } }
        if (/^(fdFeeds|fdTicker|fdSpeed)$/.test(key)) { Ticker.sig = ''; Ticker.at = 0; }
      });
      if (typeof COMMANDS !== 'undefined') COMMANDS.push({ label: 'News and channels', icon: 'rss', run: () => openSettings('feeds') });
    },
  };

  Feeds.restore();
  Set1.init(); Rows.init(); Ticker.init(); Amb.init(); Wake.init(); Keys.init(); Diag.init(); SrcMgr.init();
  window.MkFeeds = { Feeds, YT, Ticker, Rows, Amb, Wake, Keys, Diag, SrcMgr };
})();
