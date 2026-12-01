
/* 3.5.3 banner settled */
// The banner's picture must arrive where it stays. Two things moved it after it showed:
// 1. During a swipe (or the arrows) the next title's picture slides in as a "peek" that still had the old look's box
//    (whole banner, middle slice), so when the swipe ended the real picture took over in another place and size.
//    The peek now copies the banner picture's box and mask, so the hand-over is pixel for pixel the same.
// 2. The slice of a wide picture shown in a tall box (Premiere.Focus) was set only once the picture's load event ran,
//    a frame or more after it was drawn, so it slid sideways in front of you. It is now set the moment the picture is
//    put in, before anything is drawn; a picture whose slice is not known yet stays hidden until it is (at most 0.7 s),
//    and the titles either side are read ahead.
(function () {
  if (typeof Premiere === 'undefined' || !Premiere.Focus || typeof IS_TV === 'undefined' || IS_TV) return;
  const hero = document.getElementById('hero'), F = Premiere.Focus; if (!hero) return;
  const BOX = ['top', 'right', 'bottom', 'left', 'width', 'height', 'zIndex', 'borderRadius', 'maskImage', 'webkitMaskImage', 'maskSize', 'webkitMaskSize'];
  const live = () => Premiere.on() && document.documentElement.classList.contains('pv-web');
  const known = (img) => { F.load(); const u = img.currentSrc || img.src; return !u || /^data:/.test(u) || F.map.has(F.key(u)); };
  const copyBox = (peek) => {
    const bg = document.getElementById('heroBg'); if (!bg) return;
    const cs = getComputedStyle(bg); BOX.forEach((k) => { if (cs[k] != null) peek.style[k] = cs[k]; });
    const im = peek.querySelector('img'), ref = bg.querySelector('img:last-of-type');
    // fit and corners as the banner's; the slice is this title's own (set by Focus right after), never the shown title's
    if (im && ref) { const rs = getComputedStyle(ref); im.style.objectFit = rs.objectFit; im.style.objectPosition = 'center top'; im.style.borderRadius = rs.borderRadius; }
  };
  const settle = (img, isPeek) => {
    if (F.wide()) return;
    try { F.fit(img); } catch (e) { return; } // a known slice is set here, before the picture is drawn
    if (isPeek || known(img) || hero.classList.contains('mk-flung')) return;
    img.classList.add('pv-wait');
    const u = img.currentSrc || img.src; let done = false;
    const show = () => { if (done) return; done = true; try { F.fit(img); } catch (e) { /* optional */ } img.classList.remove('pv-wait'); };
    F.get(u).then(show, show); setTimeout(show, 700);
  };
  new MutationObserver((ms) => {
    if (!live()) return;
    for (const m of ms) for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      if (n.classList && n.classList.contains('mk-peek')) { copyBox(n); const im = n.querySelector('img'); if (im) settle(im, true); }
      else if (n.tagName === 'IMG' && n.parentElement && n.parentElement.id === 'heroBg') settle(n, false);
    }
  }).observe(hero, { childList: true, subtree: true });
  // the pictures either side are read ahead, so a swipe lands on a slice that is already known
  const ahead = () => { try { if (!live() || F.wide() || !S.hero || S.hero.length < 2) return; const n = S.hero.length; [1, -1, 2].forEach((d) => { const m = S.hero[(S.heroIdx + d + n) % n]; const u = m && metaBg(m); if (u) F.get(u); }); } catch (e) { /* optional */ } };
  const sh = showHero; showHero = function () { const r = sh.apply(this, arguments); setTimeout(ahead, 300); return r; };
  setTimeout(ahead, 1500);
})();
