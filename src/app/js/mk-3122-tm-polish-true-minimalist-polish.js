
(() => {
  /* 3.12.2 True Minimalist polish: even tile grid and logo sizes (see the style block). Rollback: mkc:tmPolishOff=1 */
  const D = document.documentElement;
  try { if (localStorage.getItem('mkc:tmPolishOff') === '1') return; } catch (e) { /* storage off: polish stays on */ }
  D.classList.add('tm-p');
  // a logo's box from its shape: wide logos get the width, square ones the height, so all read the same size
  const fitLogo = (im) => {
    const w = im.naturalWidth, h = im.naturalHeight; if (!w || !h) return;
    const r = w / h; let lh = Math.max(13, Math.min(48, 46 / Math.pow(r, 0.4))); // % of the tile's height
    let lw = lh * r * 0.5625; // the same logo as a % of the tile's width (16:9 tile)
    if (lw > 74) { lw = 74; lh = lw / (r * 0.5625); }
    im.style.setProperty('--lh', `${lh.toFixed(1)}%`); im.style.setProperty('--lw', `${Math.max(lw, 8).toFixed(1)}%`);
  };
  // columns: as many as fit (the same on every group page of this screen, so tiles keep one size);
  // a short last row is moved to the middle (half-column tracks)
  const cols = (grid) => {
    const tiles = [...grid.querySelectorAll('.tm-tile')]; const n = tiles.length; if (!n) return;
    const W = grid.clientWidth || innerWidth; const gap = parseFloat(getComputedStyle(grid).columnGap) || 16;
    const min = W < 700 ? 150 : D.classList.contains('tv') ? 190 : Math.max(200, Math.min(300, W / 6.2));
    const c = Math.max(2, Math.floor((W + gap) / (min + gap)));
    grid.style.setProperty('--tm-c2', String(c * 2));
    tiles.forEach((t) => { t.style.gridColumn = ''; });
    const rem = n % c; if (rem) tiles[n - rem].style.gridColumn = `${c - rem + 1} / span 2`;
  };
  const lay = () => {
    const grid = document.getElementById('tmTiles'); if (!grid || !D.classList.contains('tm')) return;
    cols(grid);
    grid.querySelectorAll('.tm-tile img').forEach((im) => { if (im.complete) fitLogo(im); else im.addEventListener('load', () => fitLogo(im), { once: true }); });
  };
  const hook = () => {
    const T = window.TrueMin && TrueMin._tm; if (!T || T._p) return !!T; T._p = 1;
    const og = T.group;
    T.group = async function (g) {
      const r = await og.apply(this, arguments);
      try {
        lay();
        // coming Back from a service or studio page: the highlight returns to that tile, not the first one
        const grid = document.getElementById('tmTiles'), last = T._lt;
        if (grid && last && g && last.g === g.id && S.view === 'tmg' && (D.classList.contains('tv') || (typeof Nav !== 'undefined' && Nav.kb))) {
          const t = grid.querySelector(`[data-tmt="${last.k}"]`); if (t && typeof Nav !== 'undefined') Nav.focus(t, true);
        }
      } catch (e) { /* tiles keep the plain grid */ }
      return r;
    };
    document.addEventListener('click', (e) => { const t = e.target && e.target.closest && e.target.closest('#tmTiles .tm-tile'); if (t && T.g) T._lt = { g: T.g.id, k: t.dataset.tmt }; }, true);
    const op = T.place;
    T.place = function () { const r = op.apply(this, arguments); try { const d = document.getElementById('tmDots'); if (d) D.style.setProperty('--tm-dw', `${d.offsetWidth || 90}px`); } catch (e) { /* arrows keep their place */ } return r; };
    return true;
  };
  if (!hook()) document.addEventListener('DOMContentLoaded', hook);
  let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(lay, 120); }, { passive: true });
})();
