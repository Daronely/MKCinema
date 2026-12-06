// MKCinema Twitch + Kick lists on Supabase Edge Functions (deploy with verify_jwt off). Relay protocol v1.
// Twitch's and Kick's official APIs need an app token made with a client secret, which can never ship inside the app, so
// the app asks here for public lists only: top live streams, which followed channels are live, a channel by name, and
// Twitch sign-in by code (Device Code Grant Flow) so a person can bring their own follows. v2 (3.21): the sign-in's device code and
// refresh token arrive in a POST body (JSON {dc} / {rt}), so they never sit in the address that request logs keep; the address
// form (?dc= / ?rt=) is still read for apps from before 3.21. Video never passes through here:
// it plays in each service's own embedded player. Nothing is stored or logged: no names, no IPs, no tokens.
// Secrets: TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET (dev.twitch.tv app, Confidential), KICK_CLIENT_ID, KICK_CLIENT_SECRET.
const VERSION = 2; // 2: POST body for dc/rt (apps check ?ping=1 and fall back to the address form on v1)
const ORIGINS = [/^https:\/\/([a-z0-9-]+\.)?mkcinema\.pages\.dev$/, /^https:\/\/([a-z0-9-]+\.)?mkcinema\.app$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
const RATE = { limit: 120, windowMs: 60_000 };
const env = (k: string) => { try { return (Deno.env.get(k) || '').trim(); } catch { return ''; } };
const KEYS = new Set<string>(['sb_publishable_ZpiFwB_oM579GwCunYpHWg_jelRazT-']);
for (const k of [env('SUPABASE_ANON_KEY'), ...env('MKC_RELAY_KEYS').split(',')]) if (k.trim()) KEYS.add(k.trim());
try { const p = JSON.parse(env('SUPABASE_PUBLISHABLE_KEYS') || '{}'); for (const v of Object.values(p)) if (typeof v === 'string' && v) KEYS.add(v); } catch { /* not set */ }

const hits = new Map<string, { n: number; t: number }>();
function limited(ip: string): number {
  const now = Date.now();
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v.t >= RATE.windowMs) hits.delete(k);
  let h = hits.get(ip);
  if (!h || now - h.t >= RATE.windowMs) { h = { n: 0, t: now }; hits.set(ip, h); }
  h.n++;
  return h.n > RATE.limit ? Math.max(1, Math.ceil((h.t + RATE.windowMs - now) / 1000)) : 0;
}
const clientIp = (req: Request) => (req.headers.get('cf-connecting-ip') || req.headers.get('x-real-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0] || 'unknown').trim();

// app tokens, kept in memory per isolate and renewed a minute before they run out
const tokens: Record<string, { v: string; until: number }> = {};
async function appToken(svc: 'tw' | 'kk'): Promise<string> {
  const t = tokens[svc]; if (t && Date.now() < t.until) return t.v;
  const id = env(svc === 'tw' ? 'TWITCH_CLIENT_ID' : 'KICK_CLIENT_ID'), sec = env(svc === 'tw' ? 'TWITCH_CLIENT_SECRET' : 'KICK_CLIENT_SECRET');
  if (!id || !sec) throw new Error('setup');
  const body = new URLSearchParams({ client_id: id, client_secret: sec, grant_type: 'client_credentials' });
  const r = await fetch(svc === 'tw' ? 'https://id.twitch.tv/oauth2/token' : 'https://id.kick.com/oauth/token', { method: 'POST', body, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`token ${r.status}`);
  const j = await r.json();
  tokens[svc] = { v: String(j.access_token), until: Date.now() + Math.max(60, Number(j.expires_in || 3600) - 60) * 1000 };
  return tokens[svc].v;
}
// short answer cache so many viewers opening the same list cost one call
const cache = new Map<string, { t: number; v: unknown }>();
async function cached(key: string, ms: number, fn: () => Promise<unknown>) {
  const c = cache.get(key); if (c && Date.now() - c.t < ms) return c.v;
  const v = await fn(); if (cache.size > 400) cache.clear(); cache.set(key, { t: Date.now(), v }); return v;
}
async function api(svc: 'tw' | 'kk', path: string): Promise<any> {
  for (let i = 0; i < 2; i++) {
    const tok = await appToken(svc);
    const headers: Record<string, string> = { authorization: `Bearer ${tok}`, accept: 'application/json' };
    if (svc === 'tw') headers['client-id'] = env('TWITCH_CLIENT_ID');
    const r = await fetch((svc === 'tw' ? 'https://api.twitch.tv/helix' : 'https://api.kick.com/public/v1') + path, { headers, signal: AbortSignal.timeout(8000) });
    if (r.status === 401 && i === 0) { delete tokens[svc]; continue; }
    if (!r.ok) throw new Error(`${svc} ${r.status}`);
    return r.json();
  }
}
// names Twitch and Kick allow: letters, digits, underscore (Kick also dash); max lengths per service
const twName = (s: string) => /^[a-z0-9_]{1,25}$/.test(s);
const kkName = (s: string) => /^[a-z0-9_-]{1,25}$/.test(s);
const list = (raw: string | null, ok: (s: string) => boolean, max: number) => [...new Set(String(raw || '').toLowerCase().split(',').map((s) => s.trim()).filter(ok))].slice(0, max);
const GAMBLING = /slots|casino|gambl|poker|roulette|blackjack|stake\.(com|us)|\bbets?\b/i;
const twImg = (u: string) => String(u || '').replace('{width}', '640').replace('{height}', '360');
const tw = (s: any) => ({ s: 'tw', id: String(s.user_login || ''), n: String(s.user_name || s.user_login || ''), t: String(s.title || ''), cat: String(s.game_name || ''), v: Number(s.viewer_count || 0), img: twImg(s.thumbnail_url), live: true, mature: !!s.is_mature, bet: GAMBLING.test(String(s.game_name || '') + ' ' + String(s.title || '')) });
const kkLive = (s: any) => ({ s: 'kk', id: String(s.slug || ''), n: String(s.slug || ''), t: String(s.stream_title || ''), cat: String((s.category || {}).name || ''), v: Number(s.viewer_count || 0), img: String(s.thumbnail || ''), av: String(s.profile_picture || ''), live: true, mature: !!s.has_mature_content, bet: GAMBLING.test(String((s.category || {}).name || '') + ' ' + String(s.stream_title || '')) });
const kkChan = (c: any) => { const st = c.stream || {}; return { s: 'kk', id: String(c.slug || ''), n: String(c.slug || ''), t: String(c.stream_title || ''), cat: String((c.category || {}).name || ''), v: Number(st.viewer_count || 0), img: String(st.thumbnail || ''), live: !!st.is_live, mature: !!st.is_mature, bet: GAMBLING.test(String((c.category || {}).name || '') + ' ' + String(c.stream_title || '')) }; };

export async function handle(req: Request): Promise<Response> {
  const origin = req.headers.get('origin') || '';
  const okOrigin = ORIGINS.some((r) => r.test(origin));
  const cors: Record<string, string> = {
    'access-control-allow-origin': okOrigin ? origin : 'https://app.mkcinema.app',
    'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'apikey, accept, content-type', 'access-control-max-age': '86400', vary: 'origin',
  };
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'GET' && req.method !== 'POST') return json(405, { error: 'method not relayed' });
  const q = new URL(req.url).searchParams;
  // v2: the Twitch sign-in secrets come in a small JSON body; the address form stays for older apps
  const secret: Record<string, string> = {};
  if (req.method === 'POST') {
    if (!/^(poll|refresh)$/.test(q.get('tw') || '')) return json(405, { error: 'method not relayed' });
    try { const j = JSON.parse((await req.text()).slice(0, 2048)); for (const k of ['dc', 'rt']) if (j && typeof j[k] === 'string') secret[k] = j[k]; } catch { return json(400, { error: 'bad request' }); }
  }
  const sq = (k: string) => (k in secret ? secret[k] : q.get(k)) || '';
  if (q.get('ping')) return json(200, { ok: true, relay: 'streamers', v: VERSION, tw: !!(env('TWITCH_CLIENT_ID') && env('TWITCH_CLIENT_SECRET')), kk: !!(env('KICK_CLIENT_ID') && env('KICK_CLIENT_SECRET')) });
  const wait = limited(clientIp(req));
  if (wait) return json(429, { error: 'Too many requests. Wait a minute and try again.' });
  if (!KEYS.has(req.headers.get('apikey') || q.get('k') || '')) return json(401, { error: 'relay key missing or wrong' });
  if (!okOrigin) return json(403, { error: 'relay is for MKCinema only' });
  try {
    const t = q.get('tw'), k = q.get('kk');
    if (t === 'cfg') return json(200, { id: env('TWITCH_CLIENT_ID') });
    if (t === 'top') {
      const lang = /^[a-z]{2}$/.test(q.get('lang') || '') ? `&language=${q.get('lang')}` : '';
      return json(200, await cached(`tw:top${lang}`, 90_000, async () => ({ items: ((await api('tw', `/streams?first=40${lang}`)).data || []).map(tw) })));
    }
    if (t === 'live') {
      const u = list(q.get('u'), twName, 100); if (!u.length) return json(200, { items: [] });
      return json(200, await cached(`tw:live:${u.join(',')}`, 60_000, async () => ({ items: ((await api('tw', `/streams?first=100&${u.map((x) => `user_login=${x}`).join('&')}`)).data || []).map(tw) })));
    }
    if (t === 'find') {
      const s = String(q.get('q') || '').trim().slice(0, 40); if (!s) return json(200, { items: [] });
      return json(200, await cached(`tw:find:${s.toLowerCase()}`, 300_000, async () => ({ items: ((await api('tw', `/search/channels?first=12&query=${encodeURIComponent(s)}`)).data || []).map((c: any) => ({ s: 'tw', id: String(c.broadcaster_login || ''), n: String(c.display_name || c.broadcaster_login || ''), cat: String(c.game_name || ''), av: String(c.thumbnail_url || ''), live: !!c.is_live, t: String(c.title || '') })) })));
    }
    // Twitch sign-in by code: start (gives the code to show), then poll until the person says yes on twitch.tv/activate
    if (t === 'device' || t === 'poll' || t === 'refresh') {
      const id = env('TWITCH_CLIENT_ID'), sec = env('TWITCH_CLIENT_SECRET'); if (!id) throw new Error('setup');
      const body = new URLSearchParams({ client_id: id });
      if (t === 'device') body.set('scopes', 'user:read:follows');
      if (t === 'poll') { body.set('scopes', 'user:read:follows'); body.set('device_code', String(sq('dc')).slice(0, 200)); body.set('grant_type', 'urn:ietf:params:oauth:grant-type:device_code'); }
      if (t === 'refresh') { body.set('grant_type', 'refresh_token'); body.set('refresh_token', String(sq('rt')).slice(0, 300)); }
      if (t !== 'device' && sec) body.set('client_secret', sec);
      const r = await fetch(t === 'device' ? 'https://id.twitch.tv/oauth2/device' : 'https://id.twitch.tv/oauth2/token', { method: 'POST', body, signal: AbortSignal.timeout(8000) });
      const j = await r.json().catch(() => ({}));
      if (t === 'device') return json(r.ok ? 200 : 502, r.ok ? { dc: j.device_code, code: j.user_code, url: j.verification_uri, every: j.interval, until: Date.now() + Number(j.expires_in || 1800) * 1000 } : { error: 'Twitch did not start sign-in' });
      if (r.ok) return json(200, { at: j.access_token, rt: j.refresh_token, exp: Date.now() + Number(j.expires_in || 3600) * 1000 });
      return json(200, { wait: /pending/i.test(String(j.message || '')), error: String(j.message || 'not yet') });
    }
    if (k === 'top') {
      const lang = /^[a-z]{2}$/.test(q.get('lang') || '') ? `&language=${q.get('lang')}` : '';
      return json(200, await cached(`kk:top${lang}`, 90_000, async () => ({ items: ((await api('kk', `/livestreams?sort=viewer_count&limit=40${lang}`)).data || []).map(kkLive) })));
    }
    if (k === 'live' || k === 'find') {
      const u = list(k === 'find' ? q.get('q') : q.get('u'), kkName, 50); if (!u.length) return json(200, { items: [] });
      return json(200, await cached(`kk:ch:${u.join(',')}`, 60_000, async () => ({ items: ((await api('kk', `/channels?${u.map((x) => `slug=${encodeURIComponent(x)}`).join('&')}`)).data || []).map(kkChan) })));
    }
    return json(400, { error: 'unknown request' });
  } catch (e) {
    const m = String((e as Error).message || e);
    if (m === 'setup') return json(503, { error: 'not set up', setup: true });
    const code = /^(token|tw|kk) \d{3}$/.test(m) ? m : 'net';
    console.error('relay', code); // only the short code: an error message can carry an address
    return json(502, { error: 'service did not answer', code });
  }
}
if (typeof Deno !== 'undefined' && (Deno as any).serve) (Deno as any).serve(handle);
