
/* 3.19.2 Split Screen for every service, and Split Screen in a watch party.
   - A screen can hold a Twitch or Kick live stream or a YouTube video next to films, shows and live channels: picker tabs
     "Live streams" and "YouTube" (only when they are switched on in Settings > Home), and Paste a link takes
     twitch.tv / kick.com / youtube.com links. Each plays in the service's own player (Twitch and Kick sandboxed like the
     stream player: nothing in them can leave MKCinema). One screen has the sound, as before.
   - The players live in a layer over the grid and never move (moving an iframe reloads it). Nothing of ours sits over a
     player (Twitch only starts when nothing covers it): the name, sound and tools sit in a bar under it.
   - Sound: YouTube mutes through its player; Twitch and Kick have no mute a page may use, so the screen that gets the
     sound reloads its player with sound (a second or two) and the one that loses it reloads muted.
   - Limits: TVs 1 such player, phones and 2 GB devices 2, computers all screens. Each one is a whole web player.
   - Watch party: the host's layout and what is in each screen go to everyone (Party line {t:'split'} from the host
     only, every 5 s and on change). Films and shows find their sources with each person's own addons, and their place
     is kept in step; YouTube is kept in step; live streams are live. The host's own TV channels and pasted links stay
     private (the screen says so). The party panel docks beside the screens, cameras on top of it.
   Hooks only from outside Split (mkc-28) and MkStreamers / MkYouTubeHub. Rollback mkc:smOff=1. */
(function () {
  'use strict';
  var D = document;
  var off = function () { try { return localStorage.getItem('mkc:smOff') === '1'; } catch (e) { return false; } };
  var ok = function (f, d) { try { return f(); } catch (e) { return d; } };
  var $1 = function (s, r) { return (r || D).querySelector(s); };
  var $all = function (s, r) { return Array.prototype.slice.call((r || D).querySelectorAll(s)); };
  var h = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var T = function (s) { return s; };
  var SB = 'allow-scripts allow-same-origin allow-presentation';
  var NAME = { tw: 'Twitch', kk: 'Kick', yt: 'YouTube' };
  var ICON = { tw: '#bf94ff', kk: '#53fc18', yt: '#ff3b30' };

  var start = function () {
    if (off()) return true;
    if (typeof Split === 'undefined' || !Split || !Split.add || !Split.cell) return false;
    if (Split.__sm) return true; Split.__sm = 1;
    var S = Split;
    var ST = function () { return window.MkStreamers || null; };
    var stOn = function (s) { var m = ST(); return !!(m && ok(function () { return m.on(s); }, false)); };
    var ytOn = function () { return ok(function () { return CFG.ytHub === true && typeof YT !== 'undefined' && YT.list && YT.list().length > 0; }, false); };
    var isTV = function () { return ok(function () { return !!IS_TV; }, false); };

    /* ================= players over the grid ================= */
    var M = {
      layer: null,
      max: function () { return isTV() ? 1 : ok(function () { return S.heavy(); }, false) ? 2 : 9; },
      count: function (but) { return S.slots.filter(function (t) { return t && t.emb && t !== but; }).length; },
      lay: function () {
        if (this.layer && this.layer.isConnected) return this.layer;
        var room = $1('#spRoom'); if (!room) return null;
        var l = D.createElement('div'); l.className = 'sm-over'; l.id = 'smOver';
        room.parentNode.insertBefore(l, $1('#splitPick') || null);
        this.layer = l; return l;
      },
      src: function (t) {
        var host = location.hostname, mu = t.snd ? 'false' : 'true';
        return t.emb === 'tw' ? 'https://player.twitch.tv/?channel=' + encodeURIComponent(t.eid) + '&parent=' + encodeURIComponent(host) + '&autoplay=true&muted=' + mu
          : 'https://player.kick.com/' + encodeURIComponent(t.eid) + '?autoplay=true&muted=' + mu;
      },
      // the screen's player is made the first time it plays, and never moved after
      make: function (t) {
        var l = this.lay(); if (!l || t.box) return;
        var b = D.createElement('div'); b.className = 'sm-box'; b.setAttribute('data-sme', t.emb); t.box = b; l.appendChild(b);
        if (t.emb === 'yt') {
          var d = D.createElement('div'); b.appendChild(d);
          ok(function () {
            loadYouTubeApi().then(function (Y) {
              if (!t.box || !d.isConnected) return;
              t.yp = new Y.Player(d, { host: 'https://www.youtube-nocookie.com', videoId: t.eid, width: '100%', height: '100%',
                playerVars: { autoplay: 1, mute: 1, playsinline: 1, rel: 0, iv_load_policy: 3, start: Math.floor(t.startAt || 0), origin: location.origin, widget_referrer: location.origin },
                events: { onReady: function (e) { t.ypOk = true; M.mute(t); if (S.started && !S.paused) ok(function () { e.target.playVideo(); }); else ok(function () { e.target.pauseVideo(); }); } } });
            }).catch(function () { t.state = 'err'; t.err = T('YouTube did not load here.'); S.paint(); });
          });
        } else {
          b.innerHTML = '<iframe sandbox="' + SB + '" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" title="' + h(NAME[t.emb]) + '"></iframe>';
        }
        this.place();
        // Twitch checks once, as it loads, that its player is visible and big enough: the address goes in only once the
        // player sits in its place on screen (after the redraw that follows Start all)
        if (t.emb !== 'yt') {
          var n = 0, arm = function () {
            if (!t.box || t.box !== b) return; M.place();
            var f = $1('iframe', b), r = b.getBoundingClientRect();
            if (f && !f.getAttribute('src') && ((r.width > 40 && r.height > 40 && b.style.visibility !== 'hidden') || ++n > 30)) { f.src = M.src(t); return; }
            if (f && !f.getAttribute('src')) setTimeout(arm, 100);
          };
          requestAnimationFrame(function () { requestAnimationFrame(arm); });
        }
      },
      kill: function (t) {
        if (t.yp) { var y = t.yp; t.yp = null; ok(function () { y.destroy(); }); }
        if (t.box) { var b = t.box; t.box = null; ok(function () { b.remove(); }); }
      },
      // the sound: YouTube through its player; Twitch and Kick reload with or without sound
      mute: function (t) {
        var want = !!(S.started && S.slots.indexOf(t) === S.focus);
        if (t.emb === 'yt') { if (t.yp && t.ypOk) ok(function () { if (want) { t.yp.unMute(); t.yp.setVolume(100); } else t.yp.mute(); }); t.snd = want; return; }
        if (t.snd === want) return; t.snd = want;
        var f = t.box && $1('iframe', t.box); if (f && f.getAttribute('src')) f.src = this.src(t);
      },
      // each player sits over its screen's picture area (the screen's bar stays ours)
      place: function () {
        var l = this.layer; if (!l || !l.isConnected) return;
        var room = $1('#spRoom'), lr = l.getBoundingClientRect(), mv = S.moving >= 0, shown = S.n > 0 && !(S.wall);
        l.classList.toggle('sm-mv', mv);
        S.slots.forEach(function (t, i) {
          if (!t || !t.box) return;
          var slot = room && $1('.sp-tile[data-slot="' + i + '"] .sm-slot', room);
          if (!slot || !shown) { t.box.style.visibility = 'hidden'; return; }
          var r = slot.getBoundingClientRect();
          // Twitch starts by itself only in a player of at least 400 x 300: a smaller screen says to tap it
          var tile = slot.parentNode; if (tile) tile.classList.toggle('sm-tap', t.emb === 'tw' && (r.width < 400 || r.height < 300) && S.started);
          t.box.style.visibility = ''; t.box.style.left = (r.left - lr.left) + 'px'; t.box.style.top = (r.top - lr.top) + 'px'; t.box.style.width = r.width + 'px'; t.box.style.height = r.height + 'px';
        });
      },
      // put a live stream or YouTube video in screen i
      put: function (i, e) {
        if (i < 0 || i >= S.n) { i = S.slots.findIndex(function (t) { return t.state === 'empty'; }); }
        if (i < 0) { ok(function () { toast('Every screen is taken. Remove one first, or choose a bigger layout.', 'err'); }); return false; }
        var old = S.slots[i];
        if (this.count(old) >= this.max()) {
          ok(function () { toast(isTV() ? T('This TV can show one live stream or YouTube video in Split Screen at a time.') : T('This device can show two live streams or YouTube videos in Split Screen at a time.'), 'err', 5200); });
          return false;
        }
        if (old) S.stopVideo(old);
        var t = S.slots[i] = { emb: e.k, eid: String(e.id), name: String(e.n || e.id).slice(0, 80), poster: e.img || (e.k === 'yt' ? 'https://i.ytimg.com/vi/' + e.id + '/hqdefault.jpg' : null), startAt: e.pos || 0, live: e.k !== 'yt', state: 'ready', snd: false };
        if (S.started) { t.state = 'on'; }
        S.paint(); if (t.state === 'on') M.make(t);
        return true;
      },
    };

    /* ================= Split, from outside ================= */
    var sv = S.stopVideo; S.stopVideo = function (t) { if (t && t.emb) M.kill(t); return sv.apply(this, arguments); };
    var gg = S.go; S.go = function (t) { if (t && t.emb) { t.state = 'on'; M.make(t); if (t.yp && t.ypOk) ok(function () { t.yp.playVideo(); }); return; } return gg.apply(this, arguments); };
    var sd = S.sound; S.sound = function () { var r = sd.apply(this, arguments); this.slots.forEach(function (t) { if (t && t.emb && t.box) M.mute(t); }); return r; };
    var pa = S.pauseAll; S.pauseAll = function (p) { this.slots.forEach(function (t) { if (t && t.emb === 'yt' && t.yp && t.ypOk) ok(function () { if (p) t.yp.pauseVideo(); else t.yp.playVideo(); }); }); return pa.apply(this, arguments); };
    var ce = S.cell; S.cell = function (t, i) {
      var c = ce.apply(this, arguments); if (!t || !t.emb || this.wall) return c;
      c.classList.add('sm-e'); c.setAttribute('data-sme', t.emb);
      var slot = D.createElement('div'); slot.className = 'sm-slot';
      if (t.state !== 'on') slot.innerHTML = (t.poster ? '<img src="' + h(t.poster) + '" alt="" referrerpolicy="no-referrer">' : '') + '<span class="sm-badge" style="--c:' + ICON[t.emb] + '">' + h(NAME[t.emb]) + (t.live ? ' · LIVE' : '') + '</span>';
      c.insertBefore(slot, c.firstChild);
      $all('[data-st], .sp-sub, .sp-poster', c).forEach(function (x) { x.remove(); });
      if (t.emb === 'tw') c.insertAdjacentHTML('beforeend', '<span class="sm-tapnote">' + h(T('Tap the picture to start')) + '</span>');
      var cap = $1('.sp-cap b', c); if (cap && !$1('.sm-svc', cap.parentNode)) cap.insertAdjacentHTML('beforebegin', '<span class="sm-svc" style="--c:' + ICON[t.emb] + '" aria-hidden="true"></span>');
      return c;
    };
    var pt = S.paint; S.paint = function () {
      var r = pt.apply(this, arguments);
      if (this.slots.some(function (t) { return t && t.box; })) { M.lay(); requestAnimationFrame(function () { M.place(); }); }
      ok(function () { SM.bar(); SM.tell('paint'); });
      return r;
    };
    var ad = S.add; S.add = function (src) {
      if (src && src.emb) { return M.put(src.at != null ? src.at : -1, src.emb); }
      // a pasted Twitch, Kick or YouTube link
      var e = src && !src.keep && src.url && SM.parse(src.url); if (e) return M.put(src.at != null ? src.at : -1, e);
      return ad.apply(this, arguments);
    };
    var sa = S.stopAll; S.stopAll = function () { var r = sa.apply(this, arguments); var l = M.layer; if (l) $all('.sm-box', l).forEach(function (b) { b.remove(); }); SM.undock(); SM.tell('close'); return r; };
    var ro = typeof ResizeObserver === 'function' ? new ResizeObserver(function () { M.place(); }) : null;
    var hook = function () { var room = $1('#spRoom'); if (room && ro && !room.__smro) { room.__smro = 1; ro.observe(room); } };
    window.addEventListener('resize', function () { M.place(); });

    /* ================= the picker: Live streams and YouTube tabs ================= */
    var pk = S.pick; S.pick = function (i) {
      var mine = this.tab === 'sm-st' || this.tab === 'sm-yt', k = this.tab;
      if (mine && !(k === 'sm-st' ? stOn() : ytOn())) { mine = false; this.tab = 'titles'; }
      if (mine) this.tab = 'titles';
      var r = pk.apply(this, arguments);
      var tabs = $1('#splitPick .sp-tabs'); if (!tabs) return r;
      var add = function (key, ic, label) { tabs.insertAdjacentHTML('beforeend', '<button class="chip" type="button" data-nav data-smtab="' + key + '"><span class="sm-dot" style="--c:' + ic + '"></span>' + h(label) + '</button>'); };
      if (stOn()) add('sm-st', ICON.tw, T('Live streams'));
      if (ytOn()) add('sm-yt', ICON.yt, 'YouTube');
      $all('[data-smtab]', tabs).forEach(function (b) { b.addEventListener('click', function () { S.tab = b.getAttribute('data-smtab'); S.pick(i); }); });
      if (mine) {
        this.tab = k;
        $all('.chip', tabs).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-smtab') === k); });
        if (k === 'sm-st') SM.paneSt(i); else SM.paneYt(i);
      }
      ok(function () { icons(); }); if (isTV()) ok(function () { Nav.settle(); });
      return r;
    };

    var SM = {
      parse: function (u) {
        var m;
        u = String(u || '').trim();
        if ((m = u.match(/^https?:\/\/(?:www\.|m\.)?twitch\.tv\/([a-z0-9_]{2,25})\/?(?:[?#].*)?$/i)) && !/^(videos|directory|settings|p|search)$/i.test(m[1])) return stOn('tw') ? { k: 'tw', id: m[1].toLowerCase(), n: m[1] } : null;
        if ((m = u.match(/^https?:\/\/(?:www\.)?kick\.com\/([a-z0-9_-]{2,25})\/?(?:[?#].*)?$/i))) return stOn('kk') ? { k: 'kk', id: m[1].toLowerCase(), n: m[1] } : null;
        if ((m = u.match(/^https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/i))) {
          var t = u.match(/[?&]t=(\d+)/); return { k: 'yt', id: m[1], n: 'YouTube', pos: t ? Number(t[1]) : 0 };
        }
        return null;
      },
      row: function (k, img, name, sub, c) {
        return '<button type="button" class="sp-item sm-item" data-nav data-smi="' + k + '">' + (img ? '<img src="' + h(img) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '<i></i>') + '<span><b translate="no">' + h(name) + '</b><small><em style="color:' + c + '">' + h(sub[0]) + '</em>' + (sub[1] ? ' ' + h(sub[1]) : '') + '</small></span></button>';
      },
      list: [],
      draw: function (i, html) {
        var l = $1('#spList'); if (!l) return; l.innerHTML = html;
        $all('[data-smi]', l).forEach(function (b) { b.addEventListener('click', function () { var e = SM.list[Number(b.getAttribute('data-smi'))]; if (!e) return; S.closePick(); M.put(i, e); }); });
        ok(function () { icons(); }); if (isTV()) ok(function () { Nav.settle(); });
      },
      fmt: function (v) { v = Number(v) || 0; return v >= 1e6 ? (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : v >= 1e3 ? (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : v ? String(v) : ''; },
      paneSt: function (i) {
        var pane = $1('#spPane'), A = ST().Api; if (!pane) return; var tok = ++S.qTok;
        pane.innerHTML = '<div class="ch-search"><input class="inp" id="spQ" type="search" placeholder="' + h(T('Find a streamer')) + '" autocomplete="off" spellcheck="false"></div><div class="sp-list" id="spList"><p class="sub">' + h(T('Loading…')) + '</p></div>';
        var q = $1('#spQ'); ok(function () { S.inputKeys(q); });
        var show = function (groups) {
          SM.list = []; var out = '';
          groups.forEach(function (g) {
            var items = g[1].filter(function (x) { return x && x.id; }); if (!items.length) return;
            out += '<h5 class="sp-sec">' + h(g[0]) + '</h5>' + items.map(function (x) { SM.list.push({ k: x.s, id: x.id, n: x.n || x.id, img: x.img || null }); return SM.row(SM.list.length - 1, x.img, x.n || x.id, [NAME[x.s], SM.fmt(x.v)], ICON[x.s]); }).join('');
          });
          SM.draw(i, out || '<p class="sub">' + h(T('No live streams right now.')) + '</p>');
        };
        var base = function () {
          var jobs = [A.live().catch(function () { return []; })];
          ['tw', 'kk'].forEach(function (s) { jobs.push(stOn(s) ? A.top(s).catch(function () { return []; }) : Promise.resolve([])); });
          Promise.all(jobs).then(function (r) {
            if (tok !== S.qTok || !$1('#spList') || (q && q.value.trim())) return;
            var seen = {}, f = function (l) { return l.filter(function (x) { var k = x.s + ':' + x.id; if (seen[k]) return false; seen[k] = 1; return true; }).slice(0, 24); };
            show([[T('Followed'), f(r[0])], ['Twitch', f(r[1])], ['Kick', f(r[2])]]);
          });
        };
        var t0 = 0;
        if (q) q.addEventListener('input', function () {
          clearTimeout(t0); var v = q.value.trim(); if (!v) { base(); return; }
          t0 = setTimeout(function () { var my = ++S.qTok; A.find(v).then(function (l) { if (my === S.qTok && $1('#spList')) show([[T('Live streams'), l.filter(function (x) { return x.live !== false; })]]); }).catch(function () { }); }, 380);
        });
        base();
      },
      paneYt: function (i) {
        var pane = $1('#spPane'); if (!pane) return; var tok = ++S.qTok;
        pane.innerHTML = '<div class="sp-list" id="spList"><p class="sub">' + h(T('Loading…')) + '</p></div>';
        var feeds = function () { return typeof Feeds !== 'undefined' && Feeds.get ? Promise.resolve() : new Promise(function (res) { var n = 0, w = setInterval(function () { if ((typeof Feeds !== 'undefined' && Feeds.get) || ++n > 40) { clearInterval(w); res(); } }, 250); }); };
        feeds().then(function () {
          if (typeof Feeds === 'undefined') return [];
          return Promise.all(YT.list().map(function (c) { return Feeds.get(YT.feed(c.id), c.n).then(function (v) { return (v && v.items || []).filter(function (x) { return x.yt; }); }).catch(function () { return []; }); }));
        }).then(function (all) {
          if (tok !== S.qTok || !$1('#spList')) return;
          var l = [].concat.apply([], all || []).filter(function (x) { return CFG.ytShorts || !/\/shorts\//.test(String(x.link || '')); }).sort(function (a, b) { return (b.at || 0) - (a.at || 0); }).slice(0, 40);
          SM.list = l.map(function (x) { return { k: 'yt', id: x.yt, n: x.t || 'YouTube', img: 'https://i.ytimg.com/vi/' + x.yt + '/mqdefault.jpg' }; });
          SM.draw(i, l.length ? '<h5 class="sp-sec">' + h(T('New from channels you follow')) + '</h5>' + l.map(function (x, k) { return SM.row(k, SM.list[k].img, x.t || 'YouTube', ['YouTube', x.src || ''], ICON.yt); }).join('') : '<p class="sub">' + h(T('No new videos from the channels you follow.')) + '</p>');
        });
      },

      /* ================= watch party ================= */
      pon: function () { return !off() && ok(function () { return typeof Party !== 'undefined' && !!Party.code && !!Party.send; }, false); },
      host: function () { return SM.pon() && ok(function () { return Party.isHost(); }, false); },
      open: function () { return !!(S.el && !S.el.hidden && S.n > 0); },
      key: function (t) { return !t || t.state === 'empty' ? '' : t.emb ? t.emb + ':' + t.eid : t.ctx && t.ctx.meta && t.ctx.meta.id ? 'ti:' + t.ctx.meta.id + ':' + (t.vid || '') : t.priv ? 'pv' : 'pv'; },
      pos: function (t) { return ok(function () { return t.emb === 'yt' ? (t.yp && t.yp.getCurrentTime ? t.yp.getCurrentTime() : 0) : t.v && !t.live ? t.v.currentTime : 0; }, 0) || 0; },
      shape: function () {
        return S.slots.map(function (t) {
          var k = SM.key(t); if (!k) return { k: '' };
          if (t.emb) return { k: t.emb, id: t.eid, n: t.name, pos: Math.round(SM.pos(t) * 10) / 10 };
          if (k.indexOf('ti:') === 0) { var m = t.ctx.meta, v = t.ctx.video; return { k: 'ti', id: String(m.id), ty: m.type === 'series' ? 'series' : 'movie', n: String(t.name || m.name || '').slice(0, 120), p: String(m.poster || '').slice(0, 300), vid: t.vid || '', se: v ? [v.season, v.episode] : null, pos: Math.round(SM.pos(t) * 10) / 10 }; }
          return { k: 'pv', n: String(t.name || '').slice(0, 60) };
        });
      },
      sig: '', beatAt: 0, sent: false,
      tell: function (why) {
        if (!SM.host() || !ok(function () { return Party.peers.size; }, 0)) return;
        if (!SM.open()) { if (SM.sent) { SM.sent = false; SM.sig = ''; ok(function () { Party.send({ t: 'split', off: 1 }); }); } return; }
        var tiles = SM.shape(), sig = JSON.stringify([S.n, S.two(), S.started, S.paused, tiles.map(function (x) { return x.k + (x.id || '') + (x.vid || ''); })]);
        if (why === 'paint' && sig === SM.sig) return;
        if (why === 'beat' && Date.now() - SM.beatAt < 5000 && sig === SM.sig) return;
        SM.sig = sig; SM.beatAt = Date.now(); SM.sent = true;
        ok(function () { Party.send({ t: 'split', n: S.n, two: S.two(), on: !!S.started, pz: !!S.paused, tiles: tiles, at: Date.now() }); });
      },
      lead: null, busy: false,
      take: function (m, from) {
        if (from !== Party.hostId) return;
        // a kids seat never gets live streams, YouTube or the host's titles pushed to it by a party
        if (ok(function () { return typeof Seats !== 'undefined' && Seats.kids(); }, false)) { if (!m.off && !SM.kidTold) { SM.kidTold = true; ok(function () { Party.sysLine(T('The host opened Split Screen. Kids seats don\u2019t join it.')); }); } return; }
        if (m.off) { if (SM.lead && SM.open()) { SM.lead = null; ok(function () { Party.sysLine(T('The host closed Split Screen')); }); } SM.lead = null; return; }
        var n = Number(m.n); if (!(n >= 1 && n <= 9) || !Array.isArray(m.tiles) || m.tiles.length !== n) return;
        var first = !SM.lead; SM.lead = m; SM.lead.got = Date.now();
        if (SM.busy) return; SM.busy = true;
        try {
          ok(function () { if (!$1('#player').hidden && typeof closePlayer === 'function') closePlayer(); });
          ok(function () { var x = ST(); if (x && x.Player.isOpen()) x.Player.close(); });
          ok(function () { var Y = window.MkYouTubeHub; if (Y && Y.W && Y.W.i && !$1('#trailer').hidden) Y.W.close(); });
          if (!S.el || S.el.hidden) { S.open(); if (first) ok(function () { Party.sysLine(T('The host opened Split Screen')); }); }
          if (S.n !== n) { if (n === 2 && (m.two === 'side' || m.two === 'stack')) ok(function () { CFG[S.short() ? 'splitTwoPh' : 'splitTwo'] = m.two; }); S.setCount(n); }
          m.tiles.forEach(function (x, i) { SM.fill(i, x); });
          if (m.on && !S.started) S.startAll();
          if (S.started && !!m.pz !== !!S.paused) S.pauseAll(!!m.pz);
        } finally { SM.busy = false; }
        SM.sync();
      },
      fill: function (i, x) {
        var t = S.slots[i], have = SM.key(t);
        if (!x || !x.k) { if (have) S.clear(i); return; }
        if (x.k === 'tw' || x.k === 'kk' || x.k === 'yt') {
          if (!(x.k === 'tw' ? /^[a-z0-9_]{1,25}$/ : x.k === 'kk' ? /^[a-z0-9_-]{1,25}$/ : /^[\w-]{11}$/).test(String(x.id || ''))) return;
          if (have === x.k + ':' + x.id) return;
          if (x.k !== 'yt' && !stOn(x.k)) { SM.priv(i, T('Turn on Twitch and Kick in Settings to see this screen.')); return; }
          if (M.count(S.slots[i]) >= M.max()) { if (have !== 'pv') SM.priv(i, isTV() ? T('This TV can show one live stream or YouTube video in Split Screen at a time.') : T('This device can show two live streams or YouTube videos in Split Screen at a time.'), x.n); return; }
          M.put(i, { k: x.k, id: x.id, n: String(x.n || x.id).slice(0, 80), pos: Number(x.pos) || 0 }); return;
        }
        if (x.k === 'ti') {
          if (!/^[\w:.-]{1,80}$/.test(String(x.id || '')) || (x.vid && !/^[\w:.-]{1,120}$/.test(String(x.vid)))) return;
          if (have === 'ti:' + x.id + ':' + (x.vid || '')) return;
          var meta = { id: x.id, type: x.ty === 'series' ? 'series' : 'movie', name: String(x.n || '').split(' · ')[0], poster: /^https:\/\//.test(String(x.p || '')) ? x.p : undefined };
          var se = Array.isArray(x.se) && x.se.length === 2 ? { season: Number(x.se[0]), episode: Number(x.se[1]) } : null;
          ok(function () { S.findFor(i, { meta: meta, videoId: x.vid || null, video: se, name: String(x.n || meta.name || 'Film').slice(0, 120) }); });
          return;
        }
        if (have !== 'pv') SM.priv(i, T('This screen is only on the host’s device (their own channel or link).'), x.n);
      },
      priv: function (i, msg, name) {
        var t = S.slots[i]; if (t) S.stopVideo(t);
        S.slots[i] = { state: 'err', err: msg, name: String(name || '').slice(0, 60), priv: true };
        S.paint();
      },
      // guests: films, shows and YouTube follow the host's place (live streams are live anyway)
      sync: function () {
        var L = SM.lead; if (!L || SM.host() || !SM.open()) return;
        var gap = ok(function () { return Party.offsets.get(Party.hostId) || 0; }, 0), el = L.on && !L.pz ? Math.max(0, Date.now() + gap - L.at) / 1000 : 0;
        L.tiles.forEach(function (x, i) {
          var t = S.slots[i]; if (!t || !x || !(x.pos > 0) || SM.key(t).indexOf(x.k === 'ti' ? 'ti:' : x.k) !== 0) return;
          var want = x.pos + el, cur = SM.pos(t);
          if (t.emb === 'yt') { if (t.yp && t.ypOk && Math.abs(cur - want) > 2) ok(function () { t.yp.seekTo(want, true); }); return; }
          if (!t.emb && t.v && t.state === 'on' && isFinite(t.v.duration) && want < t.v.duration - 3 && Math.abs(cur - want) > 2.5) ok(function () { t.v.currentTime = want; });
        });
      },
      told: false,

      /* the party panel docked beside the screens */
      small: function () { return ok(function () { return matchMedia('(max-width: 760px) and (orientation: portrait)').matches; }, false); },
      lent: null,
      bar: function () {
        var top = $1('#spTop'); if (!top || !S.n || $1('#smParty', top) || typeof Party === 'undefined') return;
        var x = $1('[data-x8close]', top); if (!x) return;
        x.insertAdjacentHTML('beforebegin', '<button class="btn btn-ghost btn-sm" type="button" data-nav id="smParty" aria-label="' + h(T('Watch party')) + '"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg><span class="sp-bl">' + h(T('Watch party')) + '</span><span class="sm-n"></span></button>');
        $1('#smParty', top).addEventListener('click', function () { if (SM.lent) { SM.shut = true; SM.undock(); } else { SM.shut = false; SM.dock(); } });
        SM.badge();
      },
      badge: function () { var n = $1('#smParty .sm-n'); if (n) n.textContent = ok(function () { return Party.code ? String(Party.peers.size + 1) : ''; }, ''); var b = $1('#smParty'); if (b) b.setAttribute('aria-pressed', SM.lent ? 'true' : 'false'); },
      dock: function () {
        var room = $1('#spRoom'), b = $1('#partyDrawerBody'); if (!room || SM.lent) return;
        if (!b) { ok(function () { Party.openPanel(); }); return; }
        var d = D.createElement('aside'); d.className = 'sm-dock'; d.id = 'smDock';
        d.innerHTML = '<div class="sm-cams" id="smCams"></div><div class="sm-dh"><b>' + h(T('Watch party')) + '</b><button type="button" class="sm-dx" data-nav aria-label="' + h(T('Close')) + '"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div><div class="sm-db"></div>';
        room.parentNode.classList.add('sm-docked'); room.parentNode.insertBefore(d, room.nextSibling);
        var tp = $1('#spTop'); ok(function () { room.parentNode.style.setProperty('--sm-top', Math.round(tp.getBoundingClientRect().bottom - room.parentNode.getBoundingClientRect().top + 6) + 'px'); });
        d.insertAdjacentHTML('beforeend', '<div class="sm-react" aria-hidden="true"></div>');
        SM.lent = { p: b.parentNode, n: b.nextSibling }; $1('.sm-db', d).appendChild(b);
        $1('.sm-dx', d).addEventListener('click', function () { SM.shut = true; SM.undock(); });
        D.body.classList.add('sm-party');
        ok(function () { Party.render(); }); ok(function () { icons(); });
        SM.badge(); setTimeout(function () { M.place(); }, 0); setTimeout(function () { M.place(); }, 320);
      },
      undock: function () {
        var d = $1('#smDock'), b = $1('#partyDrawerBody'), l = SM.lent; SM.lent = null;
        if (l && b) ok(function () { l.p.insertBefore(b, l.n && l.n.parentNode === l.p ? l.n : null); });
        if (d) { if (d.parentNode) d.parentNode.classList.remove('sm-docked'); d.remove(); }
        D.body.classList.remove('sm-party'); SM.badge(); setTimeout(function () { M.place(); }, 0);
      },
    };

    /* party lines */
    var wire = function () {
      if (typeof Party === 'undefined' || !Party.onMsg || Party.__sm) return; Party.__sm = 1;
      var om = Party.onMsg;
      Party.onMsg = function (m) {
        if (!off() && m && m.t === 'split' && m._from && m._from !== this.me.id) { var p = this.peers.get(m._from); if (p) p.seen = Date.now(); SM.take(m, m._from); return; }
        var r = om.apply(this, arguments);
        if (!off() && m && m._from && m._from !== this.me.id) {
          if (m.t === 'hello' && this.isHost() && SM.open()) setTimeout(function () { SM.sig = ''; SM.tell('welcome'); }, 700);
          // the host went to a film, a live stream or a YouTube video: Split Screen closes here
          if ((m.t === 'goto' || m.t === 'stream' || m.t === 'ytp') && m._from === this.hostId && SM.lead && SM.open() && !m.off) { SM.lead = null; ok(function () { X8.close('splitLayer'); }); }
        }
        return r;
      };
      // while the host is in Split Screen no single film position goes out (it would pull everyone off it)
      var bs = Party.broadcastState; Party.broadcastState = function () { if (!off() && SM.open() && this.isHost()) return; return bs.apply(this, arguments); };
      // reactions in Split Screen rise in the party panel, never over a player
      var EM = { '\ud83d\ude02': 'laugh', '\ud83d\ude2e': 'wow', '\ud83d\ude0d': 'love', '\ud83d\udc4f': 'clap', '\ud83d\udd25': 'fire', '\ud83d\ude22': 'sad', '\ud83d\ude31': 'scream', '\ud83c\udf7f': 'popcorn' };
      var fl = Party.float; if (typeof fl === 'function') Party.float = function (e) {
        var bx = !off() && SM.open() && SM.lent && $1('#smDock .sm-react');
        if (bx && EM[e]) { var im = D.createElement('img'); im.src = 'em/' + EM[e] + '.webp'; im.alt = ''; im.style.left = (6 + Math.random() * 78) + '%'; bx.appendChild(im); setTimeout(function () { im.remove(); }, 2500); return; }
        if (bx) { var sp = D.createElement('span'); sp.textContent = String(e).slice(0, 4); sp.className = 'sm-txt'; sp.style.cssText = 'position:absolute;bottom:0;font-size:34px;left:' + (6 + Math.random() * 78) + '%;animation:smFly 2.4s ease-out forwards'; bx.appendChild(sp); setTimeout(function () { sp.remove(); }, 2500); return; }
        return fl.apply(this, arguments);
      };
      var jn = Party.join; Party.join = function () { var pr = jn.apply(this, arguments); Promise.resolve(pr).then(function () { if (SM.open()) setTimeout(function () { SM.sig = ''; SM.tell('join'); }, 900); }); return pr; };
    };
    wire();
    // guests' own changes would be undone by the host's next line: say so once
    D.addEventListener('click', function (e) {
      if (SM.told || !SM.lead || SM.host() || !SM.pon()) return; var b = e.target && e.target.closest && e.target.closest('#splitLayer [data-sa], #splitLayer [data-sc], #splitLayer [data-sx], #splitLayer #spLayout');
      if (b) { SM.told = true; ok(function () { toast(T('Only the host changes the screens for everyone'), 'info', 3600); }); }
    }, true);
    setInterval(function () {
      if (off()) return; hook(); wire();
      if (SM.open()) { SM.badge(); if (SM.host()) SM.tell('beat'); else if (SM.lead && Date.now() - (SM.lead.chk || 0) > 4000) { SM.lead.chk = Date.now(); SM.sync(); } }
      else if (SM.sent && SM.host()) SM.tell('close');
      if (!SM.open() && SM.lent) SM.undock();
      D.body.classList.toggle('sm-emb', SM.open() && S.slots.some(function (t) { return t && t.box; }));
      // in a party, the party panel (and its cameras) sit beside the screens by themselves: cameras over a player stop Twitch
      if (SM.open() && SM.pon() && !SM.lent && !SM.shut && !SM.small() && S.slots.some(function (t) { return t && t.emb; })) SM.dock();
      var cs = $1('#camStrip'); D.body.classList.toggle('sm-cams-on', !!(SM.lent && cs && [].some.call(cs.children, function (c) { return c.offsetHeight > 0; })));
    }, 1000);
    window.MkSplitMix = { M: M, SM: SM };
    return true;
  };
  var tries = 0;
  var go = function () { if (start() || ++tries > 120) return; setTimeout(go, 500); };
  go(); window.addEventListener('mkc:lazy', function () { start(); });
})();
