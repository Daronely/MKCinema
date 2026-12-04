
(function () {
  'use strict';
  var off = false; try { off = localStorage.getItem('mkc:plCoverOff') === '1'; } catch (e) { /* storage off */ }
  var de = document.documentElement, pl = document.getElementById('player');
  if (off || !pl || !window.MutationObserver) return;
  var t = 0;
  function show() { clearTimeout(t); if (de.classList.contains('mk-pl-cover')) de.classList.remove('mk-pl-cover'); }
  function sync() {
    if (pl.hidden) { show(); return; }
    clearTimeout(t);
    // after the player has faded in, and never while the browser's own picture-in-picture window shows the film
    t = setTimeout(function () { if (!pl.hidden && !document.pictureInPictureElement && !de.classList.contains('mk-pl-cover')) de.classList.add('mk-pl-cover'); }, 700);
  }
  new MutationObserver(sync).observe(pl, { attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('enterpictureinpicture', show, true);
  // Back and every other way out: the page is shown before the player closes, so focus can return to the tile it came from
  if (typeof closePlayer === 'function') { var cp = closePlayer; closePlayer = function () { show(); return cp.apply(this, arguments); }; }
  sync();
})();
