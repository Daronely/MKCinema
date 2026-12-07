// Lets the two Supabase function files run unchanged on Cloudflare: Deno.env reads the worker's settings,
// and their Deno.serve line does nothing (the worker's own fetch handler calls their exported handle()).
import { env } from 'cloudflare:workers';
globalThis.Deno = { env: { get: (k) => (env && typeof env[k] === 'string' ? env[k] : undefined) }, serve: () => {} };
