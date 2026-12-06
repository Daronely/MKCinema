
/* 3.4.2 instant trailers (the owner 2026-11-30: "Trailer shouldn't make user pick 1 or 2, it should just play whatever is
   available and faster"). Trailer never shows a picker: the best official trailer plays at once. Order: the trailer in
   your language (when the interface is not English), then Apple TV for films when that is the chosen source, then the
   title's official YouTube trailers, real trailers before teasers and clips. If one will not play inside MKCinema the next
   one starts by itself, then Apple TV, and only then the old message. Faster: the YouTube script, the Apple lookup and the
   trailer in your language are fetched while the title page or banner is on screen, so the tap has nothing left to wait for. */
{
  const TQ = { list: [], i: 0, meta: null, tok: 0, cur: '', apple: false };
  const appleFirst = () => CFG.trailerSource !== 'youtube';
  const cap = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), sleep(ms).then(() => null)]);
  const NOT_TRAILER = /teaser|clip|featurette|behind|making of|recap|tv spot|spot\b|promo|interview|review|reaction|blooper|deleted|scene|sneak|first look|opening|bts\b|vignette|soundtrack/i;
  const ranked = (meta, local) => {
    const all = [], seen = new Set(), nm = String(meta.name || '').toLowerCase();
    const add = (id, title) => {
      id = String(id || '').trim(); if (!/^[\w-]{6,20}$/.test(id) || seen.has(id)) return;
      seen.add(id); let t = String(title || '').toLowerCase(); if (nm) t = t.split(nm).join(' ');
      all.push({ ytId: id, n: all.length, s: (local === id ? 0 : 10) + (NOT_TRAILER.test(t) ? 5 : 0) + (/official/.test(t) ? 0 : 1) });
    };
    if (local) add(local, '');
    (meta.trailerStreams || []).forEach((t) => add(t.ytId, t.title));
    (meta.trailers || []).forEach((t) => add(t.source, `${t.type || ''} ${t.name || t.title || ''}`));
    return all.sort((a, b) => a.s - b.s || a.n - b.n);
  };
  const localYt = async (meta) => {
    if (!window.MkLangArt || !MkLangArt.wants()) return '';
    const hit = MkLangArt.peek(meta); if (hit) return hit.yt || '';
    const v = await cap(MkLangArt.get(meta), 1200); return (v && v.yt) || '';
  };
  const ytNext = () => {
    const t = TQ.list[TQ.i]; if (!t) return false;
    TQ.cur = t.ytId; openTrailer(t.ytId); return true;
  };
  const toApple = (meta, then) => {
    if (TQ.apple || !meta || meta.type !== 'movie' || engine.offline) { then(); return; }
    TQ.apple = true; const tok = TQ.tok;
    AppleTrailer.find(meta).then((hit) => { if (tok !== TQ.tok || !$('#player').hidden) return; if (hit) AppleTrailer.play(hit, meta, then); else then(); }).catch(then);
  };
  playTrailer = async function (meta) {
    if (!meta) return;
    const tok = TR.req = (TR.req || 0) + 1, wasDetail = !$('#detail').hidden; TQ.tok = tok;
    // a trailer found late never opens over a film, or after the person left the page or pressed again
    const still = () => TR.req === tok && $('#player').hidden && (!wasDetail || !$('#detail').hidden);
    Object.assign(TQ, { list: [], i: 0, meta, cur: '', apple: false });
    const none = () => toast('No official trailer is listed for this title', 'err');
    const [local, hit] = await Promise.all([
      localYt(meta),
      meta.type === 'movie' && appleFirst() && !engine.offline ? cap(AppleTrailer.find(meta), 1500) : null,
    ]);
    if (!still()) return;
    TQ.list = ranked(meta, local);
    // your language first; then Apple TV when it is the chosen source; then YouTube
    if (local) { ytNext(); return; }
    if (hit) { TQ.apple = true; AppleTrailer.play(hit, meta, () => { if (still() && !ytNext()) none(); }); return; }
    if (ytNext()) return;
    toApple(meta, () => { if (still()) none(); });
  };
  // a trailer YouTube will not play here: the next one starts by itself, then Apple TV, then the old message
  const tm = trMsg;
  trMsg = function (html) {
    if (html && TQ.cur && TR.id === TQ.cur && /YouTube|blocks embedded|did not load|timed out/i.test(html)) {
      const self = this, args = arguments, give = () => tm.apply(self, args), meta = TQ.meta;
      TQ.cur = '';
      // the YouTube script itself failed: every YouTube trailer would fail the same way
      const ytDown = /did not load|timed out|blocks embedded/i.test(html);
      if (!ytDown && TQ.list[TQ.i + 1]) { TQ.i += 1; setTimeout(ytNext, 0); return; }
      toApple(meta, give);
      return;
    }
    return tm.apply(this, arguments);
  };
  /* ---------- warm up while the title is on screen ---------- */
  let pre = false;
  const preconnect = () => {
    if (pre) return; pre = true;
    ['https://www.youtube-nocookie.com', 'https://www.youtube.com', 'https://i.ytimg.com', 'https://itunes.apple.com'].forEach((h) => {
      const l = document.createElement('link'); l.rel = 'preconnect'; l.href = h; l.crossOrigin = 'anonymous'; document.head.appendChild(l);
    });
  };
  const later = (fn) => { if (window.requestIdleCallback) requestIdleCallback(fn, { timeout: 1500 }); else setTimeout(fn, 300); };
  const warm = (m) => {
    if (!m || !m.id || engine.offline || CFG.trailerMode === 'link' || window.MK_WARM_SLOW) return;
    later(() => {
      try {
        preconnect(); if (!window.MkLowMem) loadYouTubeApi().catch(() => {});
        if (m.type === 'movie' && m.name && appleFirst()) AppleTrailer.find(m);
        if (window.MkLangArt && MkLangArt.wants()) MkLangArt.get(m);
      } catch (e) { /* warm-up only */ }
    });
  };
  window.MkTrailerWarm = warm;
  const od = openDetail;
  openDetail = function (seed) {
    const r = od.apply(this, arguments);
    try { warm(seed); setTimeout(() => { if (D.meta && seed && D.meta.id === seed.id && D.meta !== seed) warm(D.meta); }, 900); } catch (e) { /* warm-up only */ }
    return r;
  };
  // the banner: the shown title's details (with its trailer list) load once it has settled, a few per session
  const heroDone = new Set(); let heroT = 0;
  const heroWarm = () => {
    const m = S.hero && S.hero[S.heroIdx]; if (!m || window.MK_LITE || heroDone.has(m.id) || heroDone.size > 24) return;
    heroDone.add(m.id);
    later(async () => {
      try {
        if (!(m.trailerStreams || []).length && !(m.trailers || []).length) Object.assign(m, remember({ ...m, ...((await engine.fetchMeta(m.type, m.id)) || {}) }));
      } catch (e) { /* the tap fetches it again */ }
      warm(m);
    });
  };
  const sh = showHero;
  showHero = function () { const r = sh.apply(this, arguments); clearTimeout(heroT); heroT = setTimeout(heroWarm, 1500); return r; };
  { const b = $('#heroTrailer'); if (b) ['pointerenter', 'focus', 'touchstart'].forEach((e) => b.addEventListener(e, () => { clearTimeout(heroT); heroWarm(); }, { passive: true })); }
  if (S.hero && S.hero.length) heroT = setTimeout(heroWarm, 2500);
}
