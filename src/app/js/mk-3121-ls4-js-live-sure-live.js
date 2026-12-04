/* 3.12.1 live-sure (Live TV pass 2, 12-04): a channel that can't start says so in ~10 s instead of ~21 s and says the
   real reason (offline, plain http:// in a web browser); a playlist or guide that can't be read right now falls back to
   the copy saved on this device; first open of a big playlist no longer runs as one long freeze (keys remembered per
   channel, the reading and the drawing in separate tasks, the cache write later). Rollback: localStorage mkc:ls4Off=1 */
(function () {
  var off = false; try { off = localStorage.getItem('mkc:ls4Off') === '1'; } catch (e) { /* storage off */ }
  if (off) { document.documentElement.classList.add('mk-ls4-off'); return; }
  if (typeof Channels === 'undefined') return;
  var C = Channels;
  var safe = function (f) { try { return f(); } catch (e) { return undefined; } };
  var later = function () { return new Promise(function (r) { setTimeout(r, 0); }); };
  var offline = function () { return navigator.onLine === false; };
  var netErr = function (e) { return offline() || /did not answer|Failed to fetch|NetworkError|Load failed|offline|network|timed? ?out/i.test(String((e && e.message) || e)); };
  var fmt = function (s) { var a = arguments; return String(s).replace(/\{(\d)\}/g, function (m, i) { return a[Number(i) + 1]; }); };
  var cnt = function (k) { safe(function () { Health.add(k, 20); }); };
  window.MkLs4 = { on: function () { return true; } };

  /* 1. a channel's key, remembered on the channel: the guide builds it for every channel (20,000 on big playlists)
        several times per draw; it is built again only when the channel's list or name changes */
  /* Search: results redrew the whole list on every letter and every addon answer, so each poster was a new picture
     that went blank (phones: lazy placeholder; TVs: async decode) and came back = flashing. Keep the poster that is
     already on screen: same title + same picture moves into the new list instead of a fresh copy. */
  safe(function () {
    if (typeof palRender !== 'function') return;
    var key = function (im) { return (im.getAttribute('data-seed') || '') + '|' + (im.getAttribute('data-lsrc') || im.getAttribute('src') || ''); };
    var pr = palRender, pool = [];   // recent posters, newest last: a title that drops out for a letter and comes back reuses its picture
    palRender = function () {
      var R = document.getElementById('palRes');
      if (R) safe(function () { var l = R.querySelectorAll('img'); for (var i = 0; i < l.length; i++) if (!l[i].getAttribute('data-fb')) pool.push(l[i]); if (pool.length > 90) pool.splice(0, pool.length - 90); });
      var r = pr.apply(this, arguments);
      if (R) safe(function () {
        var l = R.querySelectorAll('img');
        for (var i = 0; i < l.length; i++) { var im = l[i]; if (im.getAttribute('data-fb')) continue; var k = key(im), old = null;
          for (var j = pool.length - 1; j >= 0; j--) if (key(pool[j]) === k) { old = pool[j]; pool.splice(j, 1); break; }
          if (!old) continue; old.className = im.className; old.alt = im.alt; if (im.parentNode) im.parentNode.replaceChild(old, im); }
      });
      return r;
    };
  });
  /* ...and every addon's answer re-ranked the list on its own, so the top result and the first posters swapped 2-3
     times per letter. Answers for the search box now land together: when all have answered, or 700 ms after the
     first one, whichever comes first (a slower addon still adds its titles after that). */
  safe(function () {
    var fc = engine.fetchCatalog, grp = null;
    if (typeof fc !== 'function') return;
    engine.fetchCatalog = function (cat, extra) {
      var p = fc.apply(this, arguments);
      var q = extra && extra.search, pal = document.getElementById('palette');
      if (!q || !pal || pal.hidden || typeof PAL === 'undefined' || String(q) !== PAL.q) return p;
      if (!grp || grp.q !== q || grp.out) { grp = { q: q, n: 0, done: 0, wait: [], out: false, t: 0 }; }
      var g = grp; g.n++;
      var free = function () { if (g.out) return; g.out = true; clearTimeout(g.t); var w = g.wait; g.wait = []; w.forEach(function (f) { f(); }); };
      var hold = function (f) { if (g.out) { f(); return; } g.wait.push(f); g.done++; if (!g.t) g.t = setTimeout(free, 700); if (g.done >= g.n) setTimeout(free, 0); };
      return new Promise(function (res, rej) { p.then(function (v) { hold(function () { res(v); }); }, function (e) { hold(function () { rej(e); }); }); });
    };
  });

  /* ...and a new letter first dropped the list back to titles seen before (then the addons' answers rebuilt it), so the
     top result and the grid jumped on every letter. Results from the last letter that still match stay in place. */
  safe(function () {
    if (typeof renderPalette !== 'function' || typeof titleMatch !== 'function') return;
    var rp = renderPalette;
    renderPalette = function (q) {
      var t = String(q || '').trim(), was = PAL.q || '', prev = [];
      if (t.length >= 2 && was.length >= 1 && t.toLowerCase().indexOf(was.toLowerCase()) === 0 && t !== was)
        safe(function () { PAL.items.forEach(function (it) { if ((it.kind === 'top' || it.kind === 'title') && it.m && it.m.name && titleMatch(it.m.name, t) >= 35) prev.push(it.m); }); });
      if (!prev.length) return rp.apply(this, arguments);
      var r0 = palRender, r; palRender = function () {};
      try { r = rp.apply(this, arguments); } finally { palRender = r0; }
      safe(function () {
        var seen = {}, list = []; prev.forEach(function (m) { if (!seen[m.id]) { seen[m.id] = 1; list.push(S.metas.get(m.id) || m); } });
        PAL.items.forEach(function (it) { if ((it.kind === 'top' || it.kind === 'title') && it.m && !seen[it.m.id]) { seen[it.m.id] = 1; list.push(it.m); } });
        if (typeof titleRank === 'function') list = list.map(function (m, i) { return [titleRank(m, t, Math.max(0, 12 - i * .6)), i, m]; }).sort(function (a, b) { return b[0] - a[0] || a[1] - b[1]; }).map(function (x) { return x[2]; });
        palCompose(q, list, true);
      });
      return r;
    };
  });

  safe(function () {
    var k0 = C.key;
    C.key = function (ch) {
      if (!ch || typeof ch !== 'object') return k0.apply(this, arguments);
      var s = ch.tvgId || ch._on || ch.name;
      if (ch._lk !== undefined && ch._ls === s && ch._ll === ch.list) return ch._lk;
      var k = k0.apply(this, arguments);
      try { ch._lk = k; ch._ls = s; ch._ll = ch.list; } catch (e) { /* frozen */ }
      return k;
    };
  });

  /* 2. saved copies: a list or guide that can't be fetched right now (offline, the service down) is read from the copy
        saved on this device, whatever its age; the copy is written in a later task, not in the middle of the draw */
  C.stale = {};
  safe(function () {
    C.cached = async function (id, kind, fresh, fetcher) {
      var c = null, req = new Request('https://mkc.local/' + id + '/' + kind);
      try { c = await caches.open(this.CACHE); } catch (e) { /* no Cache Storage */ }
      if (c && !fresh) { var hit = await c.match(req); if (hit && Date.now() - Number(hit.headers.get('x-at') || 0) < this.TTL) return hit.text(); }
      var text;
      try { text = await fetcher(); } catch (e) {
        if (c && netErr(e)) {
          var old = null; try { old = await c.match(req); } catch (x) { /* none */ }
          if (old) { this.stale[id] = this.stale[id] || { at: Number(old.headers.get('x-at') || 0), off: offline(), shown: false }; return old.text(); }
        }
        throw e;
      }
      if (kind !== 'epg' && this.stale[id]) delete this.stale[id];
      if (c) { var at = String(Date.now()); setTimeout(function () { c.put(req, new Response(text, { headers: { 'x-at': at } })).catch(function () {}); }, 2500); }
      if (String(text).length > 150000) await later();
      return text;
    };
  });
  // an Xtream login that can't be made right now: the last answer saved on this device (without the user name and password)
  safe(function () {
    var X = window.MkXtream; if (!X || typeof X.login !== 'function') return;
    var lg = X.login.bind(X);
    var key = function (l) { return new Request('https://mkc.local/' + l.id + '/xt-info'); };
    X.login = async function (l) {
      try {
        var j = await lg(l);
        if (l && C.stale[l.id] && C.stale[l.id].shown) delete C.stale[l.id];
        safe(function () {
          var u = j.user_info || {}, s = j.server_info || {}, keep = { user_info: { auth: u.auth, status: u.status, exp_date: u.exp_date, is_trial: u.is_trial, active_cons: u.active_cons, max_connections: u.max_connections, allowed_output_formats: u.allowed_output_formats }, server_info: { timezone: s.timezone } };
          setTimeout(function () { caches.open(C.CACHE).then(function (c) { return c.put(key(l), new Response(JSON.stringify(keep))); }).catch(function () {}); }, 0);
        });
        return j;
      } catch (e) {
        if ((e && (e.auth || e.nx)) || !netErr(e) || !l || !l.id) throw e;
        var old = null; try { old = await (await caches.open(C.CACHE)).match(key(l)); } catch (x) { /* none */ }
        if (!old) throw e;
        if (!C.stale[l.id]) C.stale[l.id] = { at: 0, off: offline(), shown: false };
        return JSON.parse(await old.text());
      }
    };
  });
  // offline: say so, instead of "the TV service did not answer, or it does not allow web apps"
  safe(function () {
    var tx = C.text;
    C.text = async function () {
      try { return await tx.apply(this, arguments); } catch (e) { if (offline()) throw new Error('This device is offline. Connect to the internet, then try again.'); throw e; }
    };
  });
  // counts made while the device is offline are not the TV service's fault
  safe(function () {
    var ua = Usage.add;
    Usage.add = function (ev, k) {
      if (typeof k === 'string' && k.indexOf('err:live_') === 0 && offline()) { var a = Array.prototype.slice.call(arguments); a[1] = 'note:offline_' + k.slice(4); return ua.apply(this, a); }
      return ua.apply(this, arguments);
    };
  });

  /* 3. first open of a big playlist: reading it and drawing the guide run as separate tasks */
  safe(function () {
    var ld = C.load;
    C.load = async function (l, fresh) {
      var had = !fresh && !!l && this.data.has(l.id);
      var r = await ld.apply(this, arguments);
      if (!had) await later();
      return r;
    };
  });
  // the saved copy is in use: said once per playlist
  safe(function () {
    var rg = C.renderGuide;
    C.renderGuide = async function () {
      var r = await rg.apply(this, arguments);
      safe(function () {
        var ts = document.querySelectorAll('#epg .epg-times > span');
        for (var i = 0; i < ts.length; i++) if (!ts[i].firstElementChild && ts[i].textContent) { var t = document.createElement('i'); t.className = 'ls4-t'; t.textContent = ts[i].textContent; ts[i].textContent = ''; ts[i].appendChild(t); }
      });
      safe(function () {
        var id = String(S.tvFilter || '').slice(5), st = C.stale[id], l = C.listOf && C.listOf(id);
        if (!st || st.shown || !l || S.view !== 'tv') return;
        st.shown = true;
        toast(st.off || offline() ? 'You’re offline. Showing the channels saved on this device.' : fmt('{0} did not answer. Showing the channels saved on this device.', l.name), 'info', 4500, 'ls4stale');
        cnt(st.off || offline() ? 'note:live_saved:offline' : 'note:live_saved:no_answer');
      });
      return r;
    };
  });

  /* 4. playing a channel */
  var httpWeb = function (url) {
    return safe(function () { return !(C.nat && C.nat()) && !window.MKDesktop && !(window.MkTvPass && MkTvPass.want && MkTvPass.want()) && X8.mixedBlocked(url); }) === true;
  };
  var httpOk = function () {
    if (!String(S.proxy || '').trim() || typeof proxyOnline !== 'function') return Promise.resolve(false);
    return Promise.race([proxyOnline().catch(function () { return false; }), new Promise(function (r) { setTimeout(function () { r(false); }, 3000); })]);
  };
  var httpBox = function (c) {
    X8.layer('ls4Http', { label: 'Live TV', icon: 'radio-tower', eyebrow: 'Channels' });
    var b = X8.body('ls4Http');
    b.innerHTML = '<h3 class="x8-h">' + esc(fmt('{0} can’t play in a web browser', c.name)) + '</h3><p class="sub">Your TV service sends this channel over plain http://, which web browsers block on secure pages. It plays in the MKCinema app for Android, Android TV, Windows and Mac.</p>'
      + '<div class="actions x8-wrap"><a class="btn btn-prime" href="https://mkcinema.app/#download" target="_blank" rel="noopener" data-nav><i data-lucide="download"></i>Get the app</a><button class="btn btn-ghost" type="button" data-nav id="ls4HttpOk">OK</button></div>';
    var ok = document.getElementById('ls4HttpOk'); if (ok) ok.onclick = function () { X8.close('ls4Http'); };
    safe(icons); X8.open('ls4Http');
    if (typeof IS_TV !== 'undefined' && IS_TV && ok) safe(function () { Nav.focus(ok, true); });
  };
  var lone = function (s) {
    return safe(function () {
      return !!(s && P.ctx && P.ctx.meta && P.ctx.meta._iptv && P.stream === s && !document.getElementById('player').hidden && !(video.currentTime > 0)
        && (P.ctx.streams || []).filter(function (x) { return x && x !== s; }).length === 0);
    }) === true;
  };
  var probe = function (url) {
    if (offline()) return Promise.resolve(false);
    if (!/^https?:/i.test(String(url || '')) || typeof AbortController === 'undefined') return Promise.resolve(true);
    var ac = new AbortController(), t = setTimeout(function () { ac.abort(); }, 3000), o = '';
    // the server's front page, not the channel: asking for the stream itself could count as a second screen
    try { o = new URL(url).origin + '/'; } catch (e) { return Promise.resolve(true); }
    return fetch(o, { mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: ac.signal })
      .then(function () { return true; }, function (e) { return !!(e && e.name === 'AbortError'); })
      .then(function (v) { clearTimeout(t); try { ac.abort(); } catch (e) { /* done */ } return v; });
  };
  var armed = false;
  var arm = function () {
    if (armed) return; armed = true;
    // a channel has one address: when it did not start there is no other copy to look for, so the message comes at once
    safe(function () {
      var nx = Failover.next;
      Failover.next = function (failed, reason) {
        if (lone(failed) && typeof Preflight !== 'undefined' && typeof Preflight.giveUp === 'function') {
          // the address does not answer at all (refused, no such server): the quiet second try would only wait again
          probe(failed.url).then(function (alive) {
            if (!lone(failed)) return;
            if (!alive) safe(function () { var k = P.ctx.video ? P.ctx.video.id : P.ctx.meta.id; if (window.MkStart && MkStart.retried) MkStart.retried.add(k); });
            Preflight.giveUp(failed, reason); offMsg();
          });
          return true;
        }
        return nx.apply(this, arguments);
      };
    });
  };
  // a channel whose server does not answer at all is known within seconds: say so then, not after the 10 s wait
  var early = function () {
    var s = P.stream;
    setTimeout(function () {
      if (P.stream !== s || !lone(s) || video.readyState >= 1 || !document.getElementById('pMsg').hidden) return;
      probe(s.url).then(function (alive) {
        if (alive || P.stream !== s || !lone(s) || video.readyState >= 1 || !document.getElementById('pMsg').hidden) return;
        safe(function () { var k = P.ctx.video ? P.ctx.video.id : P.ctx.meta.id; if (window.MkStart && MkStart.retried) MkStart.retried.add(k); });
        safe(function () { clearTimeout(Failover.t); });
        Preflight.giveUp(s, 'the channel address did not answer');
        safe(function () {
          var m = document.getElementById('pMsg'), p = m && !m.hidden && m.querySelector('p');
          if (p && !offline()) p.textContent = 'Your TV service’s server did not answer for this channel. It may be down right now. Try again in a moment, or pick another channel.';
        });
        offMsg();
      });
    }, typeof IS_TV !== 'undefined' && IS_TV ? 4000 : 3000);
  };
  var offMsg = function () {
    if (!offline()) return;
    safe(function () {
      var m = document.getElementById('pMsg'), h = m && !m.hidden && m.querySelector('h3'); if (!h) return;
      h.textContent = 'You’re offline';
      var p = m.querySelector('p'); if (p) p.textContent = 'This device lost its internet connection. Try again once it is back online.';
    });
  };
  safe(function () {
    var tn = C.tune;
    C.tune = function (c) {
      arm();
      if (!c) return tn.apply(this, arguments);
      if (c.drm && !c._drmOk) { toast(fmt('{0} is a protected channel (DRM). MKCinema can’t play protected channels yet.', c.name), 'err', 6000); return; }
      if (offline()) { cnt('note:live_offline'); toast(fmt('You’re offline. {0} plays once this device is back online.', c.name), 'err', 5000, 'ls4off'); return; }
      if (c.url && httpWeb(c.url)) {
        var self = this, a = arguments;
        return httpOk().then(function (ok) { if (ok) return tn.apply(self, a); cnt('note:live_http_web'); httpBox(c); });
      }
      var r = tn.apply(this, arguments);
      safe(function () { if (c.url && !c.stb) setTimeout(function () { if (P.stream && P.ctx && P.ctx.meta && P.ctx.meta._iptv) early(); }, 0); });
      return r;
    };
  });
})();
