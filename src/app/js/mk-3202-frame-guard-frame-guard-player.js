
/* 3.20.2 frame guard: player frames from other sites (YouTube, Twitch, Kick, the self-hosted /yt/ trailer page) are
   sandboxed before they load: they play, go full screen and talk to the page, but can't open pop-ups or move
   MKCinema's page. Frames that already have a sandbox keep it. Rollback: localStorage mkc:guardOff=1 (with the apps'
   request filter); YouTube only: mkc:ytSbOff=1 */
(function () {
  try {
    var ls = window.localStorage;
    if (ls.getItem('mkc:guardOff') === '1') return;
    var SB = 'allow-scripts allow-same-origin allow-presentation', ytOff = ls.getItem('mkc:ytSbOff') === '1', sbOff = ls.getItem('mkc:sbOff') === '1';
    var PLAYERS = /(^|\.)(youtube\.com|youtube-nocookie\.com|twitch\.tv|kick\.com)$/i, YT = /(^|\.)youtube(-nocookie)?\.com$/i;
    var other = function (u) {
      try { var x = new URL(String(u), location.href); return /^https?:$/.test(x.protocol) && x.origin !== location.origin ? x : null; } catch (e) { return null; }
    };
    var player = function (x) { return PLAYERS.test(x.hostname) || /^\/yt\/[^/]+$/.test(x.pathname); };
    var sa = Element.prototype.setAttribute;
    var dress = function (f, u) {
      if (!f || f.hasAttribute('sandbox')) return;
      var x = other(u);
      if (!x || !player(x)) return;
      // the old-way switches also hold when a frame is re-sourced later: YouTube (mkc:ytSbOff), Twitch and Kick (mkc:sbOff)
      var isYt = YT.test(x.hostname) || /^\/yt\//.test(x.pathname);
      if (isYt ? ytOff : sbOff) return;
      sa.call(f, 'sandbox', SB);
    };
    var IP = window.HTMLIFrameElement && HTMLIFrameElement.prototype, d = IP && Object.getOwnPropertyDescriptor(IP, 'src');
    if (d && d.set && d.configurable) {
      Object.defineProperty(IP, 'src', { configurable: true, enumerable: d.enumerable, get: d.get, set: function (v) { dress(this, v); d.set.call(this, v); } });
    }
    Element.prototype.setAttribute = function (n, v) {
      if (IP && this instanceof HTMLIFrameElement && String(n).toLowerCase() === 'src') dress(this, v);
      return sa.apply(this, arguments);
    };
    var op = window.open;
    window.open = function (u) {
      if (u != null && /^\s*(javascript|data|vbscript):/i.test(String(u))) return null;
      return op.apply(window, arguments);
    };
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[target]') : null;
      if (!a || !other(a.href) || /^_(self|top|parent)$/i.test(a.target)) return;
      if (!/\bnoopener\b/i.test(a.rel || '')) a.rel = ((a.rel || '') + ' noopener').replace(/^\s+/, '');
    }, true);
  } catch (e) { /* never stops the page */ }
})();
