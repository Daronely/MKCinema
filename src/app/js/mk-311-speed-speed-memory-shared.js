
/* 3.11 speed + memory (shared infrastructure). Rollback: localStorage mkc:speed311 = "off" (this device only). */
(() => {
  let off = false; try { off = localStorage.getItem('mkc:speed311') === 'off'; } catch (e) { /* storage off */ }
  window.MK_SPEED311 = !off;
  /* Home rows that are on screen (TV "instant Home" snapshot): measuring a poster inside a row that is off screen makes
     the browser lay that whole row out first (rows skip their layout while unseen), which cost ~0.8 s on a slow stick
     right after start. Off-screen posters were never saved anyway. */
  /* run fn once the page has finished loading and the remote/keyboard has been quiet for 2.5 s, in idle time */
  let lastKey = 0; document.addEventListener('keydown', () => { lastKey = performance.now(); }, true);
  window.MkIdle = (fn) => {
    if (off) { fn(); return; }
    const go = () => {
      if (document.readyState === 'loading' || performance.now() - lastKey < 2500) { setTimeout(go, 1000); return; }
      if (window.requestIdleCallback) requestIdleCallback(fn, { timeout: 3000 }); else setTimeout(fn, 0);
    };
    go();
  };
  window.MkOnRows = (sel) => {
    const rows = document.getElementById('homeRows');
    if (off || !rows) return document.querySelectorAll('#homeRows ' + sel);
    const out = [], H = innerHeight;
    for (const r of rows.children) { const b = r.getBoundingClientRect(); if (b.height && b.bottom > 0 && b.top < H) out.push(...r.querySelectorAll(sel)); }
    return out;
  };
  /* Memory picture for force closes. Android tells the app only THAT it was closed (low memory, native crash); this keeps a
     small note of what was open and how heavy the page was, so the next start can count err:app_exit with it:
     diag:exit:<why>:<screen>:h<JS heap MB, under>:n<thousand elements, under>:i<decoded picture MB, under>:<v = a video was
     loaded>:u<minutes open, under>, e.g. diag:exit:low_memory:home:h50:n10:i50:-:u30.
     No titles, links or anything typed. Android apps only. */
  const KEY = 'mkc:memState';
  const app = !!(window.MKAndroid && typeof MKAndroid.exits === 'function');
  let prev = null; try { prev = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { prev = null; }
  const band = (v, steps) => { for (const s of steps) if (v < s) return String(s); return steps[steps.length - 1] + '+'; };
  const where = () => {
    try {
      const p = document.getElementById('player'); if (p && !p.hidden) return 'player';
      const t = document.getElementById('trailer'); if (t && !t.hidden) return 'trailer';
      const l = document.querySelector('.layer-ov.on, .x8-layer.on, [role=dialog]:not([hidden])'); if (l && l.id) return l.id.replace(/[^A-Za-z0-9]/g, '').slice(0, 14);
      return (typeof S !== 'undefined' && S.view ? String(S.view) : 'home').replace(/[^A-Za-z0-9]/g, '').slice(0, 14);
    } catch (e) { return 'app'; }
  };
  const t0 = Date.now();
  const snap = () => {
    try {
      const m = performance.memory, heap = m ? Math.round(m.usedJSHeapSize / 1048576) : -1;
      let px = 0; for (const im of document.images) if (im.isConnected && im.complete && im.naturalWidth) px += im.naturalWidth * im.naturalHeight;
      const vid = [...document.getElementsByTagName('video')].some((v) => v.currentSrc && v.readyState > 0);
      return { w: where(), h: heap < 0 ? '?' : band(heap, [25, 50, 100, 200, 400]), n: band(Math.round(document.getElementsByTagName('*').length / 1000), [5, 10, 20, 40]),
        i: band(Math.round(px * 4 / 1048576), [25, 50, 100, 200]), v: vid ? 'v' : '-', u: band(Math.round((Date.now() - t0) / 60000), [5, 30, 120]) };
    } catch (e) { return null; }
  };
  const save = () => { if (off || !app) return; const s = snap(); if (s) try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* full */ } };
  const exit = (k) => {
    try {
      const why = String(k).replace(/:/g, '_').replace(/[^a-z_]/g, '').slice(0, 14) || 'x', s = prev;
      if (typeof Health === 'undefined' || !Health.add) return;
      Health.add(s ? `diag:exit:${why}:${s.w}:h${s.h}:n${s.n}:i${s.i}:${s.v}:u${s.u}`.slice(0, 64) : `diag:exit:${why}:nostate`, 5);
    } catch (e) { /* counting is optional */ }
  };
  window.MkMemDiag = { exit, snap };
  /* 3.12.2 crash detail: Android says memory is running low (10 low, 15 critical, 80 in the background): counted with the screen, and the memory note saved at once so a force close right after has it */
  window.MkTrim = (lv) => { try { const s = snap(); if (typeof Health !== 'undefined' && Health.add) Health.add(`diag:trim:${Number(lv) | 0}:${s ? s.w : '?'}`, 5); save(); } catch (e) { /* counting is optional */ } };
  (window.__mkExits || []).forEach(exit); window.__mkExits = null;
  if (app && !off) {
    setInterval(() => { if (!document.hidden) save(); }, 30000);
    document.addEventListener('visibilitychange', save);
    addEventListener('pagehide', save);
  }
})();
