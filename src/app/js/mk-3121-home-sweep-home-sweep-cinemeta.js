/* 3.12.1 Home sweep: Cinemeta retry + banner line (silent) */
(function () {
  'use strict';
  var off = function (k) { try { return localStorage.getItem(k) === '1'; } catch (e) { return false; } };
  var D = document.documentElement;
  // 4. banner: no stream addon installed -> html.mk-nosa
  if (!off('mkc:techGapOff')) {
    var nosa = function () { try { if (typeof StreamsNudge === 'object' && engine && engine.addons && engine.addons.length) D.classList.toggle('mk-nosa', !StreamsNudge.own()); } catch (e) { /* keep */ } };
    try { engine.on(function (ev) { if (ev === 'addons') nosa(); }); } catch (e) { /* engine missing */ }
    try { var rh = renderHome; renderHome = function () { nosa(); return rh.apply(this, arguments); }; } catch (e) { /* keep */ }
    nosa();
  }
  // 5. a row that shows its whole list (under 6 titles, e.g. "Films in your cloud" with one film) gets no "See all" tile
  if (!off('mkc:railAllOld')) try {
    var e0 = Endless.end;
    Endless.end = function (rail) { var st = rail && rail._inf; if (st && !st.ended && Math.max(st.count || 0, rail.querySelectorAll('.card').length) < 6) { st.ended = true; return; } return e0.apply(this, arguments); };
  } catch (e) { /* rows without endless loading */ }
  // 3. Cinemeta: try again on its own while the notice shows
  if (off('mkc:cmRetryOff')) return;
  var box = document.getElementById('offlineNotice'); if (!box) return;
  var t = 0, n = 0, busy = false;
  var WAIT = [5, 15, 30, 60];
  function shown() { return !box.hidden && typeof engine === 'object' && engine.offline; }
  function arm(now) {
    if (t || busy || !shown()) return;
    t = setTimeout(go, now ? 0 : WAIT[Math.min(n, WAIT.length - 1)] * 1000);
  }
  function go() {
    t = 0; if (!shown()) { n = 0; return; }
    if (document.hidden || navigator.onLine === false) { arm(); return; }
    busy = true;
    engine.install(CINEMETA, { builtin: true }).then(function () {
      busy = false; n = 0; engine.offline = false; box.hidden = true;
      try { MetaBackup.sync(); } catch (e) { /* keep */ }
      try { Usage.add('feat', 'note:cm_back'); } catch (e) { /* counts off */ }
    }, function () { busy = false; n++; arm(); });
  }
  new MutationObserver(function () { if (box.hidden) { clearTimeout(t); t = 0; n = 0; } else arm(); }).observe(box, { attributes: true, attributeFilter: ['hidden'] });
  addEventListener('online', function () { clearTimeout(t); t = 0; arm(true); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && shown() && !t && !busy) arm(true); });
  arm();
})();
