
/* 3.19.1 party look: the watch party panel in the player's newest style (tabs like Player settings, grouped controls,
   accent labels) and MKCinema's own reaction pictures. Same Party ids and handlers underneath: only layout and look.
   Rollback: localStorage mkc:pzOld=1 */
(function () {
  'use strict';
  var D = document;
  var off = function () { try { return localStorage.getItem('mkc:pzOld') === '1'; } catch (e) { return false; } };
  if (off() || typeof Party === 'undefined' || Party.__pz) return; Party.__pz = 1;
  D.documentElement.classList.add('mk-pz');
  var $1 = function (s, r) { return (r || D).querySelector(s); }, $all = function (s, r) { return Array.prototype.slice.call((r || D).querySelectorAll(s)); };
  // reaction pictures (em/<name>.webp), keyed by the emoji the party sends, so older apps in the room still understand each other
  var EM = { '😂': 'laugh', '😮': 'wow', '😍': 'love', '👏': 'clap', '🔥': 'fire', '😢': 'sad', '😱': 'scream', '🍿': 'popcorn' };
  var pic = function (e, cls) { var n = EM[e]; return n ? '<img class="' + cls + '" src="em/' + n + '.webp" alt="' + e + '" draggable="false" decoding="async">' : null; };
  var TABS = [['people', 'People'], ['chat', 'Chat'], ['more', 'More']];
  Party.pzTab = '';
  // which tab each part of the room lives in (also parts that other modules add after the panel is drawn)
  var put = function (el, t) { if (el) el.setAttribute('data-pzt', t); };
  var sort = function (room) {
    var ctl = $1('.pz-ctl', room), r = ctl && $1('.py-reacts', ctl);
    if (r) { room.insertBefore(r, $1('#pyChat', room) || null); }
    Array.prototype.forEach.call(room.children, function (c) {
      if (c.hasAttribute('data-pzt') || c.classList.contains('pz-tabs')) return;
      if (c.id === 'pyChat' || c.id === 'pySay' || c.classList.contains('py-reacts') || c.classList.contains('py-say') || c.classList.contains('py-chat')) put(c, 'chat');
      else if (c.classList.contains('pp-row') || /(^| )(pzv|pl-wrap|pl-)/.test(c.className)) put(c, 'more');
      else put(c, 'people');
    });
  };
  var dress = function (root) {
    var room = $1('.pz-room', root); if (!room) return;
    if (!$1('.pz-tabs', room)) {
      var bar = D.createElement('div'); bar.className = 'pz-tabs'; bar.setAttribute('role', 'tablist');
      bar.innerHTML = TABS.map(function (t) { return '<button type="button" role="tab" data-nav data-pztab="' + t[0] + '">' + t[1] + '</button>'; }).join('');
      room.insertBefore(bar, room.firstChild);
      $all('[data-pztab]', bar).forEach(function (b) { b.addEventListener('click', function () { Party.pzTab = b.getAttribute('data-pztab'); show(room); if (Party.pzTab === 'chat') { var c = $1('#pyChat', room); if (c) c.scrollTop = c.scrollHeight; } }); });
    }
    sort(room); show(room);
  };
  var show = function (room) {
    var t = Party.pzTab || (Party.peers && Party.peers.size ? 'chat' : 'people');
    room.setAttribute('data-pzon', t);
    $all('[data-pztab]', room).forEach(function (b) { var on = b.getAttribute('data-pztab') === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    // a message waiting in a tab you are not on: a dot on Chat
    var dot = $1('[data-pztab="chat"]', room); if (dot && t === 'chat') dot.classList.remove('pz-new');
  };
  var reacts = function (root) { $all('[data-react]', root).forEach(function (b) { if (b.__pz) return; var p = pic(b.getAttribute('data-react'), 'pz-em'); if (p) { b.__pz = 1; b.innerHTML = p; b.classList.add('pz-emb'); } }); };
  var rn = Party.render;
  Party.render = function () {
    var r = rn.apply(this, arguments);
    if (!off()) { var go = function () { [$1('#partyDrawerBody'), $1('#partyLayerBody')].forEach(function (root) { if (root) { dress(root); reacts(root); } }); }; go(); setTimeout(go, 0); }
    return r;
  };
  var rc = Party.renderChat;
  Party.renderChat = function () {
    var n = this.chat.length, r = rc.apply(this, arguments);
    if (!off() && n !== this.__pzN) { this.__pzN = n; $all('.pz-room').forEach(function (room) { var on = room.getAttribute('data-pzon'); var last = Party.chat[Party.chat.length - 1]; if (on !== 'chat' && last && !last.me && !last.sys) { var b = $1('[data-pztab="chat"]', room); if (b) b.classList.add('pz-new'); } }); }
    return r;
  };
  // floating reactions over the film use the same pictures
  var fl = Party.float;
  Party.float = function (e) {
    if (off()) return fl.apply(this, arguments);
    // over a live stream (3.19 streamers) the reactions float over the stream, not in a toast
    var st = $1('#stLayer'), pl = $1('#player');
    var tr = $1('#trailer'), host = st && !st.hidden ? $1('.stp-v', st) : tr && !tr.hidden ? ($1('#trSlot', tr) || tr) : null;
    if (host && host.id === 'trSlot' && getComputedStyle(host).position === 'static') host = host.parentNode && getComputedStyle(host.parentNode).position !== 'static' ? host.parentNode : tr;
    if (host && pl && pl.hidden && EM[e]) {
      var v = host; var bx = $1('.pz-sreacts', v);
      if (!bx) { bx = D.createElement('div'); bx.className = 'reacts pz-sreacts'; bx.setAttribute('aria-hidden', 'true'); v.appendChild(bx); }
      var sp = D.createElement('span'); sp.className = 'pz-flyb'; sp.innerHTML = pic(e, 'pz-fly'); sp.style.left = (8 + Math.random() * 84) + '%'; sp.style.setProperty('--dx', (Math.random() * 60 - 30).toFixed(0) + 'px');
      bx.appendChild(sp); setTimeout(function () { sp.remove(); }, 2600); return;
    }
    var box = pl && !pl.hidden ? $1('#reacts') : null, before = box ? box.children.length : 0, r = fl.apply(this, arguments);
    if (box && EM[e] && box.children.length > before) {
      var el = box.lastElementChild; if (el && el.textContent === e) {
        el.innerHTML = pic(e, 'pz-fly'); el.classList.add('pz-flyb');
        // an open side panel (party, sources, episodes): reactions rise over the picture only, never over the panel
        var dr = $1('#player .drawer.open'); if (dr) { var bw = box.getBoundingClientRect().width, free = Math.max(120, dr.getBoundingClientRect().left - box.getBoundingClientRect().left - 60); el.style.left = Math.round(free * (0.08 + Math.random() * 0.84)) + 'px'; if (free < bw * 0.2) el.remove(); }
      }
    }
    return r;
  };
  // the live stream player (3.19 streamers) sits above everything: the party cameras follow it there
  var pzOn = function () { var st = $1('#stLayer'), want = !!(st && !st.hidden && Party.code), cl = D.body.classList; if (cl.contains('mk-st-on') !== want) cl.toggle('mk-st-on', want); };
  if (typeof MkHz === 'undefined' || MkHz.off('featIdle')) setInterval(pzOn, 700); else { MkHz.ev(pzOn); MkHz.poll(pzOn, 700, function () { return !!Party.code; }); } /* h321:pzTick only during a party */
  try { if (Party.code) Party.render(); } catch (e) { /* drawn on next open */ }
})();
