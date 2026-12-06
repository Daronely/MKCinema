// MKCinema feed relay on Supabase Edge Functions (deploy with verify_jwt off). Relay protocol v2.
// Most news sites and YouTube publish RSS or Atom feeds without the CORS header a web page needs, so the app asks for a feed
// here only when reading it directly fails. It fetches public feeds only: the answer must be an RSS, Atom or RDF document,
// at most 1.5 MB, from a public http(s) address (no IP addresses, no local names, ports 80/443 only). The ?yt= mode turns a
// YouTube channel link or @handle into the channel's id and name, so its public videos feed can be read.
// Nothing is stored or logged: no addresses, no IPs. The caller's cookies and headers are never forwarded.
const VERSION = 3; // 3: names that resolve to private addresses are refused on every hop; failures say nothing about the far side
const ORIGINS = [/^https:\/\/([a-z0-9-]+\.)?mkcinema\.pages\.dev$/, /^https:\/\/([a-z0-9-]+\.)?mkcinema\.app$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
const RATE = { limit: 90, windowMs: 60_000 }; // per client IP, per isolate (best effort)
const MAX = 1_500_000;
const UA = 'Mozilla/5.0 (compatible; MKCinemaFeeds/1.0; +https://mkcinema.app)';

const env = (k: string) => { try { return Deno.env.get(k) || ''; } catch { return ''; } };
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

// a public web address only: no IP literals, no single-label or local names, standard ports
export function publicUrl(raw: string): URL | null {
  let u: URL; try { u = new URL(raw); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
  if (u.port && u.port !== '80' && u.port !== '443') return null;
  const h = u.hostname.toLowerCase().replace(/\.$/, '');
  if (!h.includes('.') || /^[\d.]+$/.test(h) || h.includes(':') || h.startsWith('[')) return null;
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp|arpa|test|invalid|onion)$/.test(h)) return null;
  return u;
}
// 3.21: a public name can still point at a private address (127.0.0.1.nip.io, a rebinding name). Every hop's name is looked up
// first and refused when any A/AAAA answer is loopback, private, link-local, CGNAT, unique-local, multicast or reserved.
// (A name that changes its answer between this lookup and the fetch is not caught; the edge runtime's own egress rules are
// the second fence.) Where the runtime has no DNS lookup the check is skipped, as before 3.21.
export function privateIp(a: string): boolean {
  a = String(a || '').toLowerCase().replace(/^\[|\]$/g, '').replace(/%.*$/, '');
  const m4 = /^(?:::ffff:|::|64:ff9b::)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(a);
  if (m4) {
    const [x, y] = [Number(m4[1]), Number(m4[2])];
    return x === 0 || x === 10 || x === 127 || x >= 224 || (x === 100 && y >= 64 && y <= 127) || (x === 169 && y === 254) || (x === 172 && y >= 16 && y <= 31)
      || (x === 192 && y === 168) || (x === 192 && y === 0 && Number(m4[3]) === 0) || (x === 198 && (y === 18 || y === 19));
  }
  if (!a.includes(':')) return true; // not an address we understand: refuse
  if (a === '::' || a === '::1') return true;
  const [head, tail] = a.split('::');
  const g = (head ? head.split(':') : []).concat(tail !== undefined ? Array(Math.max(0, 8 - (head ? head.split(':').length : 0) - (tail ? tail.split(':').length : 0))).fill('0').concat(tail ? tail.split(':') : []) : []);
  const n = g.map((x) => parseInt(x || '0', 16));
  if (n.length !== 8 || n.some((x) => !Number.isFinite(x))) return true;
  if ((n[0] & 0xfe00) === 0xfc00 || (n[0] & 0xffc0) === 0xfe80 || (n[0] & 0xff00) === 0xff00) return true; // ULA, link-local, multicast
  if (n[0] === 0x2001 && n[1] === 0x0db8) return true; // documentation
  if (n[0] === 0x0100 && !n[1] && !n[2] && !n[3]) return true; // discard
  if (n.slice(0, 5).every((x) => !x) && (n[5] === 0xffff || n[5] === 0)) return privateIp(`${n[6] >> 8}.${n[6] & 255}.${n[7] >> 8}.${n[7] & 255}`); // mapped / compatible
  if (n[0] === 0x64 && n[1] === 0xff9b) return privateIp(`${n[6] >> 8}.${n[6] & 255}.${n[7] >> 8}.${n[7] & 255}`); // NAT64
  if (n[0] === 0x2002) return privateIp(`${n[1] >> 8}.${n[1] & 255}.${n[2] >> 8}.${n[2] & 255}`); // 6to4
  return false;
}
export async function publicHost(host: string): Promise<boolean> {
  const D = (globalThis as any).Deno;
  if (!D || typeof D.resolveDns !== 'function') return true;
  // NotFound = the name has no such record; any other failure = no lookups in this runtime (then the check is skipped)
  const look = async (t: string): Promise<string[] | null> => { try { return (await D.resolveDns(host, t)) as string[]; } catch (e) { return (e as Error)?.name === 'NotFound' ? [] : null; } };
  const [a, aaaa] = await Promise.all([look('A'), look('AAAA')]);
  if (a === null && aaaa === null) return true;
  const all = [...(a || []), ...(aaaa || [])];
  return all.length > 0 && !all.some(privateIp);
}
const looksFeed = (t: string) => /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*|<\?xml-stylesheet[^>]*>\s*|<!DOCTYPE[^>]*>\s*)*<(rss|feed|rdf:RDF)[\s>]/i.test(t.slice(0, 4000));

async function getText(u: URL, accept: string, extra: Record<string, string> = {}, max = MAX, enough?: (t: string) => boolean): Promise<{ status: number; text: string; type: string }> {
  let cur = u;
  for (let hop = 0; hop < 4; hop++) {
    if (!(await publicHost(cur.hostname.replace(/\.$/, '')))) return { status: 600, text: '', type: '' }; // 600: refused here, never sent
    const r = await fetch(cur.href, { redirect: 'manual', headers: { 'user-agent': UA, accept, 'accept-language': 'en', ...extra }, signal: AbortSignal.timeout(9000) });
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
      const next = publicUrl(new URL(r.headers.get('location') as string, cur).href); await r.body?.cancel();
      if (!next) return { status: 403, text: '', type: '' };
      cur = next; continue;
    }
    const len = Number(r.headers.get('content-length') || 0);
    if (len > max) { await r.body?.cancel(); return { status: 413, text: '', type: '' }; }
    const reader = r.body?.getReader(); const parts: Uint8Array[] = []; let n = 0;
    const dec = enough ? new TextDecoder() : null; let seen = '';
    if (reader) for (;;) {
      const { done, value } = await reader.read(); if (done) break; n += value.length; if (n > max) { await reader.cancel(); return { status: 413, text: '', type: '' }; } parts.push(value);
      // the channel id and name sit near the top of a channel page: stop reading once both are in
      if (dec && enough) { seen += dec.decode(value, { stream: true }); if (enough(seen)) { await reader.cancel(); return { status: r.status, text: seen, type: r.headers.get('content-type') || '' }; } }
    }
    const buf = new Uint8Array(n); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
    return { status: r.status, text: new TextDecoder().decode(buf), type: r.headers.get('content-type') || '' };
  }
  return { status: 508, text: '', type: '' };
}

export async function handle(req: Request): Promise<Response> {
  const origin = req.headers.get('origin') || '';
  const okOrigin = ORIGINS.some((r) => r.test(origin));
  const cors: Record<string, string> = {
    'access-control-allow-origin': okOrigin ? origin : 'https://app.mkcinema.app',
    'access-control-allow-methods': 'GET, OPTIONS',
    'access-control-allow-headers': 'apikey, accept',
    'access-control-expose-headers': 'x-mkc-relay',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
  const json = (status: number, body: unknown, extra: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store', 'x-mkc-relay': '1', ...extra } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'GET') return json(405, { error: 'method not relayed' }, { allow: 'GET, OPTIONS' });
  const self = new URL(req.url);
  if (self.searchParams.get('ping')) return json(200, { ok: true, relay: 'feed', v: VERSION });
  const wait = limited(clientIp(req));
  if (wait) return json(429, { error: 'Too many requests. Wait a minute and try again.' }, { 'retry-after': String(wait) });
  const key = req.headers.get('apikey') || self.searchParams.get('k') || '';
  if (!KEYS.has(key)) return json(401, { error: 'relay key missing or wrong' });
  if (!okOrigin) return json(403, { error: 'relay is for MKCinema only' });
  try {
    const yt = (self.searchParams.get('yt') || '').trim();
    if (yt) {
      // a channel link, a /channel/UC... link, an @handle or a bare UC id
      const id0 = /(UC[\w-]{22})/.exec(yt);
      let page = '';
      if (id0 && !/@/.test(yt)) page = `https://www.youtube.com/channel/${id0[1]}`;
      else {
        const h = /@([\w.-]{2,100})/.exec(yt) || /youtube\.com\/(?:c|user)\/([\w.-]{2,100})/.exec(yt);
        if (!h) return json(400, { error: 'Not a YouTube channel link or @name' });
        page = /youtube\.com\/user\//.test(yt) ? `https://www.youtube.com/user/${h[1]}` : /youtube\.com\/c\//.test(yt) ? `https://www.youtube.com/c/${h[1]}` : `https://www.youtube.com/@${h[1]}`;
      }
      // SOCS: YouTube's own "consent already answered" cookie, so a server in Europe gets the channel page, not the consent page
      const r = await getText(new URL(page), 'text/html', { cookie: 'SOCS=CAI' }, 6_000_000, (t) => /<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/UC[\w-]{22}"/.test(t) && /<meta property="og:title" content="[^"]{1,200}"/.test(t));   // channel pages are large; reading stops once the id and name are in
      if (r.status === 404) return json(404, { error: 'No YouTube channel with that name' });
      if (r.status >= 400 || !r.text) return json(502, { error: 'YouTube did not answer' });
      const id = (/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/.exec(r.text) || /"externalId":"(UC[\w-]{22})"/.exec(r.text) || /"channelId":"(UC[\w-]{22})"/.exec(r.text) || [])[1];
      if (!id) return json(404, { error: 'No YouTube channel found there' });
      const name = ((/<meta property="og:title" content="([^"]{1,200})"/.exec(r.text) || [])[1] || '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
      return json(200, { id, name }, { 'cache-control': 'public, max-age=86400' });
    }
    const u = publicUrl(self.searchParams.get('u') || '');
    if (!u) return json(400, { error: 'Only public web addresses can be read' });
    const r = await getText(u, 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.1');
    if (r.status === 413) return json(413, { error: 'That feed is too large' });
    if (r.status === 600) return json(400, { error: 'Only public web addresses can be read' });
    if (r.status >= 400) return json(502, { error: 'The feed did not answer' });
    if (!looksFeed(r.text)) return json(415, { error: 'That address is not an RSS or Atom feed' });
    return new Response(r.text, { status: 200, headers: { ...cors, 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=600', 'x-mkc-relay': '1', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'" } });
  } catch (e) {
    const why = (e as Error)?.name === 'TimeoutError' ? 'timed out' : 'could not be reached';
    return json(502, { error: `The feed ${why}` });
  }
}

Deno.serve((req) => handle(req).catch(() => new Response(JSON.stringify({ error: 'relay error' }), { status: 500, headers: { 'content-type': 'application/json', 'x-mkc-relay': '1', 'access-control-allow-origin': 'https://app.mkcinema.app' } })));
