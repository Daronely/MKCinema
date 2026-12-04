/* 3.10.5 tv remote */
(() => {
  // Speed (every device): rows and pages check "load more?" at most 4 times a second while they scroll, not on every
  // frame. Each check measures the page, so during a scroll it forced a layout in every frame.
  try {
    const A = AutoMore, chk = A.check.bind(A); let lastAt = 0, tt = 0;
    A.check = function () { lastAt = performance.now(); return chk(); };
    A.later = function () {
      if (this.raf || tt) return;
      const wait = 250 - (performance.now() - lastAt);
      if (wait > 0) { tt = setTimeout(() => { tt = 0; this.later(); }, wait); return; }
      this.raf = requestAnimationFrame(() => this.check());
    };
  } catch (e) { /* older build: checks as before */ }

  if (typeof IS_TV === 'undefined' || !IS_TV) return;
  if (/[?&]tvold=1\b/.test(location.search)) return; // rollback switch for the TV remote changes below
  const $1 = (s) => document.querySelector(s);
  let keyAt = 0; document.addEventListener('keydown', () => { keyAt = Date.now(); }, true);
  try { const bk = back; back = function () { keyAt = Date.now(); return bk.apply(this, arguments); }; } catch (e) { /* no back */ } // the TV app hands Back over as a call, not a key

  // 0. Quick presses on a slow TV: a press that comes before the last move is drawn waits its turn (up to 3, for at most
  //    1.5 s) and runs right after that frame, instead of being thrown away (3.5.8). One step per drawn frame, so the
  //    highlight still never runs ahead of the screen. Held keys (auto-repeat) are still dropped while drawing.
  Nav.q = [];
  Nav.later = function (d) {
    try { if (Pad.last === d && performance.now() - Pad.at < 160) return; } catch (e) { /* no pad */ }
    const H = (k) => { try { Health.add(k, 20); } catch (e) { /* no counter */ } };
    if (this.q.length >= 3) { H('note:tv_key_dropped'); return; } // counts presses still lost (a burst faster than the TV draws)
    H('note:tv_key_waited'); // counts presses 3.5.8 used to throw away
    let r = null; try { r = this.root(); } catch (e) { return; }
    this.q.push({ d, at: performance.now(), r, pl: $1('#player').hidden });
  };
  Nav.after = function () {
    const x = this.q.shift(); if (!x) return;
    let r = null; try { r = this.root(); } catch (e) { /* none */ }
    if (performance.now() - x.at > 1500 || r !== x.r || $1('#player').hidden !== x.pl) { this.q.length = 0; return; } // a panel opened or closed meanwhile: the rest is not meant for it
    this.keyDir = x.d; this.keyAt = performance.now();
    try { this.kbOn(); this.move(x.d, false); } catch (e) { this.q.length = 0; return; }
    this.drawing = true; requestAnimationFrame(() => setTimeout(() => { this.drawing = false; this.after(); }, 0));
  };
  const free = () => $1('#player').hidden && !document.body.classList.contains('layer-open');
  const seen = (el) => { if (!el || el.closest('[hidden]') || getComputedStyle(el).visibility === 'hidden') return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight; };

  // 1. A page opened from Home (a streaming service, channel, universe, studio, "See all"...): the highlight goes straight
  //    to the new page. It used to vanish for a moment and then land wherever the guard put it (on a studio page: the
  //    top menu). Pages opened from the top menu keep the highlight in the menu, as before.
  // 2. Back on such a page returns to Home on the tile that opened it (it went to the top of Home, onto the menu).
  let from = '';
  const place = (view) => {
    const id = view === 'movie' || view === 'series' ? 'discover' : view, t0 = Date.now(), k0 = keyAt;
    const tick = () => {
      if (S.view !== view || keyAt !== k0 || !free()) return; // the person moved on, or a panel took the remote
      const pane = document.getElementById(`view-${id}`); let root = null; try { root = Nav.root(); } catch (e) { return; }
      if (!pane || !root || root.id !== 'app') return;
      const a = document.activeElement;
      if (a && a !== document.body && pane.contains(a) && seen(a)) return;
      const list = Nav.items(pane).filter(seen);
      if (list.length) { try { Nav.focus(Nav.start(root, list) || list[0], true); } catch (e) { /* the guard places it */ } return; }
      if (Date.now() - t0 < 4000) setTimeout(tick, 90); // the page is still loading its first items
    };
    requestAnimationFrame(tick);
  };
  const g0 = go;
  go = function (view) {
    const prev = S.view, a = document.activeElement, onPage = !!(a && a.closest && a.closest('#app .view'));
    const r = g0.apply(this, arguments);
    if (S.view !== view || view === prev) return r;
    from = prev === 'home' && onPage && view !== 'home' ? view : '';
    if (onPage && view !== 'home') place(view);
    return r;
  };
  try {
    const r0 = ExitAsk.root.bind(ExitAsk);
    ExitAsk.root = function () {
      if (from && from === S.view && !document.fullscreenElement && free()) { from = ''; go('home'); return; } // Home's own code puts the highlight back on the tile
      return r0.apply(this, arguments);
    };
  } catch (e) { /* no leave prompt on this TV: Back as before */ }

  // 3. The first-open language picker: when it closes, the highlight is placed at once (it was missing for ~0.2 s,
  //    longer on a busy TV).
  document.addEventListener('focusout', (e) => {
    const t = e.target, pk = t && t.closest && t.closest('#mkLangPick');
    if (!pk || e.relatedTarget) return;
    requestAnimationFrame(() => { const a = document.activeElement; if (document.getElementById('mkLangPick') && !pk.classList.contains('out') && !pk.inert) return; if (a && a !== document.body && !pk.contains(a)) return; if (!free()) return; try { Nav.restore(true); } catch (x) { /* the guard places it */ } });
  }, true);

  // 4. "MKCinema x is ready": on TVs the bar takes the highlight, so it no longer pops up while the remote is in use
  //    (a press meant for a poster landed on Refresh or Later). It waits until the remote (keys and Back) has rested 4 s
  //    with no panel, prompt or film open.
  try {
    const b0 = Updater.bar.bind(Updater); let pend = 0;
    Updater.bar = function (kind, v) {
      clearTimeout(pend);
      const tryIt = () => { const rest = Date.now() - keyAt; let top = false; try { top = Nav.root().id === 'app'; } catch (e) { /* keep waiting */ } if (rest < 4000 || !free() || !top) { pend = setTimeout(tryIt, Math.max(1000, 4000 - rest)); return; } b0(kind, v); };
      tryIt();
    };
  } catch (e) { /* no updater */ }
})();
