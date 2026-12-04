
/* 3.10.5 details speed: less work and fewer downloads when a title page opens (see patches/3.10.5-details-speed). */
(() => {
  let off = false; try { off = localStorage.getItem('mkc:noDetSpeed') === '1'; } catch (e) { /* storage off */ }
  /* 7. the "Add your streams" panel counts its reason with Usage.feat, which never existed */
  try { if (typeof Usage === 'object' && Usage && typeof Usage.feat !== 'function') Usage.feat = function (k) { this.add('feat', k); }; } catch (e) { /* counts off */ }
  const idle = (f, t) => { try { if (window.requestIdleCallback) return requestIdleCallback(f, { timeout: t }); } catch (e) { /* old */ } return setTimeout(f, Math.min(t, 1200)); };
  if (off) return;
  /* 1. the first tap unlocks sound; the reverb it also built (millions of random samples) now waits until the app is idle */
  try {
    if (typeof sfx === 'object' && sfx && typeof sfx.impulse === 'function' && !sfx.ctx) {
      const im = sfx.impulse; let first = true;
      sfx.impulse = function (sec, decay) {
        if (!first) return im.apply(this, arguments);
        first = false; const self = this;
        idle(() => { try { if (self.verb && !self.verb.buffer) self.verb.buffer = im.call(self, sec, decay); } catch (e) { /* plain sound */ } }, 3000);
        return null; // the convolver stays silent until then; the dry sound plays as before
      };
    }
  } catch (e) { /* keep */ }
  /* 4. TV / Low graphics: lists that come in restart their entrance with one layout for the whole batch */
  try {
    if (typeof Swaps === 'object' && Swaps && typeof Swaps.restart === 'function') {
      const r0 = Swaps.restart; let q = [], on = false;
      Swaps.restart = function (el, cls) {
        if (cls !== 'mk-gin') return r0.apply(this, arguments);
        el.classList.remove(cls); q.push(el);
        if (!on) { on = true; queueMicrotask(() => { on = false; const a = q; q = []; void document.body.offsetWidth; a.forEach((x) => x.classList.add(cls)); }); }
      };
    }
  } catch (e) { /* keep */ }
  /* 5. episode pictures from TMDB ask for the size their tile shows (they came as w780 for 150-300 px tiles) */
  try {
    const eps = document.getElementById('detail');
    if (eps && typeof ImgFit === 'object' && ImgFit && ImgFit.url) {
      const RX = /^https:\/\/image\.tmdb\.org\/t\/p\/w780\//;
      const fit = (im) => {
        const src = im.getAttribute('src') || ''; if (!RX.test(src) || im.dataset.mkfit === src) return;
        if (im.complete && im.naturalWidth) return; // already here: never load it twice
        const w = im.clientWidth || (im.parentElement && im.parentElement.clientWidth) || 0; if (!w) return;
        const u = ImgFit.url(src, Math.ceil(w * ImgFit.dpr)); im.dataset.mkfit = u; if (u === src) return;
        if (!im.dataset.alt) im.dataset.alt = src; // ImgFit's error handler falls back to it
        im.src = u;
      };
      let q = new Set(), raf = 0;
      new MutationObserver((ms) => {
        for (const m of ms) { const t = m.target; if (t.tagName === 'IMG' && t.closest('.ep .th, .eps .th, #dEps')) q.add(t); }
        if (q.size && !raf) raf = requestAnimationFrame(() => { raf = 0; const a = [...q]; q = new Set(); a.forEach((im) => { try { if (im.isConnected) fit(im); } catch (e) { /* keep */ } }); });
      }).observe(eps, { subtree: true, attributes: true, attributeFilter: ['src'] });
    }
  } catch (e) { /* keep */ }
  /* 8. the picture framing check on phones asked innerWidth >= innerHeight in the middle of drawing the page, which made
     the browser lay the whole page out early (~65 ms on a 4x slower phone); a media query answers without that */
  try {
    if (typeof Premiere === 'object' && Premiere && Premiere.Focus && typeof Premiere.Focus.wide === 'function' && window.matchMedia) {
      const mq = matchMedia('(min-aspect-ratio: 1/1)'); Premiere.Focus.wide = () => mq.matches;
    }
  } catch (e) { /* keep */ }
  /* 6. the logo darkness check measures the small copy of the logo (it draws it 64 px wide) */
  try {
    if (typeof LogoTone === 'object' && LogoTone && LogoTone.measure) {
      const m0 = LogoTone.measure.bind(LogoTone);
      LogoTone.measure = function (src) {
        const sm = String(src || '').replace(/(\/\/(?:images|live)\.metahub\.space\/logo\/)(?:medium|large)\//, '$1small/');
        if (sm === src) return m0(src);
        // a small copy that fails answers null (3.11) and the full logo is checked instead
        return m0(sm).then((v) => (v == null ? m0(src) : v));
      };
    }
  } catch (e) { /* keep */ }
})();
