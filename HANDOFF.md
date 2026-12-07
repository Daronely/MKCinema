# HANDOFF.md: bug hunt brief for coding agents

Read this whole file before touching code. It describes the real design, the rules you must not break, the commands
that actually exist, and how to log your work. If this file and your own assumptions disagree, this file wins. If this
file and the code disagree, the code wins: note the mismatch in the log.

Scope: **find and fix bugs.** No new features, no redesigns, no refactors beyond what a fix needs.

---

## 1. Architecture (what actually exists)

MKCinema is a Stremio-addon-based cinema player. One web app runs everywhere; native shells wrap it.

| Part | Path | What it is |
| --- | --- | --- |
| Web app (ships) | `app/index.html` (~7 MB) | One page of ~340 classic inline `<script>`/`<style>` blocks that share globals and run in order. This is the file that ships. |
| Web app (readable) | `src/app/index.html`, `src/app/js/*.js`, `src/app/css/*.css` | Byte-exact mirror of `app/index.html`, one file per block. `tools/web-src.mjs` keeps the two identical; CI fails if they differ. |
| Playback engine | `app/engine/` (read `app/engine/README.md`) | `mkv-engine.js` (page) + `mkv-engine.worker.js` (worker): reads MKV/WebM, MP4/MOV, MPEG-TS/M2TS over HTTP Range from the source host, copies video into fragmented MP4 (never re-encodes video), copies audio or converts it to AAC with libav.js WASM (`engine/audio/`), feeds Media Source Extensions. PGS picture subtitles drawn on a canvas. Software HEVC on computers: `hevc-decoder.worker.js` (WASM) + `soft-hevc.js` (WebGL 2, HDR10/HLG tone-mapped to SDR). |
| Subtitles | `app/vendor/jassub/` + subtitle blocks in `src/app/js/` | ASS/SSA via JASSUB (libass WASM, canvas); text subs as tracks/overlay; PGS via the engine. Auto-sync and translation blocks exist. |
| HDR | engine README + `mk-286i-hdr-films-windows.js` | No custom HDR pipeline: HDR10/HLG passes through to the browser/native decoder. Dolby Vision 5/8 only where the platform decodes it; profile 5 refused elsewhere; other DV profiles play their HDR10/SDR base layer. Android TV player screen (ExoPlayer): profile 7 is rewritten to 8.1 on the device when the TV decodes 8 but not 7 (`DvFallback`, `DvRpu`; test `tools/android/dvrpu-test.sh`; page rollback: send `dv81:false` to `MKAndroid.play`). The mpv player never outputs Dolby Vision (FFmpeg opens HEVC as plain HEVC). Software HEVC tone-maps to SDR. |
| Picture/sound extras | `mkc-enh-picture-sound-enhancement.js`, `app/vendor/anime4k`, `app/vendor/fsr` | WebGL upscaling shaders; WebAudio equalizer (`Enh`, `Enh.EQ`) via `createMediaElementSource`. |
| Audio language | `audio-language-chrome-edge-android.js` (`AudioLang`), `mk-2891-audio-right-your-audio-language.js`, `mk-295-lang-pick-*` | Picks the copy and track in the user's language. Chromium browsers can't switch tracks inside a file natively, so the engine remuxes with the chosen track, or a debrid service's own per-track stream is used. |
| YouTube / Twitch / Kick | `mk-319-yh-youtube-twitch-kick.js`, `mk-319-streamers-*`, `mk-3202-sl-lighter-official-players.js`, `mk-3202-frame-guard-*` | **Official embedded players only** (iframes). SponsorBlock segment skipping (public API, opt-in setting). There is **no** ad blocking or stream extraction for these players, by design. |
| Request filter / pop-up guard | `blocklist/` (README), native apps, `mk-3202-frame-guard-*` | Native shells and the companion server refuse requests to listed domains. `keep.txt` = domains that must never be blocked. Web page side: sandbox on official player iframes, `window.open` refuses `javascript:`/`data:`. Rollback: `localStorage['mkc:guardOff']='1'`. |
| UI state | `application-views-detail-player-studio.js` (core: `S` state, `go()` router, `Nav` TV focus, `P` player), `configuration-effects-presets.js` (`CFG`, `Health`, `Usage`) | Plain globals + DOM. No framework, no bundler, no TypeScript. Views switch with `go(view)`; `S.view` is the current view. TV focus is `Nav`. |
| Watch party | `devices-people-zero-dependency-qr.js` (`Party`), `mk-286e-watch-party-extras.js`, `mk-3191-party-look-*`, `mk-3191-yt-party-*`, `mk-3201-lp-live-party-polish.js` | Synced playback rooms, incl. YouTube/Twitch/Kick parties. |
| Accounts / sync | `accounts-supabase-auth-email-password.js`, `app/supabase/functions/` | Supabase auth + edge functions (relays). Keys are user-supplied. |
| Companion server | `app/mkcinema-server.js` (Node ≥18, Express) | Optional, **self-hosted by the user**: serves the app, a Range-aware CORS proxy, an ffmpeg audio-rescue remux (`/remux`), a debrid API relay. MKCinema runs no hosted media relay. |
| Android / Android TV / Fire TV | `android/` (Java, `android/README.md`) | WebView shell + native players (`MpvEngine`, `ExoEngine`, `UnderPlayer`, `PlayerActivity`), TV Back handling in `MainActivity.java`, request filter (`Filter.java`). |
| Windows | `windows/` (Go, WebView2 + libmpv, `windows/BUILD.md`) | Shell + native player + filter. |
| Mac / Linux | `mac/` (JXA `main.js`), `linux/` (C, WebKitGTK) | Shells + filter. |
| Other | `site/` (website), `tv-site/`, `webos/`, `tizen/`, `plugins/` (signed theme registry), `android-remote/` | Not in bug-hunt scope unless a bug points there. |

Load order matters: later blocks can see and replace earlier globals. `const` globals are **not** on `window`
(`window.P`, `window.S`, etc. exist only through getters added in `mk-3143-live-globals`). Use the bare name.

### Release-only build steps (not in this repo, but your code must survive them)
The live build is produced by: `tools/minify-web.mjs` (esbuild, lowered to **chrome69**) → a lazy-split step that moves
~30 feature blocks (e.g. feeds `MkFeeds`, queue `MkQueue`, equalizer `Enh`, What's new, Music, Sports, Friends, Miko)
into `lz/*.js` files loaded after Home appears → `tools/csp-hash.mjs`. A repo build is **unsplit**, so a lazy-loading
bug will not show locally. See Fragile Areas 3.1.

---

## 2. Critical invariants (never violate)

**Playback**
1. Client-side playback only. Video is never re-encoded. Never add a hosted transcoding/relay fallback or send media
   through any server the project runs. The only server-side remux is the user's own optional companion server.
2. Fallback order is fixed: browser player → MKCinema engine → native player (in native apps). Recovery is always
   in-app (another source, try again, "only sources that play here"). **Never** add UI that tells the user to open
   the film in another player app, and never name an outside player app anywhere in UI or copy.
3. Never show an audio or subtitle language list the user can't actually switch on that device.
4. Language: the automatic pick prefers copies in the user's audio language. **Peak Cinema** (`peak-cinema.js`)
   is strict: only streams confirmed in the user's preferred audio language may play; unknown/untagged = skip, never
   assume; verify the actual audio track after load. On TVs with multi-audio files, wait for the track list before
   starting (Chromium otherwise plays the first track, often a dub).
5. Don't change engine codec support, the WASM builds in `app/engine/audio|hevc/`, or `app/vendor/*`. They are pinned
   third-party builds.

**Content and services**
6. No built-in content. The only built-in source is official trailers. Never add titles, streams, demo sources,
   addon URLs, or anyone's keys/configs. Users bring their own addons and debrid keys; keys stay on their device /
   their own account row.
7. YouTube, Twitch, Kick: official embedded players only. Do not build or enable ad stripping, ad-host blocking, stream
   extraction, private API use, background/offline play, or covering/hiding the player's branding. Never add their
   player or ad hosts to a blocklist; `blocklist/keep.txt` must keep them loadable.
8. `blocklist/blocklist.txt` and `windows/filter/*` are generated by `tools/blocklist/update.py`. Never hand-edit.
9. No photo uploads: user wallpapers/images stay on the device. Don't add server storage for user images.
10. Free forever: no paywalls, paid tiers, ads, or features gated on donations.
11. Privacy: no new tracking, measurement, third-party analytics or outside AI services. Don't change what `Usage`
    / `Health` send (adding an `err:*` counter for a bug you fixed is the one exception; log it).

**Code**
12. `app/index.html` and `src/app/` must stay identical. Edit `src/app/js|css/<file>` then `node tools/web-src.mjs build`
    (or edit `app/index.html` then `node tools/web-src.mjs split`). Commit both.
13. **Change code where it is defined.** Never add a new later block that saves a function and wraps it. Wrappers
    already stack (the title page render has ~20 layers); one more that drops an argument or returns a new value
    silently breaks every wrapper outside it.
14. Syntax must survive chrome69 lowering; **APIs** are not polyfilled by lowering. No `Array.prototype.at`,
    `structuredClone`, `String.prototype.replaceAll`, `Object.hasOwn`, top-level await, BigInt literals (one allowed
    block: `mkc-255gl`). In CSS: no `:has()` on `html`/`body`, no trailing `:is(...)` lists, no `backdrop-filter` or
    `preserve-3d` inside scrolling rows, animations on `transform`/`opacity` only, colours via theme tokens
    `var(--nXXXXXX, fallback)`; video surfaces stay pure black.
15. Empty placeholder functions (`function openSettings(section) {}`) are filled by later blocks. Don't delete them;
    the minifier keeps them via `keepStubs()`. After minifying, `grep -c 'onclick=()=>void 0'` must be 0.
16. Every patch block's rollback switch (`localStorage['mkc:<name>Off']='1'`, e.g. `mkc:lazyOff`, `mkc:guardOff`,
    `mkc:cvReattachOff`) must keep working. Don't remove or rename them.
17. Don't rename globals other blocks hook: `Party`, `Nav`, `S`, `P`, `CFG`, `Health`, `Usage`, `AudioLang`, `Enh`,
    `MkYouTubeHub.W` (`open/close/step/dress/yt`), element ids such as `#ypParty`, `#trFull`, `#tabs`, `#homeRows`.
18. New user-visible text is translated into 30 languages by the owner's tooling. Avoid new strings; when a fix needs
    one, reuse an existing string if possible and list every new English string in your log entry.

**Out of scope (do not touch)**
- Deploys, releases, tags, version numbers (`app/version.json`, `versionCode`), `.github/workflows/release.yml`.
- Signing: keystores, `android/keystore/`, `KS*` env, `plugins/registry.json.sig`, signing keys. Never create,
  move, print or commit key material.
- Supabase SQL / edge-function deploys, Cloudflare settings, DNS.
- `site/` marketing copy, What's new entries, the welcome tour, README feature lists.
- Commit messages and PR text describe the change as a fix, optimization or feature behaviour only. Keep them
  short and factual; don't speculate about causes beyond the code.

---

## 3. Current state

- `main` = web app 3.21.x. PR #525 (web 3.21.3 sync: faster start, faster screens, faster Play) was open at handoff.
  **Start from `main` only after #525 is merged** (`git log -1 origin/main` should say 3.21.3). There are no
  uncommitted edits to carry over.
- Recent work (Dec 2026): whole-app bug sweep (56 fixes) and speed/hardening pass (boot, screens, Play start), Telegram
  videos (opt-in), request filter + pop-up/redirect guard in every app, equalizer fixes, YouTube/Twitch/Kick hub with
  official players, watch-party look + YouTube/Twitch/Kick parties, card shapes and new looks.
- Verified at handoff on `main` (3.21.1): `web-src.mjs check` OK; minify + csp-hash OK; `es-check` on the minified
  build 0 failures; `smoke-web.mjs` OK on desktop + phone; `go vet ./...` in `windows/` clean.
- Known open items (real, unresolved):
  - Desktop: series Play start got slower with the TV/phone source-pruning step, cause unknown (pruning is gated to
    TV + phone for now).
  - TV remote: key-to-highlight median ~100 ms (target < 90).
  - Title page render is a deep wrapper stack (invariant 13); merging it is a planned refactor, **not** yours.
  - Real YouTube/Twitch/Kick/Telegram playback, Fire TV hardware, 120 Hz and the Mac request filter can't be verified
    in headless/cloud runs; CI uses fakes. Don't claim them fixed.

### 3.1 Fragile areas (most bugs live here)
1. **Lazy blocks (`lz/`).** In live builds, feature blocks load after Home (event `mkc:lazy`; `window.MkLz.done`).
   Code that touches a lazy global at start must use:
   `if (window.MkFeeds) f(); else addEventListener('mkc:lazy', f, { once: true });`
   Silent failure mode: `typeof X === 'undefined'` → early `return` → feature dead in production only. Counter
   `err:lazy_load` > 0 means lz files failed to load.
2. **Minified-only bugs.** esbuild drops calls to empty functions and rewrites syntax. Always test the minified copy.
3. **Old TV engines (Chromium 69–79, old Fire TV / Samsung / LG WebViews).** One unsupported API or syntax kills the
   whole page there. Compat blocks: `mk-3119-dom-compat-*`, `mk-3121-old-webview-*`, `mk-3201-compat-*`,
   `tools/legacy-tv/`. Old WebViews (< Chrome 88) also mis-lay out fixed panels.
4. **content-visibility.** `html.mk-parsing` hides `body` children until DOMContentLoaded; Home rows use
   `content-visibility:auto`. Chromium can leave `#app` frozen hidden; `mk-3143-load-scores-together.js` re-attaches it
   (rollback `mkc:cvReattachOff`, counters `diag:cv_stuck`, `diag:cv_reattach`). Don't put content-visibility on
   anything that holds focus targets or the player.
5. **TV focus and Back.** `Nav` owns the highlight. Back on Android TV runs the JS in `MainActivity.java` (`TV_BACK_JS`)
   which calls the page's back logic; phones use `history.back()`/`popstate`; desktop uses Escape. Classic bugs: focus
   lost after a panel closes, highlight on a hidden/closed-`<details>` element, Back closing the app with a panel open,
   double key handling (dropped presses). Counters `err:tv_no_focus`, `err:back_noop`.
6. **Watch party sync.** Reconnect after a drop (room split after ~20 s offline), position jump to 0:00 on audio
   language switch, host/guest race on seek, YouTube/Twitch/Kick party wrappers on `MkYouTubeHub.W`. Counter
   `err:party_connect`.
7. **Multi-audio language pick.** Multi-language releases ("MULTi", "ITA ENG") vs single-language; track list arriving
   late on TVs; auto-switch to a single-language copy when the track can't be chosen; hand-picked copies must stay.
8. **Engine worker / MSE.** SourceBuffer quota and `QuotaExceededError`, `abort()`/remove on seek, appending after
   `MediaSource` closed, worker and soft-HEVC worker termination on player close, WebGL context loss, libav.js
   instances not freed, MessagePort left open. Seek in MKV without Cues (max 8 reads) and TS seek guessing (max 10
   reads). Not handled by design: fragmented MP4 input, AVI, TrueHD in TS, PGS in TS.
9. **WebAudio.** `createMediaElementSource` can be called once per `<video>`; a second call throws. `AudioContext`
   starts suspended until a user gesture. `Enh` is lazy (see 1).
10. **Service worker (`app/sw.js`).** Must never cache a non-JS answer for `lz/` (the host answers missing paths with
    the app page and status 200).
11. **Official player iframes.** The frame guard sets `sandbox` through an `src` setter hook; a missing allow flag
    breaks playback or fullscreen silently.
12. **Timers/listeners.** Many blocks use `setInterval` polling (e.g. every 2 s) and global listeners; leaks show up as
    rising heap on TVs over a long session. Counter `err:app_exit` / native crash diagnostics on Android.

Health counters you can read in code (`Health.add`): `err:js`, `err:promise`, `err:play_never`,
`err:play_left_waiting`, `err:play_left_find`, `err:video_error`, `err:stall`, `err:sound_no_picture`,
`err:native_covered`, `err:back_noop`, `err:tv_no_focus`, `err:party_connect`, `err:app_exit`, `err:lazy_load`.
A fix for one of these should make its counter stop counting for that cause.

---

## 4. Bug audit and fix protocol

### 4.0 Setup (once)
```sh
node --version                     # >= 18
# test deps in a scratch prefix, never committed:
npm install --prefix /tmp/mkc-tools --no-audit --no-fund acorn@8.14.0 playwright@1.63.0
/tmp/mkc-tools/node_modules/.bin/playwright install chromium
export NODE_PATH=/tmp/mkc-tools/node_modules
git checkout -b fix/bug-hunt origin/main     # never commit to main
```
There is **no** typechecker, linter or unit-test runner for the web app. The checks below are the test suite.
`journey-check.mjs` also needs `ffmpeg` and network access to public catalogs.

### 4.1 Baseline (run first, record results in the log before changing anything)
```sh
node tools/web-src.mjs check                                  # src/ == app/index.html
node tools/check-links.mjs                                    # relative links
rm -rf /tmp/web && cp -r app /tmp/web
node tools/minify-web.mjs /tmp/web && node tools/csp-hash.mjs /tmp/web
node tools/es-check.cjs /tmp/web/index.html                   # ES2019 on the MINIFIED copy (source has ?. that minify lowers)
grep -c 'onclick=()=>void 0' /tmp/web/index.html              # must print 0
node tools/smoke-web.mjs app && node tools/smoke-web.mjs /tmp/web
node tools/layout-check.mjs /tmp/web
node tools/open-check.mjs /tmp/web
node tools/journey-check.mjs /tmp/web --out=/tmp/jc --json=/tmp/jc/results.json   # phone, desktop, TV remote
node --check app/engine/mkv-engine.js && node --check app/engine/mkv-engine.worker.js && node --check app/mkcinema-server.js
(cd windows && go vet ./... && go test ./...)                 # Go 1.24+; mpv tests need libmpv, skip if absent
python3 -I tools/blocklist/update.py --check                  # filter copies match
```
Narrow runs: `--devices=tv --journeys=play,menu`. A journey step whose catalog data can't load is SKIP, not FAIL.
Android native tests (`tools/android/*.sh`) need an emulator; only run them if one is available.

### 4.2 Audit order (one module at a time; finish and log each before the next)
1. **Playback start + engine**: `app/engine/*`, `player-extras-title-logo-loading.js` (`Rescue`), `mk-311-playstart-*`,
   `mk-3121-player-*`, play-start blocks. Container parsing edge cases (EBML lacing, unknown-size clusters, missing
   Cues, MP4 `co64`/edit lists, TS PES wrap-around, zero-length or truncated Range replies, 416/200-instead-of-206).
2. **Audio + subtitles**: `AudioLang`, `mk-2891-*`, `mk-295-lang-pick-*`, `peak-cinema.js`, `Enh`, subtitle blocks
   (`mk-2937-subs-*`, `mkc-227n-subtitle-auto-sync.js`, JASSUB, PGS canvas).
3. **Official players + guard**: `mk-319-yh-*`, `mk-319-streamers-*`, `mk-3202-sl-*`, `mk-3202-frame-guard-*`,
   SponsorBlock code. Bugs here = broken embeds, sandbox flags, timers left running after close. Not "ads shown".
4. **UI / routing / TV**: core `go()`, `Nav`, side menu (`mk-3152-side-*`), Back handling, Home rows, title page,
   settings, party.
5. **Native shells** (only if a web-side bug traces there): `android/src/...`, `windows/*.go`.

### 4.3 What to look for in each module
- Promises with no `catch` / `await` without try in event handlers (feeds `err:promise`); `fetch` without timeout or
  `AbortController`; aborted fetch errors treated as failures.
- Stale closures: handlers capturing an old `video`, old stream object, old `S.view` or old party room after the user
  moved on. Use a request token / generation counter and drop late results.
- Races: two Play presses, Back during load, seek during append, language switch during party sync, lazy block arriving
  after the caller gave up.
- Leaks: workers, MessagePorts, object URLs (`URL.revokeObjectURL`), WebGL contexts, `setInterval`, global listeners,
  `MutationObserver`s, iframes not removed on close.
- Silent guards: `if (typeof X === 'undefined') return;` on lazy globals; `try {} catch (e) {}` hiding real errors in
  hot paths (log via `MKLog.add` if needed).
- Old-engine breakage: APIs from invariant 14; CSS that old WebViews ignore (flex `gap` < Chrome 84, `inset` < 87,
  `aspect-ratio` < 88).

### 4.4 Fix rules
- Reproduce first (a journey-check step, a small Playwright script, or a clear code path). If you can't reproduce or
  prove it from code, log it under "Suspected, not fixed" instead of changing code.
- Smallest fix in the function where the bug lives (invariant 13). No new wrapper blocks, no renames, no formatting
  churn, no dependency changes.
- Batch size: at most ~3 related fixes / ~3 files per commit. After each batch:
  `node tools/web-src.mjs build && node tools/web-src.mjs check`, then rerun the 4.1 steps that cover the change
  (always the minified smoke test; the relevant journeys; `es-check` on the minified copy).
- If a batch breaks a check you can't fix in two attempts, revert the batch (`git revert` or `git checkout -- <files>`)
  and log it.
- Never mark something fixed that you only reasoned about; say "fixed in code, not verified on device".
- Stop and log, don't proceed, if a fix would need: an invariant change, a native release, a server/edge deploy,
  new user-visible text in bulk, or touching signing.

---

## 5. Handoff log (append-only)

Append one entry per bug **at the bottom of this file**, under "Log". Never edit or delete earlier entries. Newest last.

```
### <YYYY-MM-DD HH:MM> · <module> · <one-line title>
- Status: fixed+verified | fixed, not verified on device | suspected, not fixed | reverted
- Symptom: <what the user/test sees; device: phone|desktop|tv|all>
- Root cause: <one or two lines, file:function>
- Fix: <one or two lines>
- Files: <paths, incl. app/index.html when src/ was rebuilt>
- Commit: <short sha>
- Verified by: <exact commands + result, e.g. "smoke-web /tmp/web ok; journey-check --devices=tv --journeys=play PASS">
- Risk/rollback: <what could regress; existing mkc:*Off switch if any>
- New UI text: none | "<English string>"
```

Start the log with one **Baseline** entry (results of 4.1 before any change) and end the session with one
**Summary** entry (bugs fixed / suspected / reverted, checks green or not, branch name).

## Log

### 2026-12-06 04:05 · all · Baseline (checks before any change)
- Status: fixed+verified (n/a: baseline)
- Symptom: none; recorded the tree on `main` 3.21.3 (ce0c64c5) before changes.
- Root cause: n/a
- Fix: n/a
- Files: none
- Commit: ce0c64c5 (parent)
- Verified by: `web-src.mjs check` OK; `check-links.mjs` 437 links OK; `minify-web.mjs` + `csp-hash.mjs` OK; `es-check.cjs` on the minified copy 0 not-ES2019 (1 allowed); `grep -c 'onclick=()=>void 0'` = 0; `smoke-web.mjs app` and `smoke-web.mjs /tmp/web` OK (index + remote, desktop + phone); `layout-check.mjs` 12 pass / 0 fail; `blocklist/update.py --check` "copies match"; `node --check` on engine + server OK. NOT run in this VM: journey-check (no ffmpeg, no catalog network), open-check (killed at the 5-minute command limit), `go vet ./...` (no Go toolchain), Android tests (no emulator). The VM also had none of Chromium's shared libraries, so the Playwright checks ran against libraries unpacked into /tmp/mkc-root with a local fontconfig (environment only, nothing in the repo).
- Risk/rollback: n/a
- New UI text: none

### 2026-12-06 04:08 · module 1 playback/engine · software HEVC start-up that throws leaves its worker, canvas and GL context behind
- Status: fixed, not verified on device
- Symptom: when software decoding cannot start (WebGL 2 off, shader will not build), the message shows but a black `#swLayer` canvas stays over the picture and every retry leaks another decoder worker and WebGL context; device: desktop.
- Root cause: `app/engine/soft-hevc.js` `Soft` constructor starts the worker and the visibility listener, then `canvas()` throws before `new MkSoft(...)` returns, so `E.sw` stays null and `E.stop()` never calls `destroy()`.
- Fix: the constructor wraps `canvas()` + the rAF start and calls `this.destroy()` before rethrowing (destroy already tolerates a half-built object).
- Files: app/engine/soft-hevc.js
- Commit: 20fd2ac1
- Verified by: `node --check app/engine/soft-hevc.js`; minify + csp-hash + es-check on the minified copy; smoke-web on app/ and minified OK; layout-check 12 pass.
- Risk/rollback: none expected; `destroy()` is the same path the player uses on close.
- New UI text: none

### 2026-12-06 04:08 · module 1 playback/engine · AirPlay endstreaming hold carried over to every later film
- Status: fixed, not verified on device
- Symptom: after AirPlay ends a stream once in the session, later films on the same page pump only 4 s ahead and refuse the timeupdate pump, so buffering stays near the play head on Apple devices.
- Root cause: `app/engine/mkv-engine.js` `E.attach()` resets every per-session field but not `hold`; only `startstreaming` clears it, and `endstreaming` sets it.
- Fix: `attach()` resets `this.hold = false` next to the other resets.
- Files: app/engine/mkv-engine.js
- Commit: 20fd2ac1
- Verified by: `node --check app/engine/mkv-engine.js`; minified smoke OK; es-check 0.
- Risk/rollback: `startstreaming`/`endstreaming` still run per session; ManagedMediaSource only.
- New UI text: none

### 2026-12-06 04:08 · module 1 playback/engine · MKV tracks with no Language element reported as English
- Status: fixed, not verified on device
- Symptom: an untagged (or BCP47-only) MKV audio track shows as English, the automatic pick prefers it, and Peak Cinema's "unknown = skip" rule is defeated, so a dub can play for an English user; device: all.
- Root cause: `app/engine/mkv-engine.worker.js` `parseTracks` defaults `lang: 'eng'`; Matroska's default is `und`, and the `LanguageBCP47` fallback `if (t.bcp && !t.lang)` was dead code because the default was always truthy. MP4 and TS readers already default to ''.
- Fix: default `lang: ''` (LANG() already maps 'und' and '' to '').
- Files: app/engine/mkv-engine.worker.js
- Commit: 20fd2ac1
- Verified by: `node --check app/engine/mkv-engine.worker.js`; minified smoke OK; es-check 0. Not played through a real untagged MKV here.
- Risk/rollback: files that explicitly tag English still report 'eng'; only untagged tracks now report unknown.
- New UI text: none

### 2026-12-06 04:20 · module 3 official players/guard · mkc:sbOff rollback stopped working as soon as a Twitch/Kick frame was re-sourced
- Status: fixed+verified
- Symptom: with `localStorage['mkc:sbOff']='1'` the first Twitch/Kick frame loads unsandboxed, but the next channel switch, the 6 s swap fallback or a split-screen reload sandboxes it anyway, so the documented old way silently comes back; device: all.
- Root cause: `mk-3202-frame-guard-frame-guard-player.js` `dress()` only checked `mkc:ytSbOff`, and only for YouTube hosts, so every later `src` assignment re-dressed a Twitch/Kick frame.
- Fix: `dress()` reads `mkc:sbOff` once and returns for non-YouTube player frames; YouTube keeps `mkc:ytSbOff`.
- Files: src/app/js/mk-3202-frame-guard-frame-guard-player.js, app/index.html
- Commit: 65fcd33c
- Verified by: Playwright probe on the minified build (property and setAttribute paths): default `{tw:true,yt:true,kk:true}`, `mkc:sbOff=1` `{tw:false,yt:true,kk:false}`, `mkc:ytSbOff=1` `{tw:true,yt:false,kk:true}`; web-src build+check, minify+csp-hash, es-check 0, smoke-web minified + source OK.
- Risk/rollback: the guard still sandboxes by default; only the two documented switches change it.
- New UI text: none

### 2026-12-06 04:20 · module 3 official players/guard · dead Watch party button left in the trailer bar after a YouTube video
- Status: fixed, not verified on device
- Symptom: after closing any YouTube video, every later trailer (films included) shows a Watch party button that does nothing; device: desktop/phone.
- Root cause: `mk-3191-yt-party-youtube-watch-party.js` `bar()` adds `#ypParty` once and never removes it; `mk-319-yh-youtube-twitch-kick.js` `close()` removed only `#yhSpeed,#yhCc,#yhMini`.
- Fix: `close()` also removes `#ypParty`; `bar()` re-adds it for the next video because it still tests `W.i`.
- Files: src/app/js/mk-319-yh-youtube-twitch-kick.js, app/index.html
- Commit: 65fcd33c
- Verified by: web-src build+check, minify+csp-hash, es-check 0, smoke-web on the minified and source builds OK. Real YouTube playback not available in this VM.
- Risk/rollback: none; a party running while the video closes loses only the bar button.
- New UI text: none

### 2026-12-06 04:20 · module 3 official players/guard · Twitch sign-in could hang forever
- Status: fixed, not verified on device
- Symptom: the box stays on "Connecting to Twitch…" and nothing ever resolves when `api.twitch.tv` stalls; device: all.
- Root cause: `mk-319-streamers-streamers-twitch-kick.js` `TwAuth.helix()` called bare `fetch` with no timeout, while every other call in the module goes through `fetchT`/`Api.get`.
- Fix: the Helix call uses the shared `fetchT(url, opts, 10000)`.
- Files: src/app/js/mk-319-streamers-streamers-twitch-kick.js, app/index.html
- Commit: 65fcd33c
- Verified by: web-src build+check, es-check 0, minified smoke OK. Needs a real Twitch account to see end to end.
- Risk/rollback: a slow answer over 10 s now fails instead of hanging; same error path as `Api.secret`.
- New UI text: none

### 2026-12-06 04:20 · module 3 official players/guard · Live streams tab re-armed its go('tv') timer without a limit
- Status: fixed, not verified on device
- Symptom: if `go('tv')` never lands, the tab keeps calling it every 120 ms for the whole session, and Back can be bounced back to Live TV.
- Root cause: `mk-319-streamers-streamers-twitch-kick.js` `Tab.enter()` scheduled itself unconditionally.
- Fix: `enter()` counts its attempts and stops after 50 (about six seconds).
- Files: src/app/js/mk-319-streamers-streamers-twitch-kick.js, app/index.html
- Commit: 65fcd33c
- Verified by: web-src build+check, es-check 0, minified smoke OK.
- Risk/rollback: a Live TV view that takes longer than six seconds to exist no longer gets the tab automatically.
- New UI text: none

### 2026-12-06 04:27 · module 4 UI/routing · Cast SDK set-up never ran: two `init` keys in the TvCast object
- Status: fixed+verified
- Symptom: in Chrome the cast button works but the cast bar comes up empty and its buttons do nothing, and each attempt stacks another `#pTvCast` button and another `closePlayer` wrapper; device: desktop/Chrome.
- Root cause: `src/app/js/mkc-28-big-screen-release.js` `TvCast` had `init()` twice (SDK set-up at 108, button at 200); the later key wins, so `TvCast.init` was the button function and `load()` never created `remote`/`ctl`.
- Fix: the button function is `initButton()`, called once at load; `init()` is again the SDK set-up that `load()` uses.
- Files: src/app/js/mkc-28-big-screen-release.js, app/index.html
- Commit: 2a5fa243
- Verified by: page probe on the minified build: `Object.keys(TvCast)` has `init` and `initButton`, `String(TvCast.init)` contains `CastContext.getInstance`, exactly 1 `#pTvCast`; web-src build+check, minify+csp-hash, es-check 0, smoke-web OK. A real Chromecast was not available here.
- Risk/rollback: casting still needs the SDK to load; nothing else reads `TvCast.init`.
- New UI text: none

### 2026-12-06 04:27 · module 2 audio · a failed audio-graph attach poisoned the <video> for the session
- Status: fixed, not verified on device
- Symptom: if building the WebAudio graph throws once (a lazy builder failing), Volume boost / Listen on phone can never attach again in that session, and the film can play silent until reload.
- Root cause: `player-extras-title-logo-loading.js` `DSP.attach()` called `createMediaElementSource(video)` afresh each attempt and only set `attached` at the end, so a retry hit `InvalidStateError` (the browser allows one source per element).
- Fix: the created source is kept on `this.src` and reused, so a retry rebuilds the graph around the same source.
- Files: src/app/js/player-extras-title-logo-loading.js, app/index.html
- Commit: 2a5fa243
- Verified by: web-src build+check, minify+csp-hash, es-check 0, smoke-web OK. The failure needs a forced throw, not reproduced here.
- Risk/rollback: a rebuilt graph adds nodes to the same source; the normal path is unchanged.
- New UI text: none

### 2026-12-06 04:34 · module 1 playback/engine · EBML lacing values read as element sizes, so an all-ones VINT broke the block
- Status: fixed+verified
- Symptom: a SimpleBlock whose first lace size or signed difference is coded as the all-ones VINT (a legal 127 / +64 in one octet) plays as zero-length frames, and a track number of 127 is dropped entirely; device: all.
- Root cause: `app/engine/mkv-engine.worker.js` `parseBlock` read the track number and the EBML lace sizes with `readSize`, which maps the all-ones pattern to `UNKNOWN` (-1) because it is an element-size reader.
- Fix: new `readVint()` next to `readSize()` maps the all-ones pattern to its real value; `parseBlock` uses it for the track number and both lace reads.
- Files: app/engine/mkv-engine.worker.js
- Commit: f8853882
- Verified by: harness that loads the real worker in a Node vm and calls `parseBlock`: before `[0,0,383]` / `[100,101,291]`, after `[127,127,127]` / `[100,164,228]`; `node --check`, minified smoke OK, es-check 0.
- Risk/rollback: ordinary (non-all-ones) values read exactly as before; unknown-size elements still use `readSize`.
- New UI text: none

### 2026-12-06 04:36 · module 1 playback/engine · suspected: a PMT that spans more than one TS packet is truncated
- Status: suspected, not fixed
- Symptom: audio tracks missing from the picker, or no audio, on MPEG-TS files with many streams or long descriptors.
- Root cause: `app/engine/mkv-engine.worker.js` `TsDemux.psi()` is only called for the payload-unit-start packet and clamps `end` to that packet, so PSI continuation packets are dropped.
- Fix: none (needs a >184-byte PMT to reproduce; not available here).
- Files: app/engine/mkv-engine.worker.js (unchanged)
- Commit: -
- Verified by: code reading only.
- Risk/rollback: n/a
- New UI text: none

### 2026-12-06 04:36 · module 1 playback/engine · suspected: a 206 with no Content-Range gives no duration and no seek position
- Status: suspected, not fixed
- Symptom: on hosts that omit the total size, the seek bar jumps back to the start on TS files and `File.duration` stays 0.
- Root cause: `Net.size` only learns the total from `content-range`; `tsSeekPos` and cue-less `seekPos` fall back to `{pos: Ts.off, t: 0}`.
- Fix: none (needs such a host to test against).
- Files: app/engine/mkv-engine.worker.js (unchanged)
- Commit: -
- Verified by: code reading only.
- Risk/rollback: n/a
- New UI text: none

### 2026-12-06 04:36 · module 2 audio/subtitles · code and brief disagree: the audio menu still offers to open an outside player app
- Status: suspected, not fixed (needs an owner decision; changing it is an invariant-2/3 change, not a bug fix)
- Symptom: when a file has languages this browser cannot switch, `mkc-2251-audio-menu-no.js` and `AvTracks.html()` in `application-views-detail-player-studio.js` render "open it in <player name>" / "Switch language in <player name>" buttons.
- Root cause: legacy `Handoff.launch` flow still wired to `data-alxp` / `data-avxp`; `mk-2891` and `audio-language-chrome-edge-android.js` both say the app must never send anyone to another app.
- Fix: none applied — removing it changes product behaviour and translated strings, so it is logged per 4.4 instead.
- Files: src/app/js/mkc-2251-audio-menu-no.js, src/app/js/application-views-detail-player-studio.js (unchanged)
- Commit: -
- Verified by: code reading only.
- Risk/rollback: n/a
- New UI text: none

### 2026-12-06 04:36 · module 4 UI/routing · suspected: Back hides the title page under an open ask dialog
- Status: suspected, not fixed
- Symptom: with the pick/ask sheet open over a title page, Back closes the title page and leaves the dialog over Home; the next Back closes the dialog.
- Root cause: `application-views-detail-player-studio.js` back handling closes `#detail` before `#askLayer`.
- Fix: none (no repro; may be deliberate).
- Files: src/app/js/application-views-detail-player-studio.js (unchanged)
- Commit: -
- Verified by: code reading only.
- Risk/rollback: n/a
- New UI text: none

### 2026-12-06 04:36 · module 2 audio · suspected: DubSigns indexes the file's track list with a debrid stream index
- Status: suspected, not fixed
- Symptom: Signs & Songs can assume the wrong track is playing on a multi-audio TorBox file whose stream list counts the video stream, so subtitles switch when they should not.
- Root cause: `mkc-2380-dubsigns-signs-songs-with.js` `DubSigns.audio()` uses `s._audio` (debrid stream index) against `f.tracks.filter(t => t.type === 2)`; `mkc-2601al` documents that index as counting every stream.
- Fix: none (needs a real multi-audio TorBox file).
- Files: src/app/js/mkc-2380-dubsigns-signs-songs-with.js (unchanged)
- Commit: -
- Verified by: code reading only.
- Risk/rollback: n/a
- New UI text: none

### 2026-12-06 04:40 · all · Summary
- Status: fixed+verified (session)
- Bugs fixed: 9 across 4 commits (20fd2ac1 engine x3, 65fcd33c players x4, 2a5fa243 TvCast + DSP, f8853882 lacing). Verified on the built page: guard switches and TvCast (Playwright probes), lacing (worker harness).
- Suspected, logged not fixed: 5 (TS PMT truncation, 206 without Content-Range, outside-player audio-menu handoff [invariant conflict], Back under the ask dialog, DubSigns index).
- Reverted: none.
- Checks: web-src build+check OK, check-links OK, minify + csp-hash OK, es-check on the minified copy 0 not-ES2019, stub grep 0, smoke-web on source and minified OK, layout-check 12 pass / 0 fail (baseline), blocklist --check OK, node --check on engine + server OK. Not run: journey-check (no ffmpeg/catalog access), open-check (5-minute command limit), go vet (no Go toolchain), Android tests (no emulator). Nothing pushed, nothing merged, no signing or version files touched.
- Branch: fix/bug-hunt (from origin/main ce0c64c5).

### 2026-12-06 05:45 · review · Claude review of the freebuff-bug-hunt branch
- Status: reviewed
- Verified: 7 of Freebuff's 9 fixes are correct as committed (TvCast, AirPlay hold, soft-HEVC cleanup, sbOff switch, #ypParty, Twitch timeout + Live tab cap, EBML lacing VINTs).
- Corrected: "MKV tracks with no Language element reported as English" was wrong: RFC 9559 5.1.4.1.19 gives Language the default `eng`, so a missing element means English (older mkvmerge omitted it for English tracks). The default is `eng` again; the valid half stays: LanguageBCP47, when present, now replaces Language.
- Completed: the one-source DSP retry now disconnects the half-built graph first, so a retry after a late failure cannot play the sound twice.
- Commit: fcdb93a6
- Verified by: web-src check, minify + csp-hash, es-check on the minified copy 0, smoke source + minified, layout 12/12, journey-check phone + desktop + TV 0 problems.

### 2026-12-06 05:45 · module 2 audio · audio menus offered to open another player app (owner approved removal)
- Status: fixed+verified
- Symptom: the Sound tab said "open it in <app> to pick another" with a "Switch language in <app>" button, and the Audio & subtitles list offered "Open in <app>" when tracks could not be read.
- Fix: removed the data-alxp / data-avxp buttons and their handlers, and the "Open in another app" section of Player settings (Copy stream link stays). The older hide-after-render patches (mk-3124-player-no-xp and friends) are now no-ops.
- Files: src/app/js/mkc-2251-audio-menu-no.js, src/app/js/application-views-detail-player-studio.js, app/index.html
- Commit: fcdb93a6
- Verified by: grep of the minified build: no data-alxp/data-avxp markup left; checks above.
- New UI text: none (strings removed only)

### 2026-12-06 05:45 · module 4 UI/routing · B1 Android TV Back left the app with No sources or the recovery code open
- Status: fixed, code-verified (Java not compiled here; CI builds it)
- Root cause: MainActivity TV_BACK_JS hands Back to the page only for a fixed id list without noSrc and rcLayer; back() had no rcLayer branch.
- Fix: noSrc and rcLayer added to the list; back() closes rcLayer first; Nav.root() lists rcLayer.
- Files: android/src/com/mkcinema/app/MainActivity.java, src/app/js/application-views-detail-player-studio.js, app/index.html
- Commit: 5f51cb96
- Verified by: Playwright probe on the minified build with the TV user agent, evaluating the exact Java string: noSrc and rcLayer now return true and the layer closes (fresh-profile first Back closes the first-run language picker, the rig artifact).

### 2026-12-06 05:45 · module 1 engine · B4 no size, no seeking when Content-Range is not readable
- Status: fixed+verified (harness)
- Root cause: Net.size came only from Content-Range, which a page cannot read on a cross-origin host that does not expose it, nor on "bytes 0-x/*".
- Fix: Net.total() asks "bytes=0-", reads Content-Range or Content-Length from the headers and aborts the body; probe() uses it only when the first answer gave no size.
- Files: app/engine/mkv-engine.worker.js
- Commit: 5f51cb96
- Verified by: Node vm harness on the real worker: hidden range -> Content-Length, range -> total, nothing -> 0, 500 -> 0.
- Risk: one extra request (headers only, 5 s cap) on hosts that hide the size; none elsewhere.

### 2026-12-06 05:45 · module 1 engine · B2 MPEG-TS PMT longer than one packet was cut off
- Status: fixed+verified (harness)
- Fix: TsDemux.table() gathers a PAT/PMT section across its continuation packets before psi() reads it.
- Files: app/engine/mkv-engine.worker.js
- Commit: 5f51cb96
- Verified by: ffmpeg TS with 42 streams: before 16 streams found, after 42.

### 2026-12-06 05:45 · module 4 UI · B9 body:has() rule dropped on old TV engines
- Status: fixed, not seen on a device
- Fix: the feeds ticker sets html.fd-saver-tick while it shows inside the screensaver; the CSS keys on that class.
- Files: src/app/js/mk-351-feeds-your-feeds-ambient.js, src/app/css/mk-351-feeds-css-news-ticker.css, app/index.html
- Commit: 5f51cb96

### 2026-12-06 05:45 · triage · items checked and left unchanged
- B5 DubSigns: not a bug. s._audio is set to the track's `i` (its place in the audio-only list), not the TorBox `src` stream index, so aud[s._audio] is right.
- B6 Windows guard: not a bug. guard.held is keyed by the origin of the announced address, so the held address is always on the same site; opening it (the real move) is correct.
- B7 SubFit.lift: deliberate since 2.96.3 "steady subtitles" (lifting made subtitles jump); left as is.
- B8 frame guard /yt/: no symptom; left as is. B10 duplicate block ids: nothing reads them and release scripts anchor on block ids; left as is.
- Freebuff's picks-sheet stacking change and its other fixes listed as "already fixed" (stale-generation start, ahead(), Rescue.dispose, AudioLang.probe, Peak listener, idle-cost changes) were never pushed and are not in this branch.

### 2026-12-07 02:30 · Supabase function calls · tmdb-person = 97% of calls, half of them CORS pre-checks
- Status: fixed+verified (harness), not yet deployed
- Found: 209k function calls in 24 h (free plan allows 550k a month). tmdb-person 202k: 105k OPTIONS forced by the `apikey` header, 10k 403s from local test copies, ~27k from test rigs.
- Fix: netFetch sends tmdb-person/title-notes GETs to the site's own /tm/ (Cloudflare worker, tools/mkc-tm, runs the function files unchanged, shared cache), else to Supabase with the key as `k` (no pre-check); device cache (Cache Storage mkc-tm-1) and one call per lookup at once; non-live pages don't call. Functions tmdb-person v14 / title-notes v2 accept `k`. Rollback mkc:edgeTmOff=1.
- Files: src/app/js/services-debrid-vault-rating-posters.js, app/index.html, app/supabase/functions/tmdb-person/index.ts, app/supabase/functions/title-notes/index.ts, tools/mkc-tm/
- Verified by: worker harness 11/11 (direct TMDB and Supabase modes); browser harness 10/10 on the minified build; web-src check, minify, es-check 0, onclick stubs 0, smoke desktop + phone OK.
- Risk: free Workers cap 100k requests/day; past it /tm/ fails and the app falls back to Supabase on its own.
- Bug (found on the live worker, fixed): the worker copied Supabase's answer headers, including its `set-cookie` bot cookie; Cloudflare's cache silently refuses answers with set-cookie, so nothing was ever cached (every lookup went to Supabase). Now only content-type, cache-control and nosniff pass, and the cache key uses the zone's own host. Verified live: 1st lookup `sb`, next 3 `hit`. File: tools/mkc-tm/index.js.

### 2026-12-07 05:40 · Live TV › Live streams · rows squeezed into one giant card on phones
- Status: fixed+verified (harness), handed to release with the 3.23 streams look (owner-requested redesign)
- Found: the Live streams rows used class `st-row`, which is also the Settings list row style in mkc-252css (`display:flex; justify-content:space-between`), so each row became a title column beside one huge card.
- Fix: rows use `stx-row`; same block also gets the owner-requested look (cards with names below, featured stream, stream page, landscape full screen on phones, Add to Home per row, Settings › Live streams).
- Files: src/app/js/mk-319-streamers-streamers-twitch-kick.js, src/app/css/mk-319-streamers-css-streamers-live-tv.css, app/index.html
- Verified by: web-src check; minify + csp-hash; es-check minified 0 (1 allowed); onclick stub grep 0; smoke-web app + minified OK; Playwright phone/landscape/desktop/TV on the minified copy, 0 page errors.
- New strings: On Home; Bring your Twitch follows; Sign in once with a code and everyone you follow on Twitch shows up here.; Streamers you watched; Added to Home; Removed from Home; Live streams on Home; Twitch account; Twitch, Kick and rows on Home; Live TV › Live streams; Settings intro and help lines.

### 2026-12-07 06:45 · Player HUD · film name under the -10 s / play buttons (owner's Android phone, sideways)
- Status: fixed+verified (harness), web handed to release; Android part in a PR
- Found: the 3.12.1 HUD fit (name vs middle buttons) only re-ran on #hud/#player class changes and taps. The middle buttons appear when the loading cover (#pLoad), a message or the simple menu goes away, with no such change, and they fade in (opacity .35 s), which the fit counted as "not visible". So with the controls already up when the film started, the buttons never rose and the name ran under them. Reproduced: old build overlapped at 998x448 (owner's case), 915x412, 740x360, 667x375, 568x320 and 800x450.
- Also found: (a) a long name was wrapped to two lines only after the buttons had risen for one line, so line 2 landed on them (800x450); (b) at 568x320 the name had < 100 px left of the buttons; (c) the 3.21.2 glow fix (`mk-lf-free`, display:block) let a clamped name show all 4 lines; (d) Watch intro was lifted onto the +10 s button on short phones; (e) the fox runner's head touched the year line / badges; (f) native Android player: Skip intro sat at a fixed 150 dp on top of a long film name in the bar.
- Fix: fit also re-runs on #pLoad/#pMsg/#optMenu changes, ResizeObserver (#hudMid, #pTitle, #rxInfo, top row), HUD opacity transitionend, fonts.ready and every 2 s while the controls show; buttons count by display/visibility, not mid-fade opacity; name wraps before the buttons measure it; smallest screens draw the three buttons closer/smaller (`mk-hf-tight`); line count decides `mk-lf-free`; Skip stops below the middle buttons and the end time fades under it (`mk-skip-low`); runner on = more room above the bar. Android: Skip rests above the bar's words while the bar shows; name max 2 lines.
- Files: src/app/js/mk-3121-player-hud-js-player-hud-owner.js, src/app/css/mk-3121-player-hud-player-hud-nothing.css, src/app/js/mk-3105-player-js-player-polish-silent.js, src/app/js/mk-3212-look-storage-off.js, src/app/css/mk-3190-bar-runner-css-bar-runner-seat.css, app/index.html, android/src/com/mkcinema/app/PlayerActivity.java
- Verified by: overlap sweep (14 HUD parts, pairwise) at 13 sizes (phones sideways 998/915/740/667/568, phones upright, desktop 1440/1280/1024/800, TV 960/1920) x 3 names (English, long German, Japanese) x loading/playing: 0 overlaps (old build: 15 cases). Minified copy + old TV WebView profile: 0. web-src check; minify + csp-hash; es-check 0; onclick stub grep 0; smoke-web desktop + phone OK; layout-check 12/12.
- Not verified: real devices; the Android change is not compiled here (no SDK), CI builds it.
- Rollbacks unchanged: mkc:hud4Off=1, mkc:pp3105=0, mkc:lfOff=1, mkc:runOff=1. No new strings.
### 2026-12-07 07:30 · web phone · new Live TV page jumps up when the game card loads (first visit)
- Status: fixed+verified (harness), patch 3.25.3-live-card-phone
- Root cause: guess() in mk-phone-tidy-js kept the old phone layout's height (520-560 px) after 3.25-phone-pages (final 410-419).
- Fix: html.mk-ph guess 410 + half of width over 412. Verified by test/jump.cjs (iPhone/Pixel/SE 0 px, was 110-141).

### 2026-12-07 07:45 · web · top tab bar slides 43 px a second after Home shows (sideways phones, tablets)
- Status: fixed+verified (harness), patch 3.25.3-steady-tabs
- Root cause: the Music tab is inserted by mkc-283-music, which loads after Home (lz/).
- Fix: Music tab in the #tabs markup; go('music') before the lazy code waits for mkc:lazy. Verified by test/tabs.cjs (incl. EARLY=1 press).

### 2026-12-07 08:00 · web · Discover rows pushed down 500-700 px as the top cards arrive (TV, computer, tablet, sideways phone)
- Status: fixed+verified (harness), patch 3.25.3-discover-steady
- Root cause: #dxSpot (feature) and #dxPick (Critics' Pick) were inserted above rows that already showed; only portrait phones held a place.
- Fix: #dxSpot keeps its CSS height while data-wait; #dxPickWait place-holder replaced/removed by CriticsPick.place(). Rollback mkc:dxWaitOff=1. Verified by test/disc.cjs.
- Not verified: real devices; WebKit.

### 2026-12-07 09:50 · tools · journey-check fails phone "home settles" when the banner turns on its own timer
- Status: fixed+verified (tool)
- Symptom: Web checks / full journey runs fail now and then with `img moved 34-73 px` on phone Home (PR 546 CI); phone-only reruns pass.
- Root cause: the Home banner turns to its next title on a timer; when that lands inside the settle watch window, the new title's art and the dots match the old marks by name and width and count as moved.
- Fix: marks record whether they are inside #hero; the step reads the banner title before and after the watch and ignores #hero marks when it changed. Everything else on the page is still checked.
- Files: tools/journey-check.mjs
- Verified by: forced banner turn inside the watch window: origin/main tool FAIL `img moved 34 px; button "Show featured 2" moved 24 px`, this tool PASS; normal phone run on live 53/0.
- Risk/rollback: a real jump inside the banner during a turn is no longer caught in that one window (banner jumps without a turn still are).
