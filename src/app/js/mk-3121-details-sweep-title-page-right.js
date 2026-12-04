
'use strict';
/* ---------------- 3.12.1 Title page: the right reason when nothing plays, and Play that shows it is looking ----------------
   1) A stream addon that could not be reached when the app started (Wi-Fi not up yet on a TV, the addon briefly down)
      stayed broken until the app was restarted, and every Play then said "Add your streams: MKCinema has no films of
      its own", to people who had added one. Now Play first tries those addons again; if they still do not answer, the
      panel says so ("Can't reach your stream addons") with Try again. They are also tried again when the connection
      comes back and when the app comes back to the front.
   2) The same panel now says so when every stream addon failed for this title (it said "found no sources").
   3) Sources that exist only in other audio languages said "none of them works here, connect a debrid service";
      now the panel names the real reason (your audio language) and opens that setting.
   4) While Play is still looking, its small line reads "Searching…" after 0.65 s (all devices, also Low graphics), and on
      TVs the Play icon pulses again (a TV-wide rule had switched that off).
   Counts (Usage.feat): nosrc:down, nosrc:down_title, nosrc:lang (subsets of the older nosrc:noaddon / none / unplayable),
   nosrc:revived (a broken addon came back).
   Rollback on one device: localStorage mkc:detSweepOff=1 */
(() => {
  try { if (localStorage.getItem('mkc:detSweepOff') === '1') return; } catch (e) { /* storage off: run */ }
  if (typeof engine === 'undefined' || typeof openLayer !== 'function' || typeof smartPlayDetail !== 'function') return;
  document.documentElement.classList.add('mk-3121');
  const count = (k) => { try { if (typeof Usage !== 'undefined' && Usage.add) Usage.add('feat', k); } catch (e) { /* counting is optional */ } };
  const tr = (s) => { try { return typeof I18N !== 'undefined' && I18N.t ? I18N.t(s) || s : s; } catch (e) { return s; } };
  const own = (a) => a && !a.builtin && !a.virtual && !String(a.baseUrl || '').startsWith('mkc-virtual:');
  const broken = () => { try { return engine.addons.filter((a) => own(a) && a.error); } catch (e) { return []; } };

  /* 1) try the addons that failed to load again, the way the app loads them at start */
  let reviving = null;
  const revive = () => {
    const bad = broken(); if (!bad.length || !navigator.onLine) return Promise.resolve(0);
    if (reviving) return reviving;
    reviving = (async () => {
      let ok = 0; const was = engine.booting; engine.booting = true;
      try {
        await Promise.allSettled(bad.map(async (a) => {
          const url = a.baseUrl, norm = StremioEngine.normalize(url);
          const got = await engine.install(url, { silent: true, enabled: a.enabled !== false });
          if (norm !== url) { const i = engine.addons.indexOf(a); if (i >= 0 && got !== a) engine.addons.splice(i, 1); }
          ok++;
        }));
      } finally { engine.booting = was; }
      if (ok) {
        try { engine.applyOrder && engine.applyOrder(); } catch (e) { /* order stays */ }
        try { engine.clearCache && engine.clearCache(); } catch (e) { /* fresh asks anyway */ }
        try { engine.persist(); } catch (e) { /* saved next time */ }
        try { engine.emit('addons'); } catch (e) { /* pages redraw later */ }
        count('nosrc:revived');
      }
      return ok;
    })().catch(() => 0).finally(() => { reviving = null; });
    return reviving;
  };
  addEventListener('online', () => setTimeout(revive, 1500));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(revive, 800); });

  /* 4) "Finding a source…" on Play while it looks; 1) a broken addon gets one more chance first (at most 6 s) */
  const FIND = 'Searching…';
  const spd = smartPlayDetail;
  smartPlayDetail = async function () {
    const args = arguments, self = this, marks = [];
    const t = setTimeout(() => {
      ['#dSmart', '#esPlay'].forEach((q) => {
        const sm = document.querySelector(`${q} small`); if (!sm || sm.dataset.mkFind) return;
        const b = sm.closest('button'); marks.push([sm, sm.textContent, b, b && b.style.width]); if (b) b.style.width = `${b.offsetWidth}px`; sm.dataset.mkFind = '1'; sm.textContent = tr(FIND);
      });
    }, 650);
    try {
      if (broken().length) {
        // show the press was heard while the addons are asked again
        ['#dSmart', '#esPlay'].forEach((q) => { const b = document.querySelector(q); if (b) b.classList.add('mk-wait'); });
        await Promise.race([revive(), new Promise((r) => setTimeout(r, 6000))]);
        if (!broken().length) { D.streams = []; D.status = null; }
      }
      return await spd.apply(self, args);
    } finally {
      clearTimeout(t);
      marks.forEach(([sm, txt, b, w]) => { if (sm.isConnected) sm.textContent = txt; delete sm.dataset.mkFind; if (b) b.style.width = w || ''; });
      ['#dSmart', '#esPlay'].forEach((q) => { const b = document.querySelector(q); if (b) b.classList.remove('mk-wait'); });
    }
  };

  /* 1-3) the "nothing to play" panel names the real reason */
  const btn = (ns, icon, label, prime) => `<button class="btn ${prime ? 'btn-prime' : 'btn-ghost'}" type="button" data-nav data-ns="${ns}">${icon ? `<i data-lucide="${icon}"></i>` : ''}${label}</button>`;
  const reason = () => {
    if (typeof D === 'undefined' || !D.meta) return null;
    const streams = (D.streams || []).filter((s) => s && !s.ytId && !(s._tel && s._tel.isTrailer));
    const ownStream = (() => { try { return typeof StreamsNudge !== 'undefined' ? StreamsNudge.own() : true; } catch (e) { return true; } })();
    if (!ownStream && broken().length) return 'down';
    if (!streams.length) {
      const st = D.status || {}; const errs = (st.errors || []).length;
      let n = 0; try { const tgt = detailStreamTarget(); n = tgt ? engine.addons.filter((a) => own(a) && a.enabled !== false && engine.supports(a, 'stream', tgt.type, tgt.id)).length : 0; } catch (e) { n = 0; }
      return n && errs >= n ? 'down_title' : null;
    }
    const want = typeof CFG !== 'undefined' && (/*mk-3122*/ window.MkAnimeAudio ? MkAnimeAudio.want() : CFG.audioOnly);
    if (want && want !== 'any' && typeof AudioPref !== 'undefined') {
      const other = streams.filter((s) => !AudioPref.ok(s));
      if (other.length && other.length === streams.filter((s) => !(typeof CFG !== 'undefined' && CFG.hideP2P && s._tel && s._tel.kind === 'p2p')).length) return 'lang';
    }
    return null;
  };
  const paint = (why) => {
    const t = document.getElementById('nsTitle'), s = document.getElementById('nsSub'), a = document.getElementById('nsAct'); if (!t || !s || !a) return;
    if (why === 'down' || why === 'down_title') {
      t.textContent = 'Can’t reach your stream addons';
      s.textContent = 'Check your internet connection, then try again. If it keeps happening, the addon may be down for a while.';
      a.innerHTML = btn('mkRevive', 'rotate-cw', 'Try again', 1) + btn('add', 'puzzle', 'Addons') + btn('x', '', 'Not now');
    } else if (why === 'lang') {
      const aw = /*mk-3122*/ window.MkAnimeAudio ? MkAnimeAudio.want() : CFG.audioOnly; let name = String(aw); try { name = tr(langName(aw) || name); } catch (e) { /* code stays */ }
      t.textContent = 'Not in your audio language yet';
      s.textContent = `Sources were found, but none of them is in ${name}. Only your audio language plays, so nothing starts in another language by mistake.`;
      a.innerHTML = btn('again', 'rotate-cw', 'Try again', 1) + btn('mkAudio', 'languages', 'Audio language') + btn('x', '', 'Not now');
    }
    count(`nosrc:${why}`);
  };
  const ol = openLayer;
  openLayer = function (id) {
    if (id === 'noSrc') { try { const d = document.getElementById('noSrc'); if (d && d.hidden) { const why = reason(); if (why) paint(why); } } catch (e) { /* the usual panel shows */ } }
    return ol.apply(this, arguments);
  };
  document.addEventListener('click', (e) => {
    const b = e.target && e.target.closest && e.target.closest('#noSrc [data-ns="mkRevive"], #noSrc [data-ns="mkAudio"]'); if (!b) return;
    const ns = b.dataset.ns;
    setTimeout(() => {
      if (ns === 'mkAudio') { try { openSettings('playback'); } catch (err) { /* Settings stays closed */ } return; }
      revive().then(() => { D.streams = []; D.status = null; smartPlayDetail(); });
    }, 60);
  }, true);
})();
