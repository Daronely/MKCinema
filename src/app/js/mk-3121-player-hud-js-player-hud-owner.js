
/* 3.12.1 player HUD (the owner 2026-12-04: "They overlap on all platforms! Check! Fix"). While the controls show:
   1) the film's name never runs under the -10 s / play / +10 s buttons: the middle buttons rise first (as far as the
      top row allows); only when that isn't enough does the name wrap onto two lines before them (no "The Mosquito B…");
   2) the badges stay on one line: the last ones step out instead of wrapping;
   3) subtitles glide up above the seek bar, the bottom buttons, the name and the badges, and glide back down when the
      controls hide (2.96.3 had stopped this; the owner now asks for it);
   4) the Watch intro button steps back while a panel is open. Transform/opacity only; one measure per change. */
(function () {
  let off = false; try { off = localStorage.getItem('mkc:hud4Off') === '1'; } catch (e) { /* private mode */ }
  if (off) { document.documentElement.classList.add('mk-hud4off'); return; }
  const $q = (s) => document.querySelector(s);
  const calm = () => (window.CFG && CFG.reduceMotion) || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TR = (() => { try { return CSS.supports('translate', '0 1px'); } catch (e) { return false; } })();
  const vis = (e) => { if (!e || !e.getClientRects().length || e.closest('[hidden]')) return false; const c = getComputedStyle(e); return c.visibility !== 'hidden' && +c.opacity > 0.05; };
  // the middle buttons fade in (opacity .35 s) the moment the loading cover leaves: a measure taken during that fade
  // must still count them, so only display/visibility decide here (3.23: the name ran under them while loading)
  const shown = (e) => { if (!e || !e.getClientRects().length || e.closest('[hidden]')) return false; return getComputedStyle(e).visibility !== 'hidden'; };
  const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
  const words = (e) => { try { const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(); if (r.width) return { l: r.left, t: r.top, r: r.right, b: r.bottom }; } catch (x) { /* box */ } return box(e); };
  const across = (a, b, m) => a.r > b.l - m && a.l < b.r + m;
  // one smooth glide: Web Animations, so TVs (Snappy mode, no CSS transitions) glide too
  const glide = (el, prop, from, to) => {
    if (from === to) return;
    el.style[prop] = to;
    if (calm() || !el.animate) return;
    try { const a = {}, b = {}; a[prop] = from || (prop === 'translate' ? '0px 0px' : 'none'); b[prop] = to || (prop === 'translate' ? '0px 0px' : 'none'); el.animate([a, b], { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' }); } catch (e) { /* set */ }
  };
  const subUp = { v: 0 }, midUp = { v: 0 };
  // the lift on screen right now (a glide may be half way): read back from the computed style
  const liveSub = (el) => { try { const m = getComputedStyle(el).transform; if (!m || m === 'none') return 0; const k = m.match(/matrix(3d)?\(([^)]+)\)/); if (!k) return 0; const n = k[2].split(',').map(Number); return -(k[1] ? n[13] : n[5]) || 0; } catch (e) { return subUp.v; } };
  const liveMid = (el) => { if (!TR) return midUp.v; try { const v = getComputedStyle(el).translate; if (!v || v === 'none') return 0; const n = v.split(/\s+/).map(parseFloat); return -(n[1] || 0); } catch (e) { return midUp.v; } };
  const setSub = (el, up) => {
    up = Math.round(up); if (up === subUp.v && el.style.transform === (up ? `translateY(${-up}px)` : '')) return;
    const lv = liveSub(el), from = lv ? `translateY(${-lv.toFixed(1)}px)` : '', to = up ? `translateY(${-up}px)` : '';
    subUp.v = up; el.style.transition = 'none'; glide(el, 'transform', from, to);
  };
  let subHidden = false;
  const setSubHide = (el, on) => {
    if (!el || on === subHidden) return; subHidden = on;
    const from = on ? '1' : '0', to = on ? '0' : '1'; el.style.opacity = on ? '0' : '';
    if (!calm() && el.animate) try { el.animate([{ opacity: from }, { opacity: to }], { duration: 200, easing: 'ease' }); } catch (e) { /* set */ }
  };
  const setMid = (el, up) => {
    up = Math.round(up); if (up === midUp.v) return;
    if (TR) { const lv = liveMid(el), from = lv ? `0px ${-lv.toFixed(1)}px` : '', to = up ? `0px ${-up}px` : ''; midUp.v = up; glide(el, 'translate', from, to); }
    else { midUp.v = up; el.style.marginTop = up ? `${-up}px` : ''; }
  };

  function fit() {
    raf = 0;
    const pl = $q('#player'), hud = $q('#hud'); if (!pl || pl.hidden || !hud) return;
    const awake = !hud.classList.contains('idle') && !pl.classList.contains('pc-panel');
    const subs = $q('#mkSubs'), mid = $q('#hudMid'), h3 = $q('#pTitle'), bd = $q('#mkPbdg');
    // 2) badges on one line (always, also while hidden, so they never wrap when shown)
    if (bd && !bd.hidden && bd.children.length) {
      const ps = [...bd.children]; ps.forEach((x) => x.classList.remove('mk-hf-off'));
      for (let i = ps.length - 1; i > 0 && bd.scrollWidth > bd.clientWidth + 1; i--) ps[i].classList.add('mk-hf-off');
    }
    if (!awake) { if (subs) { setSub(subs, 0); setSubHide(subs, false); } if (mid) { setMid(mid, 0); mid.classList.remove('mk-hf-tight'); } if (h3 && h3.classList.contains('mk-hf-wrap')) { h3.classList.remove('mk-hf-wrap'); h3.style.maxWidth = ''; h3.style.fontSize = ''; } return; }
    // 1a) the name at full width first
    if (h3 && h3.classList.contains('mk-hf-wrap')) { h3.classList.remove('mk-hf-wrap'); h3.style.maxWidth = ''; h3.style.fontSize = ''; }
    // two lines (a size step down if needed) before any "…"; done BEFORE the middle buttons measure the name, or they
    // rise for one line and the second line lands on them (3.23: long names on short screens)
    const wrapTo = (maxW) => {
      h3.classList.add('mk-hf-wrap'); if (maxW) h3.style.maxWidth = `${maxW}px`;
      h3.style.fontSize = ''; h3.classList.remove('mk-lf-free'); const fs0 = parseFloat(getComputedStyle(h3).fontSize);
      // count the lines the words take (a clamped box can report no overflow while lines 3 and 4 hide under it)
      const lines = () => { try { const g = document.createRange(); g.selectNodeContents(h3); const tops = new Set(); for (const x of g.getClientRects()) if (x.width > 1) tops.add(Math.round(x.top / 4)); return tops.size; } catch (e) { return 1; } };
      const fits = () => h3.scrollHeight <= h3.clientHeight + 1 && h3.scrollWidth <= h3.clientWidth + 1 && lines() <= 2;
      for (const k of [0.9, 0.8, 0.7]) { if (fits()) break; h3.style.fontSize = `${(fs0 * k).toFixed(1)}px`; }
    };
    if (h3 && vis(h3) && h3.scrollWidth > h3.clientWidth + 1) wrapTo(0);
    const obst = [];
    const add = (s, w) => { const e = typeof s === 'string' ? $q(s) : s; if (vis(e)) obst.push(w ? words(e) : box(e)); };
    // what the subtitles must clear: the bottom band (seek bar, bottom buttons, badges, end time, Skip); the name is
    // left of them and handled by the middle buttons instead (rising above it would put the words mid-screen)
    if (bd && vis(bd)) [...bd.children].forEach((x) => add(x)); add('#rxEnds', true); const n0 = obst.length; add('#skipBtn'); const skipIn = obst.length > n0;
    ['#seek', '#pxSeekRow', '.hud-bot .ctl', '.rx-time', '#upNext'].forEach((s) => add(s));
    const band = [...obst]; const nSkip = n0;
    // the middle buttons don't rise for the Skip button (3.10.5 places it below them on short screens instead)
    const low = obst.filter((o, i) => !(i === nSkip && skipIn)); add(h3, true); add('#pSub', true); low.push(...obst.slice(band.length));
    // 3) subtitles above everything they would sit on
    let subRows = null, subPlan = 0;
    if (subs && !subs.hidden && subs.children.length && window.SubFit) {
      const pos = (window.CFG && CFG.subPos) || 'bottom';
      let T = Infinity, B = -Infinity, L = Infinity, R = -Infinity;
      for (const c of subs.children) { const r = c.getBoundingClientRect(); if (!r.width) continue; T = Math.min(T, r.top); B = Math.max(B, r.bottom); L = Math.min(L, r.left); R = Math.max(R, r.right); }
      if (B > T && pos !== 'top') {
        { const u = liveSub(subs); T += u; B += u; } // where the lines sit with no lift
        let up = 0;
        for (let k = 0; k < 5; k++) {
          const b = B - up, t = T - up; let more = 0;
          for (const o of band) if (across(o, { l: L, r: R }, 8) && o.t < b + 6 && o.b > t - 6) more = Math.max(more, b - o.t + 10);
          if (!more) break; up += more;
        }
        up = Math.max(0, Math.min(up, innerHeight * 0.55, T - 8));
        subPlan = up; subRows = { l: L, r: R, t: T - up, b: B - up };
      }
    }
    // 1b) the middle buttons rise above the name, badges and lifted subtitles (as far as the top row allows)
    let m0 = null;
    if (mid && shown(mid)) {
      const btns = [...mid.children].filter(shown);
      if (btns.length) {
        const top = $q('#hud .hud-top'); const ceil = top && vis(top) ? top.getBoundingClientRect().bottom + 10 : 10;
        let t, b, l, r, need;
        const plan = () => {
          t = Infinity; b = -Infinity; l = Infinity; r = -Infinity;
          for (const e of btns) { const x = e.getBoundingClientRect(); t = Math.min(t, x.top); b = Math.max(b, x.bottom); l = Math.min(l, x.left); r = Math.max(r, x.right); }
          { const u = liveMid(mid); t += u; b += u; }
          const needFor = (list) => { let n = 0; for (const o of list) if (across(o, { l, r }, 12) && o.t < b + 10 && o.b > t - 10) n = Math.max(n, b - o.t + 12); return n; };
          need = needFor(subRows ? [...low, subRows] : low);
          if (subRows && need > t - ceil) {
            // a short screen with no room for both: the subtitles step out of the way (fade) while the controls show
            subRows = null; subPlan = -1; need = needFor(low);
          }
        };
        // 3.23: on the smallest phones sideways (568x320) rising isn't enough and the name had under 100 px left of
        // the -10 s button: the three buttons draw closer and a little smaller, which frees room for the name
        if (mid.classList.contains('mk-hf-tight')) mid.classList.remove('mk-hf-tight');
        plan();
        if (need > t - ceil) { mid.classList.add('mk-hf-tight'); plan(); }
        const up = Math.max(0, Math.min(need, t - ceil));
        setMid(mid, up); m0 = { l, r, t: t - up, b: b - up };
      }
    } else if (mid && mid.classList.contains('mk-hf-tight')) mid.classList.remove('mk-hf-tight');
    if (subs) { if (subPlan < 0) { setSub(subs, 0); setSubHide(subs, true); } else { setSub(subs, subPlan); setSubHide(subs, false); } }
    // 1c) the name never runs into the middle buttons or the lifted subtitles, and never ends in "…" when two lines
    // (a size step down if needed) can hold it
    if (h3 && vis(h3)) {
      const w = words(h3), hl = h3.getBoundingClientRect().left;
      let edge = Infinity;
      for (const o of [m0, subRows]) if (o && across(w, o, 12) && w.t < o.b + 10 && w.b > o.t - 10 && o.l > hl + 60) edge = Math.min(edge, o.l);
      if (edge < Infinity) wrapTo(Math.max(140, Math.floor(edge - 18 - hl)));
    }
  }
  /* 5) "No sound?" bar: it still said "Run mkcinema-server.js with ffmpeg … or open it in a player app" with outside
     player buttons (the owner: no outside players). It keeps only in-app ways out. */
  const NOSND = 'This copy’s audio can’t play in this browser. The next source usually can.';
  const tidySound = (bar) => {
    if (!bar || bar.hidden || bar._mkHf === bar.innerHTML) return;
    const sm = bar.querySelector('.rs-t small');
    if (sm && /mkcinema-server|player app|ffmpeg/i.test(sm.textContent)) sm.textContent = (typeof I18N !== 'undefined' && I18N.t ? I18N.t(NOSND) : NOSND);
    bar.querySelectorAll('.rs-a > *').forEach((x) => { if (!x.matches('[data-act], #rsX')) x.remove(); });
    bar._mkHf = bar.innerHTML;
  };
  let raf = 0;
  const later = () => { if (!raf) raf = requestAnimationFrame(fit); };
  const init = () => {
    const pl = $q('#player'), hud = $q('#hud'); if (!pl || !hud) return;
    const real = (ms) => ms.some((m) => m.type !== 'attributes' || m.oldValue !== m.target.getAttribute(m.attributeName));
    const mo = (el, o) => { if (el) new MutationObserver((ms) => { if (real(ms)) later(); }).observe(el, o); };
    mo(hud, { attributes: true, attributeOldValue: true, attributeFilter: ['class'] });
    mo(pl, { attributes: true, attributeOldValue: true, attributeFilter: ['class', 'hidden'] });
    mo($q('#pTitle'), { childList: true, characterData: true, subtree: true });
    mo($q('#pSub'), { childList: true, characterData: true, subtree: true });
    mo($q('#skipBtn'), { attributes: true, attributeOldValue: true, attributeFilter: ['hidden'] });
    mo($q('#rxInfo') || $q('.hud-bot'), { childList: true, subtree: true });
    // 3.23: the middle buttons appear when the loading cover, a message or the simple menu goes away, with no change
    // on #hud or #player, so the fit never ran and the name stayed under the -10 s button (owner's phone, sideways)
    mo($q('#pLoad'), { attributes: true, attributeOldValue: true, attributeFilter: ['hidden', 'class'] });
    mo($q('#pMsg'), { attributes: true, attributeOldValue: true, attributeFilter: ['hidden'] });
    mo($q('#optMenu'), { attributes: true, attributeOldValue: true, attributeFilter: ['hidden', 'class'] });
    if (window.ResizeObserver) { const ro = new ResizeObserver(later); ['#hudMid', '#pTitle', '#rxInfo', '#hud .hud-top'].forEach((s) => { const e = $q(s); if (e) ro.observe(e); }); }
    pl.addEventListener('transitionend', (e) => { if (e.propertyName === 'opacity' && e.target.matches && e.target.matches('.hud-mid, .hud-bot, .rx-info, .hud-top')) later(); });
    try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(later); } catch (e) { /* old engine */ }
    addEventListener('resize', later);
    // the subtitle box: SubFit's own lift is off since 2.96.3; this one replaces it and follows every new line
    if (window.SubFit) SubFit.lift = function () { later(); };
    const hook = () => { const s = $q('#mkSubs'); if (s && !s._mkHf) { s._mkHf = 1; mo(s, { childList: true, attributes: true, attributeOldValue: true, attributeFilter: ['hidden'] }); } };
    // and a safety net: one fit every 2 s while the controls show, for any other way the layout can change
    hook(); setInterval(() => { if (!pl.hidden) { hook(); if (!hud.classList.contains('idle')) later(); } }, 2000);
    const rb = $q('#rescueBar'); if (rb) { new MutationObserver(() => tidySound(rb)).observe(rb, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] }); tidySound(rb); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
