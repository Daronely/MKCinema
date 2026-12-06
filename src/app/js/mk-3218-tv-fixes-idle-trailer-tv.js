
/* 3.21.8 idle trailer on TV Home: when YouTube refused a title's first trailer (error 150/101/153, ~5% of TV
   trailers) the idle trailer gave up silently and never tried that title again. Now it tries the title's other
   trailers (YouTube and Apple) before giving up, and counts what happens: note:pv_trail_try, note:pv_trail_play,
   err:pv_trail:<code>, note:pv_trail_none (title has no trailer). Rollback: localStorage mkc:pvTryOff=1 */
(function () {
  'use strict';
  try { if (localStorage.getItem('mkc:pvTryOff') === '1') return; } catch (e) { /* storage blocked */ }
  var H = function (k) { try { Health.add(k, 20); } catch (e) { /* no counter */ } };
  var tries = 0;
  function hook() {
    var P; try { P = Premiere; } catch (e) { P = null; }
    if (!P || typeof P.idle !== 'function' || typeof P.play !== 'function') { if (++tries < 40) setTimeout(hook, 500); return; }
    if (P._mk3218) return; P._mk3218 = 1;
    var idle0 = P.idle, play0 = P.play, stop0 = P.stopTrailer;
    P.cands = [];
    P.idle = async function () {
      var self = this, m = null; try { m = S.hero[S.heroIdx]; } catch (e) { m = null; }
      if (!this.allowed() || !m || this.shown.has(m.id)) return idle0.apply(this, arguments);
      var a = document.activeElement; if (!a || !(a.closest('#hero') || a.closest('#homeRows'))) return;
      var full = m;
      if (!(m.trailerStreams || []).length && !(m.trailers || []).length) { try { full = Object.assign({}, m, (await engine.fetchMeta(m.type, m.id)) || {}); } catch (e) { full = m; } }
      if (!this.allowed() || S.hero[S.heroIdx] !== m) return;
      var ids = [];
      (full.trailerStreams || []).forEach(function (t) { if (t && /^[\w-]{6,20}$/.test(t.ytId || '') && ids.indexOf(t.ytId) < 0) ids.push(t.ytId); });
      (full.trailers || []).forEach(function (t) { if (t && /^[\w-]{6,20}$/.test(t.source || '') && ids.indexOf(t.source) < 0) ids.push(t.source); });
      var apple = null;
      if (m.type === 'movie' && typeof AppleTrailer === 'object') apple = await Promise.race([AppleTrailer.find(full), sleep(2500).then(function () { return null; })]).catch(function () { return null; });
      if (!this.allowed() || S.hero[S.heroIdx] !== m) return;
      if (!apple && !ids.length) { this.shown.add(m.id); H('note:pv_trail_none'); return; }
      this.shown.add(m.id); this.trName = m.name || ''; this.cands = ids.slice(apple ? 0 : 1).slice(0, 4); this.lastErr = null;
      H('note:pv_trail_try');
      return self.play(apple, apple ? (this.cands.shift() || '') : ids[0]);
    };
    // a refused YouTube trailer: the next one of the same title, instead of nothing
    P.stopTrailer = function () {
      var code = this.lastErr;
      if (code != null) {
        this.lastErr = null; H('err:pv_trail:' + String(code).replace(/[^\w]/g, '').slice(0, 8));
        var next = this.cands && this.cands.shift();
        if (next && this.allowed()) { try { if (this.yt && this.yt.destroy) this.yt.destroy(); } catch (e) { /* gone */ } this.yt = null; return play0.call(this, null, next); }
      }
      this.cands = [];
      return stop0.apply(this, arguments);
    };
    try {
      new MutationObserver(function () { var on = document.documentElement.classList.contains('pv-trail-in'); if (on && !P._was) H('note:pv_trail_play'); P._was = on; })
        .observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    } catch (e) { /* no observer */ }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(hook, 0); }); else setTimeout(hook, 0);
})();
