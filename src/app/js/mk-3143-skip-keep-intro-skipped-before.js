
/* 3.14.3 An intro skipped before the first picture stays skipped. On a slow connection the film's details arrive
   while the first pick is still being checked; the automatic skip then moves to the end of the intro, and the check
   put the film back to its start (P.mkWant), so the film loaded twice and the intro played anyway. The skip now
   becomes the start point, and its "Watch intro" button counts its 6 s from the first picture.
   Rollback: localStorage mkc:skipKeepOff=1 */
(function () {
  try { if (localStorage.getItem('mkc:skipKeepOff') === '1') return; } catch (e) {}
  var init = function () {
    if (typeof Skip === 'undefined' || typeof Skip.go !== 'function') return;
    var go = Skip.go, pend = false;
    Skip.go = function (auto) {
      var before = 0; try { before = video.currentTime || 0; } catch (e) {}
      var r = go.apply(this, arguments);
      try {
        var to = video.currentTime || 0, fresh = video.played && video.played.length === 0;
        if (auto && before < 2 && to > before + 2 && (fresh || before < 0.5) && typeof P.mkWant === 'number' && P.mkWant < to) {
          P.mkWant = to; pend = true;
          try { Health.add('note:skip_keep', 5); } catch (e) {}
        }
      } catch (e) {}
      return r;
    };
    video.addEventListener('playing', function () {
      if (!pend) return; pend = false;
      try { var A = window.MkAutoSkip; if (A && A.undo) A.undo.until = performance.now() + 6000; } catch (e) {}
    });
    video.addEventListener('loadstart', function () { pend = false; });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
