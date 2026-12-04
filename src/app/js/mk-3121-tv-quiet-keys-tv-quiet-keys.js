/* 3.12.1 TV quiet keys. 1. The "load more?" check (it measures the page) no longer runs in the frame that draws a remote
   press. It waits until the remote has rested 0.3 s (never more than 1.2 s in a row) and then runs after the next
   frame is on screen, so each press reaches the screen sooner on slow TVs. Rollback: ?tvqOff=1 or localStorage mkc:tvqOff=1 */
(() => {
  try { if (typeof IS_TV === 'undefined' || !IS_TV || typeof AutoMore === 'undefined') return; if (/[?&]tvqOff=1\b/.test(location.search) || localStorage.getItem('mkc:tvqOff') === '1') return; } catch (e) { return; }
  const A = AutoMore, chk = A.check.bind(A);
  let lastKey = -1e9, lastCheck = -1e9, firstWait = 0, qt = 0;
  document.addEventListener('keydown', (e) => { if (/^Arrow/.test(e.key)) lastKey = performance.now(); }, true);
  A.check = function () { lastCheck = performance.now(); firstWait = 0; return chk(); };
  A.later = function () {
    if (this.raf || qt) return;
    const now = performance.now(); if (!firstWait) firstWait = now;
    const wait = Math.max(250 - (now - lastCheck), now - firstWait > 1200 ? 0 : 320 - (now - lastKey));
    if (wait > 0) { qt = setTimeout(() => { qt = 0; this.later(); }, wait); return; }
    this.raf = requestAnimationFrame(() => setTimeout(() => this.check(), 0)); // after the frame is drawn
  };

  // 2. A redraw that hides or removes the highlighted button (the walkthrough's last step hides Next, a row is redrawn,
  //    a picker closes...) left no highlight for 160 ms until the guard (3.5.9) put it back; a press in that gap only
  //    restored it ("press twice"). Now it is put back two frames later. Real counts: tv_refocus:* ~400/day on TVs.
  document.addEventListener('focusout', (e) => {
    const t = e.target; if (e.relatedTarget || !t || t === document.body || t.nodeType !== 1) return;
    let r0 = null; try { r0 = Nav.root(); } catch (x) { return; }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const a = document.activeElement; if (a && a !== document.body) return;
      if (!document.getElementById('player').hidden) return;
      let r1 = null; try { r1 = Nav.root(); } catch (x) { return; }
      if (r1 !== r0) return; // a panel opened or closed: Nav.settle() places it
      if (t.isConnected && t.getClientRects().length && !t.closest('[hidden]')) return; // blur() on purpose
      try { const tw = t.id && !t.isConnected ? document.getElementById(t.id) : null;
        if (tw && r1.contains(tw) && tw.getClientRects().length && !tw.closest('[hidden]')) Nav.focus(tw, true); else Nav.restore(true); } catch (x) { /* the guard places it */ }
      try { Health.add('note:tv_refocus_fast', 30); } catch (x) { /* no counter */ }
    }));
  }, true);
})();