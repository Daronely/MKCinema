
/* 3.19 Streamers: Twitch and Kick inside MKCinema (the owner 12-05). Off until the person turns Twitch or Kick on (the shared
   "Add creators to your Home?" question and Settings > Home switches live in the 3.19 YouTube hub patch: CFG.stTwitch,
   CFG.stKick). Then Live TV gets a Streamers tab (who you follow, top live on each service, find anyone) and Home gets a
   "Live now" row that Arrange Home can move among the film and series rows (data-rk 'streamers-live').
   Video plays only in each service's own official embedded player, with its branding and ads as the service serves them;
   nothing is drawn over the player: our list sits beside it. Lists come from the official APIs through the
   streamers-relay edge function (app tokens need a secret that can't ship in the app). Twitch sign-in uses Twitch's own
   code sign-in (twitch.tv/activate), only to read who you follow; the token stays on this device.
   Kids seats never see any of it. Rollback: localStorage mkc:stOff=1. */
(function () {
  'use strict';
  if (typeof CFG === 'undefined' || typeof rowShell !== 'function' || typeof go !== 'function') return;
  try { if (localStorage.getItem('mkc:stOff') === '1') return; } catch (e) { /* storage off */ }
  var DEFS = { stTwitch: false, stKick: false, stFollow: [], stMature: false };
  if (typeof CFG_DEFAULTS === 'object') Object.keys(DEFS).forEach(function (k) { if (!(k in CFG_DEFAULTS)) CFG_DEFAULTS[k] = DEFS[k]; });
  Object.keys(DEFS).forEach(function (k) { if (!(k in CFG) || CFG[k] == null) CFG[k] = Array.isArray(DEFS[k]) ? DEFS[k].slice() : DEFS[k]; });
  var D = document, $1 = function (s, r) { return (r || D).querySelector(s); }, $all = function (s, r) { return Array.prototype.slice.call((r || D).querySelectorAll(s)); };
  var ok = function (fn, d) { try { return fn(); } catch (e) { return d; } };
  var TVM = ok(function () { return !!IS_TV; }, false);
  var kids = function () { return ok(function () { return typeof Seats !== 'undefined' && Seats.kids(); }, false); };
  var arr = function (v) { return Array.isArray(v) ? v : []; };
  var h = function (s) { return ok(function () { return esc(s); }, String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; })); };
  var note = function (m, k) { ok(function () { toast(m, k); }); };
  /* 3.19.2: the stream players play inside MKCinema and nothing in them can open a page: no new tab, no
     ad page, no "Visit KICK/Twitch" jump, and never replacing MKCinema. Their own buttons stay where they are.
     Twitch chat (computer only) may still open Twitch's sign-in or a posted link in a new tab. mkc:sbOff=1 = old way. */
  var SB = ok(function () { return localStorage.getItem('mkc:sbOff') === '1'; }, false) ? '' : 'allow-scripts allow-same-origin allow-presentation';
  var SV = { tw: { n: 'Twitch', c: '#bf94ff' }, kk: { n: 'Kick', c: '#53fc18' } };
  var on = function (s) { return !kids() && (s === 'tw' ? CFG.stTwitch === true : s === 'kk' ? CFG.stKick === true : (CFG.stTwitch === true || CFG.stKick === true)); };
  var svcs = function () { return ['tw', 'kk'].filter(on); };
  var fmtV = function (n) { n = Number(n) || 0; return n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(n); };
  var lang = function () { return ok(function () { return String(CFG.lang || '').slice(0, 2); }, ''); };
  var SVG = function (d, s) { return '<svg viewBox="0 0 24 24" width="' + (s || 18) + '" height="' + (s || 18) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var IC = {
    tab: '<path d="M2 20h.01"/><path d="M7 20v-4"/><path d="M12 20v-8"/><path d="M17 20V8"/><path d="M22 4v16"/>',
    back: '<path d="m15 18-6-6 6-6"/>', check: '<path d="M20 6 9 17l-5-5"/>', plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>', list: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>', user: '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
    party: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  };

  /* ================= lists from the official APIs (through streamers-relay) ================= */
  var Api = {
    mem: {}, TTL: 60e3,
    relay: function () { var c = ok(function () { return (typeof Account !== 'undefined' && Account.config && Account.config()) || {}; }, {}); return { url: String(c.url || '').replace(/\/+$/, ''), key: c.anonKey || '' }; },
    get: function (qs, fresh) {
      var self = this, m = this.mem[qs];
      if (!fresh && m && Date.now() - m.t < this.TTL) return m.p;
      var r = this.relay(); if (!r.url) return Promise.reject(new Error('offline'));
      var c = typeof AbortController === 'function' ? new AbortController() : null, t = setTimeout(function () { if (c) c.abort(); }, 10000);
      var p = fetch(r.url + '/functions/v1/streamers-relay?' + qs, { headers: { apikey: r.key }, credentials: 'omit', referrerPolicy: 'no-referrer', signal: c ? c.signal : undefined })
        .then(function (res) { return res.json().then(function (j) { if (res.status === 503 && j && j.setup) throw new Error('setup'); if (!res.ok) throw new Error(String((j && j.error) || res.status)); return j; }); })
        .finally(function () { clearTimeout(t); });
      this.mem[qs] = { t: Date.now(), p: p }; p.catch(function () { delete self.mem[qs]; });
      return p;
    },
    /* h321:twBody3 Twitch sign-in tokens go in a POST body, so they never appear in the address the server records. An older
       relay that reads only the address is asked once (?ping=1, no token in it) and then gets the old form. mkc:twBodyOff=1 = old form */
    legacy: null,
    secret: function (qs, data) {
      var self = this, old = function () { return self.get(qs + Object.keys(data).map(function (k) { return '&' + k + '=' + encodeURIComponent(data[k]); }).join(''), true); };
      if (Api.legacy === true || (typeof MkHz !== 'undefined' && MkHz.off('twBody'))) return old();
      var r = this.relay(); if (!r.url) return Promise.reject(new Error('offline'));
      return fetchT(r.url + '/functions/v1/streamers-relay?' + qs, { method: 'POST', headers: { apikey: r.key, 'content-type': 'application/json' }, body: JSON.stringify(data), credentials: 'omit', referrerPolicy: 'no-referrer' }, 10000)
        .then(function (res) { return res.json().then(function (j) { if (res.status === 503 && j && j.setup) throw new Error('setup'); if (!res.ok) { var e = new Error(String((j && j.error) || res.status)); e.status = res.status; throw e; } Api.legacy = false; return j; }); })
        .catch(function (e) {
          if (Api.legacy === false || String(e && e.message) === 'setup') throw e;
          return self.get('ping=1', true).then(function (p) { if (p && Number(p.v) >= 2) { Api.legacy = false; throw e; } Api.legacy = true; return old(); }, function () { throw e; });
        });
    },
    items: function (qs) { return this.get(qs).then(function (j) { return arr(j && j.items).filter(function (i) { return i && i.id; }); }); },
    clean: function (list) { var adult = CFG.stMature === true; return list.filter(function (i) { return adult || (!i.mature && !i.bet); }); },
    top: function (s) { var l = lang(); return this.items((s === 'tw' ? 'tw' : 'kk') + '=top' + (l ? '&lang=' + l : '')).then(this.clean.bind(this)); },
    live: function () {
      var self = this, f = Follow.list(), out = [];
      return Promise.all(svcs().map(function (s) {
        var ids = f.filter(function (x) { return x.s === s; }).map(function (x) { return x.id; });
        if (!ids.length) return null;
        return self.items(s + '=live&u=' + encodeURIComponent(ids.join(','))).then(function (l) { l.forEach(function (i) { if (i.live !== false) out.push(i); }); }).catch(function () { /* that service is quiet */ });
      })).then(function () { return out.sort(function (a, b) { return (b.v || 0) - (a.v || 0); }); });
    },
    find: function (q) {
      var self = this; q = String(q || '').trim(); if (!q) return Promise.resolve([]);
      var slug = q.toLowerCase().replace(/^https?:\/\/(www\.)?(twitch\.tv|kick\.com)\//, '').replace(/[^a-z0-9_-]/g, '');
      return Promise.all(svcs().map(function (s) {
        return (s === 'tw' ? self.items('tw=find&q=' + encodeURIComponent(q)) : self.items('kk=find&q=' + encodeURIComponent(slug))).catch(function () { return []; });
      })).then(function (r) { return [].concat.apply([], r); });
    },
  };

  /* ================= who you follow (synced like other settings; Twitch sign-in can bring yours) ================= */
  var Follow = {
    MAX: 200,
    list: function () { return arr(CFG.stFollow).filter(function (x) { return x && (x.s === 'tw' || x.s === 'kk') && /^[a-z0-9_-]{1,25}$/.test(String(x.id || '')); }).slice(0, this.MAX); },
    has: function (s, id) { return this.list().some(function (x) { return x.s === s && x.id === id; }); },
    set: function (i, yes) {
      var l = this.list().filter(function (x) { return !(x.s === i.s && x.id === i.id); });
      if (yes) l.unshift({ s: i.s, id: String(i.id).toLowerCase(), n: String(i.n || i.id).slice(0, 40) });
      ok(function () { setCfg('stFollow', l.slice(0, Follow.MAX)); });
      Api.mem = {};
    },
    add: function (list) {
      var l = this.list(), n = 0;
      list.forEach(function (i) { if (!l.some(function (x) { return x.s === i.s && x.id === i.id; })) { l.push({ s: i.s, id: i.id, n: i.n || i.id }); n++; } });
      ok(function () { setCfg('stFollow', l.slice(0, Follow.MAX)); }); Api.mem = {}; return n;
    },
  };

  /* ================= Twitch sign-in by code (twitch.tv/activate), only to bring who you follow ================= */
  var TwAuth = {
    KEY: 'mkc:stTw',
    get: function () { return ok(function () { return JSON.parse(localStorage.getItem(TwAuth.KEY) || 'null'); }, null); },
    put: function (v) { ok(function () { if (v) localStorage.setItem(TwAuth.KEY, JSON.stringify(v)); else localStorage.removeItem(TwAuth.KEY); }); },
    who: function () { var a = this.get(); return a && a.login ? a.login : ''; },
    token: function () {
      var a = this.get(); if (!a || !a.at) return Promise.reject(new Error('signed out'));
      if (Date.now() < (a.exp || 0) - 60e3) return Promise.resolve(a);
      return /* h321:twBody */ Api.secret('tw=refresh', { rt: a.rt || '' }).then(function (j) { if (!j.at) throw new Error('signed out'); a.at = j.at; a.rt = j.rt || a.rt; a.exp = j.exp; TwAuth.put(a); return a; });
    },
    helix: function (path) {
      var self = this;
      return Promise.all([this.token(), Api.get('tw=cfg')]).then(function (r) {
        return fetchT('https://api.twitch.tv/helix' + path, { headers: { authorization: 'Bearer ' + r[0].at, 'client-id': r[1].id }, credentials: 'omit', referrerPolicy: 'no-referrer' }, 10000)
          .then(function (res) { if (res.status === 401) { self.put(null); throw new Error('signed out'); } return res.json(); });
      });
    },
    // starts sign-in; draws the code and the address in box, resolves when the person said yes on Twitch
    start: function (box) {
      var self = this; this.stop();
      box.innerHTML = '<p class="st-muted">' + h('Connecting to Twitch…') + '</p>';
      return Api.get('tw=device', true).then(function (d) {
        if (!d || !d.dc) throw new Error('no code');
        var link = 'https://www.twitch.tv/activate?device-code=' + encodeURIComponent(d.code);
        var qr = ok(function () { return typeof qrSvg === 'function' ? qrSvg(link) : ''; }, '');
        box.innerHTML = '<div class="st-code">' + (qr ? '<div class="st-qr">' + qr + '</div>' : '') + '<div><p>' + h('On your phone or computer, open twitch.tv/activate and enter this code:') + '</p><b class="st-big" translate="no">' + h(d.code) + '</b>'
          + (TVM ? '' : '<p><a class="btn btn-ghost" href="' + h(link) + '" target="_blank" rel="noopener">' + h('Open Twitch') + '</a></p>') + '</div></div>';
        return new Promise(function (res, rej) {
          var every = Math.max(5, Number(d.every) || 5) * 1000;
          var poll = function () {
            if (!box.isConnected || Date.now() > d.until) { self.stop(); rej(new Error('stopped')); return; }
            /* h321:twBody2 */ Api.secret('tw=poll', { dc: d.dc }).then(function (j) {
              if (j && j.at) {
                self.stop(); var a = { at: j.at, rt: j.rt, exp: j.exp }; self.put(a);
                self.helix('/users').then(function (u) { var me = arr(u && u.data)[0] || {}; a.login = me.login || ''; a.uid = me.id || ''; self.put(a); res(a); }).catch(rej);
              } else self.t = setTimeout(poll, every);
            }).catch(function () { self.t = setTimeout(poll, every * 2); });
          };
          self.t = setTimeout(poll, every);
        });
      });
    },
    stop: function () { clearTimeout(this.t); this.t = 0; },
    follows: function () {
      var a = this.get(); if (!a || !a.uid) return Promise.resolve([]);
      var out = [], self = this;
      var page = function (after, n) {
        return self.helix('/channels/followed?first=100&user_id=' + encodeURIComponent(a.uid) + (after ? '&after=' + encodeURIComponent(after) : '')).then(function (j) {
          arr(j && j.data).forEach(function (c) { if (c.broadcaster_login) out.push({ s: 'tw', id: String(c.broadcaster_login).toLowerCase(), n: c.broadcaster_name || c.broadcaster_login }); });
          var next = j && j.pagination && j.pagination.cursor; return next && n < 1 ? page(next, n + 1) : out;
        });
      };
      return page('', 0);
    },
    out: function () { this.stop(); this.put(null); },
  };

  /* ================= cards (the app's own wide card, like Continue watching) ================= */
  var Card = {
    html: function (i, n, key) {
      var img = i.img || i.av || '', live = i.live !== false;
      return '<div class="card wide st-card' + (img ? '' : ' st-plain') + '" tabindex="0" role="button" data-nav data-stc="' + key + ':' + n + '" aria-label="' + h((i.n || i.id) + ', ' + SV[i.s].n) + '">'
        + '<div class="card-inner"><div class="layer l0">' + (img ? '<img src="' + h(img) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-nofb="1">' : '<span class="st-noimg" translate="no">' + h(i.n || i.id) + '</span>') + '</div><div class="layer l1"></div><div class="layer l2">'
        + (live ? '<span class="st-live" translate="no">LIVE</span>' : '')
        + '<div class="info st-info"><div class="pills"><span class="pill st-svc mk-svc mk-svc-' + (i.s === 'tw' ? 'tw' : 'kick') + '" style="--stc:' + SV[i.s].c + '" translate="no">' + SV[i.s].n + '</span>' + (live && i.v ? '<span class="pill">' + SVG(IC.user, 11) + fmtV(i.v) + '</span>' : '') + (!live ? '<span class="pill">' + h('Offline') + '</span>' : '') + (i.cat ? '<span class="pill st-cat" translate="no">' + h(i.cat) + '</span>' : '') + '</div>'
        + '<div class="card-title" translate="no">' + h(i.n || i.id) + '</div></div></div></div></div>';
    },
    bind: function (root, items, key) {
      var pick = function (e) { var c = e.target.closest && e.target.closest('[data-stc^="' + key + ':"]'); if (!c) return null; return items[Number(c.dataset.stc.split(':')[1])]; };
      root.addEventListener('click', function (e) { var i = pick(e); if (!i) return; e.preventDefault(); e.stopPropagation(); Player.open(i, items); }, true);
      root.addEventListener('keydown', function (e) { if (e.key !== 'Enter' && e.keyCode !== 13 && e.keyCode !== 23) return; var i = pick(e); if (!i) return; e.preventDefault(); e.stopPropagation(); Player.open(i, items); }, true);
    },
  };

  /* ================= Live TV > Streamers tab ================= */
  var Tab = {
    act: false, svc: '', seq: 0,
    view: function () { return $1('#view-tv.on'); },
    btn: function () { return '<button type="button" role="tab" data-nav data-sttab class="' + (this.act ? 'on' : '') + '" aria-selected="' + this.act + '">' + SVG(IC.tab, 24) + h('Live streams') + '</button>'; },
    // the Live TV hub redraws its tab bar on every visit; ours goes back in after Channels each time
    sync: function () {
      var sw = $1('#lhHub .lh-sw'); if (!sw) return;
      var has = $1('[data-sttab]', sw);
      if (!on() || !$1('#view-tv')) { if (has) has.remove(); if (this.act) this.leave(); return; }
      if (!has) {
        var first = $1('[data-lhv]', sw); if (!first) return;
        first.insertAdjacentHTML('afterend', this.btn()); has = $1('[data-sttab]', sw);
        has.addEventListener('click', function () { Tab.enter(); });
        $all('[data-lhv],[data-spxopen]', sw).forEach(function (b) { b.addEventListener('click', function () { if (Tab.act) { Tab.leave(); if (b.dataset.lhv === 'tv') { b.classList.add('on'); b.setAttribute('aria-selected', 'true'); } } }, true); });
      }
      if (this.act) { $all('[data-lhv],[data-spxopen]', sw).forEach(function (b) { b.classList.remove('on'); b.setAttribute('aria-selected', 'false'); }); has.classList.add('on'); has.setAttribute('aria-selected', 'true'); if (!this.view()) this.leave(); }
    },
    enter: function (n) {
      // go('tv') may never take (no Live TV rows yet): stop after about six seconds instead of retrying for the session
      if (!this.view()) { if ((n || 0) >= 50) return; ok(function () { go('tv'); }); setTimeout(function () { Tab.enter((n || 0) + 1); }, 120); return; }
      this.act = true; D.documentElement.classList.add('st-tab'); this.sync(); this.draw();
    },
    leave: function () {
      this.act = false; D.documentElement.classList.remove('st-tab'); var b = $1('#stHub'); if (b) b.remove();
      var t = $1('#lhHub [data-sttab]'); if (t) { t.classList.remove('on'); t.setAttribute('aria-selected', 'false'); }
    },
    draw: function () {
      var view = this.view(), hub = $1('#lhHub'); if (!view || !hub) return;
      var box = $1('#stHub'); if (!box) { box = D.createElement('div'); box.id = 'stHub'; hub.after(box); }
      var ss = svcs(); if (ss.indexOf(this.svc) < 0) this.svc = '';
      var who = TwAuth.who(), seq = ++this.seq;
      var seg = ss.length > 1 ? '<div class="segc st-seg" role="tablist" data-nav-band>' + [['', 'All']].concat(ss.map(function (s) { return [s, SV[s].n]; })).map(function (x) { return '<button type="button" role="tab" data-nav data-stsvc="' + x[0] + '" class="' + (Tab.svc === x[0] ? 'on' : '') + '"' + (x[0] ? ' translate="no"' : '') + '>' + (x[0] ? logo(x[0], x[1]) : '') + (x[0] === 'kk' ? '' : '<span>' + h(x[1]) + '</span>') + '</button>'; }).join('') + '</div>' : '';
      var sign = on('tw') ? (who ? '<button type="button" class="chip" data-nav data-stout>' + SVG(IC.check, 14) + '<span>' + h('Twitch') + ': <b translate="no">' + h(who) + '</b></span></button>' : '<button type="button" class="chip st-sign" data-nav data-stsign>' + SVG(IC.user, 14) + h('Sign in with Twitch') + '</button>') : '';
      box.innerHTML = '<div class="st-bar" data-nav-band>' + seg + '<label class="st-find">' + SVG(IC.search, 16) + '<input type="search" data-nav enterkeyhint="search" placeholder="' + h('Find a streamer to follow') + '" aria-label="' + h('Find a streamer to follow') + '"></label>' + sign + '</div><div id="stSignBox"></div><div id="stFound"></div><div id="stRows"></div>';
      $all('[data-stsvc]', box).forEach(function (b) { b.addEventListener('click', function () { Tab.svc = b.dataset.stsvc; Tab.draw(); }); });
      var si = $1('[data-stsign]', box); if (si) si.addEventListener('click', function () { Tab.signIn(); });
      var so = $1('[data-stout]', box); if (so) so.addEventListener('click', function () { TwAuth.out(); note('Signed out of Twitch'); Tab.draw(); });
      var inp = $1('.st-find input', box), ft = 0;
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.keyCode === 13) { e.preventDefault(); clearTimeout(ft); Tab.find(inp.value); } });
      inp.addEventListener('input', function () { clearTimeout(ft); ft = setTimeout(function () { Tab.find(inp.value); }, 600); });
      this.rows(seq);
    },
    rows: function (seq) {
      var el = $1('#stRows'); if (!el) return;
      var want = this.svc ? [this.svc] : svcs(), parts = [];
      var sec = function (id, title) { var s = rowShell(title, '', { id: id }); s.classList.add('st-row'); el.appendChild(s); return s; };
      if (Follow.list().some(function (x) { return want.indexOf(x.s) >= 0; })) {
        var fs = sec('stFol', 'Live streams from who you follow');
        parts.push(Api.live().then(function (l) {
          if (seq !== Tab.seq) return; l = l.filter(function (i) { return want.indexOf(i.s) >= 0; });
          if (!l.length) { fillRail(fs, '', 'None of the streamers you follow are live right now.'); return; }
          fillRail(fs, l.map(function (i, n) { return Card.html(i, n, 'fol'); }).join('')); Card.bind(fs, l, 'fol');
        }).catch(function (e) { Tab.fail(fs, e); }));
      }
      want.forEach(function (s) {
        var ts = sec('stTop' + s, s === 'tw' ? 'Top live streams on Twitch' : 'Top live streams on Kick');
        parts.push(Api.top(s).then(function (l) {
          if (seq !== Tab.seq) return; l = l.slice(0, 24);
          fillRail(ts, l.map(function (i, n) { return Card.html(i, n, 'top' + s); }).join(''), 'Nothing is streaming live right now.'); Card.bind(ts, l, 'top' + s);
        }).catch(function (e) { Tab.fail(ts, e); }));
      });
      return Promise.all(parts);
    },
    fail: function (sec, e) {
      var m = String(e && e.message) === 'setup' ? 'Twitch and Kick lists are not switched on yet. They will appear here soon.' : 'Twitch and Kick did not answer. Try again in a minute.';
      fillRail(sec, '', m);
    },
    find: function (q) {
      var box = $1('#stFound'); if (!box) return; q = String(q || '').trim();
      if (q.length < 2) { box.innerHTML = ''; return; }
      var seq = ++this.fseq;
      box.innerHTML = '<p class="st-muted">' + h('Searching…') + '</p>';
      Api.find(q).then(function (l) {
        if (seq !== Tab.fseq) return;
        if (!l.length) { box.innerHTML = '<p class="st-muted">' + h('No streamer found with that name.') + '</p>'; return; }
        box.innerHTML = '<div class="st-found">' + l.slice(0, 16).map(function (i, n) {
          var f = Follow.has(i.s, i.id);
          return '<div class="st-fi"><button type="button" class="st-fp" data-nav data-stfp="' + n + '">' + (i.av ? '<img src="' + h(i.av) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '<span class="st-av">' + h(String(i.n || i.id).slice(0, 1).toUpperCase()) + '</span>') + '<span><b translate="no">' + h(i.n || i.id) + '</b><small><span class="st-svc" style="--stc:' + SV[i.s].c + '" translate="no">' + SV[i.s].n + '</span>' + (i.live ? ' · <span translate="no">LIVE</span>' : '') + (i.cat ? ' · <span translate="no">' + h(i.cat) + '</span>' : '') + '</small></span></button>'
            + '<button type="button" class="chip' + (f ? ' on' : '') + '" data-nav data-stff="' + n + '">' + SVG(f ? IC.check : IC.plus, 14) + h(f ? 'Followed' : 'Follow') + '</button></div>';
        }).join('') + '</div>';
        $all('[data-stfp]', box).forEach(function (b) { b.addEventListener('click', function () { Player.open(l[+b.dataset.stfp], l); }); });
        $all('[data-stff]', box).forEach(function (b) { b.addEventListener('click', function () { var i = l[+b.dataset.stff], f = !Follow.has(i.s, i.id); Follow.set(i, f); b.classList.toggle('on', f); b.innerHTML = SVG(f ? IC.check : IC.plus, 14) + h(f ? 'Followed' : 'Follow'); }); });
      }).catch(function (e) { if (seq === Tab.fseq) box.innerHTML = '<p class="st-muted">' + h(String(e && e.message) === 'setup' ? 'Twitch and Kick lists are not switched on yet. They will appear here soon.' : 'Twitch and Kick did not answer. Try again in a minute.') + '</p>'; });
    },
    fseq: 0,
    signIn: function () {
      var box = $1('#stSignBox'); if (!box) return;
      TwAuth.start(box).then(function () { return TwAuth.follows(); }).then(function (l) {
        var n = Follow.add(l); box.innerHTML = ''; note(n ? 'Added ' + n + ' streamers you follow on Twitch' : 'Signed in to Twitch'); Tab.draw();
      }).catch(function (e) { if (String(e && e.message) !== 'stopped') box.innerHTML = '<p class="st-muted">' + h('Twitch sign-in did not finish. Try again.') + '</p>'; });
    },
    init: function () {
      var t = 0, later = function () { clearTimeout(t); t = setTimeout(function () { Tab.sync(); }, 40); };
      if (typeof MkHz === 'undefined' || MkHz.off('featIdle')) { new MutationObserver(later).observe(D.body, { childList: true, subtree: true }); setInterval(function () { if (Tab.act && !Tab.view()) Tab.leave(); }, 800); return; }
      /* h321:stTab the Live TV tab bar is watched only while Live TV is open with Twitch or Kick on (it was the whole page, always) */
      var mo = new MutationObserver(later), at = null;
      MkHz.ev(function () {
        var tv = ok(function () { return S.view === 'tv'; }, false), v = on() && tv ? $1('#view-tv') : null;
        if (v !== at) { mo.disconnect(); at = v; if (v) mo.observe(v, { childList: true, subtree: true }); later(); }
        if (Tab.act && !tv) Tab.leave();
      });
    },
  };

  /* ================= Home: "Live now" row, movable with Arrange Home ================= */
  var Home = {
    seen: typeof WeakSet === 'function' ? new WeakSet() : null,
    paint: function (rows) {
      if ($1('#stRow', rows)) return;
      var sec = rowShell('Live streams', '', { id: 'stRow' }); sec.dataset.rk = 'streamers-live';
      var a = $1('#cwRow', rows) || rows.firstElementChild; if (a) a.after(sec); else rows.prepend(sec);
      Promise.all([Api.live().catch(function () { return []; })].concat(svcs().map(function (s) { return Api.top(s).catch(function () { return []; }); }))).then(function (r) {
        if (!sec.isConnected) return;
        var seen = {}, l = [];
        r[0].concat.apply(r[0], r.slice(1).map(function (x) { return x.slice(0, 12); })).forEach(function (i) { var k = i.s + ':' + i.id; if (!seen[k]) { seen[k] = 1; l.push(i); } });
        if (!l.length) { sec.remove(); return; }
        l = l.slice(0, 24); fillRail(sec, l.map(function (i, n) { return Card.html(i, n, 'home'); }).join('')); Card.bind(sec, l, 'home');
      });
    },
    check: function () {
      var rows = $1('#homeRows'), f = rows && rows.firstElementChild; if (!f) return;
      if (!on()) { var o = $1('#stRow', rows); if (o) o.remove(); return; }
      if (this.seen && this.seen.has(f) && $1('#stRow', rows)) return;
      if (this.seen) this.seen.add(f);
      ok(function () { Home.paint(rows); });
    },
    init: function () { var f = function () { if (ok(function () { return S.view === 'home'; }, false)) Home.check(); }; if (typeof MkHz === 'undefined' || MkHz.off('featIdle')) setInterval(f, 1000); else MkHz.home(f); /* h321:stHome */ },
  };

  /* ================= the player: the service's own player, our list beside it (never over it) ================= */
  var Player = {
    cur: null, list: [], foc: 0, side: true,
    el: function () {
      var el = $1('#stLayer'); if (el) return el;
      el = D.createElement('div'); el.id = 'stLayer'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Streamers');
      el.innerHTML = '<div class="stp-v"></div><aside class="stp-side"></aside><span class="stp-sink" tabindex="-1"></span>';
      D.body.appendChild(el);
      ok(function () { if (MENU_LAYERS.indexOf('stLayer') < 0) MENU_LAYERS.push('stLayer'); });
      return el;
    },
    isOpen: function () { var e = $1('#stLayer'); return !!(e && !e.hidden); },
    src: function (i) {
      var host = location.hostname;
      return i.s === 'tw' ? 'https://player.twitch.tv/?channel=' + encodeURIComponent(i.id) + '&parent=' + encodeURIComponent(host) + '&autoplay=true&muted=false'
        : 'https://player.kick.com/' + encodeURIComponent(i.id) + '?autoplay=true&muted=false';
    },
    open: function (i, list) {
      if (!i || !SV[i.s]) return;
      /* 3.20.1: a YouTube video left in the corner closes instead of playing on under the stream (rollback mkc:ytFreeOff=1) */
      try { if (localStorage.getItem('mkc:ytFreeOff') !== '1' && window.MkYouTubeHub && MkYouTubeHub.W && MkYouTubeHub.W.i && !document.getElementById('trailer').hidden && typeof closeTrailer === 'function') closeTrailer(); } catch (e) { /* already closed */ }
      var el = this.el(); this.cur = i;
      this.list = arr(list).slice(0, 30); this.chat = false; this.side = true; SP.give();
      el.classList.toggle('stp-tw', i.s === 'tw');
      el.classList.toggle('stp-ph', !TVM && ok(function () { return matchMedia('(orientation: portrait) and (max-width: 820px)').matches; }, false));
      $1('.stp-v', el).innerHTML = '<iframe' + (SB ? ' sandbox="' + SB + '"' : '') + ' allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen title="' + h(SV[i.s].n) + '" referrerpolicy="strict-origin-when-cross-origin" src="' + h(this.src(i)) + '"></iframe>';
      ok(function () { openLayer('stLayer'); }); el.hidden = false; el.classList.remove('stp-hide');
      this.foc = Math.max(0, this.list.findIndex(function (x) { return x.s === i.s && x.id === i.id; }));
      this.drawSide();
      // the follows list first: who you follow and is live now, then what you opened it from
      Api.live().then(function (l) { if (!Player.isOpen() || !l.length) return; var seen = {}; Player.list = l.concat(Player.list).filter(function (x) { var k = x.s + ':' + x.id; if (seen[k]) return false; seen[k] = 1; return true; }).slice(0, 30); Player.foc = Math.max(0, Player.list.findIndex(function (x) { return x.s === Player.cur.s && x.id === Player.cur.id; })); Player.drawSide(); }).catch(function () { /* keep the list */ });
      if (TVM) { var sink = $1('.stp-sink', el); if (!$1('#remote')) sink.id = 'remote'; this.focusList(); clearTimeout(this.hideT); this.hideT = setTimeout(function () { Player.hideSide(); }, 6000); }
      SP.tell();
    },
    drawSide: function () {
      var el = this.el(), i = this.cur, side = $1('.stp-side', el); if (!i) return;
      var f = Follow.has(i.s, i.id), pv = this.chat === 'party' && SP.on(), chat = this.chat === true && i.s === 'tw' && !TVM; SP.give();
      side.innerHTML = '<div class="stp-top"><button type="button" class="stp-back" data-nav data-stpx aria-label="' + h('Back') + '">' + SVG(IC.back, 18) + '</button><div class="stp-nm"><b translate="no">' + h(i.n || i.id) + '</b><span><span class="st-svc" style="--stc:' + SV[i.s].c + '" translate="no">' + SV[i.s].n + '</span>' + (i.cat ? ' · <span translate="no">' + h(i.cat) + '</span>' : '') + '</span></div></div>'
        + '<div class="stp-acts"><button type="button" class="chip stp-fol' + (f ? ' on' : '') + '" data-nav data-stpf>' + SVG(f ? IC.check : IC.plus, 14) + h(f ? 'Followed' : 'Follow') + '</button>' + (SP.on() ? '<button type="button" class="chip stp-fol stp-pty' + (pv ? ' on' : '') + '" data-nav data-stpp aria-pressed="' + pv + '">' + SVG(IC.party, 14) + (SP.code() ? '<span translate="no">' + h(SP.code()) + '</span> · ' + SP.count() : h('Watch party')) + '</button>' : '') + '</div>'
        + (pv ? '<div class="stp-lh">' + h('Watch party') + '</div><div class="stp-party"></div>' : i.s === 'tw' && !TVM ? '<div class="segc stp-tabs" role="tablist"><button type="button" role="tab" data-nav data-stpt="0" class="' + (chat ? '' : 'on') + '">' + SVG(IC.list, 14) + h('Live streams') + '</button><button type="button" role="tab" data-nav data-stpt="1" class="' + (chat ? 'on' : '') + '">' + SVG(IC.chat, 14) + h('Chat') + '</button></div>' : '<div class="stp-lh">' + h('Live streams') + '</div>')
        + (pv ? '' : chat ? '<iframe class="stp-chat"' + (SB ? ' sandbox="' + SB + ' allow-forms allow-popups allow-popups-to-escape-sandbox"' : '') + ' title="' + h('Chat') + '" src="https://www.twitch.tv/embed/' + encodeURIComponent(i.id) + '/chat?parent=' + encodeURIComponent(location.hostname) + '&darkpopout"></iframe>'
          : '<div class="stp-list">' + this.list.map(function (x, n) { return '<button type="button" class="stp-i' + (x.s === i.s && x.id === i.id ? ' on' : '') + '" data-nav data-stpi="' + n + '">' + (x.img ? '<img src="' + h(x.img) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '<span class="stp-noimg"></span>') + '<span><b translate="no">' + h(x.n || x.id) + '</b><small><span class="st-svc" style="--stc:' + SV[x.s].c + '" translate="no">' + SV[x.s].n + '</span>' + (x.v ? ' ' + fmtV(x.v) : '') + '</small></span></button>'; }).join('') + '</div>')
        + (TVM ? '<div class="stp-hint"><span><kbd>OK</kbd>' + h('Switch stream') + '</span><span><kbd>' + SVG(IC.back, 12) + '</kbd>' + h('Hide list') + '</span></div><p class="stp-tip">' + h('With the list hidden, OK lets you use the player\'s own buttons.') + '</p>' : '');
      $1('[data-stpx]', side).addEventListener('click', function () { Player.close(); });
      $1('[data-stpf]', side).addEventListener('click', function () { Follow.set(Player.cur, !Follow.has(Player.cur.s, Player.cur.id)); Player.drawSide(); });
      $all('[data-stpt]', side).forEach(function (b) { b.addEventListener('click', function () { Player.chat = b.dataset.stpt === '1'; Player.drawSide(); }); });
      var pb = $1('[data-stpp]', side); if (pb) pb.addEventListener('click', function () { Player.chat = Player.chat === 'party' ? false : 'party'; Player.drawSide(); });
      if (pv) SP.take($1('.stp-party', side));
      $all('[data-stpi]', side).forEach(function (b) { b.addEventListener('click', function () { var x = Player.list[+b.dataset.stpi]; if (x && !(x.s === Player.cur.s && x.id === Player.cur.id)) Player.swap(x); }); });
      if (TVM && this.side) this.focusList();
    },
    swap: function (x) {
      this.cur = x; $1('#stLayer').classList.toggle('stp-tw', x.s === 'tw'); var f = $1('#stLayer .stp-v iframe'); if (f) f.src = this.src(x); SP.tell(); SP.note();
      this.foc = Math.max(0, this.list.findIndex(function (y) { return y.s === x.s && y.id === x.id; })); this.drawSide();
    },
    redrawChip: function () { var b = $1('#stLayer [data-stpp]'); if (!b) return; var c = SP.code(); b.innerHTML = SVG(IC.party, 14) + (c ? '<span translate="no">' + h(c) + '</span> · ' + SP.count() : h('Watch party')); },
    focusList: function () { var b = $all('#stLayer [data-stpi]')[this.foc] || $1('#stLayer [data-stpx]'); if (b) ok(function () { b.focus({ preventScroll: false }); $all('#stLayer .nav-focus').forEach(function (x) { x.classList.remove('nav-focus'); }); b.classList.add('nav-focus'); }); },
    hideSide: function () { if (!TVM || !this.isOpen()) return; this.side = false; $1('#stLayer').classList.add('stp-hide'); var s = $1('#stLayer .stp-sink'); ok(function () { s.focus({ preventScroll: true }); }); },
    showSide: function () { this.side = true; $1('#stLayer').classList.remove('stp-hide'); this.focusList(); clearTimeout(this.hideT); this.hideT = setTimeout(function () { Player.hideSide(); }, 8000); },
    close: function () {
      if (!this.isOpen()) return; clearTimeout(this.hideT); SP.give(); this.chat = false;
      var el = $1('#stLayer'); $1('.stp-v', el).innerHTML = ''; $1('.stp-side', el).innerHTML = ''; el.classList.remove('stp-hide');
      var s = $1('.stp-sink', el); if (s.id === 'remote') s.removeAttribute('id');
      ok(function () { closeLayer('stLayer'); }); el.hidden = true; this.cur = null; SP.tell();
      ok(function () { if (TVM && typeof Nav !== 'undefined') Nav.settle(); });
    },
    // TV remote: Up/Down move in the list, OK switches, Left/Right show the list, Back hides it then closes
    key: function (e) {
      if (!Player.isOpen()) return;
      var k = e.key, c = e.keyCode;
      if (!TVM) { if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); Player.close(); } return; }
      var up = k === 'ArrowUp' || c === 38, dn = k === 'ArrowDown' || c === 40, lr = k === 'ArrowLeft' || k === 'ArrowRight' || c === 37 || c === 39, okk = k === 'Enter' || c === 13 || c === 23;
      if (!(up || dn || lr || okk)) return;
      e.preventDefault(); e.stopPropagation();
      // list hidden: OK hands the remote to the service's own player (its buttons, like Start watching); arrows bring the list back
      if (!Player.side) { if (okk) { var fr = $1('#stLayer .stp-v iframe'); if (fr) ok(function () { fr.focus(); }); return; } Player.showSide(); return; }
      clearTimeout(Player.hideT); Player.hideT = setTimeout(function () { Player.hideSide(); }, 8000);
      var items = $all('#stLayer [data-nav]'), at = items.indexOf(D.activeElement);
      if (up || dn) { var n = Math.max(0, Math.min(items.length - 1, (at < 0 ? 0 : at) + (dn ? 1 : -1))); var b = items[n]; if (b) { b.focus(); items.forEach(function (x) { x.classList.remove('nav-focus'); }); b.classList.add('nav-focus'); if (b.dataset.stpi) Player.foc = +b.dataset.stpi; } return; }
      if (okk && D.activeElement && $1('#stLayer').contains(D.activeElement)) D.activeElement.click();
    },
    init: function () {
      D.addEventListener('keydown', this.key, true);
      // Back closes our list, then our player, before anything else
      ok(function () {
        var prev = back;
        back = function () { if (Player.isOpen()) { var ae = D.activeElement; if (TVM && ae && ae.tagName === 'IFRAME' && $1('#stLayer').contains(ae)) { Player.showSide(); return; } if (TVM && Player.side && Player.cur) { Player.hideSide(); return; } Player.close(); return; } return prev.apply(this, arguments); };
      });
    },
  };


  /* ================= 3.19.1 watch party: the host's live stream for everyone in the party =================
     The party itself (code, invite link, voice, chat, reactions, members) is the app's own Party; this only adds a
     'stream' line: the host says which channel is on, everyone else's player follows. Live video needs no seek sync.
     The party panel is the app's own (#partyDrawerBody), lent to our side list while the Party view is open.
     Rollback: localStorage mkc:spOff=1 */
  var SP = {
    on: function () { return ok(function () { return typeof Party !== 'undefined' && !!Party.send && localStorage.getItem('mkc:spOff') !== '1'; }, false); },
    code: function () { return ok(function () { return Party.code || ''; }, ''); },
    count: function () { return ok(function () { return Party.peers.size + 1; }, 1); },
    host: function () { return ok(function () { return !!Party.code && Party.isHost(); }, false); },
    // the app's party panel, moved into our side list and back
    lent: null,
    take: function (box) {
      if (!box) return; var b = $1('#partyDrawerBody'); if (!b) { box.innerHTML = '<p class="stp-tip">' + h('Watch party') + '</p>'; return; }
      if (!this.lent) this.lent = { p: b.parentNode, n: b.nextSibling };
      box.appendChild(b); ok(function () { Party.render(); }); SP.trim();
      ok(function () { if (typeof icons === 'function') icons(); });
    },
    // film-only controls (countdown to press Play together, film volume while people talk) mean nothing on a live stream
    trim: function () {
      if (!this.lent) return; var b = $1('#stLayer #partyDrawerBody'); if (!b) return;
      $all('[data-ppx="count"], .pzv-note', b).forEach(function (e) { e.hidden = true; e.style.display = 'none'; });
      $all('.pzv-row', b).forEach(function (e) { if (/film/i.test(e.getAttribute('data-en') || '') || $1('[data-duck], input[name="duck"], .segc', e)) { e.hidden = true; e.style.display = 'none'; } });
    },
    give: function () {
      var l = this.lent; if (!l) return; this.lent = null; var b = $1('#partyDrawerBody'); if (!b || !l.p) return;
      ok(function () { l.p.insertBefore(b, l.n && l.n.parentNode === l.p ? l.n : null); });
    },
    // host: say which stream is on (or that none is) to the whole party
    tell: function () {
      if (!SP.on() || !SP.host() || !SP.count() || Party.peers.size === 0) return; var c = Player.cur;
      ok(function () { Party.send(c ? { t: 'stream', s: c.s, id: String(c.id), n: String(c.n || c.id).slice(0, 60), cat: String(c.cat || '').slice(0, 60), mature: !!c.mature, bet: !!c.bet /* h321:partyTell */ } : { t: 'stream', off: 1 }); });
    },
    told: false,
    note: function () { if (SP.on() && SP.code() && !SP.host() && !SP.told) { SP.told = true; ok(function () { toast(h('Only the host changes the stream for everyone'), 'info', 3600); }); } },
    /* h321:partyGuard the screen that receives decides: its own Twitch/Kick switches and its adult/gambling filter, checked
       against the service's own list, whatever the host sends (mkc:partyGuardOff=1 = trust the host) */
    okIds: {},
    checked: function (m) { var t = SP.okIds[m.s + ':' + m.id]; return !!t && Date.now() - t < 600e3 && !m.mature && !m.bet; },
    check: function (m, from) {
      var no = function (w) { ok(function () { Party.sysLine(w); }); };
      var adult = 'The host is watching a live stream for adults. It stays off on this screen.', unk = 'The host’s live stream could not be checked here, so it stays off on this screen.';
      if (m.mature || m.bet) { no(adult); return; }
      var k = m.s + ':' + m.id; if (SP.checking === k) return; SP.checking = k;
      Api.items(m.s + '=live&u=' + encodeURIComponent(m.id)).then(function (l) {
        var i = l.filter(function (x) { return x && String(x.id).toLowerCase() === String(m.id).toLowerCase(); })[0];
        if (!i) { no(unk); return; }
        if (i.mature || i.bet) { no(adult); return; }
        SP.okIds[k] = Date.now(); if (Party.code && from === Party.hostId) SP.take2(m, from);
      }, function () { no(unk); }).then(function () { SP.checking = ''; });
    },
    // member: follow the host's stream
    take2: function (m, from) {
      if (from !== Party.hostId) return;
      // 3.20.1: a kids seat never gets a live stream pushed to it by a party
      if (kids()) { if (!m.off && !SP.kidTold) { SP.kidTold = true; ok(function () { Party.sysLine('The host is watching a live stream. Kids seats don\u2019t show live streams.'); }); } return; }
      if (m.off) { if (Player.isOpen()) Party.sysLine('The host closed the live stream'); return; }
      if (!SV[m.s] || !(m.s === 'tw' ? /^[a-z0-9_]{1,25}$/ : /^[a-z0-9_-]{1,25}$/).test(String(m.id || ''))) return;
      if (!(typeof MkHz !== 'undefined' && MkHz.off('partyGuard'))) { /* h321:partyGuard2 */
        if (!on(m.s)) { if (!SP.offTold) { SP.offTold = true; ok(function () { Party.sysLine('The host is watching a live stream on ' + SV[m.s].n + ', which is off on this screen.'); }); } return; }
        if (CFG.stMature !== true && !SP.checked(m)) { SP.check(m, from); return; }
      }
      if (Player.isOpen() && Player.cur && Player.cur.s === m.s && Player.cur.id === m.id) return;
      var i = { s: m.s, id: m.id, n: String(m.n || m.id).slice(0, 60), cat: String(m.cat || '').slice(0, 60), live: true };
      // a film playing here stops first: the party moved to a live stream
      ok(function () { if (!$1('#player').hidden && typeof closePlayer === 'function') closePlayer(); });
      if (Player.isOpen()) { if (!Player.list.some(function (x) { return x.s === i.s && x.id === i.id; })) Player.list.unshift(i); Player.swap(i); }
      else Player.open(i, [i]);
      Party.sysLine('The host opened ' + i.n);
    },
    init: function () {
      if (!SP.on() || Party.__sp) return; Party.__sp = 1;
      var om = Party.onMsg, bs = Party.broadcastState, rn = Party.render, pl = Party.pill, lv = Party.leave;
      Party.onMsg = function (m) {
        if (SP.on() && m && m.t === 'stream' && m._from && m._from !== this.me.id) { var p = this.peers.get(m._from); if (p) p.seen = Date.now(); SP.take2(m, m._from); return; }
        var r = om.apply(this, arguments);
        if (SP.on() && m && m._from && m._from !== this.me.id) {
          // someone new: the host tells them which stream is on
          if (m.t === 'hello' && this.isHost() && Player.isOpen()) setTimeout(SP.tell, 700);
          // the host went back to films: the live stream closes here
          if ((m.t === 'state' || m.t === 'goto') && m._from === this.hostId && Player.isOpen()) Player.close();
          if (Player.isOpen()) Player.redrawChip();
        }
        return r;
      };
      // while the host watches a live stream, no film position goes out (it would pull everyone off the stream)
      Party.broadcastState = function () { if (SP.on() && Player.isOpen() && this.isHost()) return; return bs.apply(this, arguments); };
      Party.render = function () { var r = rn.apply(this, arguments); if (SP.on() && Player.isOpen()) { Player.redrawChip(); SP.trim(); } return r; };
      // the floating party pill stays off the stream player, like it stays off the film player
      Party.pill = function () { var r = pl.apply(this, arguments); var pp = $1('#partyPill'); if (pp && Player.isOpen()) pp.hidden = true; return r; };
      Party.leave = function () { var r = lv.apply(this, arguments); if (Player.isOpen()) Player.redrawChip(); return r; };
      // a party that starts or is joined while a stream is on: the host shares it at once
      var cr = Party.join; Party.join = function () { var pr = cr.apply(this, arguments); Promise.resolve(pr).then(function () { if (Player.isOpen()) { setTimeout(SP.tell, 900); Player.redrawChip(); } }); return pr; };
    },
  };

  /* official logos (from each brand's press kit), read once from the patch's logos */
  var LOGO = { tw: 'logos/twitch.svg', kk: 'logos/kick.svg' };
  // the 3.19 YouTube hub keeps cleaned inline copies (window.MkLogos); the files are the fallback
  var logo = function (s, name) { var L = ok(function () { return window.MkLogos && window.MkLogos[s === 'tw' ? 'twitch' : 'kick']; }, ''); return L ? '<span class="st-logo st-logo-' + s + '" role="img" aria-label="' + h(name) + '">' + L + '</span>' : '<img class="st-logo st-logo-' + s + '" src="' + LOGO[s] + '" alt="' + h(name) + '">'; };

  // a switch turned off: tab and row go at once; turned on: they come at once
  ok(function () { CFG_HOOKS.push(function (k) { if (k !== 'stTwitch' && k !== 'stKick' && k !== 'stFollow' && k !== 'stMature') return; Api.mem = k === 'stFollow' ? Api.mem : {}; Tab.sync(); if (Tab.act) Tab.draw(); var r = $1('#homeRows'); if (r) { var o = $1('#stRow', r); if (o) o.remove(); if (Home.seen) Home.seen = new WeakSet(); Home.check(); } }); });

  window.MkStreamers = { Api: Api, Follow: Follow, TwAuth: TwAuth, Tab: Tab, Home: Home, Player: Player, Party: SP, on: on, KEYS: ['stTwitch', 'stKick'] };
  try { if (window.MkCreatorsAsk && Array.isArray(MkCreatorsAsk.KEYS)) ['stTwitch', 'stKick'].forEach(function (k) { if (MkCreatorsAsk.KEYS.indexOf(k) < 0) MkCreatorsAsk.KEYS.push(k); }); } catch (e) { /* the question is optional */ }
  var start = function () { Player.init(); Tab.init(); Home.init(); Tab.sync(); ok(function () { SP.init(); }); };
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})();
