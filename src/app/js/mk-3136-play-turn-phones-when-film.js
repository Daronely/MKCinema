
/* 3.13.6 phones: when a film opens, the player stays black until the phone has turned sideways (2.93.5), for up to
   1.4 s when the phone does not turn (rotation locked, slow devices). The film often starts sooner, so its sound
   played over a black screen. Once the film is really playing (time moving, sound on) the picture now shows at once,
   straight from black; a phone that turns later still re-draws sideways as before. Rollback: localStorage mkc:turnPlayOff=1 */
(function () {
  try { if (localStorage.getItem('mkc:turnPlayOff') === '1') return; } catch (e) { /* private mode */ }
  const R = document.documentElement;
  let last = -1, t = 0;
  // straight to the picture (no fade): the screen is black, so a cut from black is clean, and a fade would keep the
  // picture faint while the sound already plays on a busy phone
  const show = () => {
    if (!R.classList.contains('mk-turn')) return;
    R.classList.remove('mk-turn', 'mk-turn-in');
    try { Health.add('note:turn_play', 5); } catch (e) { /* no counts */ }
  };
  const check = (e) => {
    const v = document.getElementById('video');
    if (!v || !R.classList.contains('mk-turn')) { last = -1; return; }
    const sounding = !v.paused && !v.muted && v.volume > 0;
    if (!sounding) { last = -1; return; }
    if (e && e.type === 'playing') { show(); return; } // the sound starts now
    if (last >= 0 && v.currentTime > last + 0.05) { show(); } // a moment for a turn that is finishing
    last = v.currentTime;
  };
  // while the player waits black, look every 60 ms (timeupdate only comes every 250 ms)
  let iv = 0;
  const watch = () => { const on = R.classList.contains('mk-turn'); if (on && !iv) { last = -1; iv = setInterval(check, 60); } else if (!on && iv) { clearInterval(iv); iv = 0; clearTimeout(t); t = 0; } };
  const init = () => { const v = document.getElementById('video'); if (!v) return; ['playing', 'timeupdate'].forEach((e) => v.addEventListener(e, check)); new MutationObserver(watch).observe(R, { attributes: true, attributeFilter: ['class'] }); watch(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
