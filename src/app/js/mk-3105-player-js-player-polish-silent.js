
/* 3.10.5 player polish (silent). Rollback: localStorage mkc:pp3105=0
   1) (TV Back with the controls showing did nothing: same cause found here, fixed by 3.10.5-tv-remote.)
   2) Skip intro / Watch intro / Skip ending sat at a fixed height over the end time ("Ends at") and, on phones held
      upright, over the seek bar. It now rises above them while the controls show and returns when they hide.
   3) Phones held sideways: the film name ran under the -10 s / play / +10 s buttons. It now ends before them (ellipsis).
   4) Android TV app, MKCinema player: a file whose languages this player can't read offered no way to change language.
      The Audio list now has "Choose the language": MKCinema’s own Android player (inside the app) opens at the same spot and lists every language, switching in place.
   5) Problem counts: a picture covered by the player's own "Last time" card or by a panel the person opened is not
      counted as err:native_covered; err:sound_no_picture gets a detail key (:native|web:nopic|hidden:<film type>). */
(() => {
  try { if (localStorage.getItem('mkc:pp3105') === '0') return; } catch (e) { /* storage off: run */ }
  const $q = (s) => document.querySelector(s);
  const tvApp = () => { try { return typeof IS_TV !== 'undefined' && IS_TV && !!(window.MKAndroid && typeof MKAndroid.play === 'function'); } catch (e) { return false; } };
  const init = () => {
    const player = $q('#player'), hud = $q('#hud'); if (!player || !hud) return;
    /* 1) TV Back that hides the controls: fixed by 3.10.5-tv-remote (same cause), so not repeated here */
    /* ---- 2) Skip button above the end time and seek bar; 3) film name before the centre buttons ---- */
    const vis = (e) => !!(e && e.getClientRects().length && !e.closest('[hidden]') && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.05);
    let raf = 0; const TR = (() => { try { return CSS.supports('translate', '0 1px'); } catch (e) { return false; } })();
    const fit = () => {
      raf = 0;
      if (player.hidden) return;
      const sk = $q('#skipBtn'), awake = !hud.classList.contains('idle');
      if (sk) {
        let up = 0;
        if (awake && !sk.hidden) {
          // where the button sits without any lift (offsets ignore transforms, so a lift still moving doesn't matter)
          const op = sk.offsetParent; if (!op) return;
          const pr = op.getBoundingClientRect(), r = { left: pr.left + sk.offsetLeft, right: pr.left + sk.offsetLeft + sk.offsetWidth, height: sk.offsetHeight };
          const B0 = pr.top + sk.offsetTop + sk.offsetHeight;
          // what the button must clear: the words themselves (a title line is wider than its text), the end time, the seek bar
          const boxes = [];
          for (const q of ['#rxInfo .hud-title h3', '#rxInfo .hud-title p', '#rxEnds', '#mkPbdg', '#pxSeekRow', '#seek']) {
            const e = $q(q); if (!vis(e)) continue;
            let o = e.getBoundingClientRect();
            if (/^(H3|P)$/.test(e.tagName)) { try { const g = document.createRange(); g.selectNodeContents(e); const t = g.getBoundingClientRect(); if (t.width) o = { left: o.left, right: Math.min(o.right, t.right), top: o.top, bottom: o.bottom }; } catch (x) { /* box */ } }
            boxes.push(o);
          }
          for (let k = 0; k < 4; k++) { // rising above one row can meet the row above it
            const B = B0 - up, T = B - r.height; let more = 0;
            for (const o of boxes) if (o.right > r.left + 2 && o.left < r.right - 2 && o.bottom > T + 2 && o.top < B - 2) more = Math.max(more, B - o.top + 10);
            if (!more) break; up += more;
          }
          up = Math.min(up, innerHeight * 0.4);
          // 3.23: on short screens held sideways (568x320) that lift put the button on the +10 s button. It stops below
          // the middle buttons (where they come to rest after their own rise) and the end time steps aside under it.
          let low = false;
          const mid = $q('#hudMid');
          if (up && mid && mid.getClientRects().length && getComputedStyle(mid).visibility !== 'hidden') {
            const ty = (v) => { const n = String(v || '').trim().split(/\s+/); return n.length > 1 ? parseFloat(n[1]) || 0 : 0; };
            const adj = TR ? ty(mid.style.translate) - ty(getComputedStyle(mid).translate) : 0;
            let mb = -Infinity;
            for (const e of mid.children) { if (!e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') continue; const m = e.getBoundingClientRect(); if (m.right > r.left - 8 && m.left < r.right + 8) mb = Math.max(mb, m.bottom + adj); }
            if (mb > -Infinity && B0 - up - r.height < mb + 8) { up = Math.max(0, B0 - r.height - mb - 8); low = true; }
          }
          document.documentElement.classList.toggle('mk-skip-low', low);
        } else document.documentElement.classList.remove('mk-skip-low');
        // the separate translate property: the button's own entrance animation (transform) can't override it
        if (TR) { const want = up ? `0px ${-Math.round(up)}px` : ''; if (sk.style.translate !== want) sk.style.translate = want; }
        else { const want = up ? `translateY(${-Math.round(up)}px)` : ''; if (sk.style.transform !== want) sk.style.transform = want; }
      }
      const t = $q('#rxInfo .hud-title'), mid = $q('#pmBack');
      if (t) {
        let mw = '';
        if (awake && vis(mid) && innerWidth > innerHeight) {
          const a = t.getBoundingClientRect(), m = mid.getBoundingClientRect();
          // measure the name at full width only when it is already capped (an extra layout otherwise)
          const prev = t.style.maxWidth; let full = a; if (prev) { t.style.maxWidth = ''; full = t.getBoundingClientRect(); t.style.maxWidth = prev; }
          if (full.top < m.bottom && full.bottom > m.top && full.right > m.left - 12) mw = `${Math.max(120, Math.floor(m.left - 14 - a.left))}px`;
        }
        if (t.style.maxWidth !== mw) t.style.maxWidth = mw;
      }
    };
    // the player re-sets classes that are already there (classList.remove of an absent class still reports a change)
    const real = (ms) => !Array.isArray(ms) || ms.some((m) => m.type !== 'attributes' || m.oldValue !== m.target.getAttribute(m.attributeName));
    const later = (ms) => { if (!raf && real(ms)) raf = requestAnimationFrame(fit); };
    new MutationObserver(later).observe(hud, { attributes: true, attributeOldValue: true, attributeFilter: ['class'] });
    const sk = $q('#skipBtn'); if (sk) new MutationObserver(later).observe(sk, { attributes: true, attributeOldValue: true, attributeFilter: ['hidden', 'class'], childList: true, subtree: true });
    new MutationObserver(later).observe(player, { attributes: true, attributeOldValue: true, attributeFilter: ['hidden', 'class'] });
    const ends = $q('#rxEnds'); if (ends) new MutationObserver(later).observe(ends, { childList: true, characterData: true, subtree: true });
    // the middle buttons rise and fall on their own (3.12.1 player HUD): the Skip button follows where they come to rest
    const hm = $q('#hudMid'); if (hm) new MutationObserver(later).observe(hm, { attributes: true, attributeOldValue: true, attributeFilter: ['style'] });
    addEventListener('resize', later);
    /* ---- 7) the page under the player rests: no looping animations, no poster checks until it shows again ---- */
    const onOff = () => { const on = !player.hidden; document.body.classList.toggle('mk-pp-on', on); if (!on && pendSweep) { pendSweep = false; try { PhoneImgs.sweep(); } catch (e) { /* posters load on scroll */ } } };
    let pendSweep = false;
    new MutationObserver(onOff).observe(player, { attributes: true, attributeFilter: ['hidden'] }); onOff();
    if (typeof PhoneImgs !== 'undefined' && PhoneImgs.sweep) {
      const sw0 = PhoneImgs.sweep.bind(PhoneImgs);
      PhoneImgs.sweep = function () { if (!player.hidden && document.body.classList.contains('layer-open')) { pendSweep = true; return; } return sw0.apply(this, arguments); };
    }
    /* ---- 4) TV app: change language in MKCinema’s own Android player (same app), at the same spot ---- */
    if (typeof AvTracks !== 'undefined' && typeof TvPlayer !== 'undefined') {
      const h0 = AvTracks.html.bind(AvTracks), ph0 = TvPlayer.phone.bind(TvPlayer);
      AvTracks.html = function () {
        const out = h0(), s = P.stream;
        try {
          if (!tvApp() || typeof out !== 'string' || !s || s._local || s.ytId || s._avNative || s._noNative || s._mkFell || /data-avaudio|data-avnative|data-mkapick|data-mkalt|spin/.test(out)) return out;
          if (window.MkNative && MkNative.active) return out;
          const st = typeof AudioLang !== 'undefined' ? AudioLang.info.get(s) : null;
          if (st && st.tracks && st.tracks.length === 1) return out; // one language: nothing to choose
          return `<button type="button" class="on av-fixed" tabindex="-1"><i data-lucide="audio-lines"></i>This copy’s audio</button><button type="button" data-avnative><i data-lucide="languages"></i>Choose the language</button><p class="av-note">This host doesn’t let the MKCinema player read the file’s languages, so MKCinema’s Android player opens at this moment and lists every language in the file.</p>`;
        } catch (e) { return out; }
      };
      TvPlayer.phone = function (stream) {
        try { if (stream && stream._avNative && !stream._noNative && !stream._local && stream.url && tvApp()) return true; } catch (e) { /* usual rule */ }
        return ph0.apply(this, arguments);
      };
    }
    /* ---- 5) clearer problem counts ---- */
    if (typeof Health !== 'undefined') {
      const c0 = Health.covered.bind(Health);
      const OWN = ['#lastTime', '.x8-layer', '#castLayer', '#partyLayer', '#settings', '#addons', '#detail', '#askLayer', '#epSheet', '#palette', '#tour', '#rcLayer', '.exit-ask'];
      Health.covered = function () { try { if (OWN.some((q) => { const e = $q(q); return e && !e.hidden && e.getClientRects().length; })) return false; } catch (e) { /* usual check */ } return c0(); };
      const a0 = Health.add.bind(Health);
      Health.add = function (k, max) {
        const r = a0(k, max);
        if (k === 'err:sound_no_picture') {
          try {
            const v = document.getElementById('video'), nat = document.documentElement.classList.contains('mk-native-on');
            const why = v && v.readyState >= 2 && !v.videoWidth ? 'nopic' : 'hidden';
            const ty = String(((P.ctx || {}).meta || {}).type || 'x').replace(/[^a-z]/gi, '').slice(0, 12) || 'x';
            a0(`err:sound_no_picture:${nat ? 'native' : 'web'}:${why}:${ty}`, 20);
          } catch (e) { /* plain count kept */ }
        }
        return r;
      };
    }
    /* ---- 9) film error screens in a browser: no more "open it in VLC". The built-in player is the player, so the screen
       says what happened and offers the in-app ways out (next source, the source list, try again). Same words as the
       MKCinema apps already show (3.2.3, translated); the apps keep their own handling. ---- */
    if (typeof showMsg === 'function') {
      const inApp = () => { try { return !!(window.MKAndroid || (window.MKDesktop && MKDesktop.player) || (typeof MkNative !== 'undefined' && MkNative.bridge())); } catch (e) { return false; } };
      const OUT = 'a[data-ext],[data-m3u],[data-copy],.store-row,.store-badge,.mk-pick-note,a[href^="intent:"],a[href^="magnet:"],a[href^="vlc"],[data-vlcmac]';
      const NONE = 'MKCinema tried every source it could, and none of them would start right now. Their files may be offline, or your service may still be preparing them. Try again in a minute, or pick another source.';
      const FMT = 'This file’s picture or sound format won’t play in this player.';
      const SRC = '<button class="btn btn-ghost" type="button" data-act="sources"><i data-lucide="layers"></i>Sources</button>';
      const sm = showMsg;
      showMsg = function (title, body, actions = '') {
        let t = title, b = body, a = actions, hit = true;
        try {
          if (inApp()) hit = false;
          else if (title === 'None of the sources would start') b = NONE;
          else if (title === 'This stream would not play here') { t = 'This source failed to load'; b = 'Its file may be offline or damaged. Try the next source, or pick another one from the list.'; }
          else if (title === 'Your browser cannot decode this file') { t = 'This file won’t play here'; b = FMT; }
          else if (title === 'Safari can’t play this file') { t = 'This file won’t play here'; b = FMT; if (!/data-act="sources"/.test(a)) a = SRC + a; }
          else if (title === 'These sources won’t play in Safari') { t = 'None of the sources would start'; b = NONE; }
          else hit = false;
        } catch (e) { hit = false; t = title; b = body; a = actions; }
        const r = sm.call(this, t, b, a);
        if (hit) {
          try {
            const m = $q('#pMsg'); if (m) m.querySelectorAll(OUT).forEach((x) => x.remove());
            const acts = m && m.querySelector('.actions');
            // a screen left with no way forward gets the source list
            if (acts && !acts.querySelector('button,a')) { acts.insertAdjacentHTML('beforeend', SRC); acts.lastElementChild.addEventListener('click', () => { try { playerAct('sources'); } catch (e) { /* list is a tap away */ } }); }
            if (acts && !acts.querySelector('.btn-prime')) { const f = acts.querySelector('[data-act="sources"],[data-act="next-src"],#pfRetry'); if (f) f.classList.replace('btn-ghost', 'btn-prime'); }
            try { icons(); } catch (e) { /* icons later */ }
          } catch (e) { /* the message is still readable */ }
        }
        return r;
      };
      try { window.showMsg = showMsg; } catch (e) { /* ignore */ }
    }
  };
  if (document.readyState === 'complete') init(); else addEventListener('load', () => setTimeout(init, 0));
})();
