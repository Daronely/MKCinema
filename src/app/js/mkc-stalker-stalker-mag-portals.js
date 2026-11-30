
'use strict';
/* ---------------- 3.4.1 Stalker (MAG) portals ----------------
   A portal address and a MAC address, as on a MAG box: live channels in their groups, the portal's own guide, Movies
   and Series where the portal has them, and the account's end date.
   A portal only answers a set-top box: a MAC address cookie, a box name (User-Agent, X-User-Agent) and a token
   header. No web page may send a cookie to another site, so this works only where MKCinema's own app sends them:
   the Android / Android TV app (1.17.20+, Iptv.HDR_OK through the mkc_h parameter) and the Windows and Mac apps
   (helper /tv route, X-Mkc-Pass 2+). Browsers, iPhone/iPad and smart-TV browsers don't offer the kind.
   Nothing goes through any MKCinema server. Channels are asked for a fresh address (create_link) each time they
   start, since portals hand out short-lived play tokens. */
(() => {
  if (typeof Channels === 'undefined' || typeof playStream !== 'function') return;
  const C = Channels;
  const UA = 'Mozilla/5.0 (QtEmbedded; U; Linux; C) AppleWebKit/533.3 (KHTML, like Gecko) MAG200 stbapp ver: 2 rev: 250 Safari/533.3';
  const XUA = 'Model: MAG250; Link: WiFi';
  const arr = (x) => (Array.isArray(x) ? x : x && typeof x === 'object' ? Object.values(x) : []);
  const b64u = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const err = (m, extra) => Object.assign(new Error(m), extra || {});
  const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/London'; } catch (e) { return 'Europe/London'; } };

  const Stb = {
    sess: new Map(),   // list id -> { ep, ref, tok, at, prof }
    // where it works: the Android app that sends the portal's headers, or the desktop helper
    nat() { try { return !!(C.nat && C.nat() && typeof MKAndroid.iptvHeaders === 'function' && /Cookie/.test(String(MKAndroid.iptvHeaders()))); } catch (e) { return false; } },
    desk() { try { return !!(window.MkTvPass && MkTvPass.want()); } catch (e) { return false; } },
    ok() { return this.nat() || this.desk(); },
    mac(v) {
      const h = String(v || '').toUpperCase().replace(/[^0-9A-F]/g, '');
      return h.length === 12 ? h.match(/../g).join(':') : '';
    },
    // the portal's address as people paste it: http://host:port/c/, …/stalker_portal/c/, or the bare host
    where(l) {
      let u; try { u = new URL(String(l.url || '').trim()); } catch (e) { return null; }
      if (!/^https?:$/.test(u.protocol)) return null;
      const path = u.pathname.replace(/\/+$/, '').replace(/\/index\.html?$/i, '');
      const sp = /\/stalker_portal(\/|$)/i.test(path);
      const pre = path.replace(/\/c$/i, '').replace(/\/stalker_portal(\/.*)?$/i, '').replace(/\/(server\/load|portal)\.php$/i, '');
      const eps = [];
      if (/\.php$/i.test(path)) eps.push(u.origin + path);
      if (sp) eps.push(`${u.origin}${pre}/stalker_portal/server/load.php`);
      eps.push(`${u.origin}${pre}/portal.php`, `${u.origin}${pre}/server/load.php`, `${u.origin}${pre}/stalker_portal/server/load.php`);
      return { origin: u.origin, eps: [...new Set(eps)], ref: `${u.origin}${pre}${sp ? '/stalker_portal' : ''}/c/` };
    },
    hdr(l, tok, ref) {
      return { 'User-Agent': UA, 'X-User-Agent': XUA, Referer: ref, Cookie: `mac=${encodeURIComponent(this.mac(l.mac))}; stb_lang=en; timezone=${encodeURIComponent(tz())}`, ...(tok ? { Authorization: `Bearer ${tok}` } : {}) };
    },
    // what the player sends with a channel or film: the box name and the MAC cookie (never the token)
    playHdr(l) { const s = this.sess.get(l.id), h = this.hdr(l, '', s ? s.ref : ''); delete h.Authorization; delete h['X-User-Agent']; if (!h.Referer) delete h.Referer; return h; },
    async raw(l, url, h) {
      if (C.allow) C.allow();
      let r, u = url;
      if (this.nat()) u = `${url}&mkc_h=${b64u(JSON.stringify(h))}`;
      else if (this.desk()) { if (!(await MkTvPass.start())) throw err('The MKCinema helper on this computer did not start. Restart the app and try again.'); u = MkTvPass.url(url, h); }
      else throw err('MAC portals work in the MKCinema app for Android, Android TV, Fire TV, Windows and Mac.');
      try { r = await fetch(u, { cache: 'no-store', credentials: 'omit' }); } catch (e) { throw err('The portal did not answer. Check the address (and its port), then try again.'); }
      if (!this.nat() && Number(r.headers.get('X-Mkc-Pass') || 0) < 2) throw err('Update the MKCinema app on this computer to use MAC portals (Settings, then About, then Check for updates).', { old: true });
      const t = await r.text();
      if (r.status === 401 || r.status === 403 || /Authorization failed/i.test(t.slice(0, 300))) throw err('auth', { auth: true, code: r.status });
      if (!r.ok) throw err(`The portal answered with an error (HTTP ${r.status}).`, { code: r.status });
      let j; try { j = JSON.parse(t.replace(/^﻿/, '')); } catch (e) { throw err('not-portal', { np: true }); }
      return j && typeof j === 'object' && 'js' in j ? j.js : j;
    },
    async ids(l) {
      const m = this.mac(l.mac), dig = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
      const id = await dig(m);
      return { sn: id.slice(0, 13), id, id2: await dig(`${m}-2`) };
    },
    // handshake (a token), then the box's profile, which is what makes most portals accept the token
    async login(l, force) {
      const s0 = this.sess.get(l.id);
      if (s0 && !force && Date.now() - s0.at < 30 * 60e3) return s0;
      const w = this.where(l); if (!w) throw err('Type the portal address, starting with http:// or https://');
      if (!this.mac(l.mac)) throw err('Type the MAC address the way your TV service gave it, such as 00:1A:79:12:34:56.');
      let ep = s0 && s0.ep, tok = '', why = null;
      for (const e of ep ? [ep] : w.eps) {
        try {
          const js = await this.raw(l, `${e}?type=stb&action=handshake&token=&prehash=0&JsHttpRequest=1-xml`, this.hdr(l, '', w.ref));
          if (js && js.token) { ep = e; tok = String(js.token); break; }
          why = why || err('not-portal', { np: true });
        } catch (x) { if (x.old) throw x; why = why && !why.np ? why : x; }
      }
      if (!tok) {
        if (why && why.auth) throw err('The portal turned down this MAC address. Check it with your TV service.');
        if (!why || why.np) throw err('That address did not answer like a MAC portal. Check the portal address your TV service gave you (it often ends in /c/).');
        throw why;
      }
      const s = { ep, ref: w.ref, tok, at: Date.now(), prof: null };
      this.sess.set(l.id, s);
      const i = await this.ids(l);
      const q = new URLSearchParams({ type: 'stb', action: 'get_profile', hd: '1', ver: 'ImageDescription: 0.2.18-r23-250; ImageDate: Wed Aug 29 10:49:53 EEST 2018; PORTAL version: 5.6.2; API Version: JS API version: 343; STB API version: 146; Player Engine version: 0x58c', num_banks: '2', sn: i.sn, stb_type: 'MAG250', client_type: 'STB', image_version: '218', video_out: 'hdmi', device_id: i.id, device_id2: i.id2, signature: '', auth_second_step: '1', hw_version: '1.7-BD-00', not_valid_token: '0', metrics: JSON.stringify({ mac: this.mac(l.mac), sn: i.sn, type: 'STB', model: 'MAG250', uid: i.id, random: '' }), hw_version_2: i.id.slice(0, 40).toLowerCase(), timestamp: String(Math.floor(Date.now() / 1000)), api_signature: '262', prehash: '', JsHttpRequest: '1-xml' });
      try { s.prof = await this.api(l, q.toString(), true); } catch (x) { if (x.auth) throw err('The portal turned down this MAC address. Check it with your TV service.'); s.prof = null; }
      if (s.prof && String(s.prof.blocked) === '1') throw err('The portal says this MAC address is blocked. Ask your TV service about it.');
      return s;
    },
    async api(l, query, noRetry) {
      const s = this.sess.get(l.id) || (await this.login(l));
      try { return await this.raw(l, `${s.ep}?${query}${/JsHttpRequest=/.test(query) ? '' : '&JsHttpRequest=1-xml'}`, this.hdr(l, s.tok, s.ref)); } catch (x) {
        if (!x.auth || noRetry) throw x;
        const s2 = await this.login(l, true);   // the token ran out: a new one, once
        return this.raw(l, `${s2.ep}?${query}${/JsHttpRequest=/.test(query) ? '' : '&JsHttpRequest=1-xml'}`, this.hdr(l, s2.tok, s2.ref));
      }
    },
    abs(l, u) { u = String(u || '').trim(); if (!u) return ''; if (/^https?:\/\//i.test(u)) return u; const w = this.where(l); try { return w ? new URL(u, `${w.origin}/`).toString() : ''; } catch (e) { return ''; } },
    // "ffmpeg http://…" -> "http://…"; a portal's own placeholder (localhost) can't be played without create_link
    cmdUrl(cmd) { const u = String(cmd || '').trim().replace(/^(?:ffmpeg|ffrt\d?|auto)\s+/i, '').trim(); return /^(https?|rtmp|rtsp|udp):\/\//i.test(u) && !/^[a-z]+:\/\/(localhost|127\.0\.0\.1)([:/]|$)/i.test(u) ? u : ''; },
    async link(l, type, cmd, series) {
      const js = await this.api(l, `type=${type}&action=create_link&cmd=${encodeURIComponent(cmd)}&series=${encodeURIComponent(series || '')}&forced_storage=undefined&disable_ad=0&download=0`);
      const u = this.cmdUrl(js && js.cmd);
      if (!u) throw err('The portal gave no address for this right now. Try again in a moment.');
      return u;
    },

    /* ---------- live channels ---------- */
    async channels(l) {
      const g = new Map(arr(await this.api(l, 'type=itv&action=get_genres').catch(() => [])).map((x) => [String(x.id), String(x.title || x.name || '').trim()]));
      let all = null;
      try { const js = await this.api(l, 'type=itv&action=get_all_channels'); all = arr(js && (js.data || js)); } catch (x) { if (x.auth) throw x; all = null; }
      if (!all || !all.length) {
        // portals without get_all_channels: the ordered list, a page at a time (4 at once, at most 300 pages)
        all = []; const first = await this.api(l, 'type=itv&action=get_ordered_list&genre=*&fav=0&sortby=number&p=1');
        all.push(...arr(first && first.data));
        const per = Number(first && first.max_page_items) || 14, pages = Math.min(300, Math.ceil((Number(first && first.total_items) || 0) / per));
        for (let p = 2; p <= pages; p += 4) {
          const got = await Promise.all([p, p + 1, p + 2, p + 3].filter((n) => n <= pages).map((n) => this.api(l, `type=itv&action=get_ordered_list&genre=*&fav=0&sortby=number&p=${n}`).catch(() => null)));
          got.forEach((x) => all.push(...arr(x && x.data)));
        }
      }
      return all.filter((x) => x && x.cmd && String(x.censored) !== '1').map((x) => ({
        list: l.id, name: String(x.name || 'Channel').trim(), tvgId: String(x.xmltv_id || ''), logo: this.abs(l, x.logo),
        group: g.get(String(x.tv_genre_id)) || 'Other', no: Number(x.number) || undefined, sid: String(x.id),
        url: this.cmdUrl(x.cmd), stb: String(x.cmd), headers: { 'User-Agent': UA },
        archive: String(x.tv_archive) === '1' ? Math.max(1, Math.round((Number(x.tv_archive_duration) || 24) / 24)) : 0,
      }));
    },
    async load(l, fresh) {
      if (!fresh && C.data.has(l.id)) { const d = C.data.get(l.id); if (!d.epgBusy && Date.now() - (d.epgAt || d.at) > 3 * 3600e3) this.epg(l, d); return d; }
      const raw = await C.cached(l.id, 'stb-live', fresh, async () => { const ch = await this.channels(l); if (!ch.length) throw err('The portal sent no channels for this MAC address. Check the MAC address with your TV service.'); return JSON.stringify(ch); });
      let channels = []; try { channels = JSON.parse(raw); } catch (e) { channels = []; }
      const d = { channels, epg: new Map(), at: Date.now(), epgUrl: 'portal', stb: true };
      C.data.set(l.id, d);
      this.epg(l, d);
      this.account(l, d);
      return d;
    },
    // the portal's own guide: six hours for every channel in one answer
    epg(l, d) {
      d.epgBusy = true; d.epgAt = Date.now();
      this.api(l, 'type=itv&action=get_epg_info&period=6').then((js) => {
        const data = (js && js.data) || js || {}, m = new Map();
        d.channels.forEach((c) => {
          const ps = arr(data[c.sid]).map((p) => ({ title: String(p.name || p.title || 'Programme'), desc: String(p.descr || ''), start: Number(p.start_timestamp) * 1000, end: Number(p.stop_timestamp) * 1000 })).filter((p) => p.start && p.end > p.start).sort((a, b) => a.start - b.start);
          if (ps.length) m.set(C.key(c), ps);
        });
        d.epg = m; d.epgError = m.size ? '' : 'the portal sent no programmes';
        if (S.view === 'tv' && (S.tvFilter === `iptv:${l.id}` || S.tvFilter === 'iptv:all') && (C.st.mode || 'live') === 'live') C.renderGuide();
      }).catch((e) => { d.epgError = e.message === 'not-portal' ? 'the portal sent no programmes' : e.message; }).then(() => { d.epgBusy = false; });
    },
    async account(l, d) {
      try {
        const js = await this.api(l, 'type=account_info&action=get_main_info');
        const s = this.sess.get(l.id), p = (s && s.prof) || {};
        d.acct = { end: String((js && (js.end_date || js.expire_billing_date)) || p.expire_billing_date || ''), plan: String((js && js.tariff_plan) || p.tariff_plan || '') };
      } catch (e) { d.acct = null; }
      // the guide may already be on screen: the account line goes under its tabs
      const t = $('#epg .stb-tabs'); if (t && !$('#epg .xt-acct') && S.tvFilter === `iptv:${l.id}`) t.insertAdjacentHTML('afterend', this.acctHTML(d));
    },
    // the Series tab only when the portal has a series section (many keep series under Movies)
    serCheck(l, d) {
      if (d.ser !== undefined) return;
      d.ser = null;
      this.once(`${l.id}|series-cats`, () => this.api(l, 'type=series&action=get_categories')).then((x) => { d.ser = arr(x).filter((c) => c && c.id != null).length > 0; }, () => { d.ser = false; })
        .then(() => { if (d.ser === false) $$('#epg [data-stab="series"]').forEach((b) => b.remove()); });
    },
    acctHTML(d) {
      const a = d && d.acct; if (!a) return '';
      const out = [], t = Date.parse(String(a.end).replace(' ', 'T'));
      if (t > 0) out.push(`${t < Date.now() ? 'ended' : 'until'} ${esc(new Date(t).toLocaleDateString(appLocale(), { day: 'numeric', month: 'short', year: 'numeric' }))}`);
      if (a.plan) out.push(esc(a.plan));
      return out.length ? `<p class="tour-note xt-acct${t > 0 && t < Date.now() ? ' bad' : ''}">Account: ${out.join(' · ')}</p>` : '';
    },
    // a channel starts: a fresh address from the portal, then it plays as any other channel (zapping, backups, native player)
    tune(c, meta, next) {
      const l = C.listOf(c.list); if (!l) return next(c, meta);
      const n = this.n = (this.n || 0) + 1;
      toast(`Opening ${c.name}…`, 'info', 2200, 'stbtune');
      return this.link(l, 'itv', c.stb).catch((e) => { if (c.url) return c.url; throw e; }).then((url) => {
        if (n !== this.n) return;   // another channel was picked meanwhile
        return next({ ...c, url, headers: this.playHdr(l) }, meta || C.meta(c));
      }, (e) => { if (n === this.n) toast(`${c.name} did not start. ${e.message}`, 'err', 6000); });
    },

    /* ---------- Movies and Series ---------- */
    TABS: [['live', 'Live TV'], ['vod', 'Movies'], ['series', 'Series']],
    tabsHTML(mode, d) { return `<div class="segc xt-tabs stb-tabs" role="tablist" aria-label="What to show">${this.TABS.filter(([k]) => k !== 'series' || !d || d.ser !== false).map(([k, t]) => `<button type="button" data-nav data-stab="${k}" class="${mode === k ? 'on' : ''}" role="tab" aria-selected="${mode === k}">${t}</button>`).join('')}</div>`; },
    bindTabs(box) { $$('[data-stab]', box).forEach((b) => b.addEventListener('click', () => { C.st = { group: '', q: '', page: 1, mode: b.dataset.stab, cat: '' }; C.renderGuide(); })); },
    // above the live guide (Channels.renderGuide calls this once the guide is drawn)
    tabs(l, d) {
      const epg = $('#epg'), bar = epg && $('.ch-bar', epg); if (!bar || $('.stb-tabs', epg)) return;
      bar.insertAdjacentHTML('beforebegin', this.tabsHTML('live', d) + this.acctHTML(d));
      this.bindTabs(epg); this.serCheck(l, d);
    },
    cache: new Map(),
    once(key, fn) { if (!this.cache.has(key)) this.cache.set(key, fn().catch((e) => { this.cache.delete(key); throw e; })); return this.cache.get(key); },
    async vod(l) {
      const epg = $('#epg'); if (!epg) return;
      const mode = C.st.mode, st0 = C.st, type = mode === 'series' ? 'series' : 'vod';
      let d = C.data.get(l.id);
      epg.innerHTML = `${this.tabsHTML(mode, d)}${this.acctHTML(d)}<div id="stbBody"><div style="padding:22px" class="status-line"><span class="spin"></span>Loading…</div></div>`;
      this.bindTabs(epg); icons();
      const box = $('#stbBody'), gone = () => C.st !== st0 || !$('#stbBody') || S.tvFilter !== `iptv:${l.id}`;
      try {
        if (!d) { d = await C.load(l); if (gone()) return; }
        this.serCheck(l, d);
        const cats = arr(await this.once(`${l.id}|${type}-cats`, () => this.api(l, `type=${type}&action=get_categories`))).filter((x) => x && x.id != null);
        if (gone()) return;
        if (type === 'series' && !cats.length) { d.ser = false; C.st = { group: '', q: '', page: 1, mode: 'vod', cat: '' }; return C.renderGuide(); }
        if (!C.st.cat) C.st.cat = String((cats.find((x) => String(x.id) !== '*') || cats[0] || { id: '*' }).id);
        await this.page(l, type, cats, box, gone);
      } catch (e) {
        if (gone()) return;
        box.innerHTML = `<div class="empty-state"><i data-lucide="alert-triangle"></i><h3>That could not be loaded</h3><p>${esc(e.message === 'not-portal' ? 'The portal has no films or series for this MAC address.' : e.message)}</p></div>`;
        icons();
      }
    },
    async page(l, type, cats, box, gone) {
      const cat = C.st.cat, q = String(C.st.q || '').trim(), pages = C.st.page || 1, items = [];
      let total = 0;
      for (let p = 1; p <= pages; p++) {
        const js = await this.once(`${l.id}|${type}|${cat}|${q}|${p}`, () => this.api(l, `type=${type}&action=get_ordered_list&category=${encodeURIComponent(cat)}&genre=*&p=${p}&sortby=added${q ? `&search=${encodeURIComponent(q)}` : ''}`));
        if (gone()) return;
        items.push(...arr(js && js.data)); total = Number(js && js.total_items) || items.length;
        if (!arr(js && js.data).length) break;
      }
      const opts = cats.map((c) => [String(c.id), String(c.title || c.name || '').trim() || 'Other']);
      const art = (x) => this.abs(l, x.screenshot_uri || x.cover_big || x.pic || x.logo);
      box.innerHTML = `<div class="ch-bar stb-bar">
          <div class="ch-search"><i data-lucide="search"></i><input class="inp" id="stbQ" type="search" placeholder="${esc(type === 'series' ? `Find a series in ${l.name}` : `Find a film in ${l.name}`)}" value="${esc(q)}" autocomplete="off"></div>
          ${opts.length ? `<select class="sel" id="stbCat" aria-label="Category">${opts.map(([v, t]) => `<option value="${esc(v)}" ${String(cat) === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : ''}
        </div>
        ${items.length ? `<div class="xt-grid">${items.map((x, i) => `<button class="xt-card" type="button" data-nav data-svi="${i}"><span class="xt-art">${art(x) ? `<img src="${esc(art(x))}" alt="" loading="lazy" referrerpolicy="no-referrer" data-gone>` : `<span>${esc(x.name || '')}</span>`}</span><b>${esc(x.name || '')}</b>${x.year ? `<small>${esc(String(x.year).slice(0, 4))}</small>` : ''}</button>`).join('')}</div>` : `<div class="empty" style="margin:16px">${q ? 'Nothing matches.' : 'Nothing in this category.'}</div>`}
        ${total > items.length ? `<div class="actions" style="justify-content:center;margin:14px 0"><button class="btn btn-ghost" type="button" data-nav id="stbMore">Show more · ${total - items.length} left</button></div>` : ''}`;
      icons();
      const again = () => this.page(l, type, cats, box, gone);
      const qi = $('#stbQ'); if (qi) qi.addEventListener('input', debounce(() => { C.st.q = qi.value; C.st.page = 1; again().then(() => { const n = $('#stbQ'); if (n && !TOUCH_UI) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }); }, 400));
      const cs = $('#stbCat'); if (cs) cs.onchange = (e) => { C.st.cat = e.target.value; C.st.page = 1; again(); };
      const mo = $('#stbMore'); if (mo) mo.onclick = () => { C.st.page = (C.st.page || 1) + 1; again().then(() => { const c = $$('#stbBody [data-svi]')[items.length]; if (c && IS_TV) Nav.focus(c, true); }); };
      $$('[data-svi]', box).forEach((b) => b.addEventListener('click', () => {
        const x = items[Number(b.dataset.svi)];
        if (type === 'series' || String(x.is_series) === '1' || arr(x.series).length) return this.series(l, type, x, art(x));
        const meta = remember({ id: `xtv:${l.id}:p${x.id}`, type: 'movie', name: String(x.name || 'Film'), poster: art(x), background: art(x) });
        this.play(l, type, x.cmd, '', meta, [x.year ? String(x.year).slice(0, 4) : '', l.name].filter(Boolean).join(' · '));
      }));
    },
    // a series: its seasons (a list of seasons, each with its episode numbers), or one list of episode numbers
    async series(l, type, x, art) {
      X8.layer('stbSer', { label: 'Series', icon: 'clapperboard', eyebrow: 'Series', wide: true });
      const b = X8.body('stbSer');
      b.innerHTML = `<h3 class="x8-h">${esc(x.name || '')}</h3><div style="padding:22px" class="status-line"><span class="spin"></span>Reading the episodes…</div>`;
      X8.open('stbSer');
      const tok = this.serTok = (this.serTok || 0) + 1;
      let seasons = [];
      try {
        if (arr(x.series).length && String(x.is_series) !== '1') seasons = [{ name: '', cmd: x.cmd, eps: arr(x.series) }];
        else {
          const js = await this.once(`${l.id}|ser|${type}|${x.id}`, () => this.api(l, `type=${type}&action=get_ordered_list&movie_id=${encodeURIComponent(x.id)}&season_id=0&episode_id=0&p=1`));
          seasons = arr(js && js.data).map((s, i) => ({ name: String(s.name || `Season ${i + 1}`), cmd: s.cmd, eps: arr(s.series) })).filter((s) => s.cmd && s.eps.length);
          if (!seasons.length && arr(x.series).length) seasons = [{ name: '', cmd: x.cmd, eps: arr(x.series) }];
        }
      } catch (e) { if (tok === this.serTok) b.innerHTML = `<h3 class="x8-h">${esc(x.name || '')}</h3><p class="sub">${esc(e.message === 'not-portal' ? 'The portal sent no episodes for this series.' : e.message)}</p>`; return; }
      if (tok !== this.serTok) return;
      if (!seasons.length) { b.innerHTML = `<h3 class="x8-h">${esc(x.name || '')}</h3><p class="sub">The portal lists no episodes for this series.</p>`; return; }
      let cur = 0;
      const paint = () => {
        const s = seasons[cur];
        b.innerHTML = `<h3 class="x8-h">${esc(x.name || '')}</h3>
          ${seasons.length > 1 ? `<div class="segc" role="radiogroup" aria-label="Season" style="flex-wrap:wrap">${seasons.map((z, i) => `<button type="button" data-nav data-sse="${i}" class="${i === cur ? 'on' : ''}">${esc(z.name || `Season ${i + 1}`)}</button>`).join('')}</div>` : ''}
          <div class="xt-list">${s.eps.map((e, i) => `<button class="xt-row" type="button" data-nav data-sei="${i}"><span><b>${esc(`Episode ${e}`)}</b></span><span class="xt-when"><i data-lucide="play"></i></span></button>`).join('')}</div>`;
        icons();
        $$('[data-sse]', b).forEach((z) => z.addEventListener('click', () => { cur = Number(z.dataset.sse); paint(); }));
        $$('[data-sei]', b).forEach((y) => y.addEventListener('click', () => {
          const e = s.eps[Number(y.dataset.sei)];
          const meta = remember({ id: `xtv:${l.id}:q${x.id}:${cur}:${e}`, type: 'series', name: String(x.name || 'Series'), poster: art, background: art });
          X8.close('stbSer');
          this.play(l, type, s.cmd, e, meta, `${s.name ? `${s.name} · ` : ''}Episode ${e}`);
        }));
      };
      paint();
    },
    async play(l, type, cmd, series, meta, sub) {
      toast(`Opening ${meta.name}…`, 'info', 2200, 'stbtune');
      let url; try { url = await this.link(l, type === 'series' ? 'vod' : type, cmd, series); } catch (e) { toast(`${meta.name} did not start. ${e.message}`, 'err', 6000); return; }
      const h = this.playHdr(l);
      const st = { name: l.name, title: meta.name, url, _addon: 'Channels', _list: l.id, behaviorHints: { proxyHeaders: { request: h } } };
      st._tel = Telemetry.parse(st);
      if (this.nat() && C.playAny) return C.playAny(st, meta, sub);
      if (this.desk() && (await MkTvPass.start())) { st.url = MkTvPass.url(url, h); delete st.behaviorHints.proxyHeaders; }
      st._noNative = true;
      playStream({ meta, video: null, streams: [st] }, st);
    },
  };
  window.MkStb = Stb;
})();
