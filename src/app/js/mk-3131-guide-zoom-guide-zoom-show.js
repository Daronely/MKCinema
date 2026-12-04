/* 3.13.1 guide zoom: show 2, 3, 4 or 6 hours of the Live TV guide at once (button next to Earlier / Now / Later).
   Saved per device in localStorage mkc:epgHours. Rollback: localStorage mkc:gzOff=1 (always 3 hours, no button). */
window.MkEpgH = function () {
  try { if (localStorage.getItem('mkc:gzOff') === '1') return 3; const h = +localStorage.getItem('mkc:epgHours'); return h === 2 || h === 4 || h === 6 ? h : 3; } catch (e) { return 3; }
};
window.MkEpgZoom = function (bar, C) {
  try { if (localStorage.getItem('mkc:gzOff') === '1') return; } catch (e) { /* stay on */ }
  if (!bar || bar.querySelector('.lt-zoom')) return;
  const g = bar.querySelector('.lt-time'); if (!g) return;
  const b = document.createElement('button'); b.className = 'btn btn-ghost btn-sm lt-zoom'; b.type = 'button'; b.setAttribute('data-nav', '');
  const paint = () => { const h = MkEpgH(); b.innerHTML = `<i data-lucide="clock"></i><span>${h} h</span>`; b.setAttribute('aria-label', `${h} hours shown`); b.title = `${h} hours shown`; try { icons(); } catch (e) { /* icons later */ } };
  paint(); g.appendChild(b);
  b.addEventListener('click', () => {
    const L = [2, 3, 4, 6], h = L[(L.indexOf(MkEpgH()) + 1) % L.length];
    try { localStorage.setItem('mkc:epgHours', String(h)); } catch (e) { /* this time only */ }
    try { Usage.add('feat', `epg_hours:${h}`); } catch (e) { /* counts off */ }
    paint(); C._more = 0;
    const sc = document.querySelector('#epg .epg-scroll'); if (sc) sc.scrollLeft = 0;
    Promise.resolve(C.renderGuide()).then(() => { const n = document.querySelector('#epg .lt-zoom'); if (n && typeof IS_TV !== 'undefined' && IS_TV) { try { Nav.focus(n, true); } catch (e) { n.focus(); } } });
  });
};
