
(() => {
  // a swipe anywhere on the True Minimalist Home turns the carousel, not only on a card (#tmCar handles its own)
  let x0 = null, y0 = 0, id = -1;
  const home = (t) => t && t.closest && t.closest('#tmHome');
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || !e.isPrimary) return; const t = e.target;
    if (!home(t) || t.closest('#tmCar,button,a,input,select,textarea')) return;
    x0 = e.clientX; y0 = e.clientY; id = e.pointerId;
  }, { passive: true });
  const end = (e) => {
    if (x0 == null || e.pointerId !== id) return; const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
    if (e.type !== 'pointerup' || !document.documentElement.classList.contains('tm-v-home')) return;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { const b = document.querySelector(dx < 0 ? '#tmHome .tm-arr-r' : '#tmHome .tm-arr-l'); if (b) b.click(); }
  };
  document.addEventListener('pointerup', end, { passive: true });
  document.addEventListener('pointercancel', end, { passive: true });
})();
