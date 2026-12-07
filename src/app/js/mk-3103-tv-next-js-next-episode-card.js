
(() => {
  const d = document, $q = (s) => d.querySelector(s);
  const shown = (e) => !!(e && !e.hidden && e.getClientRects().length);
  const tv = typeof IS_TV !== 'undefined' && IS_TV;

  /* 3.10.3 #1 Next episode card and the TV remote. The card's buttons could not get the highlight, and OK paused the
     film instead, which also stopped the countdown, so the next episode never started. Now the card takes the
     highlight when it appears, OK presses the highlighted button (Play now unless Cancel is picked), Left/Right move
     between its buttons, Up goes to the player controls and Down comes back to the card. */
  const card = () => { const b = $q('#upNext'); return b && !b.hidden && !$q('#player').hidden && shown(b) ? b : null; };
  const btns = (b) => [...b.querySelectorAll('button')].filter((x) => !x.disabled && x.getClientRects().length);
  const hi = (el) => { try { if (typeof Nav !== 'undefined' && Nav.focus) { Nav.kbOn && Nav.kbOn(); Nav.focus(el, true); } else el.focus({ preventScroll: true }); } catch (e) { try { el.focus({ preventScroll: true }); } catch (x) { /* none */ } } };
  try {
    if (typeof showUpNext === 'function') {
      const su = showUpNext;
      showUpNext = function () {
        const was = !!card(); const r = su.apply(this, arguments);
        if (tv && !was) { const b = card(); if (b) { const a = d.activeElement, hud = $q('#hud'); const onHud = a && hud && hud.contains(a) && !hud.classList.contains('idle'); const f = $q('#unPlay') || btns(b)[0]; if (f && !onHud) setTimeout(() => { if (card() && f.isConnected) hi(f); }, 0); } }
        return r;
      };
    }
  } catch (e) { /* older build */ }
  if (tv) d.addEventListener('keydown', (e) => {
    const b = card(); if (!b) return;
    const k = e.key, a = d.activeElement, inCard = !!(a && b.contains(a));
    const hud = $q('#hud'), onHud = !!(a && hud && hud.contains(a) && !hud.classList.contains('idle'));
    const anyOpen = $q('#player .drawer.open') || ['#subMenu', '#optMenu', '#dspPop', '#pMsg'].some((s) => shown($q(s)));
    if (anyOpen) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (k === 'Enter') {
      if (onHud && !inCard) return;                       // a player control is highlighted: it does its own job
      stop(); const t = inCard && a.tagName === 'BUTTON' ? a : ($q('#unPlay') || btns(b)[0]); if (t) t.click(); return;
    }
    if (inCard && (k === 'ArrowLeft' || k === 'ArrowRight')) {
      stop(); const l = btns(b), i = l.indexOf(a), j = Math.max(0, Math.min(l.length - 1, i + (k === 'ArrowRight' ? 1 : -1))); if (l[j]) hi(l[j]); return;
    }
    if (inCard && k === 'ArrowDown') { stop(); return; }
    if (!inCard && !onHud && k === 'ArrowDown') { stop(); const f = $q('#unPlay') || btns(b)[0]; if (f) hi(f); return; }
    if (inCard && k === 'ArrowUp') { stop(); try { a.blur(); if (typeof wakeHud === 'function') wakeHud(); if (typeof Nav !== 'undefined' && Nav.restore) Nav.restore(true); } catch (x) { /* none */ } }
  }, true);

  /* 3.10.3 #5 the Android TV player (app 1.19.0) gets the same Next episode countdown: it needs to know whether
     autoplay is on and when to show the card. Older TV apps ignore these. */
  try {
    if (typeof TvParity !== 'undefined' && TvParity.prep) {
      const pr = TvParity.prep;
      TvParity.prep = async function () { const o = await pr.apply(this, arguments); try { o.autoNext = !!CFG.autoNext; o.upNextAt = Math.round(Number(CFG.upNextAt) || 45); } catch (e) { /* defaults */ } return o; };
      // Simkl hears the start too when only Simkl (not Trakt) is connected
      const st = TvParity.start;
      TvParity.start = function (ctx) {
        const r = st.apply(this, arguments);
        try { if (ctx && typeof Simkl !== 'undefined' && Simkl.on() && !(typeof Trakt !== 'undefined' && Trakt.on())) { const pr0 = S.progress[ctx.video ? ctx.video.id : ctx.meta.id]; this.with(ctx, pr0 && pr0.d > 0 ? Math.max(0, Math.min(100, pr0.t / pr0.d * 100)) : 0, () => Scrobble.send('start')); } } catch (e) { /* none */ }
        return r;
      };
    }
  } catch (e) { /* older build */ }

  /* 3.10.3 #2 TV Home: a row that moves into its place while it is highlighted keeps the highlight and stays where it
     was on screen. Moving a highlighted element (Peak Cinema moving under the Top 10, rows sorting themselves while
     Home loads) used to drop the highlight for a moment: the next OK only brought it back ("it takes 2 clicks") and
     an arrow pressed then started from somewhere else. */
  if (tv) {
    const NP = Node.prototype, EP = Element.prototype;
    const rowsEl = () => d.getElementById('homeRows');
    let homeAt = Date.now(), keyAt = 0; // the first Home is loading as this runs
    d.addEventListener('keydown', () => { keyAt = Date.now(); }, true);
    if (typeof renderHome === 'function') { const rh0 = renderHome; renderHome = function () { homeAt = Date.now(); return rh0.apply(this, arguments); }; }
    // the Home section that holds the highlight, if any
    const focSec = (rows) => { const a = d.activeElement; if (!rows || !a || a === d.body || !rows.contains(a)) return null; let s = a; while (s && s.parentNode !== rows) s = s.parentNode; return s; };
    const topOff = () => { try { return localStorage.getItem('mkc:tvTopOff') === '1'; } catch (e) { return false; } };
    const keep = (nodes, run, where) => {
      const a = d.activeElement, rows = rowsEl();
      const moving = !!(a && a !== d.body && nodes.some((n) => n && n.nodeType === 1 && n.isConnected && n.contains(a)));
      // while Home is still loading and the person is already moving the remote, a NEW row that would land above the
      // highlighted row goes just under it instead, so nothing above the remote moves. Later inserts keep their place
      // (the screen is held still below instead), so Home keeps its order.
      const fs = focSec(rows);
      if (!moving && fs && where && where.parent === rows && homeAt && keyAt > homeAt && Date.now() - homeAt < 15000) {
        const fresh = nodes.filter((n) => n && n.nodeType === 1 && !n.isConnected && /^(SECTION|DIV)$/.test(n.tagName));
        if (fresh.length === nodes.length && fresh.length && where.before && where.before !== fs.nextSibling && (where.before === fs || (where.before.compareDocumentPosition(fs) & Node.DOCUMENT_POSITION_FOLLOWING))) {
          const y0 = a.getBoundingClientRect().top; fs.after(...fresh);
          const dy = a.getBoundingClientRect().top - y0; if (Math.abs(dy) > 1) window.scrollTo({ top: scrollY + dy, behavior: 'instant' });
          return fresh[0];
        }
      }
      // 3.25.2 TV Home top: before the first key press of this page run the highlight was placed by the app (banner
      // off: the first row's first poster). A row arriving above it used to scroll the page down to hold the highlight
      // still, so Home opened half-way down. Now the page stays put and the highlight goes to the new first row.
      if (!moving && fs && where && where.parent === rows && !keyAt && Date.now() - homeAt < 15000 && !topOff()) {
        const r = run();
        try {
          // the highlight goes to the top row that shows now (not to the new row itself: a row moved into the middle
          // would otherwise pull the page down to it)
          const top = [...rows.children].find((x) => x.offsetHeight > 0 && x.querySelector('[data-nav]'));
          if (top && top !== focSec(rows)) {
            const t = [...top.querySelectorAll('[data-nav]')].find((x) => !x.closest('[hidden]') && x.getBoundingClientRect().width > 0);
            if (t && typeof Nav !== 'undefined' && Nav.focus) Nav.focus(t, true);
          }
        } catch (e) { /* the highlight stays where it was */ }
        return r;
      }
      if (!moving && !(fs && where && where.parent === rows)) return run();
      const inRows = !!(rows && rows.contains(a)), y0 = inRows ? a.getBoundingClientRect().top : 0;
      const r = run();
      try {
        if (moving && a.isConnected && d.activeElement !== a) a.focus({ preventScroll: true });
        if (inRows && a.isConnected) { const dy = a.getBoundingClientRect().top - y0; if (Math.abs(dy) > 1) window.scrollTo({ top: scrollY + dy, behavior: 'instant' }); }
      } catch (e) { /* the highlight comes back the usual way */ }
      return r;
    };
    const ac = NP.appendChild, ib = NP.insertBefore;
    NP.appendChild = function (c) { return keep([c], () => ac.call(this, c), { parent: this, before: null }); };
    NP.insertBefore = function (c, ref) { return keep([c], () => ib.call(this, c, ref), { parent: this, before: ref || null }); };
    const at = { after: (t) => ({ parent: t.parentNode, before: t.nextSibling }), before: (t) => ({ parent: t.parentNode, before: t }), append: (t) => ({ parent: t, before: null }), prepend: (t) => ({ parent: t, before: t.firstChild }) };
    for (const m of ['after', 'before', 'append', 'prepend']) { const o = EP[m]; if (typeof o === 'function') EP[m] = function (...a) { return keep(a, () => o.apply(this, a), at[m](this)); }; }
  }

  /* 3.10.3 #6 Home: Peak Cinema showed under the first row, then jumped down under Top 10 when that row arrived a few
     seconds later, pushing every row below it around. It now waits (at most 8 s) for Top 10, then shows in its place. */
  try {
    if (typeof PeakUp !== 'undefined' && PeakUp.place) {
      d.documentElement.classList.add('mk-pk-wait');
      let first = 0, tt = 0;
      const pl = PeakUp.place;
      PeakUp.place = function () {
        const r = pl.apply(this, arguments);
        try {
          const pk = d.getElementById('pkStrip'); if (!pk) return r;
          if (!first) first = Date.now();
          const t10 = pk.parentNode && pk.parentNode.matches && pk.parentNode.matches('section[data-curate="top10"]');
          if (t10 || Date.now() - first > 8000) pk.classList.add('mk-at');
          else { clearTimeout(tt); tt = setTimeout(() => { const p2 = d.getElementById('pkStrip'); if (p2) p2.classList.add('mk-at'); }, 8000 - (Date.now() - first)); }
        } catch (e) { const pk = d.getElementById('pkStrip'); if (pk) pk.classList.add('mk-at'); }
        return r;
      };
      // a Home redraw makes a new strip: it waits again
      if (typeof renderHome === 'function') { const rh = renderHome; renderHome = function () { first = 0; return rh.apply(this, arguments); }; }
    }
  } catch (e) { d.documentElement.classList.remove('mk-pk-wait'); }

  /* 3.10.3 #3 Continue watching: OK on a card shows at once that it is starting (it looks up the film and its
     sources first, a few seconds on a TV stick, with nothing on screen before), and a second press while it starts
     no longer restarts the search. */
  {
    let cur = null, t = 0;
    const done = () => { clearTimeout(t); if (cur) cur.classList.remove('mk-starting'); cur = null; };
    d.addEventListener('click', (e) => {
      const c = e.target && e.target.closest && e.target.closest('[data-card][data-video]'); if (!c) return;
      if (cur === c) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      done(); cur = c; c.classList.add('mk-starting'); t = setTimeout(done, 15000);
    }, true);
    const watch = (id) => { const el = d.getElementById(id); if (el) new MutationObserver(() => { if (!el.hidden) done(); }).observe(el, { attributes: true, attributeFilter: ['hidden'] }); };
    ['player', 'detail', 'pLoad'].forEach(watch);
    addEventListener('visibilitychange', () => { if (d.hidden) done(); });
    addEventListener('keydown', (e) => { if (cur && (e.key === 'Escape' || e.key === 'Backspace' || e.key === 'GoBack')) done(); }, true);
  }
})();
