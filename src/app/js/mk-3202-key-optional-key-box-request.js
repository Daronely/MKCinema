
/* 3.20.2 key box on request: the first-start "Have a debrid account?" screen no longer opens with a password box
   (Reddit 12-05: "could it just be an option if needed instead of being there on startup"). The box and the service
   buttons appear only after "Add my debrid key"; Next stays the default. Every device. Rollback: mkc:kfAskOff=1. */
(() => {
  'use strict';
  const S0 = window.MkKeyStep; if (!S0 || S0._ask) return;
  try { if (localStorage.getItem('mkc:kfAskOff') === '1') return; } catch (e) {}
  S0._ask = 1;
  const h0 = S0.html, a0 = S0.after; let want = false;
  const has = () => { try { return !!Vault.service(); } catch (e) { return false; } };
  S0.html = function () {
    if (want || has()) return h0.apply(this, arguments);
    return `<div class="tw-sec kf-sec"><span class="tw-kicker">Your sources</span><h2 class="tw-h">Have a debrid account?</h2>
      <p class="kf-lede">Only if you use one. Add your key and films already in your account play from their title pages. You can also do it later in Settings › Debrid.</p>
      <div class="kf-row"><button type="button" class="btn btn-ghost" data-nav id="kfWant"><i data-lucide="key-round"></i>Add my debrid key</button></div>
      <p class="ss-note">No debrid account? Press Next. Addons, your own files and media servers work too.</p></div>`;
  };
  S0.after = function () {
    if (want || has()) return a0.apply(this, arguments);
    const b = document.querySelector('#kfWant');
    if (b) b.onclick = () => { want = true; try { Usage.feat && Usage.feat('keyfirst:want'); } catch (e) {} try { renderTour(); } catch (e) {} };
    setTimeout(() => { const n = document.querySelector('#tourNext'); if (n && n.isConnected && typeof IS_TV !== 'undefined' && IS_TV) try { Nav.focus(n, true); } catch (e) {} }, 140);
  };
})();
