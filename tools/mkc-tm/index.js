/* mkc-tm: MKCinema's TMDB lookups on Cloudflare (routes app.mkcinema.app/tm/*).
   The app asks /tm/tmdb-person?... and /tm/title-notes?tt=... on its own site, so there is no CORS pre-check and no key
   in the request. The answers are the same as the Supabase functions' (this worker runs their very files), kept in
   Cloudflare's cache for as long as each answer says, so one viewer's lookup serves everyone near the same data centre.
   With the TMDB_KEY secret set the worker asks TMDB itself; without it (or for `recs`, which needs more than the 50
   outside requests a free worker may make) it asks the Supabase function once and caches that.
   Every answer carries x-mkc-edge, so the app can tell this worker from a fall-through to the site (then it asks Supabase).
   Nothing is stored about the viewer and nothing is logged. */
import './shim.js';
import { handle as tmdbPerson } from '../../app/supabase/functions/tmdb-person/index.ts';
import { handle as titleNotes } from '../../app/supabase/functions/title-notes/index.ts';

const SB = 'https://wogffhgdixgrayowewnf.supabase.co/functions/v1/';
const PUB = 'sb_publishable_ZpiFwB_oM579GwCunYpHWg_jelRazT-';
const SITE = 'https://app.mkcinema.app';
const OWN = /^https:\/\/((app|tv)\.)?mkcinema\.app(\/|$)/;
const FNS = { 'tmdb-person': tmdbPerson, 'title-notes': titleNotes };
const PROXY_ONLY = new Set(['recs']);

// only MKCinema's own pages: same-site fetches (Sec-Fetch-Site), or older engines that send the page as Referer
function ours(req) {
  const site = req.headers.get('sec-fetch-site');
  if (site) return site === 'same-origin';
  return OWN.test(req.headers.get('referer') || '') || OWN.test(req.headers.get('origin') || '');
}
// only plain answer headers pass: Supabase's answers carry a set-cookie (its bot cookie), and Cloudflare's cache
// silently refuses any answer with set-cookie, so copying all headers meant nothing was ever cached
const KEEP_H = ['content-type', 'cache-control', 'x-content-type-options'];
const out = (r, how) => {
  const h = new Headers();
  KEEP_H.forEach((k) => { const v = r.headers.get(k); if (v) h.set(k, v); });
  h.set('x-mkc-edge', how);
  return new Response(r.body, { status: r.status, headers: h });
};
const bad = (status, error) => new Response(JSON.stringify({ error }), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-mkc-edge': 'no' } });

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const m = /^\/tm\/(tmdb-person|title-notes)$/.exec(url.pathname);
    if (!m) return fetch(req); // not ours: the site as usual
    if (req.method !== 'GET') return bad(405, 'GET only');
    if (url.searchParams.get('ping')) return new Response(JSON.stringify({ ok: true, edge: 1, tmdb: !!(env.TMDB_KEY || '').trim() }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-mkc-edge': 'ping' } });
    if (!ours(req)) return bad(403, 'for MKCinema only');
    const fn = m[1];
    // one cache entry per lookup, whatever order or extra keys the app sends
    const q = new URLSearchParams([...url.searchParams].filter(([k]) => k !== 'k' && k !== '_').sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)));
    const key = new Request(`https://app.mkcinema.app/tm-cache/${fn}?${q}`); // own zone's host: the cache is per zone
    const cache = caches.default;
    const hit = await cache.match(key);
    if (hit) return out(hit, 'hit');
    const ip = req.headers.get('cf-connecting-ip') || '';
    const head = { apikey: PUB, origin: SITE, accept: 'application/json', 'cf-connecting-ip': ip };
    let r, how;
    if ((env.TMDB_KEY || '').trim() && !PROXY_ONLY.has(q.get('a') || '')) {
      r = await FNS[fn](new Request(`${SB}${fn}?${q}`, { headers: head })); how = 'tmdb';
    } else {
      r = await fetch(`${SB}${fn}?${q}`, { headers: { apikey: PUB, origin: SITE, accept: 'application/json' } }); how = 'sb';
    }
    const cc = r.headers.get('cache-control') || '';
    if (r.status === 200 && /max-age=\d+/.test(cc) && !/no-store/.test(cc)) {
      const keep = out(r.clone(), 'hit');
      ctx.waitUntil(cache.put(key, keep).catch((e) => console.log('cache put', String(e))));
    }
    return out(r, how);
  },
};
