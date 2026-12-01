
/* 2.7.27 Exit prompt */
const ExitAsk = {
  el: null, at: 0, key: null, armed: false,
  ua: navigator.userAgent,
  // only where Back really can leave the app: the MKCinema TV app and LG webOS
  able() { return IS_TV && (/MKCinemaAndroid|MKCinemaTV|Web0S|webOS/.test(this.ua) || (/Tizen/.test(this.ua) && !!(window.tizen && tizen.application)) || !!window.MKCinemaTizenBrew); },
  tizen() { return (/Tizen/.test(this.ua) && !!(window.tizen && tizen.application)); },
  webos() { return /Web0S|webOS/.test(this.ua); },
  canQuit() { return this.webos() || this.tizen() || !!(window.MKAndroid && typeof MKAndroid.exit === 'function'); },
  hold() {
    if (!this.able()) return;
    if (!this.key) { this.key = document.createElement('i'); this.key.className = 'tv-back-key'; this.key.setAttribute('aria-hidden', 'true'); document.body.appendChild(this.key); }
    // any other element still carrying the id (a prompt, Peak, the screensaver) gives it up; back() closes those itself
    const other = $('#remote'); if (other && other !== this.key) other.removeAttribute('id');
    this.key.id = 'remote';
  },
  release() { if (this.key && this.key.id === 'remote') this.key.removeAttribute('id'); },
  // something is on screen that Back should close first
  busy() {
    if (document.fullscreenElement) return true;
    if (document.documentElement.classList.contains('ezb-menu-open')) return true;
    if (!$('#player').hidden || document.body.classList.contains('layer-open')) return true;
    if (['castLayer', 'partyLayer', 'trailer', 'tour', 'stremioImport', 'palette', 'epSheet', 'askLayer', 'tastePick', 'settings', 'addons', 'detail'].some((id) => { const e = $(`#${id}`); return e && !e.hidden; })) return true;
    if (typeof EpSheet !== 'undefined' && EpSheet.isOpen()) return true;
    if ($('.focus-ask, .sup-ask')) return true;
    if (typeof Remote !== 'undefined' && Remote.hintEl) return true;
    if (typeof Saver !== 'undefined' && Saver.isOpen) return true;
    if (typeof Peak !== 'undefined' && Peak.on) return true;
    return false;
  },
  open() {
    if (this.el) return;
    this.prevFocus = document.activeElement;
    const quit = this.canQuit();
    const t = document.createElement('div'); t.className = 'exit-ask'; t.setAttribute('role', 'alertdialog'); t.setAttribute('aria-modal', 'true'); t.setAttribute('aria-labelledby', 'exitAskT');
    t.innerHTML = `<div class="xa-card"><span class="xa-mark" aria-hidden="true">MK</span><h2 id="exitAskT">Leaving MKCinema?</h2><p>Press <b>Back</b> again to exit.</p><div class="xa-row"><button class="btn xa-stay" type="button" data-xa="stay">Keep watching</button>${quit ? '<button class="btn btn-ghost xa-quit" type="button" data-xa="quit">Exit</button>' : ''}</div></div>`;
    document.body.appendChild(t); this.el = t; this.at = Date.now();
    $('[data-xa="stay"]', t).onclick = () => this.close();
    const q = $('[data-xa="quit"]', t); if (q) q.onclick = () => this.quit();
    requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add('on')));
    Nav.focus($('[data-xa="stay"]', t));
    // a Back pressed by accident right after (a held or mashed key) only keeps the prompt; after that, Back exits
    this.armed = false; clearTimeout(this.armT); this.armT = setTimeout(() => { if (this.el === t) { this.armed = true; this.release(); } }, 700);
  },
  close() {
    const t = this.el; if (!t) return;
    this.el = null; this.armed = false; clearTimeout(this.armT); this.hold();
    t.classList.remove('on'); setTimeout(() => t.remove(), 300);
    const f = this.prevFocus; this.prevFocus = null;
    if (f && f.isConnected && f !== document.body) Nav.focus(f); else Nav.settle();
  },
  quit() {
    try { if (window.MKAndroid && typeof MKAndroid.exit === 'function') { MKAndroid.exit(); return; } } catch (e) { /* older app */ }
    try { if (window.webOSSystem && webOSSystem.close) { webOSSystem.close(); return; } } catch (e) { /* not webOS */ }
    try { if (window.tizen && tizen.application) { tizen.application.getCurrentApplication().exit(); return; } } catch (e) { /* not Samsung */ }
    window.close();
  },
  // Back from the very top: leave fullscreen, then go to Home, then ask
  root() {
    if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
    const h = $('#tabs .tab'); if (h && !h.classList.contains('on')) { h.click(); Nav.settle(); return; }
    this.open();
  },
  init() {
    if (!this.able()) return;
    this.hold();
    // whoever hands out the id from now on, the key keeps it
    const hook = tvBackHook; tvBackHook = function () { hook.apply(this, arguments); ExitAsk.armed ? ExitAsk.release() : ExitAsk.hold(); };
    const prev = back;
    back = function () {
      if (ExitAsk.el) { if (ExitAsk.armed) ExitAsk.close(); return; }
      if (!ExitAsk.busy()) { ExitAsk.root(); return; }
      return prev.apply(this, arguments);
    };
    const root = Nav.root.bind(Nav);
    Nav.root = function () { return ExitAsk.el || root(); };
    // webOS sends Back as a key; while the prompt is armed it closes the app, otherwise back() runs
    if (ExitAsk.webos() || ExitAsk.tizen()) document.addEventListener('keydown', (e) => {
      if (!(e.keyCode === 461 || e.keyCode === 10009 || e.key === 'XF86Back' || e.key === 'GoBack' || e.key === 'BrowserBack')) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (ExitAsk.el && ExitAsk.armed) { ExitAsk.quit(); return; }
      back();
    }, true);
    // the prompt never sits over a film the phone remote started
    setInterval(() => { if (ExitAsk.el && ExitAsk.busy() && !(typeof X8 !== 'undefined' && X8.top() === 'seatPick')) ExitAsk.close(); }, 1000);
  },
};
ExitAsk.init();
/* 3.0.3 tv focus stay */
/* TV remote: a redraw of the open panel can swap the highlighted button for a new copy, leaving nothing highlighted
   (the next press did nothing). The highlight goes straight to the new copy of the same button in the same panel. */
(() => {
  if (!IS_TV || !window.MutationObserver) return;
  const sigOf = (el) => ({
    id: el.id || '', tag: el.tagName,
    data: [...el.attributes].filter((x) => /^data-/.test(x.name) && !/^data-(nav|tip|axq)$/.test(x.name)).map((x) => `${x.name}=${x.value}`).join('&'),
    cls: String(el.getAttribute('class') || '').replace(/\b(nav-focus|on|active)\b/g, '').replace(/\s+/g, ' ').trim(),
    text: (el.textContent || '').trim().slice(0, 40),
  });
  const ctxOf = (root) => `${(root && root.id) || ''}|${root && root.id === 'detail' && typeof D === 'object' && D && D.meta ? D.meta.id : ''}`;
  let last = null, q = 0, fiT = 0;
  document.addEventListener('focusin', (e) => {
    const el = e.target; if (!el || el === document.body || !el.matches) return;
    try { const root = Nav.root(); if (!root || root.id === 'hud' || !root.contains(el)) { last = null; return; } let idx = -1, i = 0; for (const e of root.querySelectorAll('[data-nav], button, a[href], input, select, textarea, [tabindex="0"]')) { if (e === el) { idx = i; break; } if (!(e.disabled || e.tabIndex < 0 || e.style.visibility === 'hidden')) i++; } last = { el, root, ctx: ctxOf(root), sig: sigOf(el), idx }; } catch (err) { last = null; }
  }, true);
  const restore = () => {
    const a = document.activeElement; if (a && a !== document.body) return;
    const x = last; if (!x || x.el.isConnected) return;
    const pl = document.getElementById('player'); if (pl && !pl.hidden) return;
    let root; try { root = Nav.root(); } catch (e) { return; }
    if (root !== x.root || !root.isConnected || root.hidden || ctxOf(root) !== x.ctx) return;
    const list = Nav.items(root).filter((el) => getComputedStyle(el).visibility !== 'hidden'); if (!list.length) return;
    /* 3.5.5: each button's place in the same count focusin made; of several matches the nearest to the old place wins */
    const at = new Map(); { let i = 0; for (const e of root.querySelectorAll('[data-nav], button, a[href], input, select, textarea, [tabindex="0"]')) { if (e.disabled || e.tabIndex < 0 || e.style.visibility === 'hidden') continue; at.set(e, i); i++; } }
    const near = (arr) => { if (arr.length < 2 || x.idx < 0) return arr[0]; let best = arr[0], d = 1e9; for (const el of arr) { const q = Math.abs((at.has(el) ? at.get(el) : 1e6) - x.idx); if (q < d) { d = q; best = el; } } return best; };
    const s = x.sig, find = (f) => near(list.filter(f));
    const pick = (s.id && find((el) => el.id === s.id))
      || (s.data && find((el) => { const o = sigOf(el); return o.tag === s.tag && o.data === s.data; }))
      || find((el) => { const o = sigOf(el); return o.tag === s.tag && o.cls === s.cls && o.text === s.text; })
      || (x.idx >= 0 ? list.find((el) => at.has(el) && at.get(el) >= x.idx) || null : null) || Nav.start(root, list);
    if (pick) Nav.focus(pick, true);
  };
  new MutationObserver(() => {
    if (q || !last || last.el.isConnected) return;
    const a = document.activeElement; if (a && a !== document.body) return;
    q = requestAnimationFrame(() => { q = 0; try { restore(); } catch (e) { /* the remote's next press finds a start */ } });
  }).observe(document.body, { childList: true, subtree: true });
})();
