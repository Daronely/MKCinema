'use strict';
/* 3.8 multiview */
/* 3.8 multiview: Split Screen up to 9 screens, a "Fill with channels" button, the TV service's own refusals explained
   (and remembered), and the preview wall: 9 channels on screen with one live at a time, so it works on a TV plan
   that allows one connection.
   Why the wall is not "9 live on one connection": a TV service counts every channel being played as one connection,
   on its own servers. The other eight pictures are frames kept from the moment that channel was last live: when you
   leave it, when you press Update pictures (which visits each channel for a few seconds, live comes back after), or,
   when the service's own Xtream account says it allows 2 or more at once, one at a time in the background on the spare
   connection while the live one keeps playing. */
(() => {
  if (typeof Split !== 'object' || typeof Channels !== 'object' || !Split.add) return;
  const SP = Split, C = Channels;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const nm = (id) => (C.lists().find((l) => l.id === id) || {}).name || 'Your TV service';
  const busy = (t) => t && t.state !== 'empty' && t.state !== 'err' && t.state !== 'still';
  const ago = (at) => { const m = Math.round((Date.now() - at) / 60000); return m < 1 ? 'Just now' : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ago`; };
  const nowOn = (c) => { try { const d = C.data.get(c.list), l = (d && d.epg && d.epg.get(C.key(c))) || [], t = Date.now(); const p = l.find((x) => x && x.start <= t && t < x.end); return p && !p.none ? p.title || '' : ''; } catch (e) { return ''; } };

  /* ---- how many screens ---- */
  // every live picture needs its own video decoder: TV sticks and phones have few (and small screens), so they stop at 4.
  // Computers and tablets go to 9. The preview wall plays one at a time, so it shows 9 everywhere.
  SP.most = () => (IS_TV || (navigator.deviceMemory || 8) <= 2 || matchMedia('(max-width: 760px), (orientation: landscape) and (max-height: 540px)').matches ? 4 : 9);
  SP.opts = function () { return [[2, 'stack'], [2, 'side'], [3], [4]].concat(this.most() >= 9 ? [[6], [9]] : []); };
  SP.wallOpt = function () {
    if (!C.lists().length) return '';
    return `<button class="sp-opt sp-wopt" type="button" data-nav data-cnt="w"><span class="sp-mini m9 w">${'<i></i>'.repeat(9)}</span><b>Preview wall</b><small>9 channels, one connection</small></button>`;
  };
  // the TV service's limit, said before anything is placed (its Xtream account tells; others we learn when they refuse)
  SP.capNote = function () {
    const out = [];
    C.lists().forEach((l) => {
      const m = C.cap(l.id); if (!isFinite(m)) return;
      out.push(m === 1 ? `${l.name || 'Your TV service'} plays one channel at a time. The preview wall shows 9 channels on it.` : `${l.name || 'Your TV service'} plays ${m} channels at once. Each live screen uses one.`);
    });
    if (this.most() < 9) out.push('This device shows up to 4 live screens. The preview wall shows 9.');
    return out.length ? `<div class="sp-notes">${out.map((x) => `<p><i data-lucide="info"></i><span>${esc(x)}</span></p>`).join('')}</div>` : '';
  };

  /* ---- the TV service said no ---- */
  SP.learnt = {};
  const REF = [401, 403, 405, 406, 429, 451, 456, 458, 502, 503, 509, 512, 513];
  const cap0 = C.cap;
  C.cap = (id) => Math.min(cap0(id), SP.learnt[id] || Infinity);
  // hls.js tells the answer the service gave; these mean "no more connections" on the panels TV services use
  SP.refused = function (t, d) {
    if (!t || !t.live || !t.list) return '';
    const code = d && d.response && Number(d.response.code), l = this._last;
    // a channel that was playing and stops right after another one of the same service started was knocked off
    if (t.state === 'on' && l && l.t !== t && l.list === t.list && Date.now() - l.at < 20000) return 'kicked';
    return REF.includes(code) ? 'refused' : '';
  };
  SP.failMsg = function (t, why) {
    if (why === 'refused' || why === 'kicked') {
      const k = this.slots.filter((x) => x !== t && x.list === t.list && (x.state === 'on' || x.state === 'ready')).length;
      if (k >= 1) this.learnt[t.list] = Math.min(this.learnt[t.list] || Infinity, k);
      Usage.add('err', `split:${why}`);
      if (why === 'kicked') return `${nm(t.list)} stopped this channel when another one started. Your plan seems to allow ${Math.max(1, k)} at once.`;
      if (k >= 1) return `${nm(t.list)} refused another channel. Your plan seems to allow ${k} at once, and every live screen uses one.`;
      return this.slots.some((x) => x !== t && x.list === t.list && busy(x)) ? `${nm(t.list)} refused this channel. Your plan may allow fewer channels at once than there are screens.` : `${nm(t.list)} refused this channel. It may be playing on another device right now.`;
    }
    if (why === 'stalled') return `${nm(t.list)} stopped sending this channel. Your plan may allow fewer channels at once than there are screens.`;
    if (why === 'maybe') {
      const k = this.slots.filter((x) => x !== t && x.list === t.list && (x.state === 'on' || x.state === 'ready')).length;
      if (!k) return '';
      return `${nm(t.list)} did not start this channel. Your plan may allow only ${k} at once, and every live screen uses one.`;
    }
    if (why === 'decode' && this.n > 4) return 'This device could not play another picture. Try fewer screens.';
    return '';
  };

  // refusals that came while other screens were still loading: once the service's screens settle, the number that
  // plays is the plan's limit, and those screens say so
  SP.recount = function (list) {
    if (!list || this.slots.some((x) => x.list === list && (x.state === 'loading' || x.state === 'queued' || x.state === 'finding'))) return;
    const errs = this.slots.filter((x) => x.list === list && x.state === 'err' && x.why === 'refused'), k = this.slots.filter((x) => x.list === list && (x.state === 'on' || x.state === 'ready')).length;
    if (!errs.length || !k) return;
    this.learnt[list] = Math.min(this.learnt[list] || Infinity, k);
    errs.forEach((x) => { x.err = `${nm(list)} refused another channel. Your plan seems to allow ${k} at once, and every live screen uses one.`; });
    this.paint();
  };
  // a live screen whose picture stands still for 15 s while others of the same service play was most likely cut off by
  // the service (some cut the oldest one when a new one starts, and keep doing it): it stops, which also frees that
  // connection for the others
  SP.watch = function () {
    if (this.wdT) return;
    this.wdT = setInterval(() => {
      if (!this.el || this.el.hidden || !this.n) { clearInterval(this.wdT); this.wdT = 0; return; }
      if (this.paused || document.hidden) return;
      this.slots.forEach((t) => {
        if (t.state !== 'on' || !t.live || !t.list || !t.v) { if (t) t._cAt = 0; return; }
        const c = t.v.currentTime;
        if (t._ct !== c || !t._cAt) { t._ct = c; t._cAt = Date.now(); return; }
        if (Date.now() - t._cAt > 15000) { t._cAt = 0; this.fail(t, this.slots.some((x) => x !== t && x.list === t.list && busy(x)) ? 'stalled' : ''); }
      });
    }, 3000);
  };
  const start0 = SP.startAll;
  SP.startAll = function () { const r = start0.apply(this, arguments); this.watch(); return r; };
  const sub0 = SP.autoSub;
  SP.autoSub = function (t) { const r = sub0 ? sub0.apply(this, arguments) : undefined; if (t && t.list) setTimeout(() => this.recount(t.list), 0); return r; };

  /* ---- fill the empty screens with channels ---- */
  SP.seedChannels = function () {
    const all = C.all(); if (!all.length) return [];
    const seen = new Set(), out = [], put = (c) => { if (c && c.url && !seen.has(c.url) && seen.add(c.url)) out.push(c); };
    const keyed = new Map(all.map((c) => [C.key(c), c])), favs = C.favs(), view = C._view || [];
    // a group picked in the guide comes first (that is what you were looking at); otherwise favourites and recent ones
    if (C.st && C.st.group) view.slice(0, 30).forEach(put);
    all.forEach((c) => { if (favs.has(C.key(c))) put(c); });
    (C.recentKeys ? C.recentKeys() : []).forEach((k) => put(keyed.get(k)));
    view.slice(0, 30).forEach(put); all.slice(0, 30).forEach(put);
    return out.slice(0, 18);
  };
  SP.fillBtn = function () {
    if (this.wall || !C.lists().length || this.moving >= 0 || !this.slots.some((t) => t.state === 'empty')) return '';
    return '<button class="btn btn-ghost btn-sm" type="button" data-nav id="spFill" aria-label="Fill with channels"><i data-lucide="tv"></i><span class="sp-bl">Fill with channels</span></button>';
  };
  SP.fill = async function () {
    if (C.loadAll) { toast('Reading your playlists…', 'info', 1600, 'spfill'); await C.loadAll(8000); }
    const on = new Set(this.slots.map((t) => t.url0).filter(Boolean)), list = this.seedChannels().filter((c) => !on.has(c.url));
    let k = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.slots[i].state !== 'empty') continue;
      const c = list[k++]; if (!c) break;
      const src = { at: i, name: c.name, url: c.url, headers: c.headers, poster: c.logo || null, live: true, list: c.list };
      const r = C.room(src, this.slots.filter((x) => x.list && busy(x)));
      if (r && r.full) { toast(r.full, 'info', 5200, 'spfill'); break; }
      this.add(src);
    }
    if (!k) toast('No channels to add yet. Add a TV playlist in Live TV.', 'info');
    const e = this.slots.findIndex((t) => t.state === 'empty'); this.focusOn(e >= 0 ? `[data-sa="${e}"]` : '#spStart');
  };

  /* ---- the preview wall ---- */
  SP.stillOf = (c) => ({ state: 'still', name: c.name, poster: c.logo || null, live: true, list: c.list, ch: c, shot: null, shotAt: 0 });
  SP.openWall = async function () {
    Usage.add('feat', 'split:wall');
    this.slots.forEach((t) => this.stopVideo(t));
    this.wall = true; this.n = 9; this.started = true; this.paused = false; this.moving = -1; this.focus = 0; this.touring = null;
    this.slots = Array.from({ length: 9 }, () => this.blank());
    this.paint();
    if (C.loadAll) await C.loadAll(8000);
    if (!this.wall) return;
    const seed = this.seedChannels();
    if (!seed.length) { this.leaveWall(); this.n = 0; this.paint(); toast('Add a TV playlist first. The preview wall shows its channels.', 'info', 4200); return; }
    this.slots = Array.from({ length: 9 }, (_, i) => (seed[i] ? this.stillOf(seed[i]) : this.blank()));
    clearInterval(this.ageT); this.ageT = setInterval(() => this.ages(), 30000);
    this.live(0);
  };
  SP.leaveWall = function () {
    this.tourStop(); clearTimeout(this.cyT); clearInterval(this.ageT); this.ageT = 0;
    this.slots.forEach((t) => this.stopVideo(t)); this.slots = []; this.wall = false; this.focus = 0;
  };
  SP.ages = function () {
    if (!this.wall) return;
    $$('#spGrid .sp-age[data-at]').forEach((el) => { el.textContent = ago(Number(el.dataset.at)); });
    $$('#spGrid .sp-tile.w').forEach((el) => { const t = this.slots[Number(el.dataset.slot)], s = el.querySelector('.sp-cap small'), n = t && t.ch ? nowOn(t.ch) : ''; if (s && n) s.textContent = n; });
  };
  // the picture on screen now, kept on the tile (drawn small, a few KB each)
  SP.freeze = function (t) {
    const v = t && t.v;
    if (v && v.readyState >= 2 && v.videoWidth) {
      try {
        const cv = t.shot || document.createElement('canvas'), w = 384;
        cv.width = w; cv.height = Math.max(1, Math.round((w * v.videoHeight) / v.videoWidth)); cv.className = 'sp-shot';
        cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height); t.shot = cv; t.shotAt = Date.now();
      } catch (e) { /* the picture could not be kept; the logo stays */ }
    }
    if (t) { this.stopVideo(t); t.state = 'still'; t.err = ''; t.bg = false; t.tok = (t.tok || 0) + 1; }
  };
  // start a tile's channel through Split Screen's own path (proxy, TV helper, the service's connection count)
  SP.load = function (i, bg) {
    const old = this.slots[i], c = old && old.ch; if (!c) return null;
    this.add({ at: i, _w: 1, name: c.name, url: c.url, headers: c.headers, poster: c.logo || null, live: true, list: c.list });
    const t = this.slots[i]; t.ch = c; t.shot = old.shot; t.shotAt = old.shotAt; t.bg = !!bg; t.url0 = c.url;
    if (bg && t.state === 'err') { this.slots[i] = old; old.state = 'still'; this.paint(); return null; }
    return t;
  };
  // make one tile the live one: the one playing now keeps its last picture and gives its connection back first
  SP.live = function (i, again) {
    const t = this.slots[i]; if (!t || !t.ch) return;
    this.tourStop();
    this.slots.forEach((x, k) => { if (k !== i && x.ch && x.state !== 'still') this.freeze(x); });
    this.focus = i; this.started = true; this.paused = false;
    if (!again && busy(t)) { this.sound(); this.paint(); return; }
    if (busy(t)) this.freeze(t);
    this.load(i, false);
    this.focusOn(`[data-sf="${i}"]`);
    this.cycle(); this.watch();
  };
  SP.fullOne = function () {
    const t = this.slots[this.focus], c = t && t.ch; if (!c) return;
    X8.close('splitLayer');
    setTimeout(() => { try { C.tune(c); } catch (e) { toast('That channel did not start', 'err'); } }, 80);
  };
  // visit one tile's channel for a moment and keep a picture of it
  SP.grab = function (i, bg) {
    return new Promise((res) => {
      const t = this.load(i, bg); if (!t) return res(false);
      const t0 = Date.now(); let c0 = null;
      const tick = () => {
        if (this.slots[i] !== t || !this.wall) return res(false);
        const v = t.v;
        if (v && t.state === 'on') { if (c0 == null) c0 = v.currentTime; if (v.currentTime > c0 + 1.2) { this.freeze(t); this.paint(); return res(true); } }
        if (t.state === 'err' || Date.now() - t0 > 12000) { const err = t.state === 'err'; this.stopVideo(t); t.state = 'still'; t.err = ''; t.bg = false; this.paint(); return res(err ? 'err' : false); }
        setTimeout(tick, 250);
      };
      tick();
    });
  };
  // Update pictures: on one connection the live channel steps aside while each other channel is visited for a few
  // seconds, then comes back
  SP.tour = async function () {
    const back = this.focus, order = this.slots.map((t, i) => i).filter((i) => i !== back && this.slots[i].ch);
    if (!order.length) return;
    Usage.add('feat', 'split:wallshots');
    clearTimeout(this.cyT);
    const tok = this.tourTok = (this.tourTok || 0) + 1;
    this.slots.forEach((x) => { if (x.ch && x.state !== 'still') this.freeze(x); });
    this.touring = { n: order.length, k: 0 };
    for (const i of order) {
      if (this.tourTok !== tok || !this.wall) return;
      this.touring.k++; this.paint();
      await wait(600);   // the service lets go of the last channel
      let r = await this.grab(i, false);
      for (const ms of [2000, 3000]) { if (r !== 'err' || this.tourTok !== tok) break; await wait(ms); r = await this.grab(i, false); }
    }
    if (this.tourTok !== tok || !this.wall) return;
    this.touring = null; await wait(600);
    if (this.tourTok === tok && this.wall) this.live(back, true);
  };
  SP.tourStop = function () {
    if (!this.touring) return;
    this.tourTok = (this.tourTok || 0) + 1; this.touring = null;
    this.slots.forEach((x, k) => { if (k !== this.focus && x.ch && x.state !== 'still') { this.stopVideo(x); x.state = 'still'; x.err = ''; } });
  };
  // with a connection to spare (the service's Xtream account says 2 or more), the oldest picture updates every few
  // seconds while the live one keeps playing. Services that don't say how many get Update pictures only: a second
  // channel there could knock the live one off.
  SP.spare = function (t) {
    const cap = C.cap(t.list); if (!isFinite(cap)) return false;
    return this.slots.filter((x) => x !== t && x.list === t.list && busy(x)).length + 1 <= cap;
  };
  SP.cycle = function () {
    clearTimeout(this.cyT);
    if (!this.wall || !this.el || this.el.hidden) return;
    this.cyT = setTimeout(async () => {
      if (!this.wall || this.touring || this.cyBusy || document.hidden) return this.cycle();
      const live = this.slots[this.focus];
      if (live && live.state === 'on') {
        const next = this.slots.map((t, i) => [t, i]).filter(([t, i]) => i !== this.focus && t.ch && t.state === 'still' && this.spare(t)).sort((a, b) => a[0].shotAt - b[0].shotAt)[0];
        if (next) { this.cyBusy = true; try { await this.grab(next[1], true); } finally { this.cyBusy = false; } }
      }
      this.cycle();
    }, 4000);
  };
  SP.paintWall = function (top, stage, back, close) {
    const tr = this.touring, live = this.slots[this.focus], many = this.slots.filter((t) => t.ch).length > 1;
    const hint = tr ? `Updating pictures ${tr.k} of ${tr.n}. Live comes back after.` : !many ? 'Add channels to the wall' : this.slots.some((t, i) => i !== this.focus && t.ch && this.spare(t)) ? 'One channel live. The other pictures update in turn.' : 'One channel live at a time. Select a picture to watch it.';
    const btn = (id, ic, l) => `<button class="btn btn-ghost btn-sm" type="button" data-nav id="${id}" aria-label="${l}"><i data-lucide="${ic}"></i><span class="sp-bl">${l}</span></button>`;
    top.innerHTML = `<span class="pk-mark">Preview wall</span><span class="sp-hint">${esc(hint)}</span><span class="sp-sp"></span>
      ${many ? (tr ? btn('spShots', 'x', 'Stop updating') : btn('spShots', 'image', 'Update pictures')) : ''}${live && live.ch && !tr ? btn('spFull', 'maximize', 'Full screen') : ''}${btn('spLayout', 'layout-grid', 'Layout')}${close}`;
    const grid = document.createElement('div'); grid.className = 'sp-grid n9 sp-wall'; grid.id = 'spGrid';
    this.slots.forEach((t, i) => grid.appendChild(this.cell(t, i)));
    stage.replaceChildren(grid);
    this.sound(); icons(); this.settle(back);
  };
  SP.wallCell = function (t, i) {
    const c = document.createElement('div'), on = i === this.focus && !this.touring;
    c.className = `sp-tile w s-${t.state}${on ? ' on' : ''}`; c.dataset.slot = i;
    if (t.state === 'empty') {
      c.innerHTML = `<button class="sp-empty" type="button" data-nav data-sa="${i}"><i data-lucide="plus"></i><b>Add a channel</b></button>`;
      return c;
    }
    const load = t.state === 'finding' || t.state === 'loading' || t.state === 'queued' || t.state === 'ready';
    const age = on && t.state === 'on' ? '<span class="sp-age live">Live</span>' : t.state === 'on' ? '' : t.shotAt ? `<span class="sp-age" data-at="${t.shotAt}">${esc(ago(t.shotAt))}</span>` : '';
    const now = t.ch ? nowOn(t.ch) : '';
    c.innerHTML = `${!t.shot ? (t.poster ? `<img class="sp-logo" src="${esc(t.poster)}" alt="" referrerpolicy="no-referrer" data-gone>` : '<span class="sp-nologo"><i data-lucide="tv"></i></span>') : ''}
      <button class="sp-hit" type="button" data-nav data-sf="${i}" aria-label="${esc(on ? 'Full screen' : t.name || '')}"></button>${age}
      <div class="sp-cap">${on ? '<i data-lucide="volume-2"></i>' : ''}<span><b>${esc(t.name || '')}</b>${now ? `<small>${esc(now)}</small>` : ''}</span></div>
      ${load && !t.bg ? `<div class="sp-st"><span class="spin"></span>${on ? 'Loading…' : 'Updating picture…'}</div>` : ''}
      ${t.state === 'err' ? `<div class="sp-msg"><p>${esc(t.err || 'This channel did not start here.')}</p><div class="sp-acts"><button class="btn btn-ghost btn-sm" type="button" data-nav data-sr="${i}"><i data-lucide="refresh-cw"></i>Try again</button><button class="btn btn-ghost btn-sm" type="button" data-nav data-sc="${i}">Change</button></div></div>` : ''}
      ${on ? `<div class="sp-tools"><button class="ibtn" type="button" data-nav data-sc="${i}" title="Change" aria-label="Change"><i data-lucide="refresh-cw"></i></button><button class="ibtn" type="button" data-nav data-sx="${i}" title="Remove" aria-label="Remove"><i data-lucide="x"></i></button></div>` : ''}`;
    if (t.shot) c.prepend(t.shot);
    if (t.v) c.prepend(t.v);
    t.subEl = null;
    return c;
  };

  /* ---- hooks into Split Screen ---- */
  const add0 = SP.add;
  SP.add = function (src) {
    // a channel picked for a wall tile becomes that tile's channel and goes live
    if (this.wall && src && !src.keep && !src._w) {
      const i = src.at != null && src.at < this.n ? src.at : this.slots.findIndex((t) => t.state === 'empty');
      if (i < 0) { toast('Every picture is taken. Change one instead.', 'info'); return; }
      const c = C.all().find((x) => x.url === src.url) || { name: src.name, url: src.url, headers: src.headers, logo: src.poster, list: src.list };
      this.stopVideo(this.slots[i]); this.slots[i] = this.stillOf(c);
      return this.live(i);
    }
    const r = add0.apply(this, arguments);
    if (src && src.list && !src.keep) { const i = src.at != null && src.at < this.n ? src.at : -1, t = i >= 0 ? this.slots[i] : null; this._last = { list: src.list, at: Date.now(), t }; if (t) t.url0 = src.url; }
    return r;
  };
  const click0 = SP.onClick;
  SP.onClick = function (e) {
    const b = e.target.closest('button'); if (!b || b.closest('#splitPick')) return click0.call(this, e);
    const d = b.dataset;
    if (d.cnt === 'w') return this.openWall();
    if (b.id === 'spFill') return this.fill();
    if (this.wall) {
      if (d.sf != null) { const i = Number(d.sf); return i === this.focus && this.slots[i] && this.slots[i].state === 'on' && !this.touring ? this.fullOne() : this.live(i); }
      if (d.sr != null) return this.live(Number(d.sr), true);
      if (b.id === 'spShots') { if (this.touring) { const f = this.focus; this.tourStop(); return this.live(f, true); } return this.tour(); }
      if (b.id === 'spFull') return this.fullOne();
      if (b.id === 'spLayout') this.leaveWall();
    }
    return click0.call(this, e);
  };
  // A channel that failed: the browser's own player (Chrome plays these lists itself now) does not say what the service
  // answered, so with other channels of that service on screen it says the plan may be the reason, and asks the service
  // once (a refusal answers at once and uses nothing) to say so for sure.
  // On the wall, switching on one connection: the service may need a moment to let go of the channel just left, so a
  // failure with nothing else playing is tried again (up to 3 times, 2 s apart) before the tile says so.
  const fail0 = SP.fail;
  SP.fail = function (t, why) {
    const i = this.slots.indexOf(t), n = (t && t.tries) || 0;
    if (t && !why && t.live && t.list) why = this.refused(t, null) || (this.slots.some((x) => x !== t && x.list === t.list && busy(x)) ? 'maybe' : '');
    if (this.wall && why !== 'decode' && i >= 0 && i === this.focus && n < 3 && !this.slots.some((x) => x !== t && busy(x))) {
      this.stopVideo(t); t.state = 'loading'; this.paint();
      setTimeout(() => { if (this.wall && this.slots[i] === t && this.focus === i) { const u = this.load(i, false); if (u) u.tries = n + 1; } }, 2000);
      return;
    }
    if (t) t.why = why;
    const r = fail0.call(this, t, why);
    if (why === 'refused' && t) this.recount(t.list);
    if (why === 'maybe' && t.url0 && i >= 0) {
      setTimeout(() => fetch(t.url0, { cache: 'no-store' }).then((x) => {
        if (REF.includes(x.status) && this.slots[i] === t && t.state === 'err') { t.err = this.failMsg(t, 'refused'); this.paint(); }
        try { if (x.body) x.body.cancel(); } catch (e) { /* done */ }
      }).catch(() => { /* the service doesn't let a page ask (or plain http); the message stays as it is */ }), 2500);
    }
    return r;
  };
  const clear0 = SP.clear;
  SP.clear = function (i) {
    const was = this.wall && this.focus === i, r = clear0.apply(this, arguments);
    if (was) { const k = this.slots.findIndex((t) => t.ch); if (k >= 0) this.live(k); else this.paint(); }
    return r;
  };
  const pick0 = SP.pick;
  SP.pick = function (i) {
    if (this.wall) this.tab = 'live';
    const r = pick0.apply(this, arguments);
    if (this.wall) { $$('#splitPick [data-ptab]').forEach((b) => { if (b.dataset.ptab !== 'live') b.remove(); }); if (IS_TV) Nav.settle(); }
    return r;
  };
  const stop0 = SP.stopAll;
  SP.stopAll = function () { if (this.wall) this.leaveWall(); return stop0.apply(this, arguments); };
  // the player's Split Screen button while the wall is open adds a normal layout, so the wall leaves first
  const open0 = SP.open;
  SP.open = function (seed) { if (seed && this.wall && this.el && !this.el.hidden) { this.leaveWall(); this.n = 0; } return open0.apply(this, arguments); };
  window.MkWall = SP;
})();
