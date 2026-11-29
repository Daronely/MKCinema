'use strict';
/* 3.2 closer look */
/* ---------------- 3.2 Player: subtitles after a short rewind, two-finger tap, stats with graphs ----------------
   1) Settings › Subtitles › Subtitles after a short rewind (off): with subtitles off, going back 30 seconds or less
      turns them on (your language first) until the film is back where you were, then off again. Missed a line? Go
      back and read it. Any subtitle you pick yourself in the meantime stays. The MKCinema browser player only.
   2) Phones and tablets: tap the video with two fingers to pause or play.
   3) Playback stats (I) draw small graphs of the last minute: how far ahead the film is loaded and, on adaptive
      streams, the measured connection speed. A new line counts the times playback stopped to load more. */
const RwSubs = {
  last: 0, on: null,
  off() { return CFG.rwSubs !== true || $('#player').hidden || !!(window.MkNative && MkNative.active) || (typeof TvPlayer !== 'undefined' && TvPlayer.cur); },
  pick() {
    const L = P.subs; if (!Array.isArray(L) || !L.length) return -1;
    let i = -1; try { i = SubRank.pick(L); } catch (e) { i = -1; }
    if (i < 0) { try { const o = SubRank.order(L).find(([s]) => SubRank.tier(s) <= 2 && !(s._mkv && s._mkv.forced)); if (o) i = o[1]; } catch (e) { /* no ranking */ } }
    return i;
  },
  seeking() {
    if (this.off()) { this.on = null; return; }
    const from = this.last, to = video.currentTime, back = from - to;
    if (this.on) {
      if (P.curSub !== this.on.i) { this.on = null; return; }
      if (back > 0 && back <= 30.5) { this.on.until = Math.max(this.on.until, from); return; }
      if (to >= this.on.until || back > 30.5) this.end();
      return;
    }
    if (P.curSub >= 0 || !(back >= 1.5 && back <= 30.5)) return;
    const i = this.pick(); if (i < 0) return;
    this.on = { i, until: from };
    Promise.resolve(selectSub(i, { auto: true })).then(() => { if (this.on && this.on.i === i) toast('Subtitles on until you catch up', 'info', 2200, 'subs'); }).catch(() => { this.on = null; });
  },
  tick() {
    if (video.seeking) return;
    this.last = video.currentTime;
    const o = this.on; if (!o) return;
    if (P.curSub !== o.i) { this.on = null; return; }
    if (video.currentTime >= o.until) this.end();
  },
  end() { const o = this.on; this.on = null; if (o && P.curSub === o.i) selectSub(-1, { auto: true }); },
  init() {
    video.addEventListener('seeking', () => { try { this.seeking(); } catch (e) { /* subtitles stay as they are */ } });
    video.addEventListener('timeupdate', () => this.tick());
    video.addEventListener('emptied', () => { this.on = null; this.last = 0; });
  },
};

const TwoTap = {
  init() {
    const st = $('#stage'); if (!st || !TOUCH_UI) return;
    let t0 = 0, pts = null, moved = 0, two = false;
    const xy = (e) => Array.from(e.touches).map((t) => [t.clientX, t.clientY]);
    st.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) { two = true; t0 = performance.now(); pts = xy(e); moved = 0; }
      else if (e.touches.length > 2) two = false;
    }, { passive: true });
    st.addEventListener('touchmove', (e) => {
      if (!two || !pts || e.touches.length < 2) return;
      xy(e).forEach(([x, y], k) => { if (pts[k]) moved = Math.max(moved, Math.hypot(x - pts[k][0], y - pts[k][1])); });
    }, { passive: true });
    st.addEventListener('touchend', (e) => {
      if (!two || e.touches.length) return;
      two = false;
      if (performance.now() - t0 > 350 || moved > 16 || $('#player').hidden) return;
      if (e.target && e.target.closest && e.target.closest('button,input,select,a,[role=slider],.pp-ui:not(#pxStats)')) return;
      e.preventDefault();
      togglePlay();
      try { if (typeof wakeHud === 'function') wakeHud(); } catch (x) { /* the controls wake on the next touch */ }
    });
  },
};

const StatsPlus = {
  N: 60, buf: [], net: [], stalls: 0, seekAt: 0,
  spark(list, max, label) {
    if (list.length < 2) return '';
    const w = 120, h = 22, top = Math.max(max || 0, ...list) || 1;
    const pts = list.map((v, i) => `${(i / (this.N - 1) * w).toFixed(1)},${(h - 1 - (v / top) * (h - 2)).toFixed(1)}`).join(' ');
    return `<svg class="pxg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(label)}"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  },
  sample() {
    let ahead = 0; try { const b = video.buffered; for (let i = 0; i < b.length; i++) if (video.currentTime >= b.start(i) - 0.2 && video.currentTime <= b.end(i)) ahead = b.end(i) - video.currentTime; } catch (e) { /* none */ }
    this.buf.push(Math.max(0, ahead)); if (this.buf.length > this.N) this.buf.shift();
    const bw = P.hls && P.hls.bandwidthEstimate ? P.hls.bandwidthEstimate / 1e6 : 0;
    if (bw) { this.net.push(bw); if (this.net.length > this.N) this.net.shift(); }
  },
  init() {
    if (typeof PxStats === 'undefined') return;
    video.addEventListener('seeking', () => { this.seekAt = performance.now(); });
    video.addEventListener('waiting', () => { if (!video.seeking && performance.now() - this.seekAt > 1500 && video.currentTime > 1) this.stalls++; });
    video.addEventListener('emptied', () => { this.buf = []; this.net = []; this.stalls = 0; });
    const paint = PxStats.paint.bind(PxStats);
    PxStats.paint = function () {
      paint();
      try {
        const el = $('#pxStats'); if (!el || el.hidden || $('#player').hidden) return;
        StatsPlus.sample();
        const rows = el.querySelectorAll('div');
        rows.forEach((r) => {
          const k = r.querySelector('span'); if (!k) return;
          if (k.textContent === 'Buffered' && StatsPlus.buf.length > 1) r.insertAdjacentHTML('afterend', `<div class="pxg-row">${StatsPlus.spark(StatsPlus.buf, 30, 'Loaded ahead, last minute')}</div>`);
          if (k.textContent === 'Network' && StatsPlus.net.length > 1) r.insertAdjacentHTML('afterend', `<div class="pxg-row">${StatsPlus.spark(StatsPlus.net, 0, 'Connection speed, last minute')}</div>`);
        });
        el.insertAdjacentHTML('beforeend', `<div><span>Stops to load</span><em class="tnum">${StatsPlus.stalls}</em></div>`);
      } catch (e) { /* the plain stats stay */ }
    };
  },
};

(() => {
  if (typeof CFG_DEFAULTS === 'object') Object.assign(CFG_DEFAULTS, { rwSubs: false });
  if (!('rwSubs' in CFG)) CFG.rwSubs = false;
  RwSubs.init(); TwoTap.init(); StatsPlus.init();
  try {
    const sb = secById('subtitles');
    if (sb) {
      const rows = sb.rows;
      sb.rows = () => [...rows(), { key: 'rwSubs', label: 'Subtitles after a short rewind', help: 'With subtitles off, going back 30 seconds or less shows them until the film is back where you were. Missed a line? Go back and read it.', type: 'toggle', get: () => CFG.rwSubs === true, set: (v) => setCfg('rwSubs', v) }];
    }
    const plan = typeof SetTidy !== 'undefined' && SetTidy.PLAN;
    if (plan) (plan.subtitles || []).forEach(([, list]) => { const i = list.indexOf('subAuto'); if (i >= 0 && !list.includes('rwSubs')) list.splice(i + 1, 0, 'rwSubs'); });
  } catch (e) { /* settings keep their old rows */ }
})();
window.MkRwSubs = RwSubs; window.MkStatsPlus = StatsPlus;
/* ---------------- 3.2 Even loudness ----------------
   A Sound mode for films and shows mixed too quietly: MKCinema listens to the last few seconds and raises the sound
   to an even level, up to eight times louder. It never turns anything down, and a limiter stops loud scenes from
   clipping once the sound is raised. Two levels: Standard (about -24 LUFS, broadcast level) and Loud (about -16 LUFS).
   The browser player only; the Windows and Android players don't list it yet. */
const Even = {
  MODE: { k: 'even', label: 'Even loudness', note: 'Quiet films raised, never lowered', icon: 'audio-waveform', hp: 10, f: 2200, eq: 0, comp: { threshold: -9, knee: 3, ratio: 12, attack: 0.002, release: 0.18 }, makeup: 0 },
  T: { standard: -24, loud: -16 },
  t: 0, blocks: [], g: 1, buf: null,
  lvl() { return CFG.evenLvl === 'loud' ? 'loud' : 'standard'; },
  /* the raise stage sits first, before the high-pass: the limiter (the compressor of this mode) comes after it */
  wrapBuild() {
    if (!window.MkLevel || MkLevel._even) return;
    const b = MkLevel.build.bind(MkLevel);
    MkLevel.build = function (ctx, src, n) {
      let pre = null;
      try { pre = ctx.createGain(); pre.gain.value = 1; } catch (e) { return b(ctx, src, n); }
      const shadow = Object.create(n); shadow.hp = pre;
      b(ctx, src, shadow);
      if (shadow.ctr) n.ctr = shadow.ctr;
      pre.connect(n.hp); n.pre = pre;
    };
    MkLevel._even = true;
  },
  on() { return typeof SoundModes !== 'undefined' && SoundModes.cur().k === 'even' && SoundModes.live() && DSP.n && DSP.n.pre; },
  start() {
    if (this.t) return;
    this.blocks = []; this.g = 1;
    this.t = setInterval(() => this.step(), 250);
  },
  stop() {
    clearInterval(this.t); this.t = 0; this.blocks = [];
    const n = typeof DSP !== 'undefined' && DSP.n; if (n && n.pre && DSP.ctx) { const t = DSP.ctx.currentTime; n.pre.gain.cancelScheduledValues(t); n.pre.gain.setTargetAtTime(1, t, 0.15); }
    this.g = 1;
  },
  step() {
    if (!this.on()) { this.stop(); return; }
    if (video.paused || video.seeking) return;
    const n = DSP.n, an = n.an; if (!an) return;
    if (!this.buf || this.buf.length !== an.fftSize) this.buf = new Float32Array(an.fftSize);
    an.getFloatTimeDomainData(this.buf);
    let e = 0; for (let i = 0; i < this.buf.length; i++) e += this.buf[i] * this.buf[i];
    e /= this.buf.length;
    const db = 10 * Math.log10(e + 1e-12);
    // the measurement is taken after the raise stage: take the raise back out to judge the film itself
    const raw = db - 20 * Math.log10(this.g);
    if (raw > -60) { this.blocks.push(raw); if (this.blocks.length > 40) this.blocks.shift(); }
    if (this.blocks.length < 8) return;
    const mean = 10 * Math.log10(this.blocks.reduce((a, x) => a + Math.pow(10, x / 10), 0) / this.blocks.length);
    const want = Math.max(1, Math.min(8, Math.pow(10, (this.T[this.lvl()] - mean) / 20)));
    this.g += (want - this.g) * 0.25;
    const t = DSP.ctx.currentTime; n.pre.gain.cancelScheduledValues(t); n.pre.gain.setTargetAtTime(this.g, t, 1.2);
  },
  html() {
    const cur = this.lvl();
    return `<div class="snd-lv ev-lv" role="radiogroup" aria-label="Level"><span class="snd-lv-t">Level</span><span class="ev-b">${[['standard', 'Standard'], ['loud', 'Loud']].map(([k, l]) => `<button type="button" role="radio" data-nav data-evlv="${k}" aria-checked="${k === cur}" class="${k === cur ? 'on' : ''}">${esc(l)}</button>`).join('')}</span></div>`;
  },
  init() {
    if (typeof SoundModes === 'undefined') return;
    if (typeof CFG_DEFAULTS === 'object') Object.assign(CFG_DEFAULTS, { evenLvl: 'standard' });
    if (!('evenLvl' in CFG)) CFG.evenLvl = 'standard';
    this.wrapBuild();
    if (!SoundModes.LIST.some((x) => x.k === 'even')) SoundModes.LIST.push(this.MODE);
    const ap = SoundModes.apply.bind(SoundModes);
    SoundModes.apply = function (instant) {
      const r = ap(instant);
      try { if (SoundModes.cur().k === 'even' && DSP.n && DSP.n.pre) Even.start(); else Even.stop(); } catch (e) { /* no graph yet */ }
      return r;
    };
    const ht = SoundModes.html.bind(SoundModes);
    SoundModes.html = function () {
      const h = ht(); if (!h) return h;
      // the Windows and Android players have no such mode yet
      if (window.MkNative && MkNative.active) return h.replace(/<button[^>]*data-sndm="even"[\s\S]*?<\/button>/, '');
      if (SoundModes.cur().k !== 'even') return h;
      const i = h.indexOf('</div>'); return i < 0 ? h + Even.html() : h.slice(0, i + 6) + Even.html() + h.slice(i + 6);
    };
    const bd = SoundModes.bind.bind(SoundModes);
    SoundModes.bind = function (m) {
      bd(m);
      $$('[data-evlv]', m).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); setCfg('evenLvl', b.dataset.evlv); Even.blocks = Even.blocks.slice(-8); SoundModes.redraw(); }));
    };
    video.addEventListener('emptied', () => { this.blocks = []; });
  },
};
Even.init();
window.MkEven = Even;
/* ---------------- 3.2 Title pages: full dates, descriptions you can hide ----------------
   1) Settings › Appearance › Title pages › Full dates (off): film pages show the whole release date (2 May 2008)
      and series pages the day the first episode aired, instead of only the year.
   2) Settings › Appearance › Hide descriptions: four switches, all off. Film pages, series pages, episodes (the
      episode lists on series pages and in the player) and the featured banner on Home. For people who go in blind. */
const TitleBits = {
  KINDS: [['movie', 'On film pages'], ['series', 'On series pages'], ['episode', 'On episodes'], ['banner', 'On the featured banner']],
  hidden() { const v = CFG.hideDesc; return Array.isArray(v) ? v.filter((k) => this.KINDS.some(([x]) => x === k)) : []; },
  paint() { const h = this.hidden(), de = document.documentElement; this.KINDS.forEach(([k]) => de.classList.toggle(`mk-hd-${k}`, h.includes(k))); },
  set(k, on) { const h = this.hidden().filter((x) => x !== k); if (on) h.push(k); setCfg('hideDesc', h); this.paint(); },
  first(m) {
    if (!m) return '';
    if (m.type !== 'series') return m.released || '';
    const v = (m.videos || []).filter((x) => Number(x.season) > 0 && (x.released || x.firstAired)).map((x) => x.released || x.firstAired).sort()[0];
    return v || m.released || '';
  },
  date(m) {
    const d = this.first(m); if (!d) return '';
    const x = new Date(d); if (isNaN(x)) return '';
    const day = x.toLocaleDateString(appLocale(), { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
    if (m.type !== 'series') return day;
    const r = String(m.releaseInfo || '').match(/[–-]\s*(\d{4})?\s*$/);
    return r ? `${day}–${r[1] || ''}` : day;
  },
  after() {
    const panel = $('#detailPanel'), m = typeof D !== 'undefined' && D.meta; if (!panel || !m) return;
    panel.dataset.mtype = m.type === 'series' ? 'series' : 'movie';
    if (CFG.fullDate !== true) return;
    const y = yearOf(m); if (!y) return;
    const full = this.date(m); if (!full) return;
    const sp = Array.from(panel.querySelectorAll('.metaline > span')).find((s) => s.textContent === y);
    if (sp) { sp.textContent = full; sp.classList.add('ml-date'); }
  },
  init() {
    if (typeof CFG_DEFAULTS === 'object') Object.assign(CFG_DEFAULTS, { fullDate: false, hideDesc: [] });
    if (!('fullDate' in CFG)) CFG.fullDate = false;
    if (!Array.isArray(CFG.hideDesc)) CFG.hideDesc = [];
    this.paint();
    if (typeof CFG_HOOKS !== 'undefined') CFG_HOOKS.push((k) => { if (k === 'hideDesc') this.paint(); });
    const rd = renderDetail;
    renderDetail = function () { const r = rd.apply(this, arguments); try { TitleBits.after(); } catch (e) { /* the page stays as drawn */ } return r; };
    const redraw = () => { try { if (!$('#detail').hidden && D.meta) renderDetail(); } catch (e) { /* drawn next time */ } };
    try {
      const ap = secById('appearance');
      if (ap) {
        const rows = ap.rows;
        ap.rows = () => [...rows(),
          { group: 'Title pages' },
          { key: 'fullDate', label: 'Full dates', help: 'Film pages show the whole release date, and series pages the day the first episode aired, instead of only the year.', type: 'toggle', get: () => CFG.fullDate === true, set: (v) => { setCfg('fullDate', v); redraw(); } },
          { group: 'Hide descriptions' },
          ...this.KINDS.map(([k, label]) => ({ key: `hd-${k}`, label, help: k === 'episode' ? 'Episode lists on series pages and in the player show only the title.' : k === 'banner' ? 'The featured banner on Home shows the title without its story.' : 'The story under the title is hidden. About this title still shows it.', type: 'toggle', get: () => TitleBits.hidden().includes(k), set: (v) => TitleBits.set(k, v) }))];
      }
    } catch (e) { /* settings keep their old rows */ }
  },
};
TitleBits.init();
window.MkTitleBits = TitleBits;
/* ---------------- 3.2 Menus, links and the guide ----------------
   1) Settings › Appearance › Layout › Top menu style: Floating (the bar as it was), Tabline (words with a gold line
      under the page you are on, no box) or Full width (a solid bar from edge to edge). Computers, tablets and TVs
      that use the top menu; phones keep their own menus.
   2) Links that open a page: #settings (or #settings/subtitles and any other section), #search=words, #title=movie/tt0371746,
      #live and #library. They work from bookmarks, the home-screen app's shortcuts and other apps. A link only ever
      opens a page: nothing plays without a press.
   3) TV guide: hold the remote's up or down arrow and it moves a page of channels at a time, at a steady pace. */
const BarStyle = {
  LIST: [['float', 'Floating'], ['tabline', 'Tabline'], ['solid', 'Full width']],
  cur() { return ['tabline', 'solid'].includes(CFG.barStyle) ? CFG.barStyle : 'float'; },
  paint() { const de = document.documentElement, c = this.cur(); de.classList.toggle('mk-bar-tabline', c === 'tabline'); de.classList.toggle('mk-bar-solid', c === 'solid'); },
  init() {
    if (typeof CFG_DEFAULTS === 'object') Object.assign(CFG_DEFAULTS, { barStyle: 'float' });
    if (!('barStyle' in CFG)) CFG.barStyle = 'float';
    this.paint();
    if (typeof CFG_HOOKS !== 'undefined') CFG_HOOKS.push((k) => { if (k === 'barStyle') this.paint(); });
    try {
      const ap = secById('appearance');
      if (ap) {
        const rows = ap.rows;
        ap.rows = () => {
          const r = rows(), row = { key: 'barStyle', label: 'Top menu style', help: 'Floating is the bar as it always was. Tabline shows the page names with a gold line under the one you are on. Full width runs a solid bar from edge to edge. Phones keep their own menus.', type: 'seg', options: this.LIST, get: () => this.cur(), set: (v) => { setCfg('barStyle', v); this.paint(); } };
          const i = r.findIndex((x) => x && x.key === 'uiScale');
          if (i >= 0) r.splice(i, 0, row); else r.push(row);
          return r;
        };
      }
    } catch (e) { /* settings keep their old rows */ }
  },
};
BarStyle.init();

const PageLinks = {
  RE: /^#(settings(\/[a-z]+)?|search(=.*)?|title=(movie|series|tv)\/[\w:.%-]{1,120}|live|library|watchlist)$/,
  wait(fn, n = 0) { if ((!S.booted || document.body.classList.contains('intro-on')) && n < 40) { setTimeout(() => this.wait(fn, n + 1), 250); return; } setTimeout(fn, 0); },
  handle() {
    const h = location.hash; if (!this.RE.test(h)) return false;
    history.replaceState(null, '', location.pathname + location.search);
    const v = h.slice(1);
    this.wait(() => {
      if (v.startsWith('settings')) { const sec = v.split('/')[1]; try { openSettings(sec && secById(sec) ? sec : undefined); } catch (e) { openSettings(); } }
      else if (v.startsWith('search')) { let q = ''; try { q = decodeURIComponent(v.slice(7)).slice(0, 120); } catch (e) { q = ''; } openPalette(q); }
      else if (v.startsWith('title=')) { const [type, raw] = v.slice(6).split('/'); let id = ''; try { id = decodeURIComponent(raw); } catch (e) { return; } openDetail({ id, type, name: '' }); }
      else if (v === 'live') go('tv');
      else if (v === 'watchlist' || v === 'library') go('library');
    });
    return true;
  },
  init() {
    if (typeof Deep !== 'undefined') { const h = Deep.handle.bind(Deep); Deep.handle = async function () { if (PageLinks.handle()) return; return h(); }; }
    // a link opened while the app is already open arrives as a history step: take it before Back handling sees it
    addEventListener('popstate', (e) => { if (this.RE.test(location.hash)) { e.stopImmediatePropagation(); this.handle(); } }, true);
    addEventListener('hashchange', () => this.handle());
    // the app opened by a link from outside (a bookmark or a home-screen shortcut): runs once it has started
    this.handle();
  },
};
PageLinks.init();

const GuidePage = {
  last: 0,
  init() {
    addEventListener('keydown', (e) => {
      if (!e.repeat || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
      const a = document.activeElement, grid = a && a.closest && a.closest('.epg-grid'); if (!grid) return;
      e.preventDefault(); e.stopImmediatePropagation();
      const now = performance.now(); if (now - this.last < 220) return; this.last = now;
      const rows = Array.from(grid.querySelectorAll('.epg-row')), at = rows.findIndex((r) => r.contains(a)); if (at < 0) return;
      const rh = rows[0].getBoundingClientRect().height || 60, sc = grid.closest('.epg-scroll');
      const vh = Math.min(innerHeight, sc && sc.clientHeight > rh * 2 ? sc.clientHeight : innerHeight);
      const page = Math.max(3, Math.floor(vh / rh) - 1);
      const to = Math.max(0, Math.min(rows.length - 1, at + (e.key === 'ArrowDown' ? page : -page))); if (to === at) return;
      const ax = a.getBoundingClientRect(), cx = ax.left + ax.width / 2;
      const opts = Array.from(rows[to].querySelectorAll('[data-nav]'));
      const pick = opts.sort((p, q) => { const r1 = p.getBoundingClientRect(), r2 = q.getBoundingClientRect(); return Math.abs(r1.left + r1.width / 2 - cx) - Math.abs(r2.left + r2.width / 2 - cx); })[0];
      if (!pick) return;
      try { Nav.focus(pick, true); } catch (x) { pick.focus(); }
      pick.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }, true);
  },
};
GuidePage.init();
window.MkPageLinks = PageLinks; window.MkBarStyle = BarStyle;
