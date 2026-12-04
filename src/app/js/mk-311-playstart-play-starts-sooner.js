
'use strict';
/* ---------------- 3.11 Play starts sooner ----------------
   1) Smart Play and Continue watching no longer wait for the slowest addon. Once the copy the usual rules would pick
      (same ranking, same language rule, cached only) is there, it waits a short moment for answers that are about to land
      and starts. A copy remembered for this title (same release, same addon, same episode group) still wins: Play waits
      for it a little longer. Addons that answer later still join the source list and the automatic switch.
   2) Counts that tell where a start was slow or given up: play_find:<time> (press to a copy chosen, every player),
      play_tap:<time> (press to the picture, page player), play_swap (another copy before the picture showed: a switch,
      which was counted as a person leaving before), play_left:<stage> and err:play_left_find.
   Off switch for testing: localStorage mkc:playStartOff=1 (or CFG.earlyPlay=false). */
(() => {
  if (typeof playStream !== 'function' || typeof engine === 'undefined' || typeof smartPlayDetail !== 'function') return;
  const off = (() => { try { return localStorage.getItem('mkc:playStartOff') === '1'; } catch (e) { return false; } })();
  const on = () => !off && CFG.earlyPlay !== false;
  const GRACE = 1200, MEMO_CAP = 8000;
  const count = (k, cap) => { try { Health.add(k, cap); } catch (e) { /* counts off */ } };
  const bucket = (ms) => { const s = ms / 1000; return s < 2 ? '0-2s' : s < 5 ? '2-5s' : s < 10 ? '5-10s' : s < 30 ? '10-30s' : '30s+'; };
  const log = (m) => { try { MKLog.add('info', `play start: ${m}`); } catch (e) { /* no log */ } };

  /* ---------- where the time goes, from the press ---------- */
  const Tap = window.MkPlayTap = {
    at: 0, stage: '', done: true, found: false,
    start(stage) { this.at = Date.now(); this.stage = stage; this.done = false; this.found = false; },
    live() { return !this.done && Date.now() - this.at < 180000; },
    left(stage) {
      if (!this.live()) return;
      this.done = true;
      if (Date.now() - this.at > 8000) count(`play_left:${stage || this.stage}`, 20);
    },
  };

  /* ---------- the copy the usual rules pick from what has answered so far ---------- */
  const sameRel = (s, rel) => {
    try {
      if (!rel) return false;
      const f = (s.behaviorHints || {}).filename;
      if (rel.f && f && StremioEngine.relSig(f) === StremioEngine.relSig(rel.f)) return true;
      return !!(rel.h && s.infoHash && String(s.infoHash).toLowerCase() === rel.h);
    } catch (e) { return false; }
  };
  const ready = (list, opts) => {
    if (!Array.isArray(list) || !list.length) return null;
    let pk = null; try { pk = pickBest(list, opts); } catch (e) { return null; }
    if (!pk || !pk._tel || pk._tel.cached === false || pk._tel.isTrailer || pk.ytId || !pk._tel.webReady) return null;
    const o = opts || {}, memo = o.memo && o.memo.a;
    if (!(o.bingeGroup || memo || (o.rel && (o.rel.f || o.rel.h)))) return { pk, mine: true };
    const bh = pk.behaviorHints || {};
    const mine = (o.bingeGroup && bh.bingeGroup === o.bingeGroup) || (memo && pk._addon === o.memo.a) || sameRel(pk, o.rel);
    return { pk, mine: !!mine };
  };
  // resolves when the list is good enough to start (true), when every addon answered (false) or when the wait was dropped (null)
  const waitGood = (list, done, opts, alive) => new Promise((res) => {
    let seen = 0, over = false;
    const end = (v) => { if (!over) { over = true; res(v); } };
    const tick = () => {
      if (over) return;
      if (done()) return end(false);
      if (!alive()) return end(null);
      const r = ready(list(), opts);
      if (r) {
        if (!seen) seen = Date.now();
        const w = Date.now() - seen;
        if (w >= GRACE && (r.mine || w >= MEMO_CAP)) { log(`started with ${list().length} sources before every addon answered${r.mine ? '' : ' (remembered copy not there)'}`); return end(true); }
      }
      setTimeout(tick, 100);
    };
    tick();
  });

  /* ---------- 1a) the title page: Smart Play ---------- */
  const tgtKey = () => { try { const t = detailStreamTarget(); return t ? `${t.type}|${t.id}|${D.token}` : ''; } catch (e) { return ''; } };
  let inflight = null, smart = 0;
  const lds = loadDetailStreams;
  loadDetailStreams = function () {
    const key = tgtKey();
    // Smart Play pressed while these addons are still answering: wait on that answer instead of asking them all again
    if (smart && on() && inflight && !inflight.done && inflight.key === key) return early(inflight);
    const p = Promise.resolve(lds.apply(this, arguments));
    const rec = inflight = { key, p, done: false };
    p.catch(() => {}).then(() => {
      rec.done = true;
      // a film that started from part of the list gets the full list for the automatic switch and the Sources panel
      try { if (P.ctx && P.ctx.meta === D.meta && (P.ctx.video || null) === (D.video || null) && Array.isArray(D.streams) && P.ctx.streams !== D.streams && !$('#player').hidden) P.ctx.streams = D.streams; } catch (e) { /* keeps its list */ }
    });
    return smart && on() ? early(rec) : p;
  };
  const early = (rec) => {
    let opts = {}; try { opts = PickMemo.opts(D.meta); } catch (e) { opts = {}; }
    const m = D.meta;
    return waitGood(() => D.streams, () => rec.done || inflight !== rec, opts, () => D.meta === m && !$('#detail').hidden).then(() => undefined);
  };
  const spd = smartPlayDetail;
  smartPlayDetail = async function () {
    Tap.start('find');
    const btns = ['#dSmart', '#esPlay'].map((q) => $(q)).filter(Boolean), m = D.meta, req0 = playReq;
    btns.forEach((b) => b.classList.add('mk-wait'));
    smart++;
    try { return await spd.apply(this, arguments); }
    finally {
      smart = Math.max(0, smart - 1);
      btns.forEach((b) => b.classList.remove('mk-wait'));
      // Back or another title while Play was still looking: the person gave up on a slow start
      if (Tap.stage === 'find' && !Tap.found && Tap.live() && (D.meta !== m || $('#detail').hidden) && Date.now() - Tap.at > 8000) { Tap.done = true; count('err:play_left_find', 20); }
      else if (Tap.stage === 'find' && !Tap.found && playReq === req0 + 1) Tap.done = true; // nothing to play: the page says so
    }
  };

  /* ---------- 1b) Continue watching ---------- */
  let resumeOpts = null;
  if (typeof resume === 'function') {
    const rs = resume;
    resume = async function (videoId) {
      Tap.start('find');
      try { const p = S.progress[videoId]; resumeOpts = p ? PickMemo.opts({ id: p.metaId, type: p.type }, p.bingeGroup) : {}; } catch (e) { resumeOpts = {}; }
      try { return await rs.apply(this, arguments); } finally { resumeOpts = null; }
    };
  }
  const fs = engine.fetchStreams.bind(engine);
  engine.fetchStreams = function (type, id, onPartial) {
    if (!resumeOpts || !on()) return fs(type, id, onPartial);
    const opts = resumeOpts; resumeOpts = null; // only the resume's own lookup
    let latest = [], over = false;
    const full = fs(type, id, (all, info) => { latest = all; if (onPartial) onPartial(all, info); });
    return new Promise((res, rej) => {
      full.then((r) => { over = true; res(r); }, (e) => { over = true; rej(e); });
      waitGood(() => latest, () => over, opts, () => true).then((go) => {
        if (!go || over) return;
        const live = latest.slice().sort((a, b) => b._tel.score - a._tel.score);
        res({ streams: live, errors: [], addons: 0, early: true });
        // the same list fills up when the rest answer, so the automatic switch sees every source
        full.then((r) => { try { live.splice(0, live.length, ...r.streams); } catch (e) { /* keeps the first part */ } }, () => {});
      });
    });
  };

  /* ---------- 2) the counts ---------- */
  const ps = playStream;
  playStream = async function (ctx, stream) {
    const pl = $('#player');
    // a switch to another copy before the picture showed keeps the press time; a new press starts a new clock
    if (!Tap.live() || (Tap.found && pl.hidden)) Tap.start('pick');
    if (!Tap.found && stream) { Tap.found = true; count(`play_find:${bucket(Date.now() - Tap.at)}`, 30); }
    Tap.stage = 'check';
    const r = await ps.apply(this, arguments);
    // handed to the Android, Windows or an outside player: its own start is not timed here
    // mk-3121-ps2: only a real hand-off ends the clock. The MKCinema player under the page (Android, Windows) and the engine
    // report the picture through the page's video, so they are timed to the picture like the web player
    try { if (P.stream === stream && !Tap.done && ((typeof TvPlayer !== 'undefined' && TvPlayer.cur && TvPlayer.cur.stream === stream) || $('#player').hidden)) Tap.done = true; } catch (e) { /* keep timing */ }
    return r;
  };
  video.addEventListener('loadstart', () => { if (Tap.live() && video.currentSrc) Tap.stage = 'load'; });
  // which kind of error: 2 network, 3 decode, 4 format or blocked; and what kind of file (err:video_error counts them all)
  video.addEventListener('error', () => {
    try {
      if (!video.currentSrc || $('#player').hidden) return;
      const e = video.error, s = P.stream || {}, u = String(s.url || '');
      const kind = P.hls || /\.m3u8(\?|$)/i.test(u) ? 'hls' : P.remux ? 'engine' : /\.mkv(\?|$)/i.test(u) || /\.mkv$/i.test((s.behaviorHints || {}).filename || '') ? 'mkv' : /\.(mp4|m4v)(\?|$)/i.test(u) ? 'mp4' : 'other';
      count(`video_error:${(e && e.code) || 0}:${kind}${Tap.live() && !(Health.play && Health.play.started) ? ':start' : ':mid'}`, 10);
    } catch (x) { /* counts off */ }
  });
  if (typeof closePlayer === 'function') {
    const cp = closePlayer;
    closePlayer = function () { try { if (Tap.found) Tap.left(); } catch (e) { /* counts off */ } return cp.apply(this, arguments); };
  }
  // after Health.init (it starts on load), so its play record is up to date when this runs
  addEventListener('load', () => setTimeout(() => {
    video.addEventListener('timeupdate', () => {
      if (!Tap.live() || !Tap.found) return;
      const x = Health.play; if (!x || !x.started) return;
      Tap.done = true; count(`play_tap:${bucket(Date.now() - Tap.at)}`, 30);
    });
  }, 0));
})();
