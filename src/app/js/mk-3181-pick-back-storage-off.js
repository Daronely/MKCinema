
(function () {
  // Phones: the dropdown pickers that stand in for long rows of choices (Genre on Movies/Series/Discover, Category on
  // Music, Network pages) ignored the phone's Back button: Back went to the screen underneath and left the open
  // dropdown floating over Home. Back now closes the dropdown first, like Escape does on a computer, and the next Back
  // leaves the page as before. Same shape as the tab-row "More" fix (3.12.4). Rollback: localStorage mkc:pickBackOff=1.
  try { if (localStorage.getItem('mkc:pickBackOff') === '1') return; } catch (e) { /* storage off */ }
  if (typeof back !== 'function') return;
  var backPick = back;
  back = function () {
    var m = document.getElementById('mkPickMenu');
    if (m && m.classList.contains('in')) {
      try { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); } catch (x) { /* old engine */ }
      var n = document.getElementById('mkPickMenu');
      if (!n || !n.classList.contains('in')) return;
    }
    return backPick.apply(this, arguments);
  };
})();
