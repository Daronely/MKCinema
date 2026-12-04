
(() => {
  'use strict';
  /* 3.12.2 anime sweep.
     1. Anime audio: its own choice (Japanese with subtitles by default), see below. Rollback: mkc:anAudioOff=1.
     2. Very long seasons (Kitsu lists One Piece as one season of 1,410 episodes): the title page and the player's
        episode list drew every episode (10,000+ elements; a TV remote step took 3-4x longer). Now 100 at a time with
        number chips (1–100, 101–200...), opening on the block of the episode you are on or watched last. Searching
        episodes still searches all of them. Rollback: mkc:anRangeOff=1. */
  const flag = (k) => { try { return localStorage.getItem(k) === '1'; } catch (e) { return false; } };
  const $1 = (s, r) => (r || document).querySelector(s);

  /* ---------- 1. Anime audio (Settings › Playback › Choosing a source; the owner chose "anime gets its own audio choice") ----------
     CFG.animeAudio: 'jpn' (default) Japanese with subtitles: an anime plays the Japanese original; a release that names
       no language counts as Japanese, a dub only in another language is hidden; subtitles follow your subtitle settings.
     'pref' Same as Audio language: only releases in your Audio language play (untagged anime = Japanese, so skipped;
       a bare "Dub"/"Dubbed" tag counts as an English dub).
     'any' Any language. Films and non-anime series keep the Audio language as before.
     Everything that reads the audio choice for a title (source filter, its hidden-count line, the "Not in your audio
     language" notice, Peak Cinema, the native player's track pick) asks MkAnimeAudio.want(). Rollback: mkc:anAudioOff=1 */
  const isAnime = (m) => {
    if (!m) return false;
    if (/^(kitsu|mal|anilist|anidb):/.test(String(m.id || '')) || m._pkAnime || m._addon === 'Kitsu') return true;
    const g = Array.isArray(m.genres) ? m.genres.map((x) => String(x).toLowerCase()) : [];
    if (g.includes('anime')) return true;
    return g.includes('animation') && /japan/i.test(String(m.country || ''));
  };
  const curMeta = () => {
    try { const pl = $1('#player'); if (pl && !pl.hidden && P.ctx && P.ctx.meta) return P.ctx.meta; } catch (e) { /* no player yet */ }
    try { if (D && D.meta) return D.meta; } catch (e) { /* early */ }
    try { return P.ctx && P.ctx.meta; } catch (e) { return null; }
  };
  const OFF = flag('mkc:anAudioOff');
  const AA = {
    mode() { const v = typeof CFG !== 'undefined' && CFG.animeAudio; return v === 'pref' || v === 'any' ? v : 'jpn'; },
    on(m) { return !OFF && isAnime(m === undefined ? curMeta() : m); },
    // the audio choice for the title open now (or m): 'jpn', 'any', or your Audio language
    want(m) { const base = typeof CFG !== 'undefined' ? CFG.audioOnly : ''; if (!this.on(m)) return base; const md = this.mode(); return md === 'jpn' ? 'jpn' : md === 'any' ? 'any' : base; },
  };
  window.MkAnimeAudio = AA;
  if (!OFF && typeof AudioPref !== 'undefined') {
    const ok0 = AudioPref.ok.bind(AudioPref);
    AudioPref.ok = function (s) {
      if (!ok0(s)) return false; // ok0 already reads MkAnimeAudio.want() (patched line)
      try {
        if (!AA.on() || AA.mode() !== 'pref') return true;
        const want = CFG.audioOnly; if (!want || want === 'any' || want === 'jpn' || !s || !s._tel || s._tel.isTrailer || s._tel.kind === 'yt' || s._local) return true;
        const { langs, multi } = this.langs(s); if (langs.size || multi) return true;
        const bh = s.behaviorHints || {}, text = [s.name, s.title, s.description, bh.filename].filter(Boolean).join(' ');
        if (want === 'eng' && /\bdub(bed)?\b/i.test(text)) return true;
        return false; // an anime release naming no language is the Japanese original, not your audio language
      } catch (e) { return true; }
    };
  }
  // the player's track pick (native app, browsers that list tracks) and Peak Cinema follow it too
  const wrapWant = () => {
    const w0 = window.MkAudioWant; if (OFF || typeof w0 !== 'function' || w0._aa) return;
    const w = function () { try { if (AA.on()) { const md = AA.mode(); if (md === 'jpn') return 'jpn'; if (md === 'any') return ''; } } catch (e) { /* usual choice */ } return w0.apply(this, arguments); };
    w._aa = 1; window.MkAudioWant = w;
  };
  wrapWant();
  // Settings › Playback: right under Audio language
  const addRow = () => {
    if (OFF || typeof SECTIONS === 'undefined') return;
    const sec = SECTIONS.find((x) => { try { return typeof x.rows === 'function' && x.rows().some((r) => r && r.key === 'audioOnly'); } catch (e) { return false; } });
    if (!sec || sec._aa) return; sec._aa = 1;
    const rows = sec.rows;
    sec.rows = () => { const r = rows(); const i = r.findIndex((x) => x && x.key === 'audioOnly'); const row = { key: 'animeAudio', label: 'Anime audio', help: 'The voices anime plays in. Japanese with subtitles plays the original voices, with subtitles in your language. Same as Audio language plays only dubs in your audio language. An anime release that names no language counts as Japanese.', type: 'select', options: [['jpn', 'Japanese with subtitles'], ['pref', 'Same as Audio language'], ['any', 'Any language']], get: () => AA.mode() }; if (i < 0) r.push(row); else r.splice(i + 1, 0, row); return r; };
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { wrapWant(); addRow(); }); else addRow();

  /* ---------- 2. long seasons in blocks of 100 ---------- */
  if (flag('mkc:anRangeOff')) return;
  const N = 100, MIN = 150, memo = {};
  const epNo = (b) => { const t = ($1('.num', b) || {}).textContent || ''; const m = /E\s*(\d+)/.exec(t); return m ? +m[1] : 0; };
  const paint = (root) => {
    if (!root) return;
    const eps = [...root.querySelectorAll('.ep[data-vid]')];
    let bar = $1('.ep-rng', root);
    if (eps.length <= MIN) { if (bar) bar.remove(); if (root._rng != null) { eps.forEach((b) => { if (b._rh) { b.hidden = false; b._rh = 0; } }); root._rng = null; } return; }
    const q = (window.MkEpTools && root.id === 'dEps' && MkEpTools.q || '').trim();
    // blocks always follow episode numbers, whatever order the list is sorted in
    const asc = eps.slice().sort((a, b) => epNo(a) - epNo(b)), blk = new Map(asc.map((b, i) => [b, Math.floor(i / N)]));
    const blocks = Math.ceil(eps.length / N), key = `${asc[0].dataset.vid}|${eps.length}`;
    if (!bar || bar._k !== key) {
      if (root._rng == null && memo[key] != null) root._rng = memo[key];
      if (root._rng == null || root._rng >= blocks) {
        // start on the episode playing or picked, else the one after the last you watched
        let at = asc.findIndex((b) => b.classList.contains('on'));
        if (at < 0) { let last = -1; asc.forEach((b, i) => { if ($1('.prog,.seen', b)) last = i; }); at = last < 0 ? 0 : Math.min(last + 1, asc.length - 1); }
        root._rng = Math.floor(at / N);
      }
      if (bar) bar.remove();
      bar = document.createElement('div'); bar.className = 'ep-rng'; bar.setAttribute('role', 'tablist'); bar._k = key;
      bar.innerHTML = Array.from({ length: blocks }, (_, k) => { const lo = epNo(asc[k * N]), hi = epNo(asc[Math.min((k + 1) * N, asc.length) - 1]); return `<button type="button" class="chip" data-nav data-rng="${k}" role="tab" translate="no">${lo && hi ? `${lo}–${hi}` : `${k * N + 1}–${Math.min((k + 1) * N, eps.length)}`}</button>`; }).join('');
      bar.addEventListener('click', (e) => { const c = e.target.closest('[data-rng]'); if (!c) return; root._rng = +c.dataset.rng; memo[key] = root._rng; paint(root); });
      root.prepend(bar);
    } else if (bar !== root.firstElementChild) root.prepend(bar);
    bar.hidden = !!q;
    bar.querySelectorAll('[data-rng]').forEach((c) => { const on = +c.dataset.rng === root._rng; c.classList.toggle('on', on); c.setAttribute('aria-selected', String(on)); if (on && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = Math.max(0, c.offsetLeft - bar.offsetLeft - 16); });
    if (q) return; // a search shows its matches from every block (Search episodes set them)
    eps.forEach((b) => { const out = blk.get(b) !== root._rng; if (out) { if (!b.hidden) { b.hidden = true; b._rh = 1; } } else if (b._rh || b.hidden) { b.hidden = false; b._rh = 0; } });
  };
  const watch = (id) => {
    const el = document.getElementById(id); if (!el || el._rngW) return !!el; el._rngW = 1;
    new MutationObserver(() => { if (el._busy) return; el._busy = 1; try { paint(el); } finally { el._busy = 0; } }).observe(el, { childList: true });
    paint(el); return true;
  };
  const hook = () => {
    // the title page's list is redrawn with the page: watch it again each time
    if (typeof renderDetail === 'function' && !renderDetail._rng) {
      const rd = renderDetail; renderDetail = function () { const r = rd.apply(this, arguments); try { const e = document.getElementById('dEps'); if (e) { if (!e._rngW) watch('dEps'); else paint(e); } } catch (x) { /* full list */ } return r; }; renderDetail._rng = 1;
    }
    if (window.MkEpTools && !MkEpTools._rng) { const ap = MkEpTools.apply; MkEpTools.apply = function () { const r = ap.apply(this, arguments); try { paint(document.getElementById('dEps')); } catch (x) { /* full list */ } return r; }; MkEpTools._rng = 1; }
    watch('epDrawerList');
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
  window.MkEpRange = { paint };
})();
