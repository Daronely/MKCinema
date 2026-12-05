
/* 3.20.1 TV picture memory. On TV boxes with 1.5-2 GB the app was closed for low memory mostly on Home, with
   100-200+ MB of loaded pictures. Pictures nobody can see are let go here (src back to the lazy loader's blank
   placeholder, the address kept in data-lsrc) and the existing lazy loader brings them back before they come near.
   TVs only. Rollback, one device: mkc:tvImgFarOff=1 (far rows), mkc:tvImgDetailOff=1 (closed title page),
   mkc:tvImgTrimOff=1 (low-memory signal). */
(function () {
  'use strict';
  if (typeof IS_TV === 'undefined' || !IS_TV || typeof PhoneImgs === 'undefined' || !PhoneImgs.on || !PhoneImgs.BLANK) return;
  var flag = function (k) { try { return localStorage.getItem(k) === '1'; } catch (e) { return false; } };
  var offFar = flag('mkc:tvImgFarOff'), offDet = flag('mkc:tvImgDetailOff'), offTrim = flag('mkc:tvImgTrimOff');
  if (offFar && offDet && offTrim) return;
  var B = PhoneImgs.BLANK, parked = 0;
  // let one picture go; the address goes where the lazy loader looks for it
  var park = function (im) {
    var u = im.getAttribute('src');
    if (!u || u === B || u.indexOf('data:') === 0 || im.hasAttribute('srcset') || im.hasAttribute('data-lsrc') || !im.complete) return 0;
    im.setAttribute('data-lsrc', u); im.setAttribute('data-mkpark', '1'); im.src = B; parked++; return 1;
  };
  var unpark = function (im) { var u = im.getAttribute('data-lsrc'); im.removeAttribute('data-mkpark'); if (!u) return; im.removeAttribute('data-lsrc'); im.src = u; };
  // rows: pictures in rails whose row is away from the screen by more than `up` screens above / `down` below
  var parkRails = function (up, down) {
    var H = innerHeight, rails = document.querySelectorAll('#app .rail'), n = 0, i, j, r, b, ims;
    for (i = 0; i < rails.length; i++) {
      r = rails[i]; b = r.getBoundingClientRect();
      if (!b.height || (b.bottom > -H * up && b.top < H * down)) continue;
      ims = r.getElementsByTagName('img');
      for (j = 0; j < ims.length; j++) n += park(ims[j]);
      // the lazy loader watches this rail from now on, so the pictures come back as it nears
      if (ims.length && PhoneImgs.rails && !PhoneImgs.rails.has(r)) for (j = 0; j < ims.length; j++) if (ims[j].hasAttribute('data-mkpark')) { PhoneImgs.watch(ims[j]); break; }
    }
    return n;
  };
  // the lazy loader wakes rails on scroll; a remote press also asks it, in case the rows move without scrolling
  var kt = 0;
  document.addEventListener('keydown', function () {
    if (!parked) return;
    clearTimeout(kt); kt = setTimeout(function () { try { PhoneImgs.sweep(); } catch (e) { /* optional */ } }, 60);
  }, true);
  // 1. far rows, once the remote has been quiet (MkIdle: 2.5 s quiet, idle time)
  if (!offFar) {
    var queued = false, ft = 0;
    var far = function () { queued = false; if (document.hidden) return; try { parkRails(3.5, 4.5); } catch (e) { /* optional */ } };
    var soon = function () {
      if (queued) return; queued = true;
      clearTimeout(ft); ft = setTimeout(function () { if (window.MkIdle) MkIdle(far); else far(); }, 1500);
    };
    addEventListener('scroll', soon, { passive: true, capture: true });
    document.addEventListener('keydown', soon, true);
  }
  // 2. the title page, while it is closed
  var det = document.getElementById('detail');
  if (!offDet && det && window.MutationObserver) {
    var dt = 0;
    var parkDet = function () { if (!det.hidden) return; var ims = det.getElementsByTagName('img'); for (var i = 0; i < ims.length; i++) park(ims[i]); };
    new MutationObserver(function () {
      clearTimeout(dt);
      if (det.hidden) { dt = setTimeout(parkDet, 1500); return; }
      // shown again: every picture back before the next frame
      var ims = det.querySelectorAll('img[data-mkpark]'); for (var i = 0; i < ims.length; i++) unpark(ims[i]);
    }).observe(det, { attributes: true, attributeFilter: ['hidden'] });
  }
  // 3. Android: memory running low (10) or critical (15), or the app is in the background (20+)
  if (!offTrim) {
    var prev = window.MkTrim;
    window.MkTrim = function (lv) {
      var r; try { if (typeof prev === 'function') r = prev(lv); } catch (e) { /* counting is optional */ }
      if ((Number(lv) | 0) >= 10) setTimeout(function () {
        try { parkRails(1, 2); } catch (e) { /* optional */ }
        try { if (det && det.hidden) { var ims = det.getElementsByTagName('img'); for (var i = 0; i < ims.length; i++) park(ims[i]); } } catch (e) { /* optional */ }
      }, 0);
      return r;
    };
  }
})();
