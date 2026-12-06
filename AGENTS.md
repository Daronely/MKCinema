# AGENTS.md

**Read [HANDOFF.md](HANDOFF.md) first and follow it.** It has the architecture, the rules, the real check commands
and the log format. If anything here and HANDOFF.md disagree, HANDOFF.md wins.

Hard rules (short version; details in HANDOFF.md section 2):

1. Scope is finding and fixing bugs. No new features, redesigns or broad refactors.
2. Playback stays on the device: never re-encode video, never add a hosted transcoding or relay fallback.
3. Never send users to another player app or name one in the UI. Recovery is always in-app.
4. YouTube, Twitch, Kick: official embedded players only. No ad stripping, ad-host blocking or stream extraction.
5. No built-in content, no shipped keys or addon configs, no new tracking, no paywalls, no server storage of user photos.
6. `app/index.html` and `src/app/` must match: edit `src/app/` then `node tools/web-src.mjs build`, and commit both.
7. Change code where it is defined. Never add a later block that wraps an existing function.
8. Code must run on old TV engines (Chromium 69): test the minified copy (`tools/minify-web.mjs`, then
   `tools/es-check.cjs`, `tools/smoke-web.mjs`).
9. Code that needs a lazily loaded feature waits for the `mkc:lazy` event.
10. Out of scope: deploys, releases, version numbers, signing keys or keystores, Supabase and Cloudflare changes.
11. Small batches (about 3 files), checks after each batch, never commit to `main`.
12. Append every bug you find (fixed or not) to the Log at the bottom of HANDOFF.md.
