
/* 3.2.3 in-app player. In the MKCinema apps (Android, Android TV, Fire TV, and Windows/Mac where their own player is built in) the
   built-in player is the player: when sources fail, the message never sends people to VLC, "your video app", the Play
   Store or a playlist file, and says plainly what happened instead. A source the addon marks "not web-ready" just plays
   (the apps' own player reads every format). A saved outside-player choice whose app is not installed plays here instead
   of ending on an error, and the first-launch question no longer offers outside apps. Plain browsers are unchanged. */
(() => {
  const inApp = () => { try { return !!(window.MKAndroid || (window.MKDesktop && MKDesktop.player) || (typeof MkNative !== 'undefined' && MkNative.bridge())); } catch (e) { return false; } };
  const OUT = 'a[data-ext],[data-m3u],[data-copy],.store-row,.store-badge,.mk-pick-note,a[href^="intent:"],a[href^="magnet:"],a[href^="vlc"],[data-vlcmac]';
  const SRC = '<button class="btn btn-prime" type="button" data-act="sources"><i data-lucide="layers"></i>Sources</button>';
  const p2pHere = () => { try { return !!(typeof Desktop !== 'undefined' && Desktop.d && Desktop.d.p2p); } catch (e) { return false; } };
  if (typeof showMsg === 'function') {
    const sm = showMsg;
    showMsg = function (title, body, actions = '') {
      if (!inApp()) return sm.apply(this, arguments);
      let t = title, b = body, a = actions, torrents = false;
      if (title === 'The addon marked this stream as not web-ready') {
        // the apps' own player reads every container and codec: play it, no question
        setTimeout(() => { try { if (P.stream) playerAct('force'); } catch (e) { /* the source list is still there */ } }, 0);
        return;
      }
      if (title === 'None of the sources would start') b = 'MKCinema tried every source it could, and none of them would start right now. Their files may be offline, or your service may still be preparing them. Try again in a minute, or pick another source.';
      else if (title === 'This stream would not play here') { t = 'This source failed to load'; b = 'Its file may be offline or damaged. Try the next source, or pick another one from the list.'; }
      else if (title === 'This is a peer-to-peer torrent stream') {
        if (p2pHere()) { t = 'Torrent playback is off'; b = 'This source is a torrent. Turn on torrent playback to play it in MKCinema, or pick a source from your debrid service.'; torrents = true; }
        else { t = 'This source needs a debrid service'; b = 'It is a torrent, which plays in MKCinema through a debrid service. Pick another source.'; }
      } else if (title === 'Your browser cannot decode this file') { t = 'This file won’t play here'; b = 'This file’s picture or sound format won’t play in this player.'; }
      const r = sm.call(this, t, b, a);
      try {
        const m = $('#pMsg');
        m.querySelectorAll(OUT).forEach((x) => x.remove());
        const acts = m.querySelector('.actions');
        if (acts && torrents && !acts.querySelector('[data-mk323-p2p]')) {
          acts.insertAdjacentHTML('afterbegin', '<button class="btn btn-prime" type="button" data-mk323-p2p><i data-lucide="magnet"></i>Turn on torrent playback</button>');
          acts.querySelector('[data-mk323-p2p]').addEventListener('click', () => { try { closePlayer(); } catch (e) { /* already closed */ } openSettings('desktop'); });
          acts.querySelectorAll('.btn-prime:not([data-mk323-p2p])').forEach((x) => x.classList.replace('btn-prime', 'btn-ghost'));
        }
        if (acts && !acts.querySelector('button,a')) { acts.insertAdjacentHTML('beforeend', SRC); acts.querySelector('[data-act="sources"]').addEventListener('click', () => playerAct('sources')); }
        icons();
        if (IS_TV && typeof Nav === 'object') { const f = acts && acts.querySelector('button,a'); if (f) setTimeout(() => { if (f.isConnected && !m.hidden) Nav.focus(f, true); }, 60); }
      } catch (e) { /* the message is still readable */ }
      return r;
    };
    try { window.showMsg = showMsg; } catch (e) { /* ignore */ }
  }
  // a saved outside player whose app is not installed: play here instead of ending on "did not open"
  if (typeof Handoff === 'object' && Handoff.launch) {
    const hl = Handoff.launch.bind(Handoff);
    Handoff.launch = function (p, ctx, stream) {
      if (!inApp() || !p || p.m3u || p.copy) return hl(p, ctx, stream);
      const r = hl(p, ctx, stream), t0 = Handoff.t;
      // just before the app's own "did not open" note (2.6 s): the page never lost focus, so no app took over
      setTimeout(() => {
        if (!t0 || Handoff.t !== t0 || Handoff.left || document.visibilityState === 'hidden' || Date.now() - t0 > 6000) return;
        Handoff.t = 0;
        try {
          if (!IS_TV) { CFG.extPlayers = { ...(CFG.extPlayers || {}), [PLATFORM]: 'builtin' }; saveCfg(); }
          toast('That app isn’t on this device, so this plays in the MKCinema player. Settings › Playback can change it.', 'info', 6000, 'handoff');
          P.force = false; playStream(ctx, stream);
        } catch (e) { /* the source list is still there */ }
      }, 2450);
      return r;
    };
  }
  // Settings › Torrents: in the apps the switch's note no longer points at another player
  if (typeof Desktop === 'object' && Desktop.html) {
    const dh = Desktop.html.bind(Desktop);
    Desktop.html = function () { const h = dh(); return inApp() ? h.replace('Off. Torrent sources need a debrid service or another player.', 'Off. Torrent sources need a debrid service.') : h; };
  }
  // first launch: in the apps the question is only about MKCinema's own players, never an outside app. On phones,
  // tablets and computers that leaves one player, so the step is not asked at all (TVs keep TV player / MKCinema player)
  if (inApp() && !IS_TV && typeof PlayerAsk === 'object') {
    const drop = () => { try { const i = TOUR.findIndex((x) => x.id === 'player'); if (i >= 0 && $('#tour').hidden) TOUR.splice(i, 1); } catch (e) { /* no walkthrough */ } };
    drop(); addEventListener('load', drop);
    PlayerAsk.openSolo = function () { try { Store.set(PlayerAsk.KEY, true); } catch (e) { /* ignore */ } };
  }
  if (typeof PlayerAsk === 'object' && PlayerAsk.html) {
    const ph = PlayerAsk.html.bind(PlayerAsk), pr = PlayerAsk.rec.bind(PlayerAsk);
    PlayerAsk.rec = function () { const r = pr(); return inApp() && !IS_TV ? { pick: 'builtin', why: 'MKCinema’s own player plays MKV, HEVC, HDR and every audio and subtitle track, right here.' } : r; };
    PlayerAsk.html = function () {
      const h = ph(); if (!inApp() || IS_TV) return h;
      try { const tp = document.createElement('template'); tp.innerHTML = h; tp.content.querySelectorAll('[data-pc="ext"],.pc-apps,.pc-bo').forEach((x) => x.remove());
        tp.content.querySelectorAll('[data-pc="builtin"] small').forEach((x) => { if (/MKV or HEVC/.test(x.textContent)) x.textContent = 'Plays every kind of file right here, with watch party and skip intro.'; });
        return tp.innerHTML; } catch (e) { return h; }
    };
  }
})();
