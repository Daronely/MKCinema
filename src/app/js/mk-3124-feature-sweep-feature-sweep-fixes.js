/* 3.12.4 feature sweep fixes (silent) */
(function () {
  'use strict';
  var off = function (k) { try { return localStorage.getItem(k) === '1'; } catch (e) { return false; } };
  // 1. Escape inside a text box (Find addons, Find a line, Library filter, sign-in boxes...): many boxes keep every key
  //    to themselves so typing never moves the page, which also swallowed Escape, so Escape did nothing on computers
  //    while the box had the cursor (Find addons opens with it). When nothing answered the Escape (no default stopped,
  //    nothing on the page changed, the text stayed), it now does what Escape does elsewhere: the box lets go and the
  //    panel closes. A box that clears itself or closes its own card first still does so. Rollback: mkc:escBoxOff=1.
  if (!off('mkc:escBoxOff') && !(typeof IS_TV !== 'undefined' && IS_TV)) {
    var typing = function (t) { return t && ((/^(INPUT|TEXTAREA)$/.test(t.tagName) && !/^(checkbox|radio|range|button|submit|color)$/.test(t.type)) || t.isContentEditable); };
    addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || e.isComposing || !typing(e.target)) return;
      var t = e.target, v0 = 'value' in t ? t.value : t.textContent, moved = false;
      var mo = new MutationObserver(function () { moved = true; });
      try { mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'class', 'style', 'open'] }); } catch (x) { /* keep */ }
      e.__mkEsc = true;
      setTimeout(function () {
        mo.disconnect();
        if (e.defaultPrevented || e.__mkEscSeen || moved) return;
        if (('value' in t ? t.value : t.textContent) !== v0 || document.activeElement !== t) return;
        try { t.blur(); back(); } catch (x) { /* nothing to close */ }
      }, 0);
    }, true);
    // the page's own Escape handling saw it: nothing to do
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') e.__mkEscSeen = true; });
  }
  // 3. Poster size (Small / Medium / Large in Settings and Layout Studio) only changed the Home rows; every poster grid
  //    (Movies, Series, Anime, Networks, Library, watchlist, studio pages) stayed the same size whatever was picked
  //    (Reddit 12-04 "changed the posters to medium but they still stay large"). Grids now follow the choice too.
  //    Medium keeps today's grid; phones already show two big columns, so Large keeps them there. Rollback: mkc:gridSizeOff=1.
  if (!off('mkc:gridSizeOff')) {
    var gs = document.createElement('style'); gs.id = 'mk-3124-grid-size';
    gs.textContent = 'html.ls-cs-s .grid:not([data-ax="landscape"]){grid-template-columns:repeat(auto-fill,minmax(118px,1fr))}' +
      'html.ls-cs-l .grid:not([data-ax="landscape"]){grid-template-columns:repeat(auto-fill,minmax(196px,1fr))}' +
      'html.tv.ls-cs-s .grid:not([data-ax="landscape"]){grid-template-columns:repeat(auto-fill,minmax(108px,1fr))}' +
      '@media (max-width:760px) and (pointer:coarse){html.ls-cs-s:not(.tv) .grid:not([data-ax="landscape"]){grid-template-columns:repeat(auto-fill,minmax(98px,1fr))}' +
      'html.ls-cs-l:not(.tv) .grid:not([data-ax="landscape"]){grid-template-columns:repeat(auto-fill,minmax(148px,1fr))}}';
    document.head.appendChild(gs);
  }
  // 4. Phones: the "More" dropdown on tab rows that do not fit (Anime, Library, Music...) ignored the phone's Back
  //    button: Back went to the previous screen underneath and left the dropdown and its shade floating over Home.
  //    Back now closes the dropdown first, like Escape does on a computer. Rollback: mkc:rfBackOff=1.
  if (!off('mkc:rfBackOff') && typeof back === 'function') {
    var backRf = back;
    back = function () {
      var m = document.getElementById('mkRfMenu');
      if (m && m.classList.contains('in')) { try { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); } catch (x) { /* old engine */ } if (!m.classList.contains('in')) return; }
      return backRf.apply(this, arguments);
    };
  }
  // 2. Toasts that ask something (Enter password for locked addons and keys, Link this device, an addon asking for
  //    permission) carry buttons, but on a TV the remote could never reach them: the remote only moves inside the
  //    page or the open panel, so the box sat in the middle of the screen until it timed out (Reddit, 12-04). On TVs
  //    the remote now goes to such a box when it appears (like the other floating questions), Left/Right move between
  //    its buttons, OK presses, Back closes it, and the highlight returns to where it was. Rollback: mkc:tvAskToastOff=1.
  //    Also: the "Another device wants to link" box ignored taps and clicks on every device (toasts let clicks through
  //    to the page, only two kinds of asking box were excepted). Rollback: mkc:dvlTapOff=1.
  if (!off('mkc:dvlTapOff')) { var st = document.createElement('style'); st.id = 'mk-3124-dvl-tap'; st.textContent = '#toasts .toast.dvl-hint{pointer-events:auto}'; document.head.appendChild(st); }
  if (!off('mkc:tvAskToastOff') && typeof IS_TV !== 'undefined' && IS_TV && typeof Nav === 'object') {
    var box = document.getElementById('toasts'), cur = null, prev = null;
    var asking = function (t) { return t && t.nodeType === 1 && t.parentNode === box && t.querySelector('button[data-nav], button'); };
    var free = function () { return document.getElementById('player').hidden && !document.body.classList.contains('layer-open') && !document.documentElement.classList.contains('ezb-menu-open'); };
    var take = function (t) {
      if (cur === t || !free()) return;
      cur = t; prev = document.activeElement;
      [].forEach.call(t.querySelectorAll('button'), function (b) { b.setAttribute('data-nav', ''); });
      if (!document.getElementById('remote')) { t.id = 'remote'; t.dataset.mkRemote = '1'; } // the TV app hands Back to the page while #remote shows
      try { Nav.focus(t.querySelector('button'), true); } catch (e) { /* keep */ }
    };
    var giveBack = function () {
      if (!cur) return; var t = cur; cur = null;
      if (t.dataset.mkRemote) { t.removeAttribute('id'); delete t.dataset.mkRemote; }
      var p = prev; prev = null;
      setTimeout(function () { try { if (p && p.isConnected && p.getClientRects().length) Nav.focus(p, true); else Nav.settle(); } catch (e) { /* keep */ } }, 30);
    };
    new MutationObserver(function (ms) {
      ms.forEach(function (m) { [].forEach.call(m.addedNodes, function (n) { if (asking(n)) setTimeout(function () { if (n.isConnected) take(n); }, 120); });
        [].forEach.call(m.removedNodes, function (n) { if (n === cur) giveBack(); }); });
    }).observe(box, { childList: true });
    var root0 = Nav.root;
    Nav.root = function () { if (cur && cur.isConnected && cur.contains(document.activeElement)) return cur; return root0.apply(this, arguments); };
    var back0 = back;
    back = function () { if (cur && cur.isConnected && cur.contains(document.activeElement)) { var t = cur; t.remove(); giveBack(); return; } return back0.apply(this, arguments); };
  }
})();
