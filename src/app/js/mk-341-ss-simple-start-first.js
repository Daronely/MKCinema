
/* 3.4.1 Simple start: the first-launch walkthrough is three screens (Welcome, How Home looks, Ready) and the
   Home choice (usual Home or True Minimalist mode) is made there. Skip sits in the bottom row beside Next.
   Replay from Settings or the command menu still shows the full walkthrough. Needs 3.4.0-true-minimalist. */
(() => {
  'use strict';
  if (typeof TOUR === 'undefined' || typeof window.openTour !== 'function') return;
  const q = (s, r) => (r || document).querySelector(s);
  const toured = () => { try { return !!Store.get('toured', false); } catch (e) { return true; } };
  const solo = () => typeof PlayerAsk !== 'undefined' && PlayerAsk.solo;
  const tmOn = () => typeof CFG !== 'undefined' && CFG.tmOn === true;
  let FULL = null, short = false;

  const MODE = {
    id: 'mode',
    html: () => `<div class="tw-sec ss-mode"><span class="tw-kicker">Make it yours</span><h2 class="tw-h">Choose your Home screen</h2>
      <div class="ss-opts" role="radiogroup" aria-label="Home">
        <button type="button" class="ss-opt" role="radio" data-nav data-ss="full" aria-checked="${!tmOn()}"><span class="ss-pic ss-pic-full" aria-hidden="true"><i></i><b></b><b></b><b></b><b></b><b></b><b></b><b></b><b></b></span><span class="ss-txt"><b>Rows and banner</b><small>A banner and rows of films, shows and streaming services.</small></span></button>
        <button type="button" class="ss-opt" role="radio" data-nav data-ss="tm" aria-checked="${tmOn()}"><span class="ss-pic ss-pic-tm" aria-hidden="true"><i></i><em></em><em></em><u></u></span><span class="ss-txt"><b translate="no">True Minimalist mode</b><small>One big card per group. Slide, pick and press play.</small></span></button>
      </div><p class="ss-note">You can switch any time in Settings › Appearance.</p></div>`,
    after: () => {
      document.querySelectorAll('#tourBody [data-ss]').forEach((b) => {
        b.onclick = () => {
          const on = b.dataset.ss === 'tm';
          try { setCfg('tmOn', on); } catch (e) { /* the setting stays as it was */ }
          document.querySelectorAll('#tourBody [data-ss]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
          setTimeout(() => { try { tourGo(1); } catch (e) { /* stays on this screen */ } }, 260);
        };
      });
      // TV remote: start on the current choice, not on Next
      setTimeout(() => {
        try {
          const c = q('#tourBody [data-ss][aria-checked="true"]');
          if (c && c.isConnected && typeof IS_TV !== 'undefined' && IS_TV && typeof Nav !== 'undefined') Nav.focus(c, true);
        } catch (e) { /* focus stays on Next */ }
      }, 140);
    },
  };

  function build() {
    if (!FULL) FULL = TOUR.slice();
    const f = (id) => FULL.find((t) => t.id === id);
    const list = [f('welcome'), MODE, window.MkKeyStep, f('ready')].filter(Boolean); /* 3.16 key first */
    TOUR.length = 0; list.forEach((t) => TOUR.push(t)); short = true;
  }
  function restore() { if (FULL && short) { TOUR.length = 0; FULL.forEach((t) => TOUR.push(t)); } short = false; }

  const og = window.openTour;
  let want = false;
  window.openTour = function () {
    try { if (!solo()) { if (want || !toured()) build(); else restore(); } } catch (e) { /* the usual walkthrough */ }
    return og.apply(this, arguments);
  };
  for (const k in og) try { window.openTour[k] = og[k]; } catch (e) { /* keeps the wrapper */ }

  // after the start screens end, a replay from Settings shows the full walkthrough again
  const oe = window.endTour;
  if (typeof oe === 'function') window.endTour = function () {
    const r = oe.apply(this, arguments);
    try { if (want) { want = false; localStorage.setItem('mkc:ssDone', '1'); localStorage.removeItem('mkc:ssWant'); } restore(); } catch (e) { /* fine */ }
    return r;
  };

  // a brand-new device gets the start screens once, after the language pick (which reloads the page).
  // Devices that already used MKCinema never see them.
  const LS = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return '1'; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
  // fresh = no settings before this load, and the first-open code just skipped the old walkthrough for this device
  if (window.__mkFresh === true && LS.get('mk:easyFresh') === '1' && !LS.get('mkc:ssDone')) LS.set('mkc:ssWant', '1');
  const busy = () => !!(q('#mkLangPick') || document.body.classList.contains('layer-open') || document.body.classList.contains('intro-on') || document.body.classList.contains('locked')
    || (window.MKCalm && MKCalm.busy && MKCalm.busy()) || (q('#player') && !q('#player').hidden) || /^#(party=|login=|glogin=|play\?|title\?)/.test(location.hash || '') || window.__mkHelper); // 3.12.1 helper visit
  if (LS.get('mkc:ssWant') === '1' && !LS.get('mkc:ssDone') && !/[?&](kiosk|embed)=/.test(location.search)) {
    let n = 0;
    const tryOpen = () => {
      if (LS.get('mkc:ssDone')) return;
      if (busy() || !q('#tour') || !q('#tour').hidden) { if (n++ < 120) setTimeout(tryOpen, 500); return; }
      want = true; window.openTour(0);
    };
    setTimeout(tryOpen, 900);
  }

  // chapter name in the counter
  try { if (typeof Tour240 !== 'undefined' && Tour240.CHAPTER) Tour240.CHAPTER.mode = 'Home screen'; } catch (e) { /* no label */ }

  // Skip goes to the bottom row, next to Next, where a thumb and a remote reach it
  const moveSkip = () => {
    const sk = q('#tourSkip'), nav = q('#tour .tour-nav'), nx = q('#tourNext');
    if (!sk || !nav || !nx) return;
    if (sk.parentElement !== nav) { nav.insertBefore(sk, nx); sk.classList.add('ss-skip'); }
    const bk = q('#tourBack'); if (bk && !bk.getAttribute('aria-label')) bk.setAttribute('aria-label', 'Back');
    const st = (TOUR[typeof tourIdx !== 'undefined' ? tourIdx : 0] || {}).id;
    sk.hidden = st === 'ready';
  };
  const or = window.renderTour;
  if (typeof or === 'function') window.renderTour = function () { const r = or.apply(this, arguments); try { moveSkip(); } catch (e) { /* stays at the top */ } return r; };
  moveSkip();
})();
