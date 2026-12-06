
/* 3.21.5 (silent): Back on two screens that looked stuck.
   1. "Your recovery code" had no Back step: Back did nothing (or closed Settings under it). Back now closes it, like
      "I saved it" (a new code can be made in Settings any time).
   2. Back on the first-run walkthrough closed it, then "Add creators to your Home?" opened 1.2 s later, so the screen
      looked unchanged. That one question now waits 45 s and still only shows on a free Home.
   Rollback: localStorage mkc:backFixOff=1. */
(function () {
  try { if (localStorage.getItem('mkc:backFixOff') === '1') return; } catch (e) {}
  function feat(k) { try { if (typeof Usage === 'object' && Usage && Usage.feat) Usage.feat(k); } catch (e) {} }
  try {
    if (typeof back === 'function' && !back.__bf3215) {
      var prev = back;
      back = function () {
        var rc = document.getElementById('rcLayer'), pl = document.getElementById('player');
        if (rc && !rc.hidden && (!pl || pl.hidden)) { try { closeLayer('rcLayer'); feat('note:back:rcLayer'); return; } catch (e) { /* old path */ } }
        return prev.apply(this, arguments);
      };
      back.__bf3215 = true;
    }
  } catch (e) {}
  function fixAsk(a) {
    if (!a || typeof a.later !== 'function' || a.later.__bf3215) return;
    var l0 = a.later;
    a.later = function (ms) { return l0.call(this, ms === 1200 ? 45000 : ms); };
    a.later.__bf3215 = true;
  }
  try {
    if (window.MkCreatorsAsk) fixAsk(window.MkCreatorsAsk);
    else {
      var cur;
      Object.defineProperty(window, 'MkCreatorsAsk', { configurable: true, enumerable: true, get: function () { return cur; }, set: function (v) { cur = v; fixAsk(v); } });
    }
  } catch (e) {}
})();
