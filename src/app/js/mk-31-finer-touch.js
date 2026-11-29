'use strict';
/* 3.1 finer touch */
/* ---------------- 3.1 Sound strength ----------------
   Clear voices and Night each get a Strength from 1 (gentle) to 5 (strong) under the Sound modes. Level 3 is the
   sound they had before. Clear voices also lifts the centre speaker channel of surround sound, where films keep the
   dialogue: x1.25 at level 1 up to x4 at level 5. A stereo source has no centre channel, so only the tone and the
   compressor change there; a mono source is placed in the centre and is lifted like dialogue.
   The browser player only: the Windows and Android players keep their own fixed modes for now. */
const SndLevel = {
  CENTRE: [1.25, 1.6, 2, 2.8, 4],
  WORDS: ['Gentle', 'Light', 'Medium', 'Strong', 'Strongest'],
  key(k) { return k === 'night' ? 'sndNight' : 'sndVoices'; },
  has(k) { return k === 'night' || k === 'voices'; },
  get(k) { const v = Math.round(Number(CFG[this.key(k)])); return v >= 1 && v <= 5 ? v : 3; },
  /* a copy of a sound mode, scaled to its strength (level 3 = the mode as it was) */
  tune(p) {
    if (!p || !this.has(p.k) || !p.comp) return p;
    const f = this.get(p.k) - 3, c = { ...p.comp }, q = { ...p, comp: c };
    if (p.k === 'night') { c.threshold = p.comp.threshold - 4 * f; c.ratio = Math.max(2, p.comp.ratio + 2 * f); q.makeup = p.makeup + 2 * f; }
    else { q.eq = Math.max(1, p.eq + 1.5 * f); q.hp = Math.max(60, p.hp + 20 * f); c.ratio = Math.max(1.5, p.comp.ratio + 0.5 * f); q.makeup = Math.max(1, p.makeup + f); }
    return q;
  },
  /* the centre stage sits first in the graph: every source is laid out as 5.1 (stereo keeps left and right, mono goes
     to the centre), and channel 3 (the centre) gets its own gain */
  build(ctx, src, n) {
    try {
      const up = ctx.createGain(); up.channelCount = 6; up.channelCountMode = 'explicit'; up.channelInterpretation = 'speakers';
      const sp = ctx.createChannelSplitter(6), mg = ctx.createChannelMerger(6), g = [];
      for (let i = 0; i < 6; i++) { const x = ctx.createGain(); sp.connect(x, i); x.connect(mg, 0, i); g.push(x); }
      src.connect(up); up.connect(sp); mg.connect(n.hp); n.ctr = g[2];
    } catch (e) { try { src.connect(n.hp); } catch (e2) { /* the graph stays as it was */ } }
  },
  centre(t) {
    const n = typeof DSP !== 'undefined' && DSP.n; if (!n || !n.ctr || !DSP.ctx) return;
    const k = SoundModes.cur().k, v = k === 'voices' ? this.CENTRE[this.get(k) - 1] : 1;
    n.ctr.gain.cancelScheduledValues(t); n.ctr.gain.setTargetAtTime(v, t, 0.08);
  },
  html() {
    const k = CFG.soundMode || 'original'; if (!this.has(k)) return '';
    const cur = this.get(k);
    return `<div class="snd-lv" role="radiogroup" aria-label="Strength"><span class="snd-lv-t">Strength</span><span class="snd-lv-b">${[1, 2, 3, 4, 5].map((n) => `<button type="button" role="radio" data-nav data-sndlv="${n}" aria-checked="${n === cur}" class="${n <= cur ? 'on' : ''}" title="${esc(this.WORDS[n - 1])}" aria-label="${esc(this.WORDS[n - 1])}"><i style="--h:${30 + n * 14}%"></i></button>`).join('')}</span><small class="snd-lv-w">${esc(this.WORDS[cur - 1])}</small></div>`;
  },
  set(n) {
    const k = CFG.soundMode; if (!this.has(k)) return;
    setCfg(this.key(k), Math.max(1, Math.min(5, n)));
    if (SoundModes.live()) SoundModes.apply();
    SoundModes.redraw();
  },
  init() {
    if (typeof SoundModes === 'undefined') return;
    const cur = SoundModes.cur.bind(SoundModes); SoundModes.cur = function () { return SndLevel.tune(cur()); };
    const ap = SoundModes.apply.bind(SoundModes); SoundModes.apply = function (instant) { const r = ap(instant); try { SndLevel.centre(DSP.ctx.currentTime); } catch (e) { /* no graph yet */ } return r; };
    const ht = SoundModes.html.bind(SoundModes);
    SoundModes.html = function () { const h = ht(), lv = SndLevel.html(); if (!h || !lv) return h; const i = h.indexOf('</div>'); return i < 0 ? h + lv : h.slice(0, i + 6) + lv + h.slice(i + 6); };
    const bd = SoundModes.bind.bind(SoundModes);
    SoundModes.bind = function (m) { bd(m); $$('[data-sndlv]', m).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); SndLevel.set(Number(b.dataset.sndlv)); })); };
  },
};
SndLevel.init();
window.MkLevel = SndLevel;
/* ---------------- 3.1 Sources and subtitles ----------------
   1) Each source shows its estimated bitrate (about N Mbps), worked out from the file size and the running time, so a
      sharp 1080p can be told from a starved one before it plays. Season packs and files without a size show none.
      Settings › Sources › Estimated bitrate (on).
   2) Settings › Sources › Full descriptions (off): every line an addon writes about a source, not just the first two.
   3) Settings › Subtitles › SDH subtitles first (off): when subtitles turn on by themselves, SDH ones (with sound
      descriptions) in your language are chosen first. It and "Hide SDH subtitles" switch each other off. */
const SrcMore = {
  meta() {
    try { if (!$('#player').hidden && P.ctx && P.ctx.meta) return P.ctx.meta; } catch (e) { /* not playing */ }
    return (typeof D !== 'undefined' && D.meta) || null;
  },
  mbps(s) {
    const t = s && s._tel, b = t && t.sizeBytes, min = X8.runtimeMin(this.meta());
    if (!b || !min || min < 5) return 0;
    const v = (b * 8) / (min * 60) / 1e6;
    return v >= 0.3 && v <= 150 ? v : 0;
  },
  label(v) { return `≈ ${v >= 10 ? Math.round(v) : v.toFixed(1)} Mbps`; },
  full(s) {
    const t = s && s._tel; if (!t || !Array.isArray(t.lines)) return '';
    const lines = t.lines.slice(1), d = String(s.description || '').trim();
    if (d && !lines.join('\n').includes(d.split('\n')[0])) lines.push(...d.split('\n'));
    return lines.map((l) => l.trim()).filter(Boolean).join('\n');
  },
  row(h, s) {
    if (typeof h !== 'string' || !s) return h;
    if (CFG.srcRate !== false && !h.includes('s-mbps')) {
      const v = this.mbps(s);
      if (v) {
        const tag = `<span class="s-mbps" title="${esc('Estimated from the file size and the running time')}">${esc(this.label(v))}</span>`;
        h = h.includes('<div class="s-meta">') ? h.replace('<div class="s-meta">', `<div class="s-meta">${tag}`) : h.replace(/(<div class="tele">[\s\S]*?<\/div>)/, `$1<div class="s-meta">${tag}</div>`);
      }
    }
    if (CFG.srcFull === true && !h.includes('s-full')) {
      const txt = this.full(s);
      if (txt) {
        const t2 = `<div class="t2 s-full">${esc(txt)}</div>`;
        if (/<div class="t2">[\s\S]*?<\/div>/.test(h)) h = h.replace(/<div class="t2">[\s\S]*?<\/div>/, t2);
        else if (/<div class="s-meta">[\s\S]*?<\/div>/.test(h)) h = h.replace(/(<div class="s-meta">[\s\S]*?<\/div>)/, `$1${t2}`);
        else h = h.replace(/(<div class="tele">[\s\S]*?<\/div>)/, `$1${t2}`);
      }
    }
    return h;
  },
  /* subtitles: the best SDH one in the best language tier that has one */
  sdh(list) {
    if (CFG.sdhFirst !== true || typeof SubSdh === 'undefined' || !Array.isArray(list)) return -1;
    const ok = SubRank.order(list).filter(([s]) => SubRank.tier(s) <= 1 && !(s._mkv && s._mkv.forced));
    if (!ok.length) return -1;
    const best = Math.min(...ok.map(([s]) => SubRank.tier(s)));
    const hit = ok.find(([s]) => SubRank.tier(s) === best && SubSdh.is(s));
    return hit ? hit[1] : -1;
  },
  init() {
    if (typeof CFG_DEFAULTS === 'object') Object.assign(CFG_DEFAULTS, { srcRate: true, srcFull: false, sdhFirst: false });
    ['srcRate', 'srcFull', 'sdhFirst'].forEach((k) => { if (!(k in CFG)) CFG[k] = CFG_DEFAULTS[k]; });
    if (typeof streamRowHTML === 'function') {
      const row = streamRowHTML;
      streamRowHTML = function (s) { const h = row.apply(this, arguments); try { return SrcMore.row(h, s); } catch (e) { return h; } };
    }
    if (typeof SubRank !== 'undefined') {
      const pk = SubRank.pick.bind(SubRank);
      SubRank.pick = function (list) { const i = SrcMore.sdh(list); return i >= 0 ? i : pk(list); };
    }
    const redraw = () => { try { if (typeof renderStreamsPanel === 'function' && !$('#detail').hidden) renderStreamsPanel(); } catch (e) { /* drawn next time */ } };
    try {
      const st = secById('streams');
      if (st) {
        const rows = st.rows;
        st.rows = () => [...rows(),
          { key: 'srcRate', label: 'Estimated bitrate', help: 'Shows about how many megabits a second each source uses, from its size and the running time. Higher usually means a sharper picture.', type: 'toggle', get: () => CFG.srcRate !== false, set: (v) => { setCfg('srcRate', v); redraw(); } },
          { key: 'srcFull', label: 'Full descriptions', help: 'Shows every line an addon writes about a source, not just the first two.', type: 'toggle', get: () => CFG.srcFull === true, set: (v) => { setCfg('srcFull', v); redraw(); } }];
      }
      const sb = secById('subtitles');
      if (sb) {
        const rows = sb.rows;
        sb.rows = () => [...rows(), { key: 'sdhFirst', label: 'SDH subtitles first', help: 'When subtitles turn on by themselves, SDH subtitles in your language (they also describe sounds and music) are picked first.', type: 'toggle', get: () => CFG.sdhFirst === true, set: (v) => { setCfg('sdhFirst', v); if (v && CFG.hideSDH) setCfg('hideSDH', false); } }];
        // Hide SDH switches SDH subtitles first off (the two can't both be on)
        if (typeof CFG_HOOKS !== 'undefined') CFG_HOOKS.push((k) => { if (k === 'hideSDH' && CFG.hideSDH && CFG.sdhFirst) setCfg('sdhFirst', false); });
      }
      const plan = typeof SetTidy !== 'undefined' && SetTidy.PLAN;
      if (plan) {
        const put = (sec, after, keys) => { (plan[sec] || []).forEach(([, list]) => { const i = list.indexOf(after); if (i >= 0 && !list.includes(keys[0])) list.splice(i + 1, 0, ...keys); }); };
        put('streams', 'dedupeStreams', ['srcRate', 'srcFull']);
        put('subtitles', 'hideSDH', ['sdhFirst']);
      }
    } catch (e) { /* settings keep their old rows */ }
  },
};
SrcMore.init();
window.MkSrcMore = SrcMore;
/* ---------------- 3.1 Title pages ----------------
   1) EpGrid: a series page offers "Ratings grid": every season as a row and every episode as a coloured square with its
      viewer score, best in champagne, weakest in deep red, with each season's average and the best episode named.
      A square opens that episode. Shown when most episodes have a score.
   2) MkArt: More › Change picture gives any film or series your own poster and background, picked from the title's
      official pictures (or a picture link). It shows on cards, the banner and the title page, travels with your
      account like your lists, and "Back to the original" undoes it.
   3) Lists › On Trakt / On MDBList: with Trakt or an MDBList key connected, the Lists menu also lists your own lists
      there and adds the title to one in a press.
   4) Continue watching names the day an episode first aired next to its number. */
const EpGrid = {
  num(v) { const n = parseFloat(v && (v.rating != null ? v.rating : v.imdbRating)); return n > 0 && n <= 10 ? n : 0; },
  data(m) {
    const by = new Map();
    (m && m.videos || []).forEach((v) => {
      const s = Number(v.season), e = Number(v.episode != null ? v.episode : v.number);
      if (!(s > 0) || !(e > 0)) return;
      if (!by.has(s)) by.set(s, new Map());
      if (!by.get(s).has(e)) by.get(s).set(e, v);
    });
    return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([s, eps]) => [s, [...eps.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v)]);
  },
  ok(m) {
    if (!m || m.type !== 'series') return false;
    const all = this.data(m).flatMap(([, l]) => l), rated = all.filter((v) => this.num(v));
    return rated.length >= 4 && rated.length >= all.length * 0.5;
  },
  tier(n) { return !n ? 'g-na' : n >= 9 ? 'g5' : n >= 8.5 ? 'g4' : n >= 8 ? 'g3' : n >= 7 ? 'g2' : n >= 6 ? 'g1' : 'g0'; },
  open(m) {
    const rows = this.data(m); if (!rows.length) return;
    X8.layer('mkGrid', { label: 'Ratings grid', icon: 'grid-3x3', eyebrow: 'Ratings grid', wide: true });
    const body = X8.body('mkGrid'), most = Math.max(...rows.map(([, l]) => l.length));
    let top = null;
    rows.forEach(([, l]) => l.forEach((v) => { const n = this.num(v); if (n && (!top || n > this.num(top))) top = v; }));
    const avg = (l) => { const r = l.map((v) => this.num(v)).filter(Boolean); return r.length ? (r.reduce((a, b) => a + b, 0) / r.length).toFixed(1) : ''; };
    body.innerHTML = `<h2 class="x8-h">${esc(m.name || '')}</h2>
      ${top ? `<p class="sc-p eg-top">Best episode: <b>S${esc(top.season)} E${esc(top.episode != null ? top.episode : top.number)}</b> ${esc(top.name || top.title || '')} · ${this.num(top).toFixed(1)}</p>` : ''}
      <div class="eg-wrap"><table class="eg"><thead><tr><th></th>${Array.from({ length: most }, (_, i) => `<th scope="col">E${i + 1}</th>`).join('')}<th scope="col" class="eg-avg">Average</th></tr></thead><tbody>
      ${rows.map(([s, l]) => `<tr><th scope="row">S${s}</th>${Array.from({ length: most }, (_, i) => { const v = l[i]; if (!v) return '<td></td>'; const n = this.num(v), id = videoIdFor(m, v); return `<td><button type="button" data-nav class="eg-c ${this.tier(n)}${isWatched(id) ? ' seen' : ''}" data-egs="${s}" data-ege="${i}" title="${esc(`S${s} E${v.episode != null ? v.episode : v.number}${v.name ? ` · ${v.name}` : ''}`)}">${n ? n.toFixed(1) : '–'}</button></td>`; }).join('')}<td class="eg-avg">${avg(l)}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="eg-key"><span class="eg-c g5">9+</span><span class="eg-c g4">8.5</span><span class="eg-c g3">8</span><span class="eg-c g2">7</span><span class="eg-c g1">6</span><span class="eg-c g0">&lt;6</span><small>Viewer scores. A tick marks what you have seen.</small></div>`;
    $$('[data-egs]', body).forEach((b) => b.addEventListener('click', () => {
      const s = Number(b.dataset.egs), r = rows.find(([x]) => x === s), v = r && r[1][Number(b.dataset.ege)]; if (!v) return;
      X8.close('mkGrid');
      try { if (D.season !== s && typeof Seasons.pick === 'function') Seasons.pick(s); } catch (e) { /* the episode still opens */ }
      setTimeout(() => Seasons.pickEp(v), 60);
    }));
    X8.open('mkGrid'); icons();
    const f = $('.eg-c.seen', body) || $('.eg-c', body); if (f && IS_TV) Nav.focus(f, true);
  },
  mount(m) {
    const sg = $('#dSpoil'); if (!sg || $('#dGrid') || !this.ok(m)) return;
    sg.insertAdjacentHTML('beforebegin', '<button class="chip eg-chip" type="button" id="dGrid" data-nav><i data-lucide="grid-3x3"></i>Ratings grid</button>');
    $('#dGrid').onclick = () => this.open(D.meta); icons();
  },
};

const MkArt = {
  IMG: 'https://image.tmdb.org/t/p/',
  all() { const v = Store.get('mkArt', {}); return v && typeof v === 'object' ? v : {}; },
  one(m) { return (m && m.id && this.all()[m.id]) || null; },
  poster(m) { const a = this.one(m); return (a && a.p) || null; },
  bg(m) { const a = this.one(m); return (a && a.b) || null; },
  okUrl(u) { return /^https:\/\/[^\s"'<>]+$/i.test(String(u || '').trim()); },
  save(m, part, url) {
    const all = this.all(), cur = { ...(all[m.id] || {}) };
    if (url) cur[part] = url; else delete cur[part];
    if (cur.p || cur.b) all[m.id] = cur; else delete all[m.id];
    const ids = Object.keys(all); if (ids.length > 400) ids.slice(0, ids.length - 400).forEach((k) => delete all[k]);
    Store.set('mkArt', all);
    this.refresh(m);
  },
  refresh(m) {
    try { if (!$('#detail').hidden && D.meta && D.meta.id === m.id) renderDetail(false); } catch (e) { /* redrawn next time */ }
    try { $$(`[data-id="${CSS.escape(m.id)}"] img`).forEach((im) => { const p = metaPoster(m); if (p && im.closest('.card') && !im.closest('.wide')) im.src = p; }); } catch (e) { /* cards catch up on the next draw */ }
    try { if (typeof renderHome === 'function' && S.view === 'home') HomeWidget && HomeWidget.soon && HomeWidget.soon(); } catch (e) { /* fine */ }
  },
  /* the title's official pictures: your own TMDB key straight, else MKCinema's TMDB lookup */
  async pics(m) {
    const tt = imdbOf(m); if (!tt) return { p: [], b: [] };
    const fix = (l) => (l || []).filter((x) => x && /^\/[\w-]+\.(jpg|png|webp)$/i.test(x.file_path || x)).map((x) => x.file_path || x);
    try {
      if (TMDB.key()) {
        const f = await TMDB.find(tt), hit = f && ((f.movie_results || [])[0] ? ['movie', f.movie_results[0]] : (f.tv_results || [])[0] ? ['tv', f.tv_results[0]] : null);
        if (hit) {
          const base = String(People.lang() || 'en').split('-')[0];
          const im = await TMDB.get(`${hit[0]}/${hit[1].id}/images`, { include_image_language: `${base},en,null` });
          const by = (l) => (l || []).slice().sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0));
          return { p: fix(by(im && im.posters)).slice(0, 30), b: fix(by(im && im.backdrops)).slice(0, 20) };
        }
      }
    } catch (e) { /* try MKCinema's lookup */ }
    try { const j = await MetaBackup.relay('pics', { tt }); return { p: fix(j && j.p).slice(0, 30), b: fix(j && j.b).slice(0, 20) }; } catch (e) { return { p: [], b: [], err: true }; }
  },
  async open(m) {
    if (!m || !m.id) return;
    X8.layer('mkArtPick', { label: 'Change picture', icon: 'image', eyebrow: 'Your picture', wide: true });
    const body = X8.body('mkArtPick'); let part = 'p', got = null;
    const paint = () => {
      const list = got ? got[part] : null, mine = part === 'p' ? this.poster(m) : this.bg(m);
      body.innerHTML = `<h2 class="x8-h">${esc(m.name || '')}</h2>
        <div class="segc art-seg" role="radiogroup" aria-label="Picture">${[['p', 'Poster'], ['b', 'Background']].map(([k, t]) => `<button type="button" role="radio" data-nav data-artp="${k}" aria-checked="${part === k}" class="${part === k ? 'on' : ''}">${t}</button>`).join('')}</div>
        <div class="art-grid ${part === 'b' ? 'wide' : ''}">${!got ? '<p class="sub">Finding the official pictures…</p>' : list.length ? list.map((f) => { const full = this.IMG + (part === 'p' ? 'w500' : 'w1280') + f; return `<button type="button" data-nav class="art-it${mine === full ? ' on' : ''}" data-artu="${esc(full)}" aria-label="${part === 'p' ? 'Poster' : 'Background'}"><img src="${esc(this.IMG + (part === 'p' ? 'w185' : 'w300') + f)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"></button>`; }).join('') : `<p class="sub">${got.err ? 'The pictures could not be loaded right now. You can still paste a picture link.' : 'No other pictures are listed for this title. You can paste a picture link.'}</p>`}</div>
        <div class="art-link"><input class="inp" id="artUrl" type="url" placeholder="Or paste a picture link (https://…)" autocomplete="off" spellcheck="false"><button class="btn btn-ghost btn-sm" type="button" data-nav id="artUse"><i data-lucide="check"></i>Use</button></div>
        <div class="x8-acts"><button class="btn btn-ghost" type="button" data-nav id="artReset"${mine ? '' : ' disabled'}><i data-lucide="rotate-ccw"></i>Back to the original</button><button class="btn btn-prime" type="button" data-nav data-x8close><i data-lucide="check"></i>Done</button></div>`;
      icons();
      $$('[data-artp]', body).forEach((b) => b.addEventListener('click', () => { part = b.dataset.artp; paint(); }));
      $$('[data-artu]', body).forEach((b) => b.addEventListener('click', () => { this.save(m, part, b.dataset.artu); toast(part === 'p' ? 'Poster changed' : 'Background changed', 'ok', 1800, 'mkart'); paint(); }));
      const inp = $('#artUrl'); if (inp && typeof TvType !== 'undefined' && IS_TV) try { TvType.guard(inp); } catch (e) { /* plain input */ }
      $('#artUse').onclick = () => { const u = String($('#artUrl').value || '').trim(); if (!this.okUrl(u)) { toast('Paste a picture link that starts with https://', 'err', 3200, 'mkart'); return; } this.save(m, part, u); toast(part === 'p' ? 'Poster changed' : 'Background changed', 'ok', 1800, 'mkart'); paint(); };
      $('#artReset').onclick = () => { this.save(m, part, ''); toast('Back to the original picture', 'info', 1800, 'mkart'); paint(); };
    };
    paint(); X8.open('mkArtPick');
    const f = $('[data-artp]', body); if (f && IS_TV) Nav.focus(f, true);
    got = await this.pics(m);
    if (!$('#mkArtPick').hidden) { paint(); if (IS_TV) { const g = $('.art-it', body) || $('[data-artp]', body); if (g) Nav.focus(g, true); } }
  },
};

/* your own Trakt and MDBList lists in the Lists menu */
const OutLists = {
  cache: {},
  mdbKey() { try { return String(Keys.get().mdblist || '').trim(); } catch (e) { return ''; } },
  traktOn() { try { return typeof Trakt !== 'undefined' && Trakt.on(); } catch (e) { return false; } },
  async lists(svc) {
    const c = this.cache[svc]; if (c && Date.now() - c.at < 10 * 60e3) return c.v;
    let v = [];
    if (svc === 'trakt') v = ((await Trakt.api('/users/me/lists')) || []).filter((l) => l && l.ids && l.ids.trakt).map((l) => ({ id: String(l.ids.trakt), name: l.name || l.ids.slug }));
    else {
      const r = await fetch(`https://api.mdblist.com/lists/user?apikey=${encodeURIComponent(this.mdbKey())}`);
      if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'MDBList did not accept the API key' : `MDBList ${r.status}`);
      const j = await r.json();
      v = (Array.isArray(j) ? j : (j && j.lists) || []).filter((l) => l && l.id && !l.dynamic).map((l) => ({ id: String(l.id), name: l.name || l.slug }));
    }
    this.cache[svc] = { at: Date.now(), v }; return v;
  },
  async mdbPost(path, body) {
    const k = this.mdbKey(), txt = JSON.stringify(body);
    let r = null; try { r = await fetch(`https://api.mdblist.com${path}?apikey=${encodeURIComponent(k)}`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: txt }); } catch (e) { r = null; }
    if (r && r.ok) return r.json().catch(() => ({}));
    const c = (typeof Account !== 'undefined' && Account.config && Account.config()) || {};
    if (!r && c.url) {
      r = await fetch(`${String(c.url).replace(/\/+$/, '')}/functions/v1/mdblist-relay?path=${encodeURIComponent(path)}`, { method: 'POST', headers: { apikey: c.anonKey || '', 'content-type': 'application/json', 'x-mdb-key': k }, body: txt });
      if (r.ok) return r.json().catch(() => ({}));
    }
    throw new Error(r ? (r.status === 401 || r.status === 403 ? 'MDBList did not accept the API key' : `MDBList ${r.status}`) : 'MDBList could not be reached');
  },
  async add(svc, l, m) {
    const tt = imdbOf(m); if (!tt) { toast('This title has no IMDb id, so it can’t go on that list', 'err', 3600); return; }
    const where = svc === 'trakt' ? 'Trakt' : 'MDBList';
    try {
      let dup = false;
      if (svc === 'trakt') {
        const j = await Trakt.api(`/users/me/lists/${encodeURIComponent(l.id)}/items`, { method: 'POST', body: m.type === 'series' ? { shows: [{ ids: { imdb: tt } }] } : { movies: [{ ids: { imdb: tt } }] } });
        dup = !!(j && j.existing && ((j.existing.movies || 0) + (j.existing.shows || 0)) > 0);
      } else {
        const j = await this.mdbPost(`/lists/${encodeURIComponent(l.id)}/items/add`, m.type === 'series' ? { shows: [{ imdb: tt }] } : { movies: [{ imdb: tt }] });
        dup = !!(j && j.existing && ((j.existing.movies || 0) + (j.existing.shows || 0)) > 0);
      }
      toast(dup ? `${where}: already on “${l.name}”` : `${where}: added to “${l.name}”`, 'ok', 2600, 'outl');
    } catch (e) { toast(`${where}: ${e.message || e}`, 'err', 4200, 'outl'); }
  },
  async fill(pop, m) {
    const svcs = [this.traktOn() && 'trakt', this.mdbKey() && 'mdb'].filter(Boolean);
    for (const svc of svcs) {
      const sec = document.createElement('div'); sec.className = 'lp-out';
      sec.innerHTML = `<small class="lp-h">${svc === 'trakt' ? 'On Trakt' : 'On MDBList'}</small><p class="lp-wait">Loading your lists…</p>`;
      pop.appendChild(sec);
      try {
        const ls = await this.lists(svc); if (!pop.isConnected) return;
        sec.innerHTML = `<small class="lp-h">${svc === 'trakt' ? 'On Trakt' : 'On MDBList'}</small>${ls.length ? ls.slice(0, 30).map((l, i) => `<button type="button" data-nav data-outl="${i}"><i data-lucide="plus"></i>${esc(l.name)}</button>`).join('') : `<p class="lp-wait">${svc === 'trakt' ? 'No lists of your own on Trakt yet.' : 'No lists of your own on MDBList yet (lists that fill themselves can’t take titles).'}</p>`}`;
        $$('[data-outl]', sec).forEach((b) => b.addEventListener('click', () => { pop.remove(); this.add(svc, ls[Number(b.dataset.outl)], m); }));
        icons();
      } catch (e) { if (pop.isConnected) sec.innerHTML = `<small class="lp-h">${svc === 'trakt' ? 'On Trakt' : 'On MDBList'}</small><p class="lp-wait">${esc(String(e.message || e))}</p>`; }
    }
  },
};

const Mk31t = {
  air(p) {
    if (!p || p.type !== 'series' || p.season == null) return '';
    if (p.air) return p.air;
    const m = S.metas.get(p.metaId), v = m && (m.videos || []).find((x) => Number(x.season) === Number(p.season) && Number(x.episode != null ? x.episode : x.number) === Number(p.episode));
    return (v && (v.released || v.firstAired)) || '';
  },
  init() {
    // pictures: cards, banner and title page ask MkArt first (hooks in metaPoster and metaBg)
    const rd = renderDetail;
    renderDetail = function () {
      const r = rd.apply(this, arguments);
      try {
        const m = D.meta;
        EpGrid.mount(m);
        const anchor = $('#dLists') || $('#dList');
        if (anchor && m && m.id && !$('#dArt') && (m.type === 'movie' || m.type === 'series')) {
          anchor.insertAdjacentHTML('afterend', '<button class="btn btn-ghost" type="button" id="dArt" data-nav><i data-lucide="image"></i>Change picture</button>');
          $('#dArt').onclick = () => MkArt.open(D.meta); icons();
        }
      } catch (e) { /* the page works without them */ }
      return r;
    };
    // pictures travel with the account, like lists
    try {
      const ex = exportData; exportData = function () { const d = ex.apply(this, arguments); try { d.mkArt = MkArt.all(); } catch (e) { /* fine */ } return d; };
      const ap = Account.applyRemote.bind(Account); Account.applyRemote = function (d) { const r = ap(d); if (d && d.mkArt && typeof d.mkArt === 'object' && !Array.isArray(d.mkArt)) Store.set('mkArt', d.mkArt); return r; };
    } catch (e) { /* this device only */ }
    // Trakt and MDBList lists in the Lists menu
    if (typeof Library !== 'undefined' && Library.menu) {
      const mn = Library.menu.bind(Library);
      Library.menu = function (m, btn) { const r = mn(m, btn); const pop = $('#listPop'); if (pop && (OutLists.traktOn() || OutLists.mdbKey())) OutLists.fill(pop, m); return r; };
    }
    // Continue watching: the day the episode aired
    if (typeof progressSub === 'function') {
      const ps = progressSub;
      progressSub = function (p) {
        const h = ps.apply(this, arguments);
        try { const a = Mk31t.air(p), d = a && fmtDate(a); if (d && typeof h === 'string') return h.replace(/^(S\d+ · E\d+ · )/, `$1${d} · `); } catch (e) { /* plain line */ }
        return h;
      };
    }
    if (typeof saveProgress === 'function') {
      const sp = saveProgress;
      saveProgress = function () {
        const ctx = P.ctx; if (ctx && ctx.meta && String(ctx.meta.id).startsWith('link:')) return undefined;   // a pasted link is not a title
        const r = sp.apply(this, arguments);
        try { const v = ctx && ctx.video, e = v && S.progress[v.id]; const a = v && (v.released || v.firstAired); if (e && a && e.air !== a) { e.air = a; Store.set('progress', S.progress); } } catch (e) { /* fine */ }
        return r;
      };
    }
  },
};
Mk31t.init();
window.MkGrid = EpGrid; window.MkArt = MkArt; window.MkOutLists = OutLists;
/* ---------------- 3.1 Watch from a link ----------------
   Menu › Watch from a link (and Library › Watch from a link): paste the address of a video file or an HLS stream and it plays in
   the MKCinema player, with its sources and subtitle tools. The last five links are kept on this device for one-press
   replay. A pasted link is not a title, so it never lands in Continue watching. Magnet links and web pages are refused
   with a reason. */
const PlayLink = {
  recent() { const v = Store.raw.get('mkLinks', []); return Array.isArray(v) ? v.filter((x) => x && this.ok(x.u)) : []; },
  ok(u) { return /^https?:\/\/[^\s"'<>]+$/i.test(String(u || '').trim()); },
  name(u) {
    try { const x = new URL(u), f = decodeURIComponent(x.pathname.split('/').filter(Boolean).pop() || ''); return (f.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[._]+/g, ' ').trim() || x.host).slice(0, 120); } catch (e) { return 'Your link'; }
  },
  play(raw) {
    const u = String(raw || '').trim();
    if (/^magnet:/i.test(u)) { toast('Magnet links need an addon and a debrid service. Paste a direct video link instead.', 'err', 5200, 'plink'); return false; }
    if (!this.ok(u)) { toast('Paste a link that starts with http:// or https://', 'err', 3600, 'plink'); return false; }
    const name = this.name(u), file = (() => { try { return decodeURIComponent(new URL(u).pathname.split('/').pop() || ''); } catch (e) { return ''; } })();
    const meta = { id: `link:${u.slice(0, 300)}`, type: 'movie', name, description: 'A link you pasted' };
    const stream = { name: 'Your link', title: file || name, url: u, _addon: 'Your link', behaviorHints: { filename: file || undefined, notWebReady: false } };
    stream._tel = Telemetry.parse(stream); stream._tel.source = null;
    Store.raw.set('mkLinks', [{ u, n: name, at: Date.now() }, ...this.recent().filter((x) => x.u !== u)].slice(0, 5));
    X8.close('mkLink');
    playStream({ meta, video: null, streams: [stream] }, stream, { startAt: 0 });
    return true;
  },
  open() {
    X8.layer('mkLink', { label: 'Watch from a link', icon: 'link', eyebrow: 'Watch from a link' });
    const body = X8.body('mkLink'), rec = this.recent();
    body.innerHTML = `<h2 class="x8-h">Watch from a link</h2><p class="sc-p">Paste the address of a video file (MP4, MKV, WebM) or a live stream (.m3u8). It plays in the MKCinema player.</p>
      <div class="art-link"><input class="inp" id="plUrl" type="url" placeholder="https://…" autocomplete="off" spellcheck="false"><button class="btn btn-prime btn-sm" type="button" data-nav id="plGo"><i data-lucide="play"></i>Play</button></div>
      ${rec.length ? `<h5 class="sp-sec">Played lately</h5><div class="pl-rec">${rec.map((x, i) => `<button type="button" class="sp-item" data-nav data-plr="${i}"><i data-lucide="link"></i><span><b>${esc(x.n || 'Your link')}</b><small>${esc((() => { try { return new URL(x.u).host; } catch (e) { return ''; } })())}</small></span></button>`).join('')}</div>` : ''}
      <p class="px-note">Only play links you have the right to watch.</p>`;
    icons();
    const inp = $('#plUrl');
    if (IS_TV && typeof TvType !== 'undefined') try { TvType.guard(inp); } catch (e) { /* plain input */ }
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.play(inp.value); } });
    $('#plGo').onclick = () => this.play(inp.value);
    $$('[data-plr]', body).forEach((b) => b.addEventListener('click', () => { const x = rec[Number(b.dataset.plr)]; if (x) this.play(x.u); }));
    X8.open('mkLink');
    setTimeout(() => { if (IS_TV) Nav.focus(inp, true); else try { inp.focus(); } catch (e) { /* fine */ } }, 60);
  },
  init() {
    const tools = document.querySelector('.dock-tools');
    if (tools && !$('#openLink')) { tools.insertAdjacentHTML('beforeend', '<button class="ibtn" id="openLink" type="button" data-nav hidden title="Watch from a link" aria-label="Watch from a link"><i data-lucide="link"></i></button>'); $('#openLink').onclick = () => PlayLink.open(); }
    if (typeof COMMANDS !== 'undefined') COMMANDS.push({ label: 'Watch from a link', icon: 'link', run: () => PlayLink.open() });
    if (typeof renderLibrary === 'function') {
      const rl = renderLibrary;
      renderLibrary = function () {
        const r = rl.apply(this, arguments);
        try { const n = $('#libNew'); if (n && !$('#libLink')) { n.insertAdjacentHTML('beforebegin', '<button type="button" class="chip lib-new" data-nav id="libLink"><i data-lucide="link"></i>Watch from a link</button>'); $('#libLink').onclick = () => PlayLink.open(); icons(); } } catch (e) { /* fine */ }
        return r;
      };
    }
  },
};
PlayLink.init();
window.MkPlayLink = PlayLink;
