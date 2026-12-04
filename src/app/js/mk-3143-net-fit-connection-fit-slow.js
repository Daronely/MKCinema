
/* 3.14.3 Connection fit: on a slow connection (weak mobile data, busy Wi-Fi) the automatic pick takes a copy the
   connection can carry, the way streaming services pick a lighter stream, instead of the biggest file.
   - Speed: the system's own estimate when it is below 9.5 Mbps (navigator.connection.downlink), otherwise a short
     1.5 MB test in the background when a title page opens (at most every 10 minutes, never while a film plays, never
     with Data Saver on). A copy that stalls lowers the estimate for the next pick.
   - Pick: only among the copies the app would pick anyway (same language rules, same filters). Copies whose bit rate
     (file size / running time, or a guess from the resolution) fits in 70% of the speed come first; if none fits,
     the lightest one. Fast connections: nothing changes.
   Rollback: localStorage mkc:nfOff=1 */
(function () {
  try { if (localStorage.getItem('mkc:nfOff') === '1') return; } catch (e) {}
  var NF = window.MkNetFit = { est: 0, at: 0, type: '', src: '', probing: false, lastProbe: 0, said: null };
  var cn = function () { try { return navigator.connection || null; } catch (e) { return null; } };
  var ctype = function () { var c = cn(); return c ? String(c.type || c.effectiveType || '') : ''; };
  var H = function (k, m) { try { Health.add(k, m || 5); } catch (e) {} };
  var playing = function () { try { return !document.getElementById('player').hidden; } catch (e) { return false; } };
  NF.set = function (mbps, src) { if (!(mbps > 0)) return; NF.est = mbps; NF.at = Date.now(); NF.type = ctype(); NF.src = src; };
  NF.read = function () {
    var c = cn();
    if (c && c.saveData) { NF.set(1.5, 'save'); return; }
    if (c && c.downlink > 0 && c.downlink < 9.5) { if (!(NF.src === 'stall' && Date.now() - NF.at < 600000 && NF.est < c.downlink)) NF.set(c.downlink, 'dl'); return; }
    if (c && /^(wifi|ethernet)$/.test(c.type || '') && c.downlink >= 9.5 && NF.src !== 'stall') { NF.est = 0; NF.src = 'fast'; NF.at = Date.now(); }
  };
  /* the system cannot say more than "at least 10 Mbps": a short test tells 12 from 300 */
  NF.probe = function () {
    var c = cn(), now = Date.now();
    if (NF.probing || playing() || now - NF.lastProbe < 600000 || (c && c.saveData)) return;
    if (c && /^(wifi|ethernet)$/.test(c.type || '') && c.downlink >= 9.5) return;
    if (NF.at && now - NF.at < 600000 && NF.type === ctype() && NF.src !== 'fast') return;
    NF.probing = true; NF.lastProbe = now;
    var ac = typeof AbortController === 'function' ? new AbortController() : null, t0 = performance.now(), bytes = 0, first = 0;
    var stop = setTimeout(function () { try { ac && ac.abort(); } catch (e) {} }, 3500);
    fetch('https://speed.cloudflare.com/__down?bytes=1500000&r=' + now, ac ? { cache: 'no-store', signal: ac.signal } : { cache: 'no-store' }).then(function (r) {
      var rd = r.body.getReader();
      var pump = function () { return rd.read().then(function (x) { if (x.done) return; if (!first) first = performance.now(); bytes += x.value.length; return pump(); }); };
      return pump();
    }).catch(function () {}).then(function () {
      clearTimeout(stop); NF.probing = false;
      var s = (performance.now() - (first || t0)) / 1000;
      if (bytes > 200000 && s > 0.05) { var m = bytes * 8 / s / 1e6; NF.set(m, 'probe'); H('note:netfit_probe:' + NF.bucket(m), 3); }
    });
  };
  NF.bucket = function (m) { return m < 3 ? '0-3' : m < 6 ? '3-6' : m < 10 ? '6-10' : m < 25 ? '10-25' : '25+'; };
  NF.speed = function () { NF.read(); return NF.est > 0 && Date.now() - NF.at < 1800000 ? NF.est : 0; };
  /* bit rate of a copy in Mbps: file size over running time, else a guess from the resolution and kind */
  NF.rate = function (s) {
    var t = s && s._tel; if (!t) return 0;
    var v = 0; try { v = SrcMore.mbps(s); } catch (e) { v = 0; }
    if (v > 0) return v;
    var txt = String((s.name || '') + ' ' + (s.title || '') + ' ' + (s.description || ''));
    var remux = /remux|bluray|blu-ray|bdrip|uhd\s*bd/i.test(txt) && !/web|hdtv/i.test(txt);
    return ({ '4K UHD': remux ? 60 : 20, '1440p': 12, '1080p': remux ? 30 : 7, '720p': 3.5, SD: 1.5 }[t.res]) || 7;
  };
  NF.order = function (list, cap) {
    var fit = [], heavy = [];
    list.forEach(function (s) { (NF.rate(s) <= cap ? fit : heavy).push(s); });
    heavy.sort(function (a, b) { return NF.rate(a) - NF.rate(b); });
    return { fit: fit, heavy: heavy };
  };
  var init = function () {
    /* other features wrap engine.pickBest on the object itself (language rules, kept picks): this goes around all of them */
    if (typeof engine === 'undefined' || !engine || typeof engine.pickBest !== 'function') return;
    var pb = engine.pickBest;
    engine.pickBest = function (streams, opts) {
      var sp = 0; try { sp = NF.speed(); } catch (e) { sp = 0; }
      if (!(sp > 0 && sp < 40) || !Array.isArray(streams) || streams.length < 2) return pb.apply(this, arguments);
      var cap = sp * 0.7, o = NF.order(streams, cap), r = null;
      if (o.fit.length) r = pb.call(this, o.fit, opts);
      /* nothing fits: the lightest copy that the usual rules accept (asked one by one, lightest first, because the
         rules inside re-sort a list by quality) */
      for (var i = 0; !r && i < o.heavy.length && i < 12; i++) r = pb.call(this, [o.heavy[i]], opts);
      var was = pb.apply(this, arguments);
      if (!r) r = was;
      try { if (r !== was) NF.said = r; H('note:netfit:' + NF.bucket(sp) + ':' + (r !== was ? (o.fit.indexOf(r) >= 0 ? 'lighter' : 'lightest') : 'same'), 5); } catch (e) {}
      return r;
    };
    try {
      var cand = Failover.candidates.bind(Failover);
      Failover.candidates = function (failed) {
        var list = cand(failed), sp = NF.speed();
        if (!(sp > 0 && sp < 40) || list.length < 2) return list;
        var o = NF.order(list, sp * 0.7); return o.fit.concat(o.heavy);
      };
      /* a copy that stalled is more than this connection carries right now */
      var nx = Failover.next.bind(Failover);
      Failover.next = function (failed, reason) {
        try { if (/stall|slow to start|3\.5 s/i.test(String(reason || '')) && failed) { var r = NF.rate(failed), cur = NF.speed() || 999; if (r > 0) { NF.set(Math.min(cur, r * 0.8), 'stall'); H('note:netfit_stall', 5); } } } catch (e) {}
        return nx.apply(this, arguments);
      };
    } catch (e) {}
    try { var c = cn(); if (c && c.addEventListener) c.addEventListener('change', function () { NF.at = 0; NF.lastProbe = 0; NF.read(); }); } catch (e) {}
    try { var od = openDetail; openDetail = function () { var r = od.apply(this, arguments); setTimeout(function () { NF.read(); NF.probe(); }, 1200); return r; }; } catch (e) {}
    NF.read();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
