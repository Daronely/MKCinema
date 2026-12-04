
/* 3.12.4 (the owner's rule: the player never sends people to another player). The player's Settings > More tab still had
   "Open in another app" (Android app picker, .m3u playlist), and the Sound tab could say "open it in <app> to pick
   another". Both leave the player. Live TV channels keep their own outside option (http channels can't play in a
   browser at all). Rollback on a device: localStorage mkc:noXpOff=1 */
(function () {
  try { if (localStorage.getItem('mkc:noXpOff') === '1') return; } catch (e) { /* private mode */ }
  let busy = false;
  const tidy = (m) => {
    if (busy || !m) return; busy = true;
    try {
      m.querySelectorAll('[data-xp], [data-alxp]').forEach((b) => {
        let h = b.previousElementSibling; while (h && h.matches('[data-xp]')) h = h.previousElementSibling;
        if (h && h.tagName === 'H5' && !(h.nextElementSibling && !h.nextElementSibling.matches('[data-xp]') && h.nextElementSibling !== b)) h.remove();
        b.remove();
      });
      m.querySelectorAll('.al-note').forEach((p) => { const t = p.textContent, u = t.replace(/, so open it in [^.]+ to pick another/, ''); if (u !== t) p.textContent = u; });
    } catch (e) { /* menu as before */ }
    busy = false;
  };
  const init = () => { const m = document.getElementById('optMenu'); if (!m) return; new MutationObserver(() => tidy(m)).observe(m, { childList: true, subtree: true }); tidy(m); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
