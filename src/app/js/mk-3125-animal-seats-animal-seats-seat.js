
/* 3.12.5 Animal seats: the seat pictures are a set of MKCinema's own 3D animal and creature portraits (image files in
   av/, two sizes), no people. Old saved picks keep working: a person portrait ("p:...") or an old drawn critter
   ("c:...") shows as an animal picked from that code, so every device agrees without saving anything. "Your profile
   photo", "Picture from a link" and the letter stay as the user's own choice (nothing is uploaded anywhere).
   Rollback: localStorage mkc:avOld=1. */
(function () {
  try { if (localStorage.getItem('mkc:avOld') === '1') return; } catch (e) { /* storage off */ }
  if (typeof SeatArt === 'undefined' || typeof Seats === 'undefined') return;
  const A = ['fox', 'panda', 'redpanda', 'owl', 'tiger', 'koala', 'lion', 'penguin', 'bunny', 'cat', 'corgi', 'raccoon',
    'otter', 'sloth', 'frog', 'monkey', 'bear', 'elephant', 'hedgehog', 'dragon', 'robot', 'alien', 'octopus', 'cloud'];
  // added later: shown in the picker, but old picks and never-chosen seats keep mapping into the first 24 (A),
  // so nobody's picture changes
  const ALL = A.concat(['capybara', 'axolotl', 'wolf', 'giraffe', 'shark', 'snowleopard', 'polarbear', 'fawn', 'squirrel',
    'seal', 'parrot', 'turtle']);
  const OLD = { fox: 'fox', cat: 'cat', bot: 'robot', owl: 'owl', bear: 'bear', astro: 'alien' };
  const hash = (t) => [...String(t)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const name = (code) => {
    code = String(code || '');
    if (code.startsWith('a:')) { const n = code.slice(2); return ALL.includes(n) ? n : A[hash(n) % A.length]; }
    if (code.startsWith('c:')) return OLD[code.slice(2)] || A[hash(code) % A.length];
    return A[hash(code) % A.length]; // a person portrait: same animal on every device
  };
  const BIG = 320, SMALL = 128;
  SeatArt.ANIMALS = ALL;
  SeatArt.animal = (code) => `a:${name(code)}`;
  SeatArt.SET.length = 0; ALL.forEach((n) => SeatArt.SET.push(`a:${n}`));
  SeatArt.random = function () { return `a:${ALL[Math.floor(Math.random() * ALL.length)]}`; };
  SeatArt.valid = function (code) { return /^a:[a-z]+$/.test(String(code || '')); };
  // big = the Who's watching tiles and the seat's own picture; everything else (lists, chips, rows) takes the small file
  SeatArt.svg = function (code, big) {
    const n = name(code), sz = big ? BIG : SMALL;
    return `<img class="seat-pic" src="av/${n}-${sz}.webp" alt="" width="${sz}" height="${sz}" decoding="async" loading="lazy" draggable="false">`;
  };
  const artOf = Seats.artOf;
  Seats.artOf = function (s) {
    const av = (s && s.av) || '';
    if (/^[pca]:/.test(av)) return SeatArt.animal(av);
    const a = artOf.call(this, s);
    if (a === 'letter' || a === 'photo' || /^url:/.test(a)) return a;
    return `a:${A[hash((s && s.id) || 'main') % A.length]}`; // never chose: an animal picked from the seat id
  };
  const avatar = Seats.avatar;
  Seats.avatar = function (s, lg, force) {
    let a = force || this.artOf(s);
    if (/^[pca]:/.test(a)) {
      a = SeatArt.animal(a);
      const cls = `seat-av${lg ? ' lg' : ''}${s.kids ? ' kids' : ''}`;
      return `<span class="${cls} art">${SeatArt.svg(a, lg)}</span>`;
    }
    return avatar.call(this, s, lg, a);
  };
  Seats.freshArt = function () {
    const used = new Set(this.all().map((x) => this.artOf(x))), free = SeatArt.SET.filter((c) => !used.has(c));
    return free.length ? free[Math.floor(Math.random() * free.length)] : SeatArt.random();
  };
  // a seat still saved as a person keeps working, but the editor shows it as its animal (and saves that on Save)
  const edit = Seats.edit;
  Seats.edit = function (id) {
    if (id != null) { const s = this.all().find((x) => x.id === id); if (s && /^[pc]:/.test(s.av || '')) { s.av = SeatArt.animal(s.av); } }
    return edit.call(this, id);
  };
  try { if (typeof Account !== 'undefined' && Account.chip) Account.chip(); } catch (e) { /* signed out */ }
  // a seat picture that cannot load (first visit offline) leaves the seat's coloured tile, not a broken image
  document.addEventListener('error', (e) => { const t = e.target; if (t && t.classList && t.classList.contains('seat-pic')) t.style.visibility = 'hidden'; }, true);
})();
/* Empty screens: the small icon above "Couldn't load", "No live TV source", "Your cloud is empty" and the like
   becomes a picture of one of the characters (es/*.webp, 360 px, edges fade into the page). Lock screens keep
   their icon. If the picture cannot load, the icon comes back. Rollback: localStorage mkc:esOld=1. */
(function () {
  try { if (localStorage.getItem('mkc:esOld') === '1') return; } catch (e) { /* storage off */ }
  const PIC = { 'cloud-off': 'offline', 'alert-triangle': 'wrong', 'radio-tower': 'livetv', layers: 'caughtup',
    cloud: 'cloud', 'calendar-days': 'calendar', trophy: 'sports', library: 'search' };
  const live = document.getElementsByClassName('empty-state');
  const fix = () => {
    for (let k = 0; k < live.length; k++) {
      const box = live[k];
      if (box.getAttribute('data-es') === '1') continue;
      let ic = null;
      for (let c = box.firstElementChild; c; c = c.nextElementSibling) if (c.hasAttribute('data-lucide')) { ic = c; break; }
      if (!ic) continue;
      const n = PIC[ic.getAttribute('data-lucide')];
      box.setAttribute('data-es', '1');
      if (!n) continue;
      const img = new Image();
      img.className = 'es-pic'; img.alt = ''; img.width = 360; img.height = 360; img.decoding = 'async'; img.draggable = false;
      img.onerror = () => { if (img.parentNode) img.parentNode.replaceChild(ic, img); };
      img.src = `es/${n}.webp`;
      ic.parentNode.replaceChild(img, ic);
    }
  };
  let queued = false;
  const later = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; fix(); }); };
  // cheap: only looks when something was added and an empty screen exists at all
  new MutationObserver(() => { if (live.length) later(); }).observe(document.body, { childList: true, subtree: true });
  fix();
  // keep the two pictures that show when the connection is down ready for that moment
  const warm = () => { ['offline', 'wrong'].forEach((n) => { try { fetch(`es/${n}.webp`).catch(() => {}); } catch (e) { /* old engine */ } }); };
  const wl1 = () => { if (window.requestIdleCallback) requestIdleCallback(warm, { timeout: 20000 }); else setTimeout(warm, 8000); };
  /*mk-321-fb*/ if (window.MkRow1 && !MkRow1.ok('esWarmLate')) MkRow1.then(wl1); else wl1();
})();
