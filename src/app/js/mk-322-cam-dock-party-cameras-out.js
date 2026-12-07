
/* 3.22 party cameras out of the way. While a film plays and the controls are hidden, the party camera column shrinks into
   its corner (or goes away, or stays: Settings and the party panel's More tab). Pause, or any remote, mouse or touch press
   that brings the controls back, brings the faces back too. Drag a face to move the column to another corner (TVs pick
   the corner in the party panel). Each face has its own hide button; "Show everyone" brings hidden faces back.
   No Cams function is replaced: this block only adds classes to #camStrip and its tiles. Rollback: localStorage mkc:cdOff=1 */
(function () {
  'use strict';
  var D = document;
  var off = function () { try { return localStorage.getItem('mkc:cdOff') === '1'; } catch (e) { return false; } };
  if (off() || typeof Cams === 'undefined' || typeof Party === 'undefined' || Cams.__cd) return; Cams.__cd = 1;
  var $1 = function (s, r) { return (r || D).querySelector(s); }, $all = function (s, r) { return Array.prototype.slice.call((r || D).querySelectorAll(s)); };
  var tr = function (s) { try { return typeof I18N === 'object' && typeof I18N.t === 'function' ? I18N.t(s) || s : s; } catch (e) { return s; } };
  var MODES = [['small', 'Small'], ['full', 'Full size'], ['hide', 'Hidden']];
  var CORNERS = [['tl', 'Top left'], ['tr', 'Top right'], ['bl', 'Bottom left'], ['br', 'Bottom right']];
  var mode = function () { var m = CFG.camWatch; return m === 'full' || m === 'hide' ? m : 'small'; };
  var corner = function () { var c = CFG.camCorner; return /^(tl|tr|bl|br)$/.test(c || '') ? c : 'tl'; };
  var cname = function (c) { for (var i = 0; i < CORNERS.length; i++) if (CORNERS[i][0] === c) return CORNERS[i][1]; return 'Top left'; };
  // faces hidden for this party: by member id, and by name so a friend who drops and rejoins stays hidden
  var gone = {}, goneN = {}, partyCode = '';
  var nameOf = function (t) { var c = $1('figcaption', t); return c ? String(c.textContent || '') : ''; };
  var isGone = function (t) { return !!(gone[t.getAttribute('data-pid')] || goneN[nameOf(t).toLowerCase()]); };
  var hide = function (t, on) {
    var id = t.getAttribute('data-pid'), n = nameOf(t).toLowerCase();
    if (on) { gone[id] = 1; if (n && id !== 'me') goneN[n] = 1; } else { delete gone[id]; delete goneN[n]; }
  };
  var drag = null, tapT = 0;
  var X = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
  var watching = function () {
    var pl = $1('#player'), hud = $1('#hud');
    return !!(pl && !pl.hidden && hud && hud.classList.contains('idle') && typeof video !== 'undefined' && !video.paused);
  };
  var dress = function (s) {
    $all('.cam-tiles > .cam-t', s).forEach(function (t) {
      if (!$1('.cd-x', t)) {
        var b = D.createElement('button'); b.type = 'button'; b.className = 'cd-x'; b.tabIndex = -1; b.innerHTML = X;
        b.setAttribute('aria-label', tr('Hide camera')); t.insertBefore(b, t.lastChild); // Cams keeps the name in the last child
      }
    });
    var back = $1('.cd-back', s);
    if (!back) { back = D.createElement('button'); back.type = 'button'; back.className = 'cd-back'; back.textContent = tr('Show everyone'); s.insertBefore(back, $1('.cam-acts', s)); }
    return back;
  };
  /* full screen shows only the full-screen element (on phones the player is always full screen), so the faces and the
     host's "asked to pause" card move inside it, and back to the page after */
  var home = function () {
    var fs = D.fullscreenElement || D.webkitFullscreenElement, to = fs && fs !== D.documentElement && fs !== D.body ? fs : D.body;
    [$1('#camStrip'), $1('#askPause')].forEach(function (el) {
      if (!el || el.parentNode === to) return;
      to.appendChild(el);
      $all('video', el).forEach(function (v) { if (v.srcObject && v.paused) { var r = v.play(); if (r && r.catch) r.catch(function () {}); } });
    });
  };
  var paint = function () {
    home();
    var s = $1('#camStrip'); if (!s) return;
    if (Party.code !== partyCode) { partyCode = Party.code || ''; gone = {}; goneN = {}; }
    var back = dress(s), big = s.classList.contains('big'), split = D.body.classList.contains('sm-party');
    var m = mode(), tuck = watching() && !big && !drag, c = corner(), n = 0;
    s.classList.toggle('cd-small', tuck && m === 'small');
    s.classList.toggle('cd-away', tuck && m === 'hide');
    CORNERS.forEach(function (k) { s.classList.toggle('cd-' + k[0], !big && !split && c === k[0]); });
    s.classList.toggle('cd-drag', !!drag);
    $all('.cam-tiles > .cam-t', s).forEach(function (t) { var g = isGone(t); t.classList.toggle('cd-gone', g); if (g && !t.hidden) n++; });
    back.hidden = !n || tuck;
    row();
  };
  /* ---------- the party panel's Cameras group (More tab), reachable with a TV remote ---------- */
  var sig = '';
  var people = function () {
    var out = [], seen = {};
    if (!Cams.tiles) return out;
    Cams.tiles.forEach(function (t, id) {
      if (t.hidden && !isGone(t)) return; // "Show me" off, or the phone's camera already shows you
      var self = t.classList.contains('self'), nm = self ? 'me' : nameOf(t);
      if (seen[nm]) return; seen[nm] = 1; out.push({ id: id, t: t, self: self, name: nm, gone: isGone(t) });
    });
    return out;
  };
  var rowHtml = function () {
    var m = mode();
    var h = '<span class="cd-lab">' + tr('Cameras while watching') + '</span>';
    h += MODES.map(function (x) { return '<button type="button" class="chip' + (m === x[0] ? ' on' : '') + '" data-nav data-cd="m" data-v="' + x[0] + '" aria-pressed="' + (m === x[0]) + '">' + tr(x[1]) + '</button>'; }).join('');
    h += '<button type="button" class="chip" data-nav data-cd="c"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M5 9 2 12l3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' + tr(cname(corner())) + '</button>';
    people().forEach(function (p) {
      var lab = p.self ? (p.gone ? 'Show my camera' : 'Hide my camera') : tr(p.gone ? 'Show {0}' : 'Hide {0}').replace('{0}', p.name);
      h += '<button type="button" class="chip' + (p.gone ? ' cd-off' : '') + '" data-nav data-cd="p" data-pid="' + String(p.id).replace(/"/g, '') + '">' + (p.self ? tr(lab) : lab.replace(/</g, '&lt;')) + '</button>';
    });
    return h;
  };
  var row = function () {
    if (!Party.code) return;
    var want = typeof Cams.shown !== 'function' || Cams.shown();
    var html = want ? rowHtml() : '';
    var roots = [$1('#partyDrawerBody'), $1('#partyLayerBody')];
    var same = html === sig; sig = html;
    roots.forEach(function (root) {
      if (!root) return;
      var r = $1('.cd-row', root);
      if (!want) { if (r) r.remove(); return; }
      if (!r) {
        r = D.createElement('div'); r.className = 'pp-row cd-row'; r.setAttribute('role', 'group'); r.setAttribute('aria-label', tr('Cameras while watching'));
        r.setAttribute('data-pzt', 'more');
        var room = $1('.pz-room', root) || root, tools = $1('.pp-row:not(.cd-row)', room);
        if (tools && tools.parentNode === room) room.insertBefore(r, tools.nextSibling); else room.appendChild(r);
        r.innerHTML = html;
      } else if (!same || r.innerHTML.length < 10) {
        var a = D.activeElement, key = a && r.contains(a) ? (a.getAttribute('data-cd') + '|' + (a.getAttribute('data-v') || a.getAttribute('data-pid') || '')) : '';
        r.innerHTML = html;
        if (key) { var k = key.split('|'), f = $all('[data-cd="' + k[0] + '"]', r).filter(function (b) { return k[0] === 'c' || (b.getAttribute('data-v') || b.getAttribute('data-pid')) === k[1]; })[0]; if (f) { if (typeof Nav !== 'undefined' && IS_TV) Nav.focus(f, true); else f.focus(); } }
      }
    });
  };
  var onRow = function (e) {
    var b = e.target.closest && e.target.closest('.cd-row [data-cd]'); if (!b) return;
    var k = b.getAttribute('data-cd');
    if (k === 'm') setCfg('camWatch', b.getAttribute('data-v'));
    else if (k === 'c') { var i = 0; CORNERS.forEach(function (x, j) { if (x[0] === corner()) i = j; }); setCfg('camCorner', CORNERS[(i + 1) % 4][0]); }
    else if (k === 'p') { var t = Cams.tiles.get(b.getAttribute('data-pid')); if (t) hide(t, !isGone(t)); }
    paint();
  };
  D.addEventListener('click', onRow, true);
  // a tap on a face (inside the full-screen player) must not also show or hide the player's controls
  D.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('#player #camStrip .cam-tiles, #player #camStrip .cd-back')) e.stopPropagation(); }, true);
  /* ---------- on the faces: hide button, tap to show it on touch, drag to a corner ---------- */
  var onDown = function (e) {
    if (e.target.closest && e.target.closest('#camStrip .cd-back')) { e.preventDefault(); e.stopPropagation(); gone = {}; goneN = {}; paint(); return; }
    var t = e.target.closest && e.target.closest('#camStrip .cam-tiles > .cam-t'); if (!t) return;
    var x = e.target.closest('.cd-x');
    if (x) { e.preventDefault(); e.stopPropagation(); hide(t, true); paint(); return; }
    var s = $1('#camStrip'); if (!s || s.classList.contains('big') || D.body.classList.contains('sm-party')) return;
    if (e.pointerType !== 'mouse') { $all('.cam-t.cd-tap', s).forEach(function (o) { if (o !== t) o.classList.remove('cd-tap'); }); t.classList.add('cd-tap'); clearTimeout(tapT); tapT = setTimeout(function () { t.classList.remove('cd-tap'); }, 3500); }
    drag = { x: e.clientX, y: e.clientY, on: false, id: e.pointerId, s: s };
  };
  var onMove = function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on && dx * dx + dy * dy < 100) return;
    if (!drag.on) { drag.on = true; drag.s.classList.add('cd-drag'); }
    drag.s.style.transform = 'translate(' + Math.round(dx) + 'px,' + Math.round(dy) + 'px)';
    e.preventDefault();
  };
  var onUp = function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var d = drag; drag = null; d.s.style.transform = ''; d.s.classList.remove('cd-drag');
    if (d.on && e.type === 'pointerup') {
      var c = (e.clientY < innerHeight / 2 ? 't' : 'b') + (e.clientX < innerWidth / 2 ? 'l' : 'r');
      if (c !== corner()) setCfg('camCorner', c);
      var t = $1('#camStrip .cam-t.cd-tap'); if (t) t.classList.remove('cd-tap');
    }
    paint();
  };
  D.addEventListener('pointerdown', onDown, true);
  D.addEventListener('pointermove', onMove, { capture: true, passive: false });
  D.addEventListener('pointerup', onUp, true);
  D.addEventListener('pointercancel', onUp, true);
  /* ---------- when to look again: controls shown/hidden, play/pause, faces added, the panel redrawn ---------- */
  var q = 0, soon = function () { if (q) return; q = setTimeout(function () { q = 0; if (!off()) paint(); }, 0); };
  var MO = window.MutationObserver;
  var hud = $1('#hud'); if (hud && MO) new MO(soon).observe(hud, { attributes: true, attributeFilter: ['class'] });
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (ev) { D.addEventListener(ev, function () { home(); soon(); }); });
  if (typeof video !== 'undefined' && video && video.addEventListener) ['play', 'pause', 'playing', 'ended'].forEach(function (ev) { video.addEventListener(ev, soon); });
  var watchEls = function () {
    [$1('#camStrip .cam-tiles'), $1('#partyDrawerBody'), $1('#partyLayerBody')].forEach(function (el) { if (el && !el.__cd && MO) { el.__cd = 1; new MO(soon).observe(el, { childList: true }); } });
  };
  // the party clock: only while a party is on (the strip and panel bodies can be made later)
  setInterval(function () { if (!Party.code) return; watchEls(); paint(); }, 1200);
  if (typeof CFG_HOOKS !== 'undefined') CFG_HOOKS.push(function (k) { if (k === 'camWatch' || k === 'camCorner' || k === 'partyCams' || k === 'camSelf') soon(); });
  if (typeof scAddRows === 'function') scAddRows('playback', 'camSelf', [{ key: 'camWatch', label: 'Cameras while watching', help: 'While the film plays and the controls are hidden, party cameras shrink into their corner, stay full size, or go away until you pause or press a button.', type: 'seg', options: MODES }]);
  window.MkCamDock = { paint: paint, hide: hide };
  if (Party.code) { watchEls(); paint(); }
})();
