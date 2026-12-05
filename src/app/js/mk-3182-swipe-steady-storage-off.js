
(function () {
  // Swipe to choose opened as a small "Picking titles for you…" box and then grew into the full card (poster, title,
  // buttons) once the deck was ready, about 4 s later on a slow phone: the box jumped and its Close button moved
  // 342 px. The loading state now has the card's exact shape, so the box opens at its final size and only the poster,
  // title and buttons fill in. Rollback: localStorage mkc:swipeSteadyOff=1.
  try { if (localStorage.getItem('mkc:swipeSteadyOff') === '1') return; } catch (e) { /* storage off */ }
  if (typeof Swipe === 'undefined' || !Swipe || typeof Swipe.open !== 'function' || typeof X8 === 'undefined') return;
  Swipe.open = async function () {
    var el = X8.layer('swipe', { label: 'Swipe to choose', icon: 'layers', eyebrow: 'Swipe to choose' }); el.classList.add('sw-ov');
    var b = X8.body('swipe');
    b.innerHTML = '<div class="sw-card sw-wait" aria-busy="true"><div class="sw-poster"></div>' +
      '<div class="sw-info"><b>&nbsp;</b><div class="status-line"><span class="spin"></span>Picking titles for you…</div></div></div>' +
      '<div class="sw-acts sw-wait-hold" aria-hidden="true"><button class="ibtn sw-no" type="button" tabindex="-1"><i data-lucide="x"></i></button><button class="btn btn-ghost" type="button" tabindex="-1"><i data-lucide="info"></i>Details</button><button class="btn btn-ghost" type="button" tabindex="-1"><i data-lucide="play"></i>Play</button><button class="ibtn sw-yes" type="button" tabindex="-1"><i data-lucide="heart"></i></button></div>' +
      '<p class="tour-note sw-wait-hold" aria-hidden="true">&nbsp;</p>';
    try { if (typeof icons === 'function') icons(); } catch (e) { /* icons later */ }
    X8.open('swipe');
    this.deck = await this.build(); this.i = 0; this.paint();
  };
})();
