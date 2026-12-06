
(() => {
  if (window.__mkSettledArt) return; window.__mkSettledArt = 1;
  let off = false; try { off = localStorage.getItem('mkc:artSettleOff') === '1'; } catch (e) { /* storage blocked */ }
  if (off) return;
  const html = document.documentElement; html.classList.add('mk-as');
  const det = document.getElementById('detail');
  const F = (typeof Premiere === 'object' && Premiere && Premiere.Focus) || null;
  const AF = typeof ArtFix === 'object' && ArtFix ? ArtFix : null;
  const LA = window.MkLangArt || null;
  const CAP_BG = 1200, CAP_LOGO = 1200;
  /* 3.20.1 mk3201once: once per picture per page run (was per render/per hold). Rollback mkc:countOnceOff=1 */
  let once1 = true; try { once1 = localStorage.getItem('mkc:countOnceOff') !== '1'; } catch (e) { /* on */ }
  const cntSeen = new Set();
  const cnt = (k, id) => { try { if (once1) { const q = `${k}|${String(id || '').slice(-120)}`; if (cntSeen.has(q)) return; if (cntSeen.size > 1500) cntSeen.clear(); cntSeen.add(q); } Usage.add('feat', k); } catch (e) { /* counts off */ } };
  const live1 = (img, prop, tok) => !once1 || img[prop] === tok;
  const tall = () => !!(F && !F.wide());
  const srcOf = (img) => img.currentSrc || img.src || img.getAttribute('src') || '';
  /* the picture has not been seen yet: still hidden by a wait class, under the start-up cover or the title page
     hold, or not loaded (so not drawn) */
  const unseen = (img) => {
    if (!img || !img.isConnected) return false;
    const c = img.classList; if (c.contains('mk-as-wait') || c.contains('d-wait') || c.contains('pv-wait')) return true;
    if (html.classList.contains('booting')) return true;
    if (det && det.contains(img) && (det.hidden || det.classList.contains('dp-hold'))) return true;
    return !(img.complete && img.naturalWidth);
  };

  /* ---- 1. logo colour: 0 as drawn, 1 dark (shown white), 2 dim (lifted) ---- */
  const TK = 'mkc:logoTone3', DAY = 864e5; let TM = null, tT = 0; const TW = new Map();
  const live = (u) => String(u || '').replace('//images.metahub.space/', '//live.metahub.space/');
  const tkey = (u) => live(u).replace(/(\/\/live\.metahub\.space\/logo\/)(?:medium|large)\//, '$1small/');
  const tload = () => { if (TM) return TM; try { TM = JSON.parse(localStorage.getItem(TK) || '{}') || {}; } catch (e) { TM = {}; } return TM; };
  const tsave = () => { clearTimeout(tT); tT = setTimeout(() => { try { const e = Object.entries(TM).sort((a, b) => b[1][1] - a[1][1]).slice(0, 600); localStorage.setItem(TK, JSON.stringify(Object.fromEntries(e))); } catch (x) { /* full */ } }, 2000); };
  const tget = (u) => {
    const v = tload()[tkey(u)]; if (v && Date.now() - v[1] < 30 * DAY) return v[0];
    // a logo already known to be black (3.11 check) is known; one known only as "not black" is read again for dim
    try { if (window.MkTone && MkTone.get(u) === true) return 1; } catch (e) { /* none */ }
    return undefined;
  };
  const read1 = (src) => new Promise((res) => {
    const t = new Image(); t.crossOrigin = 'anonymous'; t.referrerPolicy = 'no-referrer'; t.decoding = 'async';
    t.onload = () => {
      try {
        const w = 64, h = Math.max(1, Math.min(64, Math.round(64 * t.naturalHeight / Math.max(1, t.naturalWidth))));
        const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(t, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, hist = new Uint32Array(256); let solid = 0, dark = 0, clear = 0;
        for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 100) { clear++; continue; } solid++; const mx = Math.max(d[i], d[i + 1], d[i + 2]); hist[mx]++; if (mx < 72) dark++; }
        if (solid <= 20 || clear / (w * h) <= 0.15) return res(0);
        if (dark / solid > 0.6) return res(1);
        // brightest channel, middle of the logo's pixels: a red or orange logo (255) is never "dim", a navy one (158) is
        // and only a logo with no bright part at all (90% of it below 200): white letters on a dark shape already read
        const at = (q) => { let k = 0, acc = 0; for (; k < 255; k++) { acc += hist[k]; if (acc >= solid * q) break; } return k; };
        res(at(0.5) < 165 && at(0.9) < 200 ? 2 : 0);
      } catch (e) { res(null); }
    };
    t.onerror = () => res(null); t.src = src;
  });
  const tmeasure = (u) => {
    const k = tkey(u); if (TW.has(k)) return TW.get(k);
    const p = read1(k).then((v) => (v == null && k !== live(u) ? read1(live(u)) : v)).then((v) => {
      TW.delete(k); if (v === 0 || v === 1 || v === 2) { tload()[k] = [v, Date.now()]; tsave(); } return v;
    }, () => { TW.delete(k); return null; });
    TW.set(k, p); return p;
  };
  const tapply = (img, v) => { img.classList.toggle('logo-dark', v === 1); img.classList.toggle('logo-dim', v === 2); };
  if (typeof LogoTone === 'object' && LogoTone) {
    LogoTone.check = function (img) {
      const src = srcOf(img); if (!src || /^data:/.test(src)) return;
      const v = tget(src); if (v !== undefined) { tapply(img, v); return; }
      tmeasure(src).then((x) => {
        if (x == null || !img.isConnected || srcOf(img) !== src) return;
        // a black logo is unreadable, so it is still turned white; a dim one waits for next time instead of changing on screen
        if (unseen(img) || x === 1) tapply(img, x); else cnt('art:late_logo', src);
      });
    };
  }
  const holdLogo = (img) => {
    if (!img || img.hidden) return; const src = srcOf(img); if (!src || /^data:/.test(src)) return;
    const v = tget(src); if (v !== undefined) tapply(img, v);
    let lang = null;
    try { if (LA && det && det.contains(img) && LA.wants() && LA.tt(D.meta) && !LA.peek(D.meta)) lang = LA.get(D.meta); } catch (e) { lang = null; }
    if (v !== undefined && !lang) return;
    const tok = img._mkAsL = (img._mkAsL || 0) + 1; let done = false;
    img.classList.add('mk-as-wait');
    const rel = () => { if (done || img._mkAsL !== tok) return; done = true; img.classList.remove('mk-as-wait'); };
    const ps = []; if (v === undefined) ps.push(tmeasure(src).then((x) => { if (x != null && srcOf(img) === src) tapply(img, x); }));
    if (lang) ps.push(lang.then(() => new Promise((r) => setTimeout(r, 120)))); // the page's own swap to the logo in your language lands first
    Promise.all(ps).then(rel, rel); setTimeout(() => { if (!done && live1(img, '_mkAsL', tok)) cnt('art:cap_logo', src); rel(); }, CAP_LOGO);
  };
  /* the title page's logo in your language replaced the English one whenever it arrived, often on screen. Now it is
     only put in while the logo is still unseen; otherwise the page keeps the English logo and the next open starts
     with yours (it is kept on the device). */
  if (LA && typeof LA.detail === 'function') {
    LA.detail = async function (m) {
      const v = await this.get(m); if (!v || !v.logo || !D.meta || D.meta.id !== m.id) return;
      const url = `https://image.tmdb.org/t/p/w500${v.logo}`, im = document.querySelector('#detailPanel .hero-logo'); if (!im || im.getAttribute('src') === url) return;
      if (!unseen(im)) { cnt('art:late_lang', m.id); return; }
      const pre = new Image(); pre.referrerPolicy = 'no-referrer';
      pre.onload = () => { if (D.meta && D.meta.id === m.id && im.isConnected && unseen(im)) { im.src = url; im.dataset.osrc = url; } };
      pre.src = url; if (tget(url) === undefined) tmeasure(url);
    };
  }

  /* ---- 2. title page picture: slice (phones held upright) and better art decided before it shows ---- */
  if (F && typeof F.fit === 'function') {
    const fit0 = F.fit.bind(F);
    // a slice not known yet is read, then set only if the picture is still unseen; otherwise kept for next time
    F.fit = function (img) {
      if (!img || !img.getAttribute || F.wide()) return fit0(img);
      const u = srcOf(img); if (!u || /^data:/.test(u)) return fit0(img);
      F.load(); if (F.map.has(F.key(u))) return fit0(img);
      if (!img.dataset.pvFit) { img.dataset.pvFit = '1'; img.addEventListener('load', () => F.fit(img)); }
      F.get(u).then((v) => { if (!v || srcOf(img) !== u) return; if (unseen(img)) fit0(img); else cnt('art:late_fit', u); });
    };
  }
  const holdBg = (img) => {
    const u = srcOf(img); if (!u || /^data:/.test(u)) return;
    let needF = false;
    if (tall()) { F.load(); needF = !F.map.has(F.key(u)); if (!needF) try { F.fit(img); } catch (e) { /* framing optional */ } }
    let art = null;
    try { const m = D.meta; if (AF && m && AF.tt(m) && !AF.peek(m) && img.dataset.mkAsArt !== String(m.id)) { img.dataset.mkAsArt = String(m.id); art = AF.get(m); } } catch (e) { art = null; }
    if (!needF && !art) return;
    const tok = img._mkAs = (img._mkAs || 0) + 1; let done = false;
    img.classList.add('mk-as-wait');
    const rel = () => { if (done || img._mkAs !== tok) return; done = true; try { if (tall()) F.fit(img); } catch (e) { /* optional */ } img.classList.remove('mk-as-wait'); };
    const ps = []; if (needF) ps.push(F.get(u));
    // the better (textless, sharper) picture is put in by ArtFix while this one is held; its own slice is read then
    if (art) ps.push(art.then(() => new Promise((r) => setTimeout(r, 0))));
    Promise.all(ps).then(rel, rel); setTimeout(() => { if (!done && live1(img, '_mkAs', tok)) cnt('art:cap_bg', u); rel(); }, CAP_BG);
  };
  const scan = (n) => {
    if (!n || n.nodeType !== 1) return;
    const bgs = n.matches('#detailPanel .d-hero>img.bg') ? [n] : n.querySelectorAll ? n.querySelectorAll('.d-hero>img.bg') : [];
    for (const b of bgs) if (!b.classList.contains('mk-under')) holdBg(b);
    const lgs = n.matches('.hero-logo') ? [n] : n.querySelectorAll ? n.querySelectorAll('.hero-logo') : [];
    for (const l of lgs) holdLogo(l);
  };
  const onMut = (ms) => {
    for (const m of ms) {
      if (m.type === 'attributes') { const t = m.target; if (t.tagName === 'IMG' && (t.matches('#detailPanel .d-hero>img.bg:not(.mk-under)') || t.matches('#detailPanel .hero-logo, #heroLogoWrap .hero-logo'))) scan(t); continue; }
      for (const n of m.addedNodes) scan(n);
    }
  };
  const opt = { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] };
  const pnl = document.getElementById('detailPanel'); if (pnl) new MutationObserver(onMut).observe(pnl, opt);
  const hl = document.getElementById('heroLogoWrap'); if (hl) new MutationObserver(onMut).observe(hl, opt);

  /* ---- 3. read ahead: a poster that is focused, hovered or touched gets its art, slice and logo colour decided
     before its page opens, so the page opens with them already known ---- */
  const bgOf = (x) => { try { return typeof metaBg === 'function' ? metaBg(x) : x.background; } catch (e) { return x && x.background; } };
  const logoOf = (x) => { try { return typeof metaLogo === 'function' ? metaLogo(x) : x.logo; } catch (e) { return x && x.logo; } };
  const ahead = (x) => {
    if (!x) return;
    try { const b = bgOf(x); if (b && tall()) F.get(b); } catch (e) { /* optional */ }
    try { const l = logoOf(x); if (l && tget(l) === undefined) tmeasure(l); } catch (e) { /* optional */ }
  };
  const warm = (card) => {
    const id = card.dataset.id, type = card.dataset.type; if (!id || !type) return;
    let s = null; try { s = S.metas && S.metas.get(id); } catch (e) { s = null; }
    const m = s || { id, type };
    try {
      if (AF && AF.tt(m)) { const v = AF.peek(m); (v ? Promise.resolve(v) : AF.get(m)).then((a) => { if (a && a[0] && tall()) F.get(AF.IMG + a[0]); }, () => {}); }
    } catch (e) { /* optional */ }
    try { if (LA && LA.wants() && LA.tt(m)) LA.get(m); } catch (e) { /* optional */ }
    ahead(s);
    try { engine.fetchMeta(type, id).then((x) => { if (x) ahead({ ...(s || {}), ...x }); }, () => {}); } catch (e) { /* optional */ }
  };
  // the Home banner's titles: their logos are read ahead too, so each banner logo shows already right
  try {
    if (typeof setHeroList === 'function') {
      const shl = setHeroList;
      setHeroList = function (list) {
        const r = shl.apply(this, arguments);
        setTimeout(() => { const run = () => { try { (list || []).slice(0, 10).forEach((x) => { const l = logoOf(x); if (l && tget(l) === undefined) tmeasure(l); }); } catch (e) { /* optional */ } }; /*mk-321-fb*/ if (window.MkRow1 && !MkRow1.ok('logoAheadLate')) MkRow1.then(run); else run(); }, 400);
        return r;
      };
    }
  } catch (e) { /* optional */ }
  const CARD = '[data-card][data-id][data-type]'; let wt = 0, wc = null;
  const arm = (c, ms) => { if (!c || c === wc) return; clearTimeout(wt); wt = setTimeout(() => { wc = c; warm(c); }, ms); };
  document.addEventListener('focusin', (e) => { const c = e.target && e.target.closest && e.target.closest(CARD); if (c && !c.closest('#detail .d-hero')) arm(c, typeof IS_TV !== 'undefined' && IS_TV ? 380 : 240); }, true);
  document.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const c = e.target && e.target.closest && e.target.closest(CARD); if (c) arm(c, 160); }, { passive: true });
  document.addEventListener('pointerdown', (e) => { const c = e.target && e.target.closest && e.target.closest(CARD); if (c && c !== wc) { clearTimeout(wt); wc = c; warm(c); } }, { passive: true, capture: true });
})();
