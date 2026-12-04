
/* 3.14.3: several checks look for the app's main objects as window.P, window.S, window.Health, window.Nav, window.CFG,
   window.I18N, but those are declared with const, which never puts them on window, so the checks were always false.
   That switched off the Android app's sound repair (3.8.3/3.9.2), the "film plays with no sound" count (3.7.2), the old
   TV count and some TV focus fixes. Read-only window names fix all of them. Rollback: localStorage mkc:lgOff=1 */
(function () {
  try { if (localStorage.getItem('mkc:lgOff') === '1') return; } catch (e) {}
  var get = {
    P: function () { return P; }, S: function () { return S; }, Health: function () { return Health; },
    Nav: function () { return Nav; }, CFG: function () { return CFG; }, I18N: function () { return I18N; }
  };
  Object.keys(get).forEach(function (k) {
    try {
      if (Object.prototype.hasOwnProperty.call(window, k)) return;
      Object.defineProperty(window, k, { configurable: true, enumerable: false, get: function () { try { return get[k](); } catch (e) { return undefined; } } });
    } catch (e) {}
  });
})();
