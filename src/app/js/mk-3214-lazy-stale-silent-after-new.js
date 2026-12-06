
/* 3.21.4 (silent): after a new version goes live, a page opened from the stored copy can ask for split-start files
   (lz/) that the new deploy no longer has, so those features stayed dead until the next restart (err:lazy_load).
   When that happens and version.json names a newer version, open the new version once (no film playing, no typing).
   err:lazy_load is now counted only when the CURRENT version misses a file. Rollback: localStorage mkc:lzStaleOff=1. */
(function () {
  try { if (localStorage.getItem('mkc:lzStaleOff') === '1') return; } catch (e) { /* storage blocked: stay on */ }
  if (typeof Health !== 'object' || !Health || typeof Health.add !== 'function' || Health.__lzStale) return;
  var add = Health.add, busy = false, done = false;
  Health.__lzStale = true;
  function feat(k) { try { if (typeof Usage === 'object' && Usage && Usage.feat) Usage.feat(k); } catch (e) { /* counts off */ } }
  function cur() { try { return typeof APP_VERSION !== 'undefined' ? String(APP_VERSION) : ''; } catch (e) { return ''; } }
  function safe() {
    try {
      if (document.hidden) return false;
      var p = document.getElementById('player'); if (p && !p.hidden) return false;
      var v = document.querySelectorAll('video'); for (var i = 0; i < v.length; i++) if (!v[i].paused && !v[i].ended && v[i].currentTime > 0) return false;
      var a = document.activeElement; if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable)) return false;
      return true;
    } catch (e) { return false; }
  }
  Health.add = function (k) {
    if (k !== 'err:lazy_load') return add.apply(this, arguments);
    var me = this, args = arguments;
    if (done) return add.apply(me, args);       // already known: the current version misses a file
    if (busy) return;                           // one check per page run covers every missing file
    busy = true;
    fetch('version.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      var web = j && typeof j.web === 'string' ? j.web : '', mine = cur();
      if (!web || !mine || web === mine) { done = true; busy = false; add.apply(me, args); return; }
      feat('note:lazy_stale');
      var tried = ''; try { tried = sessionStorage.getItem('mkc:lzReload') || ''; } catch (e) { /* ignore */ }
      if (tried === web || !safe()) { feat('note:lazy_stale:wait'); return; } // next start gets the new version
      try { sessionStorage.setItem('mkc:lzReload', web); } catch (e) { /* ignore */ }
      feat('note:lazy_stale:reload');
      try { if (typeof Usage === 'object' && Usage && Usage.send) Usage.send(); } catch (e) { /* ignore */ }
      var go = function () { try { location.reload(); } catch (e) { /* ignore */ } };
      var ask = typeof Updater === 'object' && Updater && typeof Updater.swFetch === 'function' ? Updater.swFetch(6000) : Promise.resolve();
      ask.then(function () { setTimeout(go, 300); }, go);
    }).catch(function () { done = true; busy = false; add.apply(me, args); });
  };
})();
