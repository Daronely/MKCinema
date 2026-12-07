
/*mk-3242-focuswide*/
// 3.24.2 "Highlighted poster turns wide" (TVs, Settings › Appearance › Home, off by default): stop on a poster for a
// moment and it opens out to its wide picture at the same height; moving on turns it back. Picture fades in (opacity
// only); the row is not animated. Rollback: localStorage mkc:focusWideOff=1
(() => {
  'use strict';
  if (window.FocusWide) return;
  let off = false; try { off = localStorage.getItem('mkc:focusWideOff') === '1'; } catch (e) { /* storage blocked */ }
  const FW = window.FocusWide = {
    t: 0, cur: null,
    on() { return !off && IS_TV && !!CFG.focusWide; },
    fits(c) { return !!c && c.matches && c.matches('#homeRows section.row .rail>.card, #view-movies section.row .rail>.card, #view-series section.row .rail>.card') && !c.matches('.wide,.shp,.t10c,.ax-sq,.mk-fold,.bm,.fd-card') && !!c.dataset.id; },
    pic(m) {
      let u = (typeof metaBg === 'function' && metaBg(m)) || '';
      if (/image\.tmdb\.org\/t\/p\//.test(u)) u = u.replace(/\/t\/p\/[a-z0-9]+\//, '/t/p/w780/');
      return u;
    },
    open(c) {
      if (!this.on() || !c.isConnected || document.activeElement !== c && !c.classList.contains('nav-focus')) return;
      const m = (typeof S !== 'undefined' && S.metas.get(c.dataset.id)) || null; if (!m) return;
      const u = this.pic(m); if (!u) return;
      const ci = c.querySelector('.card-inner'); if (!ci) return;
      const h = ci.offsetHeight, w0 = c.offsetWidth; if (!h || !w0) return;
      this.close();
      this.cur = c; c.classList.add('fw');
      c.style.setProperty('width', Math.round(h * 16 / 9) + 'px', 'important'); ci.style.height = h + 'px';
      const im = document.createElement('img'); im.className = 'fw-bg'; im.alt = ''; im.decoding = 'async'; im.referrerPolicy = 'no-referrer';
      im.onload = () => { if (this.cur === c) c.classList.add('fw-in'); };
      im.onerror = () => { if (this.cur === c) this.close(); };
      ci.appendChild(im);
      if (!(window.WideFit && WideFit.take(im, u))) im.src = u;
      // keep the whole card in view once it is wider
      const rail = c.parentElement; if (rail && rail.scrollTo) {
        const r = c.offsetLeft + c.offsetWidth - (rail.scrollLeft + rail.clientWidth);
        if (r > 0) rail.scrollTo({ left: rail.scrollLeft + r + 24, behavior: 'smooth' });
      }
    },
    close() {
      const c = this.cur; this.cur = null; if (!c) return;
      c.classList.remove('fw', 'fw-in'); c.style.removeProperty('width');
      const ci = c.querySelector('.card-inner'); if (ci) { ci.style.height = ''; const b = ci.querySelector(':scope>.fw-bg'); if (b) b.remove(); }
    },
  };
  document.addEventListener('focusin', (e) => {
    clearTimeout(FW.t); const c = e.target && e.target.closest && e.target.closest('.card');
    if (FW.cur && FW.cur !== c) FW.close();
    if (!FW.on() || !FW.fits(c) || c === FW.cur) return;
    FW.t = setTimeout(() => FW.open(c), 450);
  }, true);
  document.addEventListener('focusout', (e) => { const c = e.target && e.target.closest && e.target.closest('.card'); if (c && c === FW.cur) setTimeout(() => { if (FW.cur === c && !c.contains(document.activeElement)) FW.close(); }, 0); }, true);
  try { CFG_HOOKS.push((k) => { if (k === 'focusWide' && !CFG.focusWide) FW.close(); }); } catch (e) { /* no hooks */ }
  // Settings › Appearance › Home (TVs only: other screens can't use it)
  let tries = 0;
  const add = () => {
    const ap = typeof secById === 'function' && secById('appearance');
    if (!ap || !ap.rows) { if (++tries < 60) setTimeout(add, 500); return; }
    if (ap._fw || !IS_TV || off) return; ap._fw = 1;
    const rows = ap.rows;
    ap.rows = () => {
      const r = typeof rows === 'function' ? rows() : rows;
      const row = { key: 'focusWide', label: 'Highlighted poster turns wide', help: 'Stop on a poster for a moment and it opens out to its wide picture. Moving on turns it back.', type: 'toggle', get: () => !!CFG.focusWide };
      const at = r.findIndex((x) => x && x.key === 'pvTrailer');
      return at < 0 ? [...r, row] : [...r.slice(0, at + 1), row, ...r.slice(at + 1)];
    };
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(add, 0), { once: true }); else setTimeout(add, 0);
})();
/*mk-3242-menupos*/
// 3.24.2 Settings › Appearance › Menu: Side or Top. Since 3.15.2 TVs and wide computer windows always got the side
// menu; the only way back to the top menu was a support switch (localStorage mkc:sideOff=1). This puts that switch
// in Appearance, on the screens that have the side menu. Per device, like before.
(() => {
  'use strict';
  if (window.__mk3242menu) return; window.__mk3242menu = 1;
  const get = () => { try { return localStorage.getItem('mkc:sideOff') === '1' ? 'top' : 'side'; } catch (e) { return 'side'; } };
  const can = () => { try { return IS_TV || (!TOUCH_UI && innerWidth >= 1000); } catch (e) { return false; } };
  let tries = 0;
  const add = () => {
    const ap = typeof secById === 'function' && secById('appearance');
    if (!ap || !ap.rows || !window.MKRail) { if (++tries < 60) setTimeout(add, 500); return; }
    if (ap._menuPos) return; ap._menuPos = 1;
    const rows = ap.rows;
    ap.rows = () => {
      const r = typeof rows === 'function' ? rows() : rows;
      if (!can()) return r;
      const row = { key: 'menuPos', label: 'Menu', help: 'Down the left side, or across the top of the screen.', type: 'seg', options: [['side', 'Side'], ['top', 'Top']], get,
        set: (v) => {
          try { if (v === 'top') localStorage.setItem('mkc:sideOff', '1'); else localStorage.removeItem('mkc:sideOff'); } catch (e) { /* storage blocked */ }
          try { MKRail.apply(); } catch (e) { /* next start */ }
          try { Health.add('set:menuPos=' + v, 20); } catch (e) { /* no counter */ }
        } };
      const at = r.findIndex((x) => x && x.key === 'barStyle');
      return at < 0 ? [row, ...r] : [...r.slice(0, at), row, ...r.slice(at)];
    };
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(add, 0), { once: true }); else setTimeout(add, 0);
})();
