
'use strict';
/* 3.4.3 Badge studio: one badge system for sources, the player and posters.
   - Every label is in a named group (picture size, HDR, sound format, channels, release type, editions, service,
     video details, language, link and file). Groups can be turned off, put in any order, and single badges hidden.
   - Look: the colour sets from 2.87 plus shape (bordered, filled, text only), size, bold and short labels.
   - Player: badges for what is playing now (picture size read from the video itself, the audio language from the
     track that is really playing), under the title. Posters: the remembered best picture as separate badges.
   Display only: Telemetry.parse, stream scoring and choosing are untouched. */
(() => {
  const safe = (fn, d) => { try { return fn(); } catch (e) { console.warn('3.4.3 badges', e); return d; } };
  const DEF = { bdgOrder: [], bdgHide: [], bdgShape: 'border', bdgSize: 'm', bdgBold: false, bdgShort: false, bdgPlayer: true, bdgPoster: 'chips' };
  if (typeof CFG_DEFAULTS === 'object') Object.assign(CFG_DEFAULTS, DEF);
  Object.keys(DEF).forEach((k) => { if (!(k in CFG)) CFG[k] = Array.isArray(DEF[k]) ? [] : DEF[k]; });

  const ED = ['IMAX', 'Director’s Cut', 'Extended', 'Unrated', 'Uncut', 'Remastered', 'Criterion', 'Theatrical', 'Open Matte', 'Final Cut', 'Special Edition', 'Anniversary', 'Director’s Edition'];
  const SVC = ['Netflix', 'Prime Video', 'Disney+', 'Apple TV+', 'Max', 'Hulu', 'Paramount+', 'Peacock', 'Crave', 'Stan', 'JioHotstar', 'ZEE5', 'MUBI', 'Crunchyroll', 'iTunes', 'BBC iPlayer', 'Tubi', 'Showtime', 'Starz', 'Viki'];
  /* [id, name, examples, badges a person can hide one by one] */
  const GROUPS = [
    ['res', 'Picture size', '8K, 4K, 1440p, 1080p, 720p, SD', ['8K', '4K', '1440p', '1080p', '720p', 'SD']],
    ['hdr', 'HDR and Dolby Vision', 'Dolby Vision, HDR10+, HDR10, HLG, 3D', ['Dolby Vision', 'HDR10+', 'HDR10', 'HDR', 'HLG', '3D']],
    ['aud', 'Sound format', 'Atmos, DTS:X, TrueHD, DTS-HD MA, DD+, AAC', ['Atmos', 'DTS:X', 'TrueHD', 'DTS-HD MA', 'DTS-HD', 'DTS', 'DD+', 'DD', 'AAC', 'FLAC', 'Opus']],
    ['ch', 'Sound channels', '7.1, 6.1, 5.1, 2.0', ['7.1', '6.1', '5.1', '2.0']],
    ['src', 'Release type', 'Remux, Blu-ray, WEB-DL, WEBRip, TV recording', ['Remux', 'Blu-ray', 'WEB-DL', 'WEBRip', 'TV recording', 'DVD', 'Camera copy']],
    ['ed', 'Editions and IMAX', 'IMAX, Director’s Cut, Extended, Remastered', ED],
    ['svc', 'Streaming service', 'Where a web release came from', SVC],
    ['vid', 'Video details', '10-bit, 12-bit, 60 fps', ['10-bit', '12-bit', '50 fps', '60 fps', '120 fps']],
    ['lang', 'Audio language and subtitles', 'EN · ES, Multi audio, Dubbed, Subtitles', ['Languages', 'Multi audio', 'Dual audio', 'Dubbed', 'Subtitles']],
    ['tech', 'Link and file', 'Link type, video codec, file size, torrent peers', ['Link type', 'Codec', 'File size', 'Torrent peers']],
  ];
  const GID = GROUPS.map((g) => g[0]);
  const SHORT = {
    '8K': '8K', '4K': '4K', 'Dolby Vision': 'DV', 'DTS-HD MA': 'DTS-MA', 'Camera copy': 'CAM', 'TV recording': 'HDTV', 'Blu-ray': 'BD',
    'Director’s Cut': 'DC', 'Director’s Edition': 'DE', 'Special Edition': 'SE', 'Multi audio': 'Multi', 'Dual audio': 'Dual', 'Subtitles': 'Subs',
    'Instant HTTP/Debrid': 'HTTP', 'P2P InfoHash': 'P2P', 'HLS Stream': 'HLS', 'Prime Video': 'Prime', 'Paramount+': 'P+', 'BBC iPlayer': 'iPlayer',
  };
  const FULL = { '4K': '4K UHD', '8K': '8K UHD' };

  const S0 = {
    on(g) { return !(Array.isArray(CFG.bdgOff) && CFG.bdgOff.includes(g)); },
    shown(g, k) { return this.on(g) && !(Array.isArray(CFG.bdgHide) && CFG.bdgHide.includes(`${g}:${k}`)); },
    order() { const o = (Array.isArray(CFG.bdgOrder) ? CFG.bdgOrder : []).filter((g) => GID.includes(g)); GID.forEach((g) => { if (!o.includes(g)) o.push(g); }); return o; },
    label(k) { return CFG.bdgShort ? SHORT[k] || k : FULL[k] || k; },
  };

  /* ---- what a release name says (display only) ---- */
  const N = (re) => new RegExp(`(^|[^a-z0-9])(${re})(?=[^a-z0-9]|$)`);
  const RX = {
    k8: N('4320p|8k'), dv: /dolby[\s.-]?vision|(^|[^a-z0-9])(dovi|dv)(?=[^a-z0-9]|$)/, hdrp: /hdr10(\+|plus)/, hdr10: /hdr10(?![+p0-9])/, hdr: N('hdr'), hlg: N('hlg'),
    atmos: /atmos/, dtsx: /dts[\s.:-]?x(?![a-z0-9])/, truehd: /true[\s.-]?hd/, dtsma: /dts[\s.-]?hd[\s.-]?ma|dts[\s.-]?ma(?![a-z])/, dtshd: /dts[\s.-]?hd/, dts: N('dts'),
    ddp: /(^|[^a-z0-9])(ddp|dd\+|e-?ac-?3|eac3)/, dd: /(^|[^a-z0-9])(dd(?=[\s.]?[1-7][\s.]?[01])|ac-?3(?![a-z0-9])|dolby[\s.-]?digital(?![\s.-]?plus))/,
    aac: /(^|[^a-z0-9])aac/, flac: N('flac'), opus: N('opus'),
  };
  const CH = [['7.1', /(^|[^0-9])7[.\s]1(?![0-9])/], ['6.1', /(^|[^0-9])6[.\s]1(?![0-9])/], ['5.1', /(^|[^0-9])5[.\s]1(?![0-9])/], ['2.0', /(^|[^0-9.v])2[.\s]0(?![0-9])/]];
  const textOf = (s) => { const bh = (s && s.behaviorHints) || {}; return [s && s.name, s && s.title, s && s.description, bh.filename].filter(Boolean).join(' ').toLowerCase().replace(/_/g, ' '); };
  const hero = (c, k) => ((k === '4K' || k === '8K' || k === 'Dolby Vision' || k === 'Atmos') ? `${c} bx-hero` : c);
  const resKey = (r) => (r === '4K UHD' ? '4K' : r || '');
  function tech(s, tel, T) {
    const out = [];
    const res = RX.k8.test(T) ? '8K' : resKey(tel.res);
    if (res) out.push(['res', res, hero(`res${res === '4K' || res === '8K' ? ' k4' : ''}`, res)]);
    const hd = [];
    if (tel.hdr === 'Dolby Vision' || RX.dv.test(T)) hd.push('Dolby Vision');
    if (RX.hdrp.test(T) || tel.hdr === 'HDR10+') hd.push('HDR10+');
    else if (RX.hdr10.test(T)) hd.push('HDR10');
    else if (!hd.length && (tel.hdr === 'HDR' || RX.hdr.test(T))) hd.push('HDR');
    if (RX.hlg.test(T)) hd.push('HLG');
    hd.forEach((k) => out.push(['hdr', k, hero('hdr', k)]));
    if (tel.is3d) out.push(['hdr', '3D', 'hdr']);
    const au = [];
    if (RX.atmos.test(T)) au.push('Atmos');
    if (RX.dtsx.test(T)) au.push('DTS:X');
    if (RX.truehd.test(T)) au.push('TrueHD');
    if (RX.dtsma.test(T)) au.push('DTS-HD MA'); else if (RX.dtshd.test(T)) au.push('DTS-HD'); else if (!au.includes('DTS:X') && RX.dts.test(T)) au.push('DTS');
    if (RX.ddp.test(T)) au.push('DD+'); else if (RX.dd.test(T)) au.push('DD');
    if (!au.length || au.length === 1 && au[0] === 'Atmos') { if (RX.aac.test(T)) au.push('AAC'); else if (RX.flac.test(T)) au.push('FLAC'); else if (RX.opus.test(T)) au.push('Opus'); }
    au.forEach((k) => out.push(['aud', k, hero('aud', k)]));
    const ch = CH.find(([, re]) => re.test(T)); if (ch) out.push(['ch', ch[0], 'aud bx-ch']);
    return out;
  }
  /* a badge someone else made: which group it belongs to, and the key used to hide it */
  function sort(el) {
    const c = el.classList, x = (el.textContent || '').trim();
    if (c.contains('deb') || c.contains('grp') || c.contains('chk') || c.contains('unc')) return ['lead'];
    if (c.contains('res') || c.contains('aud') || (c.contains('hdr') && !c.contains('bx-vid'))) return ['drop'];
    if (c.contains('bx-src') || c.contains('mk-rel')) return ['src', x];
    if (c.contains('bx-ed')) return ['ed', x];
    if (c.contains('bx-svc') || c.contains('mk-prov')) return ['svc', x];
    if (c.contains('bx-vid')) return x === 'HLG' ? ['drop'] : ['vid', x];
    if (c.contains('bx-lang') || c.contains('mk-lang')) return ['lang', /^(Multi audio|Dual audio|Dubbed|Subtitles)$/.test(x) ? x : 'Languages'];
    if (c.contains('src') && !c.contains('trl')) return ['tech', 'Link type'];
    if (c.contains('size')) return ['tech', /peers$/.test(x) ? 'Torrent peers' : /\d\s?(TB|GB|MB|KB)$/i.test(x) ? 'File size' : 'Codec'];
    return ['tail'];
  }
  const span = (cls, k, title) => `<span class="tb ${cls}"${/\b(res|hdr|aud|bx-svc)\b/.test(cls) ? ' translate="no"' : ''}${title ? ` title="${esc(title)}"` : ''}>${esc(S0.label(k))}</span>`;
  const tpl = document.createElement('template');
  function render(s, tel, h) {
    tpl.innerHTML = h;
    const lead = [], tail = [], by = {};
    const put = (g, html) => { (by[g] = by[g] || []).push(html); };
    Array.from(tpl.content.childNodes).forEach((n) => {
      if (n.nodeType !== 1) { if (n.textContent.trim()) tail.push(n.textContent); return; }
      const [g, k] = sort(n);
      if (g === 'drop') return;
      if (g === 'lead') { lead.push(n.outerHTML); return; }
      if (g === 'tail') { tail.push(n.outerHTML); return; }
      if (!S0.shown(g, k)) return;
      if (CFG.bdgShort && n.children.length === 0 && SHORT[n.textContent.trim()]) n.textContent = SHORT[n.textContent.trim()];
      put(g, n.outerHTML);
    });
    tech(s, tel, textOf(s)).forEach(([g, k, c]) => { if (S0.shown(g, k)) put(g, span(c, k, k === '3D' ? 'Two pictures side by side, for 3D TVs and glasses' : '')); });
    return lead.join('') + S0.order().map((g) => (by[g] || []).join('')).join('') + tail.join('');
  }

  /* ---- the player: what is playing now ---- */
  const LN = {};
  const langName = (c) => { if (!c) return ''; if (CFG.bdgShort) return c.slice(0, 3).toUpperCase(); if (LN[c] != null) return LN[c]; let n = ''; try { n = new Intl.DisplayNames([document.documentElement.lang || 'en'], { type: 'language' }).of(c) || ''; } catch (e) { n = ''; } return (LN[c] = n && n.toLowerCase() !== c.toLowerCase() ? n.charAt(0).toLocaleUpperCase() + n.slice(1) : c.toUpperCase()); };
  const Player = {
    t: 0, key: '',
    res(v) { const w = v.videoWidth || 0, h = v.videoHeight || 0; if (!w || !h) return ''; return w >= 6000 || h >= 3400 ? '8K' : w >= 3200 || h >= 1800 ? '4K' : w >= 2300 || h >= 1300 ? '1440p' : w >= 1700 || h >= 900 ? '1080p' : w >= 1100 || h >= 650 ? '720p' : 'SD'; },
    lang() {
      return safe(() => {
        if (P.hls && P.hls.audioTracks && P.hls.audioTracks.length) { const t = P.hls.audioTracks[P.hls.audioTrack]; if (t && t.lang) return String(t.lang); }
        const at = video.audioTracks; if (at && at.length) { for (let i = 0; i < at.length; i++) if (at[i].enabled && at[i].language) return at[i].language; }
        const tl = P.stream && P.stream._tel && P.stream._tel.langs; if (Array.isArray(tl) && tl.length === 1) return tl[0];
        return '';
      }, '');
    },
    items(s, tel, real) {
      const T = textOf(s), out = tech(s, tel, T).filter(([g]) => g !== 'res');
      const r = real.res || (RX.k8.test(T) ? '8K' : resKey(tel.res));
      if (r) out.unshift(['res', r, hero(`res${r === '4K' || r === '8K' ? ' k4' : ''}`, r)]);
      const rel = Array.isArray(window.MkBadges && MkBadges.SRC) && !tel.release ? (MkBadges.SRC.find(([re]) => re.test(T.replace(/[.]/g, ' '))) || [])[1] : tel.release;
      if (rel) out.push(['src', rel, rel === 'Remux' ? 'bx-src bx-hero' : 'bx-src']);
      const sv = /\bweb\b|web[\s-]?(dl|rip)/.test(T.replace(/[.]/g, ' ')) && Array.isArray(window.MkBadges && MkBadges.SVC) ? ([...MkBadges.SVC, [/\bcr\b/, 'Crunchyroll'], [/\bfuni\b/, 'Funimation'], [/\bhidive\b/, 'HIDIVE']].find(([re]) => re.test(T.replace(/[.]/g, ' '))) || [])[1] : tel.provider;
      if (sv) out.push(['svc', sv, 'bx-svc']);
      if (window.MkBadges && MkBadges.ED) MkBadges.ED.forEach(([re, l]) => { if (l === 'IMAX' && re.test(T.replace(/[.]/g, ' '))) out.push(['ed', l, 'bx-ed']); });
      if (real.lang) out.push(['lang', 'Languages', 'bx-lang mk-pl-lang', langName(real.lang)]);
      const by = {}; out.forEach((x) => { if (S0.shown(x[0], x[1])) (by[x[0]] = by[x[0]] || []).push(x); });
      // the player reads left to right like a spec line: where it came from, then picture, then sound, then language
      const ord = Array.isArray(CFG.bdgOrder) && CFG.bdgOrder.length ? S0.order() : ['svc', 'res', 'src', 'hdr', 'ed', 'aud', 'ch', 'vid', 'lang', 'tech'];
      return ord.flatMap((g) => by[g] || []);
    },
    /* the player look: small clean outline pills, white on the picture, an icon where it says more than a word */
    IC: {
      web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
      disc: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/>',
      svc: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M10.5 9.2v4.6l4-2.3z"/>',
      tv: '<path d="M4 17V7l3 4 3-4v10M14 7h3a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3h-3z"/>',
      lang: '<path d="M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
    },
    PS: { '4K UHD': '4K', '8K UHD': '8K', 'Dolby Vision': 'Dolby Vision', 'TV recording': 'HDTV', 'Camera copy': 'CAM', 'DTS-HD MA': 'DTS-HD MA' },
    icon(g, k) { return g === 'lang' ? 'lang' : g === 'svc' ? 'svc' : g === 'src' ? (/^WEB/.test(k) ? 'web' : /Blu-ray|Remux|DVD/.test(k) ? 'disc' : /TV/.test(k) ? 'tv' : '') : ''; },
    html(list) {
      return list.map(([g, k, , txt]) => {
        const lab = txt || (CFG.bdgShort ? SHORT[k] || k : this.PS[k] || k), ic = this.icon(g, k);
        return `<span class="pb"${g === 'lang' ? '' : ' translate="no"'}>${ic ? `<svg viewBox="0 0 24 24" aria-hidden="true">${this.IC[ic]}</svg>` : ''}${esc(lab === '4K UHD' ? '4K' : lab)}</span>`;
      }).join('');
    },
    paint() {
      const pl = $('#player'); if (!pl || pl.hidden) return;
      const sub = $('#pSub'); if (!sub) return;
      // under the title: only the year or the episode line, never the addon, link type or service names
      { const t = sub.textContent, k = t.split('  ·  ')[0]; if (t !== k) sub.textContent = k; }
      let box = $('#mkPbdg');
      const on = CFG.bdgPlayer !== false && P.stream && P.stream._tel && !P.stream._tel.isTrailer;
      if (!on) { if (box) box.hidden = true; return; }
      if (!box) { box = document.createElement('div'); box.id = 'mkPbdg'; box.className = 'mk-pbdg'; box.setAttribute('aria-label', 'Now playing'); sub.insertAdjacentElement('afterend', box); }
      const s = P.stream, tel = s._tel, real = { res: this.res(video), lang: this.lang() };
      const list = this.items(s, tel, real);
      const key = `${s.url || s.infoHash || ''}|${JSON.stringify(list)}|${CFG.bdgShort}`;
      if (key !== this.key) { this.key = key; box.innerHTML = this.html(list); }
      box.hidden = !list.length;
    },
    start() { clearInterval(this.t); this.key = ''; this.paint(); this.t = setInterval(() => { if ($('#player').hidden) { clearInterval(this.t); this.t = 0; return; } safe(() => this.paint()); }, 1500); },
  };

  /* ---- posters: the best picture found, as separate badges ---- */
  const POSTER = { '4K': ['res', '4K', 'res k4 bx-hero'], '8K': ['res', '8K', 'res k4 bx-hero'], '1440p': ['res', '1440p', 'res'], '1080p': ['res', '1080p', 'res'], '720p': ['res', '720p', 'res'], SD: ['res', 'SD', 'res'], DV: ['hdr', 'Dolby Vision', 'hdr bx-hero'], HDR: ['hdr', 'HDR', 'hdr'], 'HDR10+': ['hdr', 'HDR10+', 'hdr'], Atmos: ['aud', 'Atmos', 'aud bx-hero'] };
  function posterChips(q) {
    const parts = String(q).split(/\s*·\s*/).filter(Boolean);
    if (!parts.length || parts.some((p) => !POSTER[p])) return null;
    const list = parts.map((p) => POSTER[p]).filter(([g, k]) => S0.shown(g, k));
    const ord = S0.order();
    list.sort((a, b) => ord.indexOf(a[0]) - ord.indexOf(b[0]));
    return list.map(([, k, c]) => `<span class="tb ${c}" translate="no">${esc(k === 'Dolby Vision' ? 'DV' : k)}</span>`).join('');
  }

  /* ---- look ---- */
  const Look = {
    apply() {
      const de = document.documentElement;
      const sh = ['fill', 'text'].includes(CFG.bdgShape) ? CFG.bdgShape : ''; if (sh) de.setAttribute('data-bdgf', sh); else de.removeAttribute('data-bdgf');
      const z = ['s', 'l'].includes(CFG.bdgSize) ? CFG.bdgSize : ''; if (z) de.setAttribute('data-bdgz', z); else de.removeAttribute('data-bdgz');
      de.classList.toggle('bdg-bold', !!CFG.bdgBold);
      de.classList.toggle('bdg-pchips', CFG.bdgPoster !== 'one');
    },
  };

  /* ---- Settings: a Badges page ---- */
  const SAMPLE = { name: 'Sample', title: 'Film.2024.IMAX.2160p.AMZN.WEB-DL.DV.HDR10.TrueHD.7.1.Atmos.10bit.MULTi.ESub', url: 'https://example.invalid/a.mp4' };
  const Page = {
    sample() { const t = Telemetry.parse(SAMPLE); t.cached = true; return Telemetry.badges(SAMPLE, t, '', true); },
    prevHTML() {
      const t = safe(() => Telemetry.parse(SAMPLE), {}) || {};
      const pl = safe(() => Player.html(Player.items(SAMPLE, t, { res: '4K', lang: 'en' })), '');
      const pq = safe(() => posterChips('4K · DV · Atmos'), '');
      return `<div class="bdg-pv-src"><span class="bdg-pv-k">Sources</span><div class="tele">${safe(() => this.sample(), '')}</div></div>
        <div class="bdg-pv-row"><div class="bdg-pv-pl"><span class="bdg-pv-k">Player</span><b>Film</b><small>2024</small><div class="mk-pbdg">${pl}</div></div>
        <div class="bdg-pv-po"><span class="bdg-pv-k">Poster</span><div class="bdg-pv-card">${CFG.qualTags !== false ? (CFG.bdgPoster === 'one' ? '<span class="badge-q">4K · DV · Atmos</span>' : pq ? `<span class="badge-q mk-bq">${pq}</span>` : '') : ''}</div></div></div>`;
    },
    prev() { const p = document.getElementById('bdgPrev'); if (p) p.innerHTML = this.prevHTML(); },
    listHTML() {
      const ord = S0.order(), G = Object.fromEntries(GROUPS.map((g) => [g[0], g]));
      return ord.map((id, i) => {
        const [, name, ex, keys] = G[id], on = S0.on(id);
        const nt = ['res', 'hdr', 'aud', 'ch', 'svc'].includes(id) ? ' translate="no"' : '';
        const chips = keys.map((k) => { const shown = S0.shown(id, k) || !on; return `<button type="button"${nt} class="tb bdg-one ${id === 'res' ? 'res' : id === 'hdr' ? 'hdr' : id === 'aud' || id === 'ch' ? 'aud' : `bx-${id}`}${shown ? '' : ' off'}" data-nav data-bk="${esc(`${id}:${k}`)}" aria-pressed="${shown}">${esc(S0.label(k))}</button>`; }).join('');
        return `<div class="set-row bdg-g${on ? '' : ' is-off'}" data-g="${id}"><div><b>${esc(name)}</b><small>${esc(ex)}</small><div class="bdg-pick" hidden><small>Tap a badge to hide or show it.</small><div>${chips}</div></div></div>
          <div class="set-ctl bdg-ctl"><button type="button" class="bdg-mv" data-nav data-mv="-1"${i ? '' : ' disabled'} aria-label="Move up" title="Move up"><i data-lucide="chevron-up"></i></button><button type="button" class="bdg-mv" data-nav data-mv="1"${i < ord.length - 1 ? '' : ' disabled'} aria-label="Move down" title="Move down"><i data-lucide="chevron-down"></i></button><button type="button" class="btn btn-ghost btn-sm bdg-ch" data-nav aria-expanded="false" aria-label="Choose" title="Choose"><i data-lucide="list-checks"></i><span>Choose</span></button><button class="switch ${on ? 'on' : ''}" type="button" role="switch" data-nav data-bg="${id}" aria-checked="${on}" aria-label="${esc(name)}"></button></div></div>`;
      }).join('');
    },
    bindList(focus) {
      const box = document.getElementById('bdgList'); if (!box) return;
      box.innerHTML = this.listHTML(); if (typeof icons === 'function') icons();
      $$('[data-mv]', box).forEach((b) => b.addEventListener('click', () => {
        const g = b.closest('[data-g]').dataset.g, d = Number(b.dataset.mv), o = S0.order(), i = o.indexOf(g), j = i + d;
        if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; setCfg('bdgOrder', o);
        this.bindList(`[data-g="${g}"] [data-mv="${d}"]`);
      }));
      $$('[data-bg]', box).forEach((b) => b.addEventListener('click', () => {
        const on = !b.classList.contains('on'), set = new Set(Array.isArray(CFG.bdgOff) ? CFG.bdgOff : []);
        if (on) set.delete(b.dataset.bg); else set.add(b.dataset.bg); setCfg('bdgOff', [...set]);
        this.bindList(`[data-bg="${b.dataset.bg}"]`);
      }));
      $$('.bdg-ch', box).forEach((b) => b.addEventListener('click', () => {
        const row = b.closest('[data-g]'), p = $('.bdg-pick', row), open = p.hidden; p.hidden = !open; b.setAttribute('aria-expanded', open);
        const t = $('span', b); if (t) t.textContent = open ? I18N_T('Done') : I18N_T('Choose'); if (open) { const f = $('.bdg-one', p); if (f && document.documentElement.classList.contains('tv')) f.focus(); }
      }));
      $$('[data-bk]', box).forEach((b) => b.addEventListener('click', () => {
        const k = b.dataset.bk, g = k.split(':')[0]; if (!S0.on(g)) return;
        const set = new Set(Array.isArray(CFG.bdgHide) ? CFG.bdgHide : []); const hide = !set.has(k);
        if (hide) set.add(k); else set.delete(k); setCfg('bdgHide', [...set]);
        b.classList.toggle('off', hide); b.setAttribute('aria-pressed', !hide);
      }));
      if (focus) { const f = $(focus, box); if (f && !f.disabled) f.focus(); else { const r = f && f.closest('[data-g]'); const o = r && $('.bdg-ch', r); if (o) o.focus(); } }
    },
    reset() { ['bdgOrder', 'bdgHide', 'bdgOff'].forEach((k) => setCfg(k, [])); ['bdgShape', 'bdgSize', 'bdgBold', 'bdgShort', 'bdgPlayer', 'bdgPoster'].forEach((k) => setCfg(k, DEF[k])); setCfg('bdgStyle', 'classic'); if (typeof renderSettingsBody === 'function') renderSettingsBody(); },
    section() {
      return {
        id: 'badges', icon: 'tag', label: 'Badges',
        intro: 'The small labels on sources, in the player and on posters. Pick which ones appear, in what order, and how they look.',
        rows: () => [
          { html: () => `<div class="set-row bdg-pv-wrap"><div class="bdg-pv" id="bdgPrev" aria-live="off">${this.prevHTML()}</div></div>` },
          { group: 'How they look' },
          { key: 'bdgStyle', label: 'Colours', help: 'The colour set every badge uses.', type: 'select', options: (window.MkBadges && MkBadges.STYLES) || [['classic', 'Classic']], get: () => CFG.bdgStyle || 'classic' },
          { key: 'bdgShape', label: 'Shape', type: 'seg', options: [['border', 'Bordered'], ['fill', 'Filled'], ['text', 'Text only']], get: () => CFG.bdgShape || 'border' },
          { key: 'bdgSize', label: 'Size', type: 'seg', options: [['s', 'Small'], ['m', 'Standard'], ['l', 'Large']], get: () => CFG.bdgSize || 'm' },
          { key: 'bdgBold', label: 'Bold text', type: 'toggle', get: () => !!CFG.bdgBold },
          { key: 'bdgShort', label: 'Short labels', help: '4K instead of 4K UHD, DV instead of Dolby Vision, CAM instead of Camera copy.', type: 'toggle', get: () => !!CFG.bdgShort },
          { group: 'Where they show' },
          { key: 'bdgPlayer', label: 'In the player', help: 'Under the title: the picture size of the video itself, HDR, sound and the audio language that is really playing.', type: 'toggle', get: () => CFG.bdgPlayer !== false },
          { key: 'qualTags', label: 'On posters', help: 'Once MKCinema has looked for sources for a title, its best picture and sound show on the poster, and are remembered.', type: 'toggle', get: () => CFG.qualTags !== false, set: (v) => { setCfg('qualTags', v); document.documentElement.classList.toggle('mk-noq', !v); } },
          { key: 'bdgPoster', label: 'Poster badges', type: 'seg', options: [['chips', 'Separate badges'], ['one', 'One label']], get: () => (CFG.bdgPoster === 'one' ? 'one' : 'chips') },
          { group: 'Which badges, in what order' },
          { html: () => `<div id="bdgList">${this.listHTML()}</div>` },
          { key: 'bdgReset', label: 'Start over', help: 'Every badge back on, in the usual order and look.', type: 'button', text: 'Reset badges', icon: 'rotate-ccw', run: () => this.reset() },
        ],
        bind: () => { this.bindList(); },
      };
    },
  };
  const I18N_T = (s) => safe(() => (typeof I18N === 'object' && typeof I18N.t === 'function' ? I18N.t(s) : s), s) || s;

  /* ---- install ---- */
  // technical names stay as they are in every language (Atmos, TrueHD, HDR10, service names), like on the box
  safe(() => { if (typeof I18N === 'object' && typeof I18N.SKIP === 'string' && I18N.SKIP.indexOf('.tb.aud') < 0) I18N.SKIP += ',.tb.res,.tb.hdr,.tb.aud,.tb.bx-svc,.tb.mk-prov'; });
  safe(() => {
    if (typeof Telemetry !== 'object' || typeof Telemetry.badges !== 'function') return;
    const base = Telemetry.badges;
    Telemetry.badges = function (s, tel) { const h = base.apply(this, arguments); return safe(() => render(s || {}, tel || {}, h), h); };
  });
  safe(() => {
    if (typeof cardHTML !== 'function') return;
    const card = cardHTML;
    cardHTML = function () {
      const h = card.apply(this, arguments);
      if (CFG.bdgPoster === 'one' || h.indexOf('<span class="badge-q">') < 0) return h;
      return safe(() => h.replace(/<span class="badge-q">([^<]*)<\/span>/, (m, q) => { const c = posterChips(q.replace(/&middot;/g, '·')); return c == null ? m : c ? `<span class="badge-q mk-bq">${c}</span>` : ''; }), h);
    };
  });
  safe(() => {
    const sec = Page.section();
    if (!secById('badges')) { const i = SECTIONS.findIndex((x) => x.id === 'appearance'); SECTIONS.splice(i >= 0 ? i + 1 : SECTIONS.length, 0, sec); }
    if (typeof SET_GROUPS !== 'undefined') { const g = SET_GROUPS.find(([, ids]) => ids.includes('appearance')); if (g && !g[1].includes('badges')) g[1].splice(g[1].indexOf('appearance') + 1, 0, 'badges'); }
    if (typeof SET_BLURB === 'object') SET_BLURB.badges = 'Sources, player and posters';
  });
  // the old Stream badges rows in Streams & addons now point to the Badges page
  safe(() => {
    if (!window.MkBadges) return;
    MkBadges.html = () => '<div class="set-group">Badges</div><div class="set-row"><div><b>Badges</b><small>Which labels show on sources, in the player and on posters, their order and their look.</small></div><div class="set-ctl"><button type="button" class="btn btn-ghost btn-sm" data-nav id="bdgGo"><i data-lucide="tag"></i>Open Badges</button></div></div>';
    MkBadges.bind = () => { const b = document.getElementById('bdgGo'); if (b) b.addEventListener('click', () => { if (typeof setSection !== 'undefined') { setSection = 'badges'; setPhoneHome = false; markSettingsNav(); renderSettingsBody(); $('#setBody').scrollTop = 0; } }); };
  });
  CFG_HOOKS.push((k) => {
    if (!/^bdg|^qualTags$/.test(k)) return;
    Look.apply();
    if (k === 'bdgShort' || k === 'bdgOff' || k === 'bdgOrder') safe(() => { const box = document.getElementById('bdgList'); if (box && !box.contains(document.activeElement)) Page.bindList(); else if (box && k === 'bdgShort') Page.bindList(); });
    Page.prev(); Player.key = ''; safe(() => Player.paint());
    if (k === 'bdgPoster' || k === 'bdgOff' || k === 'bdgHide' || k === 'bdgOrder' || k === 'bdgShort') clearTimeout(Page.rt), Page.rt = setTimeout(() => safe(() => { if (typeof rerender === 'function') rerender(); }), 400);
  });
  // the line under the player title keeps only the year or the episode, the moment it is written
  safe(() => {
    const sub = document.getElementById('pSub'); if (!sub) return;
    const tidy = () => { const t = sub.textContent, k = t.split('  ·  ')[0]; if (t !== k) sub.textContent = k; };
    new MutationObserver(tidy).observe(sub, { childList: true, characterData: true, subtree: true }); tidy();
  });
  safe(() => {
    const v = video;
    ['loadedmetadata', 'resize', 'playing'].forEach((e) => v.addEventListener(e, () => { if (!Player.t) Player.start(); else safe(() => Player.paint()); }));
    if (v.audioTracks && v.audioTracks.addEventListener) v.audioTracks.addEventListener('change', () => safe(() => Player.paint()));
  });
  window.MkBadgeStudio = { S: S0, render, Player, Page, posterChips, tech: (s, t) => tech(s, t || {}, textOf(s)) };
  Look.apply();
})();
