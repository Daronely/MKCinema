/* 3.20.1 error counts by release: each problem count also goes out once more with the web and app version, and each
   start says which versions it runs, so a rise can be pinned to the release that started it. Totals only, as before.
   Off: localStorage mkc:errVerOff=1 */
(function () {
  try { if (localStorage.getItem('mkc:errVerOff') === '1') return; } catch (e) { /* storage blocked: run */ }
  if (typeof Usage === 'undefined' || !Usage || !Usage.q || typeof Usage.q.set !== 'function' || Usage.__errVer) return;
  Usage.__errVer = 1;
  var tag = function (v) { v = String(v == null ? '' : v).replace(/[^0-9A-Za-z.]/g, '').slice(0, 12); return v || '0'; };
  var verTag = function () {
    var w = '0', n = 'web';
    try { w = tag(typeof APP_VERSION === 'string' ? APP_VERSION : ''); } catch (e) { /* early */ }
    try { if (window.MKAndroid && typeof MKAndroid.version === 'function') n = 'a' + tag(MKAndroid.version()); else if (window.MKDesktop) n = 'd' + tag(MKDesktop.version); } catch (e) { /* older app */ }
    return w + ':' + n;
  };
  var VT = null, ver = function () { if (!VT) VT = verTag(); return VT; };
  // which problem families went into the counts during this run of the page; one versioned count per family per run
  var pend = {}, queued = false, baseSeen = {}, sent = {}, total = 0;
  var FAM = /^(err|nosrc):([A-Za-z0-9_.=\/+-]{1,40})(:|$)/;
  var flush = function () {
    queued = false; var p = pend; pend = {};
    for (var f in p) {
      if (!p.hasOwnProperty(f)) continue;
      // the family's own count went out: the twin follows it one for one (it is already capped where it is made);
      // only detail keys went out (families that have no plain count): one twin per go, at most 10 a run
      if (!p[f] && baseSeen[f]) continue;
      if (p[f]) baseSeen[f] = 1;
      var c = sent[f] || 0, cap = p[f] ? (f.indexOf('nosrc:') === 0 ? 5 : 40) : 10, n = Math.min(p[f] || 1, cap - c, 150 - total);
      if (n <= 0) continue;
      sent[f] = c + n; total += n;
      try { Usage.add('feat', 'errv:' + ver() + ':' + f, n); } catch (e) { /* counts off */ }
    }
  };
  var q = Usage.q, qset = q.set;
  q.set = function (id, r) {
    var out = qset.call(this, id, r);
    try {
      if (typeof id === 'string' && id.indexOf('feat|') === 0) {
        var k = id.slice(5), m = FAM.exec(k);
        if (m) {
          var f = m[1] + ':' + m[2], isBase = !m[3];
          pend[f] = (pend[f] || 0) + (isBase ? 1 : 0);
          if (!queued) { queued = true; Promise.resolve().then(flush); }
        }
      }
    } catch (e) { /* never in the way */ }
    return out;
  };
  // a count made just before the page sends (hidden, closing) goes out in the same send
  var sd = Usage.send;
  if (typeof sd === 'function') Usage.send = function () { try { if (queued) flush(); } catch (e) { /* never in the way */ } return sd.apply(this, arguments); };
  // every start says its versions (starts per version); once a day it also counts the device (devices per version)
  var mark = function () {
    try {
      var v = ver(); Usage.add('feat', 'vers:' + v);
      var d = Usage.day(), last = '';
      try { last = localStorage.getItem('mkc:errVerDay') || ''; } catch (e) { /* storage blocked */ }
      if (last !== d + '|' + v) { Usage.add('feat', 'ver:' + v); try { localStorage.setItem('mkc:errVerDay', d + '|' + v); } catch (e) { /* storage blocked */ } }
    } catch (e) { /* counts off */ }
  };
  // on a slow TV the start can be counted before this block runs: then it is said right away
  if (Usage.started) { if (Usage.on()) mark(); }
  else {
    var op = Usage.open;
    if (typeof op === 'function') Usage.open = function () { var out = op.apply(this, arguments); mark(); return out; };
  }
})();
