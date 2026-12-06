
/* 3.21.4 (silent): when every addon row on Home fails (err:home_blank, 3.21 harden), it was counted at once and retried
   only after 45 s. Most of these are a TV or phone that started before its connection or the addon server was ready.
   Now: up to 3 quick automatic retries (4, 12, 30 s) while Home is on screen; a Home that fills counts
   note:home_blank_healed; offline counts note:home_blank:offline; a Home whose rows are hidden (True Minimalist) counts
   note:home_blank:hidden. err:home_blank only when it is still empty after the retries, with the last failure's kind
   (err:home_blank:<timeout|paused|http|json|net|other>). Rollback: localStorage mkc:homeBlankOff=1. */
(function () {
  try { if (localStorage.getItem('mkc:homeBlankOff') === '1') return; } catch (e) { /* storage blocked: stay on */ }
  if (typeof Health !== 'object' || !Health || typeof Health.add !== 'function' || Health.__hb3214) return;
  var kind = '', tries = 0, wait = [4000, 12000, 30000], timer = 0;
  Health.__hb3214 = { get tries() { return tries; }, get kind() { return kind; } };
  function feat(k) { try { if (typeof Usage === 'object' && Usage && Usage.feat) Usage.feat(k); } catch (e) { /* counts off */ } }
  /* why the rows failed: fetchCatalog is bound early and engine.call is re-wrapped later
     (device addons, diagnostics), so watch every function assigned to engine.call */
  function why(e) {
    if (e && e.paused && kind) return; /* the breaker's pause hides the real first failure: keep that */
    var m = String(e && e.message || '');
    kind = e && e.paused ? 'paused' : m === 'Timed out' ? 'timeout' : /^HTTP /.test(m) ? 'http' : /JSON/.test(m) ? 'json' : (e instanceof TypeError ? 'net' : 'other');
  }
  function wrap(f) {
    if (typeof f !== 'function' || f.__hb3214) return f;
    var w = function (a, res) {
      var p = f.apply(this, arguments);
      if (res === 'catalog' && p && typeof p.then === 'function') p.then(null, why);
      return p;
    };
    w.__hb3214 = true;
    return w;
  }
  try {
    if (typeof engine === 'object' && engine) {
      var cur = wrap(engine.call);
      Object.defineProperty(engine, 'call', { configurable: true, enumerable: true, get: function () { return cur; }, set: function (f) { cur = wrap(f); } });
    }
  } catch (e) { /* kind stays empty */ }
  function rows() { return document.getElementById('homeRows'); }
  function filled() { var r = rows(); return !!(r && r.querySelector('section[data-rk^="cat:"] .rail > :not(.skeleton)')); }
  function shown() { var r = rows(); if (!r || !r.getClientRects().length || r.closest('[hidden]')) return false; var b = r.getBoundingClientRect(); return b.width > 0 && b.height > 0; }
  function onHome() { try { return S.view === 'home'; } catch (e) { return false; } }
  function retry() {
    timer = 0;
    if (!onHome() || document.hidden) return;
    var b = document.querySelector('#homeRows .mk-rescue button');
    if (!b) { if (filled()) feat('note:home_blank_healed'); return; }
    b.click();
    setTimeout(function () { if (filled()) feat('note:home_blank_healed'); }, 6000);
  }
  var add = Health.add;
  Health.add = function (k) {
    if (k !== 'err:home_blank') return add.apply(this, arguments);
    if (navigator.onLine === false) { feat('note:home_blank:offline'); return; } // the 'online' event retries
    if (!shown()) { feat('note:home_blank:hidden'); return; }
    if (tries < wait.length) { if (!timer) { timer = setTimeout(retry, wait[tries]); tries++; feat('note:home_blank_retry'); } return; }
    add.apply(this, arguments);
    try { add.call(this, 'err:home_blank:' + (kind || 'none'), 1); } catch (e) { /* detail off */ }
  };
  /* a Home that fills after a retry starts the count again for the next time */
  try { if (typeof go === 'function') { var g0 = go; go = function () { var r = g0.apply(this, arguments); if (filled()) tries = 0; return r; }; } } catch (e) { /* ignore */ }
})();
