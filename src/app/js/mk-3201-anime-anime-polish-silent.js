
/* 3.20.1-anime-polish (silent, web only). Rollback: localStorage mkc:animeFixOff=1 */
(function () {
  try { if (localStorage.getItem('mkc:animeFixOff') === '1') return; } catch (e) { /* storage blocked: run */ }
  var low = function (x) { return String(x || '').toLowerCase().trim(); };
  var ttOf = function (m) {
    if (!m) return '';
    var id = String(m.id || '').split(':')[0];
    if (/^tt\d{5,10}$/.test(id)) return id;
    var im = String(m.imdb_id || '');
    return /^tt\d{5,10}$/.test(im) ? im : '';
  };
  var isAnime = function (m) { return !!m && (/^(kitsu|mal|anilist|anidb):/.test(String(m.id || '')) || m._addon === 'Kitsu' || !!m._kitsu); };
  // same season/part tail as AnimeHub.fold's own name cleaner (without the regex lookbehind)
  var TAIL = /(\s*:|\s+[-\u2013])?\s*(\b(season|part|cour|book)\s*\d+|(the\s+)?(\d+(st|nd|rd|th)|first|second|third|fourth|fifth|final)\s+season)\b.*$/i;
  var REST = /^[\s:\-\u2013]+.*\b(season|specials?|recap|part|ova|cour)\b/;
  var clean = function (name) {
    var n = String(name || '').replace(TAIL, '').trim() || String(name || '');
    var m = /^(.*?)\s+[2-9]$/.exec(n);
    if (m && !/\bno\.?$/i.test(m[1])) n = m[1].trim();
    return n;
  };

  /* Fix 1: a folded show also blocks its no-IMDb seasons/specials listed under the romaji name, not only the English one. */
  try {
    if (typeof AnimeHub !== 'undefined' && AnimeHub && typeof AnimeHub.fold === 'function') {
      var fold0 = AnimeHub.fold;
      AnimeHub.fold = function (metas, seen) {
        var out = fold0.apply(this, arguments);
        try {
          if (localStorage.getItem('mkc:animeFoldOff') === '1' || !seen || typeof seen.add !== 'function' || !Array.isArray(out)) return out;
          out.forEach(function (m) {
            if (!m || !m._kitsu) return;
            [m._romaji, m.name].forEach(function (n) { var k = low(clean(n)); if (k.length >= 3) seen.add('~' + k); });
          });
          var keys = [];
          seen.forEach(function (k) { if (typeof k === 'string' && k.charAt(0) === '~' && k.length > 3) keys.push(k.slice(1)); });
          if (!keys.length) return out;
          return out.filter(function (m) {
            if (!m || m._kitsu || m.type !== 'series' || ttOf(m)) return true;
            var names = [low(m.name), low(m._romaji)];
            return !names.some(function (w) { return w && keys.some(function (k) { return w.length > k.length && w.indexOf(k) === 0 && REST.test(w.slice(k.length)); }); });
          });
        } catch (e) { return out; }
      };
    }
  } catch (e) { /* keep the old fold */ }

  /* Fix 2: search lists one card per title, even when Kitsu and Cinemeta both return the same film (same IMDb id). */
  try {
    if (typeof palCompose === 'function') {
      var pc0 = palCompose;
      palCompose = function (q, titles, pending) {
        var args = Array.prototype.slice.call(arguments);
        try {
          if (Array.isArray(titles) && titles.length > 1) {
            var got = {}, list = [];
            titles.forEach(function (m) {
              var k = m && (ttOf(m) || m.id);
              if (!k) { list.push(m); return; }
              if (got[k]) {
                // keep the higher-ranked card; give it the IMDb id's card if the kept one is a Kitsu id
                var i = got[k] - 1, a = list[i];
                if (a && !/^tt/.test(String(a.id)) && /^tt/.test(String(m.id))) list[i] = m;
                return;
              }
              got[k] = list.push(m);
            });
            args[1] = list;
          }
        } catch (e) { /* unchanged list */ }
        return pc0.apply(this, args);
      };
    }
  } catch (e) { /* keep the old search */ }

  /* Fix 3: More like this on Kitsu title pages uses the IMDb id when Kitsu has one, and anime of the same genres otherwise. */
  try {
    if (typeof MoreLike !== 'undefined' && MoreLike) {
      ['tmdb', 'trakt'].forEach(function (fn) {
        var f0 = MoreLike[fn];
        if (typeof f0 !== 'function') return;
        MoreLike[fn] = function (t) {
          try {
            var tt = ttOf(t);
            if (t && tt && !/^tt/.test(String(t.id))) {
              return Promise.resolve(f0.call(this, Object.assign({}, t, { id: tt }))).then(function (r) {
                return (r || []).filter(function (x) { return x && x.id !== tt && x.id !== t.id; });
              });
            }
          } catch (e) { /* old path */ }
          return f0.apply(this, arguments);
        };
      });
      var g0 = MoreLike.genre;
      if (typeof g0 === 'function') {
        MoreLike.genre = function (t) {
          try {
            if (isAnime(t) && typeof AnimeHub !== 'undefined' && AnimeHub && AnimeHub.GENRES) {
              var mine = (typeof genresOf === 'function' ? genresOf(t) : (t.genres || [])).map(low);
              var gs = AnimeHub.GENRES.filter(function (g) { return mine.indexOf(low(g)) >= 0; }).slice(0, 2);
              if (!gs.length) return Promise.resolve([]);
              var self = [t.id, t._kitsu, ttOf(t)].filter(Boolean);
              return Promise.all(gs.map(function (g) {
                return AnimeHub.list('kitsu-anime-popular', { genre: g }).catch(function () { return []; });
              })).then(function (lists) {
                var score = {}, byId = {}, order = [];
                lists.forEach(function (l) {
                  AnimeHub.fold(l, new Set()).forEach(function (m, i) {
                    if (!m || !m.id || self.indexOf(m.id) >= 0 || (m._kitsu && self.indexOf(m._kitsu) >= 0)) return;
                    if (!byId[m.id]) { byId[m.id] = m; score[m.id] = 0; order.push(m.id); }
                    score[m.id] += 100 - i;
                  });
                });
                return order.sort(function (a, b) { return score[b] - score[a]; }).map(function (id) { return byId[id]; });
              });
            }
          } catch (e) { /* old path */ }
          return g0.apply(this, arguments);
        };
      }
    }
  } catch (e) { /* keep the old row */ }
})();
