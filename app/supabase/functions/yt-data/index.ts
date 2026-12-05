// MKCinema yt-data on Supabase Edge Functions (verify_jwt off; checks the publishable key + origin itself).
// Reads public YouTube data with the owner's YouTube Data API key (secret YT_API_KEY), which never reaches the app:
//   ?a=comments&v=<video id>[&p=<page token>]   top comments of a public video (commentThreads.list, 1 quota unit)
//   ?a=playlist&l=<playlist id>[&p=<page token>] a public playlist in order (playlistItems.list, 1 quota unit)
//   ?ping=1                                       { ok, key } so the app knows whether comments can show
// Nothing is stored or logged. Answers are cached by the browser for 10 minutes.
const ORIGINS = [/^https:\/\/([a-z0-9-]+\.)?mkcinema\.pages\.dev$/, /^https:\/\/([a-z0-9-]+\.)?mkcinema\.app$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
const RATE = { limit: 60, windowMs: 60_000 };
const env = (k: string) => { try { return Deno.env.get(k) || ''; } catch { return ''; } };
const KEYS = new Set<string>(['sb_publishable_ZpiFwB_oM579GwCunYpHWg_jelRazT-']);
for (const k of [env('SUPABASE_ANON_KEY'), ...env('MKC_RELAY_KEYS').split(',')]) if (k.trim()) KEYS.add(k.trim());
const hits = new Map<string, { n: number; t: number }>();
function limited(ip: string): number {
  const now = Date.now();
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v.t >= RATE.windowMs) hits.delete(k);
  let h = hits.get(ip); if (!h || now - h.t >= RATE.windowMs) { h = { n: 0, t: now }; hits.set(ip, h); }
  h.n++; return h.n > RATE.limit ? Math.max(1, Math.ceil((h.t + RATE.windowMs - now) / 1000)) : 0;
}
const clientIp = (req: Request) => (req.headers.get('cf-connecting-ip') || req.headers.get('x-real-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0] || 'unknown').trim();
const s = (v: unknown, n = 5000) => String(v == null ? '' : v).slice(0, n);

async function api(path: string, q: Record<string, string>) {
  const u = new URL(`https://www.googleapis.com/youtube/v3/${path}`);
  for (const [k, v] of Object.entries(q)) if (v) u.searchParams.set(k, v);
  u.searchParams.set('key', env('YT_API_KEY'));
  const r = await fetch(u.href, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(9000) });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, j: j as any };
}

export async function handle(req: Request): Promise<Response> {
  const origin = req.headers.get('origin') || '';
  const okOrigin = ORIGINS.some((r) => r.test(origin));
  const cors: Record<string, string> = { 'access-control-allow-origin': okOrigin ? origin : 'https://app.mkcinema.app', 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-allow-headers': 'apikey, accept', 'access-control-max-age': '86400', vary: 'origin' };
  const json = (status: number, body: unknown, cache = 'no-store') => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json', 'cache-control': cache } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'GET') return json(405, { error: 'GET only' });
  const self = new URL(req.url), p = self.searchParams;
  if (p.get('ping')) return json(200, { ok: true, key: !!env('YT_API_KEY') }, 'public, max-age=300');
  const key = req.headers.get('apikey') || p.get('k') || '';
  if (!KEYS.has(key)) return json(401, { error: 'key missing or wrong' });
  if (!okOrigin) return json(403, { error: 'for MKCinema only' });
  const wait = limited(clientIp(req)); if (wait) return json(429, { error: 'Too many requests. Wait a minute and try again.' });
  if (!env('YT_API_KEY')) return json(503, { error: 'not set up', setup: true });
  const page = /^[\w=-]{1,2000}$/.test(p.get('p') || '') ? p.get('p') as string : '';
  try {
    const a = p.get('a');
    if (a === 'comments') {
      const v = p.get('v') || ''; if (!/^[\w-]{11}$/.test(v)) return json(400, { error: 'bad video id' });
      const r = await api('commentThreads', { part: 'snippet', videoId: v, order: 'relevance', maxResults: '20', textFormat: 'plainText', pageToken: page });
      if (r.status === 403 && /commentsDisabled/.test(JSON.stringify(r.j))) return json(200, { off: true, items: [] }, 'public, max-age=600');
      if (r.status === 403 && /quota/i.test(JSON.stringify(r.j))) return json(503, { error: 'quota' });
      if (r.status >= 400) return json(502, { error: `YouTube answered ${r.status}` });
      const items = (r.j.items || []).map((t: any) => { const c = t?.snippet?.topLevelComment?.snippet || {}; return { a: s(c.authorDisplayName, 100), img: s(c.authorProfileImageUrl, 400), t: s(c.textOriginal, 3000), likes: Number(c.likeCount) || 0, at: Date.parse(c.publishedAt) || 0, re: Number(t?.snippet?.totalReplyCount) || 0 }; });
      return json(200, { items, next: s(r.j.nextPageToken, 2000) }, 'public, max-age=600');
    }
    if (a === 'playlist') {
      const l = p.get('l') || ''; if (!/^[\w-]{10,64}$/.test(l)) return json(400, { error: 'bad playlist id' });
      const r = await api('playlistItems', { part: 'snippet', playlistId: l, maxResults: '50', pageToken: page });
      if (r.status === 404) return json(404, { error: 'No public playlist with that link' });
      if (r.status === 403 && /quota/i.test(JSON.stringify(r.j))) return json(503, { error: 'quota' });
      if (r.status >= 400) return json(502, { error: `YouTube answered ${r.status}` });
      const items = (r.j.items || []).map((x: any) => { const n = x?.snippet || {}; return { yt: s(n?.resourceId?.videoId, 20), t: s(n.title, 300), src: s(n.videoOwnerChannelTitle, 100), at: Date.parse(n.publishedAt) || 0, desc: s(n.description, 1500) }; }).filter((x: any) => /^[\w-]{11}$/.test(x.yt) && x.t !== 'Private video' && x.t !== 'Deleted video');
      return json(200, { items, next: s(r.j.nextPageToken, 2000), total: Number(r.j?.pageInfo?.totalResults) || 0 }, 'public, max-age=600');
    }
    return json(400, { error: 'unknown action' });
  } catch (e) {
    return json(502, { error: (e as Error)?.name === 'TimeoutError' ? 'YouTube timed out' : 'YouTube could not be reached' });
  }
}
Deno.serve((req) => handle(req).catch(() => new Response(JSON.stringify({ error: 'error' }), { status: 500, headers: { 'content-type': 'application/json', 'access-control-allow-origin': 'https://app.mkcinema.app' } })));
