
/* 3.20.1 honest source counters (silent). See patches/3.20.1-err-sources/README.md.
   1) Next episode, found early: when the next episode had no source to pick, it was asked again on every player time
      update (a few times a second) until the episode ended. Now one try per episode every 3 minutes.
      Rollback: localStorage mkc:nextPrefOnceOff=1
   2) Counters mean one event: nosrc:* once per title and reason, notvideo:hidden once per title, cloud:source:<type> once
      per title (they counted every draw / every lookup). Play with only a debrid key (no stream addon) on a title that is
      not in the account counts nosrc:cloud_miss instead of nosrc:noaddon. Rollback: localStorage mkc:srcCountOff=1 */
(function () {
  var off = function (k) { try { return localStorage.getItem(k) === '1'; } catch (e) { return false; } };
  /* ---- 1) next episode prefetch: one try per episode ---- */
  if (!off('mkc:nextPrefOnceOff')) {
    try {
      if (typeof NextPrefetch === 'object' && NextPrefetch && typeof NextPrefetch.fetch === 'function' && !NextPrefetch._mkOnce) {
        var nf = NextPrefetch.fetch, tried = {};
        NextPrefetch._mkOnce = 1;
        NextPrefetch.fetch = function (meta, id) {
          var now = Date.now(), at = tried[id];
          if (at && now - at < 180000) return Promise.resolve();
          tried[id] = now;
          var ks = Object.keys(tried); if (ks.length > 50) { for (var i = 0; i < ks.length - 20; i++) delete tried[ks[i]]; }
          return nf.apply(this, arguments);
        };
      }
    } catch (e) { /* prefetch stays as it was */ }
  }
  if (off('mkc:srcCountOff')) return;
  if (typeof Usage !== 'object' || !Usage || typeof Usage.add !== 'function' || Usage._mk3201) return;
  /* ---- 2) counters ---- */
  var seen = {}, nSeen = 0, allow = false;
  var once = function (k) { if (seen[k]) return false; if (++nSeen > 2000) { seen = {}; nSeen = 1; } seen[k] = 1; return true; };
  var title = function () {
    try { if (typeof D !== 'undefined' && D && D.meta) return String(D.meta.id || '') + '|' + (D.video ? String(D.video.id || D.video.season + ':' + D.video.episode) : ''); } catch (e) { /* none */ }
    return '';
  };
  var keyOnly = function () { try { return typeof Vault !== 'undefined' && !!Vault.service(); } catch (e) { return false; } };
  var NOSRC = /^nosrc:(noaddon|none|unplayable|down|down_title|lang)$/;
  var add0 = Usage.add;
  Usage._mk3201 = 1;
  Usage.add = function (ev, k) {
    try {
      if (ev === 'feat' && typeof k === 'string') {
        if (NOSRC.test(k)) {
          if (k === 'nosrc:noaddon' && keyOnly()) { k = 'nosrc:cloud_miss'; arguments[1] = k; }
          if (!once(k + '#' + title())) return;
        } else if (k === 'notvideo:hidden') {
          if (!once(k + '#' + title())) return;
        } else if (/^cloud:source:(movie|series)$/.test(k) && !allow) {
          return; /* counted once per title by the wrapper below */
        }
      }
    } catch (e) { /* count as before */ }
    return add0.apply(this, arguments);
  };
  var wrapCloud = function () {
    var C = window.MkCloudSrc; if (!C || typeof C.streams !== 'function' || C._mk3201) return !!C;
    var st = C.streams; C._mk3201 = 1;
    C.streams = function (type, id) {
      return Promise.resolve(st.apply(this, arguments)).then(function (out) {
        try {
          if (out && out.length && (type === 'movie' || type === 'series') && once('cloud:' + type + '#' + String(id).split(':')[0])) {
            allow = true; try { Usage.add('feat', 'cloud:source:' + type); } finally { allow = false; }
          }
        } catch (e) { /* counts off */ }
        return out;
      });
    };
    return true;
  };
  if (!wrapCloud()) { var tries = 0, t = setInterval(function () { if (wrapCloud() || ++tries > 40) clearInterval(t); }, 500); }
})();
