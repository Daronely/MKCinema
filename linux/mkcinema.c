/* MKCinema for Linux: the MKCinema web app in its own window, using WebKitGTK. */
#include <gtk/gtk.h>
#include <webkit2/webkit2.h>
#include <string.h>
#include <signal.h>

/* G_APPLICATION_DEFAULT_FLAGS arrived in GLib 2.74; Ubuntu 22.04 (the release runner) has 2.72 */
#if !GLIB_CHECK_VERSION(2, 74, 0)
#define G_APPLICATION_DEFAULT_FLAGS G_APPLICATION_FLAGS_NONE
#endif

/* The app opens HOME (its saved sign-in and settings live on that origin). Both of the web app's hosts count as
   MKCinema everywhere a page is checked: app.mkcinema.app is the public home, mkcinema.pages.dev serves the apps. */
#define HOME "https://mkcinema.pages.dev/"
#define HOST "mkcinema.pages.dev"
#define HOST2 "app.mkcinema.app"
#define VERSION "1.1"

/* Address schemes handed to other apps: web and mail links, magnet and Stremio links, and the video players the web
   app offers. Everything else (file:, smb:, custom schemes) is dropped, so a link can't open a file or a program. */
static const char *const outside_schemes[] = {"http", "https", "mailto", "magnet", "stremio", "vlc", "mpv", "iina", "infuse",
                                              "potplayer", "outplayer", "nplayer-http", "nplayer-https", "vlc-x-callback", NULL};

static gboolean app_host(const char *h) { return h && (!g_ascii_strcasecmp(h, HOST) || !g_ascii_strcasecmp(h, HOST2)); }

/* true when uri is an https page on one of the app's hosts (default port) */
static gboolean app_page(const char *uri) {
  if (!uri) return FALSE;
  g_autoptr(GUri) u = g_uri_parse(uri, G_URI_FLAGS_NONE, NULL);
  return u && !g_strcmp0(g_uri_get_scheme(u), "https") && g_uri_get_port(u) < 0 && !g_uri_get_userinfo(u) && app_host(g_uri_get_host(u));
}

/* The page shown in the window is MKCinema's own (updated when a page commits). Bridge calls and the microphone
   are only answered then. A per-launch secret that only the top MKCinema page's injected script knows keeps
   frames inside the page (trailers and their ads) from calling the bridge. */
static gboolean page_is_ours;
static char bridge_key[33];

/* ---- Torrents on this computer (window.MKDesktop.p2p) ----
   The torrent engine is the separate mkp2p program shipped next to this one. It only downloads (never uploads or
   seeds), listens on 127.0.0.1 with a random token, and deletes what it downloaded when it stops. It stops when we
   close its input, which also happens when this app quits or crashes. The web app turns it on only after the user
   agrees in Settings. */
static GSubprocess *eng;
static GDataInputStream *eng_out;
static char *eng_base;
static GPtrArray *eng_waiting; /* WebKitScriptMessageReply* waiting for the first start */

/* a file installed with the app: next to the program (build folder) or in ../lib/mkcinema (the .deb and install.sh) */
static char *installed_path(const char *name, GFileTest test) {
  g_autofree char *exe = g_file_read_link("/proc/self/exe", NULL);
  if (!exe) return NULL;
  g_autofree char *dir = g_path_get_dirname(exe);
  const char *at[] = {".", "../lib/mkcinema", NULL};
  for (int i = 0; at[i]; i++) {
    char *p = g_build_filename(dir, at[i], name, NULL);
    if (g_file_test(p, test)) return p;
    g_free(p);
  }
  return NULL;
}

static char *engine_path(void) { return installed_path("mkp2p", G_FILE_TEST_IS_EXECUTABLE); }

static void reply_all(const char *base, const char *err) {
  for (guint i = 0; eng_waiting && i < eng_waiting->len; i++) {
    WebKitScriptMessageReply *r = g_ptr_array_index(eng_waiting, i);
    if (base) {
      g_autoptr(JSCContext) c = jsc_context_new();
      g_autoptr(JSCValue) v = jsc_value_new_string(c, base);
      webkit_script_message_reply_return_value(r, v);
    } else webkit_script_message_reply_return_error_message(r, err ? err : "the engine did not start");
  }
  if (eng_waiting) g_ptr_array_set_size(eng_waiting, 0);
}

static void engine_stop(void) {
  if (eng) {
    g_output_stream_close(g_subprocess_get_stdin_pipe(eng), NULL, NULL); /* engine deletes its files and exits */
    g_subprocess_wait_async(eng, NULL, NULL, NULL);
    g_clear_object(&eng);
  }
  g_clear_object(&eng_out);
  g_clear_pointer(&eng_base, g_free);
  reply_all(NULL, "the engine stopped");
}

static void engine_line(GObject *src, GAsyncResult *res, gpointer proc) {
  gsize n = 0;
  g_autoptr(GError) e = NULL;
  g_autofree char *line = g_data_input_stream_read_line_finish(G_DATA_INPUT_STREAM(src), res, &n, &e);
  if (proc != eng) return; /* stopped meanwhile */
  if (line && g_str_has_prefix(line, "http://127.0.0.1:")) {
    eng_base = g_strdup(g_strstrip(line));
    reply_all(eng_base, NULL);
    return;
  }
  g_autofree char *msg = g_strdup(line && *line ? (g_str_has_prefix(line, "error: ") ? line + 7 : line) : (e ? e->message : "the engine closed"));
  g_warning("p2p: %s", msg);
  reply_all(NULL, msg);
  engine_stop();
}

static void engine_start(WebKitScriptMessageReply *r) {
  if (eng_base) {
    g_autoptr(JSCContext) c = jsc_context_new();
    g_autoptr(JSCValue) v = jsc_value_new_string(c, eng_base);
    webkit_script_message_reply_return_value(r, v);
    return;
  }
  if (!eng_waiting) eng_waiting = g_ptr_array_new_with_free_func((GDestroyNotify)webkit_script_message_reply_unref);
  g_ptr_array_add(eng_waiting, webkit_script_message_reply_ref(r));
  if (eng) return; /* already starting */
  g_autofree char *bin = engine_path();
  if (!bin) { reply_all(NULL, "the torrent engine is missing from this install"); return; }
  g_autofree char *cache = g_build_filename(g_get_user_cache_dir(), "mkcinema", NULL);
  g_mkdir_with_parents(cache, 0700);
  g_autoptr(GError) e = NULL;
  eng = g_subprocess_new(G_SUBPROCESS_FLAGS_STDIN_PIPE | G_SUBPROCESS_FLAGS_STDOUT_PIPE, &e,
                         bin, "-dir", cache, "-keep", "2", "-reserve-mb", "1024", "-conns", "50", NULL);
  if (!eng) { reply_all(NULL, e->message); return; }
  eng_out = g_data_input_stream_new(g_subprocess_get_stdout_pipe(eng));
  g_data_input_stream_read_line_async(eng_out, G_PRIORITY_DEFAULT, NULL, engine_line, eng);
}

/* ---- Discord status (window.MKDesktop.setPresence) ----
   The same mkp2p program with -discord: it shows "Watching" and the title on the person's Discord profile through the
   Discord app's own local socket, nothing else. Started the first time the page sends a status (only after the person
   turns it on in Settings); each status is one line on its input; closing the input clears it. */
static GSubprocess *dsc;

static void discord_stop(void) {
  if (!dsc) return;
  g_output_stream_close(g_subprocess_get_stdin_pipe(dsc), NULL, NULL);
  g_subprocess_wait_async(dsc, NULL, NULL, NULL);
  g_clear_object(&dsc);
}

static void discord_send(const char *json) {
  if (!dsc) {
    if (!*json) return;
    g_autofree char *bin = engine_path();
    if (!bin) return;
    g_autoptr(GError) e = NULL;
    dsc = g_subprocess_new(G_SUBPROCESS_FLAGS_STDIN_PIPE, &e, bin, "-discord", NULL);
    if (!dsc) { g_warning("discord: %s", e->message); return; }
  }
  g_autofree char *line = g_strdup_printf("%.8000s\n", json);
  g_strdelimit(line, "\r", ' ');
  for (char *c = line; c[0] && c[1]; c++) if (*c == '\n') *c = ' ';
  if (!g_output_stream_write_all(g_subprocess_get_stdin_pipe(dsc), line, strlen(line), NULL, NULL, NULL)) discord_stop(); /* it closed: start again next time */
}

/* ---- Request filter ----
   The same blocked-domain list as MKCinema's other apps (blocklist/blocklist.txt, with blocklist/keep.txt always
   allowed), turned into WebKit content rule lists when the app is packaged (tools/blocklist/webkit_rules.py writes
   rules/blocklist-N.json and rules/blocklist.id). WebKit compiles each list once into the cache folder and later starts
   load the compiled copy. Requests to a listed domain or any of its subdomains are not made, from the page or from
   any frame in it. localStorage 'mkc:guardOff' = '1' on MKCinema's page turns the filter and the guard below off. */
static WebKitUserContentManager *ucm;
static WebKitUserContentFilterStore *fstore;
static GPtrArray *filters; /* WebKitUserContentFilter*, the lists in use */
static char **filter_ids, *rules_dir;
static int filters_due, filters_compiling, filters_compiled, filters_failed;
static gint64 filters_t0;
static gboolean guard_off, guard_legacy;
static void filters_done(void);

static void filter_add(WebKitUserContentFilter *f) {
  g_ptr_array_add(filters, f);
  if (!guard_off) webkit_user_content_manager_add_filter(ucm, f);
}

static void filter_saved(GObject *st, GAsyncResult *res, gpointer n) {
  g_autoptr(GError) e = NULL;
  WebKitUserContentFilter *f = webkit_user_content_filter_store_save_finish(WEBKIT_USER_CONTENT_FILTER_STORE(st), res, &e);
  if (f) { filters_compiled++; filter_add(f); }
  else { filters_failed++; g_warning("request filter: list %d: %s", GPOINTER_TO_INT(n), e->message); }
  filters_done();
}

static void filter_loaded(GObject *st, GAsyncResult *res, gpointer n) {
  WebKitUserContentFilter *f = webkit_user_content_filter_store_load_finish(WEBKIT_USER_CONTENT_FILTER_STORE(st), res, NULL);
  if (f) { filter_add(f); filters_done(); return; }
  filters_compiling++;
  /* not compiled yet (first start, or the list changed): compile it now */
  g_autofree char *name = g_strdup_printf("blocklist-%d.json", GPOINTER_TO_INT(n));
  g_autofree char *path = g_build_filename(rules_dir, name, NULL);
  g_autoptr(GFile) file = g_file_new_for_path(path);
  webkit_user_content_filter_store_save_from_file(fstore, filter_ids[GPOINTER_TO_INT(n)], file, NULL, filter_saved, n);
}

/* compiled lists from earlier versions of the list are deleted */
static void filter_old(GObject *st, GAsyncResult *res, gpointer x) {
  g_auto(GStrv) have = webkit_user_content_filter_store_fetch_identifiers_finish(WEBKIT_USER_CONTENT_FILTER_STORE(st), res);
  for (int i = 0; have && have[i]; i++)
    if (g_str_has_prefix(have[i], "mkc-block-") && !g_strv_contains((const char *const *)filter_ids, have[i]))
      webkit_user_content_filter_store_remove(fstore, have[i], NULL, NULL, NULL);
}

static void (*filters_then)(void);
static void filters_done(void) {
  if (--filters_due > 0) return;
  g_message("request filter: %u lists ready in %" G_GINT64_FORMAT " ms (%d compiled now%s)", filters->len,
            (g_get_monotonic_time() - filters_t0) / 1000, filters_compiled, filters_failed ? ", some failed" : "");
  webkit_user_content_filter_store_fetch_identifiers(fstore, NULL, filter_old, NULL);
  if (filters_then) filters_then();
  filters_then = NULL;
}

/* starts loading the lists; then() runs once they are in place (or right away when there are none) */
static void filters_start(void (*then)(void)) {
  filters = g_ptr_array_new_with_free_func((GDestroyNotify)webkit_user_content_filter_unref);
  filters_then = then;
  g_autofree char *idfile = NULL, *text = NULL;
  rules_dir = g_strdup(g_getenv("MKC_RULES"));
  if (!rules_dir) rules_dir = installed_path("rules", G_FILE_TEST_IS_DIR);
  if (rules_dir) idfile = g_build_filename(rules_dir, "blocklist.id", NULL);
  if (!idfile || !g_file_get_contents(idfile, &text, NULL, NULL)) {
    g_warning("request filter: no rules folder next to the app, nothing is filtered");
    filter_ids = g_new0(char *, 1);
    filters_then = NULL; then(); return;
  }
  filter_ids = g_strsplit_set(g_strstrip(text), "\n", -1);
  g_autofree char *store = g_build_filename(g_get_user_cache_dir(), "mkcinema", "filters", NULL);
  fstore = webkit_user_content_filter_store_new(store);
  filters_t0 = g_get_monotonic_time();
  filters_due = g_strv_length(filter_ids);
  for (int i = 0; filter_ids[i]; i++) webkit_user_content_filter_store_load(fstore, filter_ids[i], NULL, filter_loaded, GINT_TO_POINTER(i));
}

/* ---- Pop-ups and moves away from MKCinema ----
   A pop-up, a link to another site or an outside app (magnet:, stremio:) opens only when MKCinema's own page asked
   for it: its script (GUARD_JS, top page only) tells the app about window.open calls, link clicks and, where WebKit
   has the Navigation API, the page's own moves, a moment before they happen. A frame inside the page (a player, an
   ad) can't do that, so what it opens or where it sends the window is dropped. Without the Navigation API the page's
   moves to other sites keep the old behaviour (they open in the browser). */
static GHashTable *asked; /* origin (or whole address for other schemes) -> until, monotonic us */
static guint stopped;

static char *ask_key(const char *uri) {
  g_autoptr(GUri) u = g_uri_parse(uri, G_URI_FLAGS_NONE, NULL);
  if (u && g_uri_get_host(u) && *g_uri_get_host(u))
    return g_ascii_strdown(g_strdup_printf("%s://%s:%d", g_uri_get_scheme(u), g_uri_get_host(u), g_uri_get_port(u)), -1);
  return g_strdup(uri);
}

static void page_asks(const char *uri) {
  if (!*uri) return;
  if (!asked) asked = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, NULL);
  g_hash_table_insert(asked, ask_key(uri), GSIZE_TO_POINTER((gsize)(g_get_monotonic_time() + 4 * G_USEC_PER_SEC)));
}

static gboolean page_asked(const char *uri) {
  if (!asked) return FALSE;
  g_autofree char *k = ask_key(uri);
  gpointer until = g_hash_table_lookup(asked, k);
  return until && (gint64)GPOINTER_TO_SIZE(until) > g_get_monotonic_time();
}

#define GUARD_JS \
  "var ask=function(u){try{u=new URL(String(u==null?'':u),location.href).href;h.postMessage(K+':out:'+u).catch(function(){});}catch(x){}};" \
  "var op=window.open;window.open=function(u){ask(u);return op.apply(window,arguments);};" \
  "document.addEventListener('click',function(e){var a=e.target;while(a&&a.nodeName!=='A'&&a.nodeName!=='AREA')a=a.parentNode;if(a&&a.href)ask(a.href);},true);" \
  "var nav=!!(window.navigation&&window.navigation.addEventListener);" \
  "if(nav)window.navigation.addEventListener('navigate',function(e){ask(e.destination&&e.destination.url);});" \
  "var off=false;try{off=localStorage.getItem('mkc:guardOff')==='1';}catch(x){}" \
  "h.postMessage(K+':guard:'+(nav?'nav':'legacy')+(off?':off':'')).catch(function(){});"

static void guard_set(const char *how) {
  gboolean off = g_str_has_suffix(how, ":off"), legacy = g_str_has_prefix(how, "legacy");
  static gboolean told;
  if (!told || legacy != guard_legacy) g_message("guard: on, %s", legacy ? "the page's own moves can't be told apart (no Navigation API)" : "the page reports its own moves");
  told = TRUE;
  guard_legacy = legacy;
  if (off == guard_off) return;
  guard_off = off;
  if (off) webkit_user_content_manager_remove_all_filters(ucm);
  else for (guint i = 0; filters && i < filters->len; i++) webkit_user_content_manager_add_filter(ucm, g_ptr_array_index(filters, i));
  g_message("request filter and guard %s", off ? "off (mkc:guardOff)" : "on");
}

static void open_external(const char *uri);
typedef struct { char *uri; WebKitWebView *view; gboolean legacy_ok; } Held;

/* a moment later (the page's word travels separately), opens what the page asked for and drops the rest */
static gboolean held_check(gpointer p) {
  Held *h = p;
  if (guard_off || page_asked(h->uri) || (h->legacy_ok && guard_legacy)) {
    if (h->view) webkit_web_view_load_uri(h->view, h->uri); /* MKCinema's own page in a pop-up: on_load moves app.mkcinema.app to HOME */
    else open_external(h->uri);
  } else {
    g_autoptr(GUri) u = g_uri_parse(h->uri, G_URI_FLAGS_NONE, NULL);
    stopped++;
    g_message("guard: stopped %s (%u so far)", u && g_uri_get_host(u) ? g_uri_get_host(u) : g_uri_peek_scheme(h->uri), stopped);
  }
  g_free(h->uri); g_clear_object(&h->view); g_free(h);
  return G_SOURCE_REMOVE;
}

static void hold(const char *uri, WebKitWebView *view, gboolean legacy_ok) {
  Held *h = g_new0(Held, 1);
  h->uri = g_strdup(uri); h->view = view ? g_object_ref(view) : NULL; h->legacy_ok = legacy_ok;
  g_timeout_add(page_asked(uri) || guard_off ? 0 : 400, held_check, h);
}

/* window.webkit.messageHandlers.mkd.postMessage('<key>:p2p-start' | '<key>:p2p-stop' | '<key>:presence:<json>')
   returns a promise */
static gboolean on_desktop(WebKitUserContentManager *m, JSCValue *msg, WebKitScriptMessageReply *r, gpointer view) {
  g_autofree char *raw = jsc_value_is_string(msg) ? jsc_value_to_string(msg) : NULL;
  gsize kl = strlen(bridge_key);
  if (!raw || !page_is_ours || strncmp(raw, bridge_key, kl) || raw[kl] != ':') {
    webkit_script_message_reply_return_error_message(r, "not allowed on this page");
    return TRUE;
  }
  const char *cmd = raw + kl + 1;
  if (!g_strcmp0(cmd, "p2p-start")) { engine_start(r); return TRUE; }
  if (!g_strcmp0(cmd, "p2p-stop")) engine_stop();
  if (g_str_has_prefix(cmd, "presence:")) discord_send(cmd + 9);
  if (g_str_has_prefix(cmd, "out:")) page_asks(cmd + 4);
  if (g_str_has_prefix(cmd, "guard:")) guard_set(cmd + 6);
  g_autoptr(JSCContext) c = jsc_context_new();
  g_autoptr(JSCValue) v = jsc_value_new_null(c);
  webkit_script_message_reply_return_value(r, v);
  return TRUE;
}

static void add_desktop(WebKitUserContentManager *m, WebKitWebView *view) {
  g_autofree char *bin = engine_path();
  for (int i = 0; i < 4; i++) g_snprintf(bridge_key + i * 8, 9, "%08x", g_random_int());
  g_autofree char *p2p = bin ? g_strdup_printf("d.p2p={start:function(){return h.postMessage('%s:p2p-start')},stop:function(){return h.postMessage('%s:p2p-stop')}};"
                                                 "d.setPresence=function(a){return h.postMessage('%s:presence:'+(a?JSON.stringify(a):''))};", bridge_key, bridge_key, bridge_key) : g_strdup("");
  g_autofree char *js = g_strdup_printf(
    "(function(){if(location.protocol!=='https:'||(location.hostname!=='" HOST "'&&location.hostname!=='" HOST2 "'))return;var h=window.webkit.messageHandlers.mkd;"
    "var d={platform:'linux',version:'" VERSION "'};"
    "%s window.MKDesktop=d;var K='%s';" GUARD_JS "})();", p2p, bridge_key);
  WebKitUserScript *s = webkit_user_script_new(js, WEBKIT_USER_CONTENT_INJECT_TOP_FRAME, WEBKIT_USER_SCRIPT_INJECT_AT_DOCUMENT_START, NULL, NULL);
  webkit_user_content_manager_add_script(m, s);
  webkit_user_script_unref(s);
  g_signal_connect(m, "script-message-with-reply-received::mkd", G_CALLBACK(on_desktop), view);
  webkit_user_content_manager_register_script_message_handler_with_reply(m, "mkd", NULL);
}

static gboolean selftest; /* MKC_SELFTEST=1: see selftest_run */
static void selftest_run(WebKitWebView *v);
static void open_external(const char *uri) {
  if (selftest) { g_message("selftest: opened outside %s", uri); return; }
  g_autofree char *scheme = g_uri_parse_scheme(uri);
  gboolean ok = FALSE;
  for (int i = 0; scheme && outside_schemes[i]; i++) if (!g_ascii_strcasecmp(scheme, outside_schemes[i])) ok = TRUE;
  if (!ok) { g_warning("not opening a %s: link", scheme ? scheme : "(no scheme)"); return; }
  GError *e = NULL;
  if (!g_app_info_launch_default_for_uri(uri, NULL, &e)) { g_warning("open %s: %s", uri, e->message); g_clear_error(&e); }
}

static gboolean is_ours(const char *uri) {
  g_autoptr(GUri) u = g_uri_parse(uri, G_URI_FLAGS_NONE, NULL);
  if (!u) return FALSE;
  const char *s = g_uri_get_scheme(u), *h = g_uri_get_host(u);
  if (!g_strcmp0(s, "about") || !g_strcmp0(s, "blob") || !g_strcmp0(s, "data")) return TRUE;
  return (!g_strcmp0(s, "https") || !g_strcmp0(s, "http")) && app_host(h);
}

/* the same address on HOME's host, over https */
static char *at_home(GUri *u) {
  return g_uri_join(G_URI_FLAGS_NONE, "https", NULL, HOST, -1, g_uri_get_path(u), g_uri_get_query(u), g_uri_get_fragment(u));
}

static gboolean load_home_later(gpointer view) {
  const char *to = g_object_get_data(G_OBJECT(view), "mkc-home");
  if (to) webkit_web_view_load_uri(WEBKIT_WEB_VIEW(view), to);
  g_object_set_data(G_OBJECT(view), "mkc-home", NULL);
  return G_SOURCE_REMOVE;
}

/* MyAnimeList sign-in opens in the window on purpose (it can only send people back to mkcinema.pages.dev). */
static gboolean sign_in_host(const char *h) { return h && (!g_ascii_strcasecmp(h, "myanimelist.net") || g_str_has_suffix(h, ".myanimelist.net")); }

/* Top-level page loads: MKCinema pages and a sign-in hop stay in the window; any other site opens in the browser
   instead and the current page stays. (Load events are only sent for the window's main page, never for frames.) */
static gboolean in_app = TRUE;
static void on_load(WebKitWebView *v, WebKitLoadEvent ev, gpointer x) {
  const char *uri = webkit_web_view_get_uri(v);
  if (ev == WEBKIT_LOAD_COMMITTED) { page_is_ours = app_page(uri); return; }
  if (ev == WEBKIT_LOAD_FINISHED && selftest && page_is_ours && strstr(uri, "/privacy")) selftest_run(v);
  if (ev != WEBKIT_LOAD_STARTED && ev != WEBKIT_LOAD_REDIRECTED) return;
  if (!uri || !(g_str_has_prefix(uri, "http:") || g_str_has_prefix(uri, "https:"))) return;
  g_autoptr(GUri) u = g_uri_parse(uri, G_URI_FLAGS_NONE, NULL);
  const char *h = u ? g_uri_get_host(u) : NULL;
  if (app_host(h)) {
    in_app = TRUE;
    if (g_ascii_strcasecmp(h, HOST)) { /* app.mkcinema.app links open on the app's own origin, where the user is signed in */
      webkit_web_view_stop_loading(v);
      g_object_set_data_full(G_OBJECT(v), "mkc-home", at_home(u), g_free);
      g_idle_add(load_home_later, v);
    }
    return;
  }
  if (!in_app || sign_in_host(h)) { in_app = FALSE; return; }
  webkit_web_view_stop_loading(v);
  if (ev == WEBKIT_LOAD_REDIRECTED) { /* an MKCinema address sent the window elsewhere: never followed */
    if (guard_off) open_external(uri);
    else { stopped++; g_message("guard: stopped a redirect to %s", h ? h : "?"); }
    return;
  }
  hold(uri, NULL, TRUE); /* opens in the browser if MKCinema's page asked (or WebKit can't tell) */
}

/* MKCinema pages stay in the window; players (vlc:// and similar), stores and other sites open in their own apps. */
static gboolean on_policy(WebKitWebView *v, WebKitPolicyDecision *d, WebKitPolicyDecisionType t, gpointer x) {
  if (t != WEBKIT_POLICY_DECISION_TYPE_NAVIGATION_ACTION && t != WEBKIT_POLICY_DECISION_TYPE_NEW_WINDOW_ACTION) return FALSE;
  WebKitNavigationAction *a = webkit_navigation_policy_decision_get_navigation_action(WEBKIT_NAVIGATION_POLICY_DECISION(d));
  const char *uri = webkit_uri_request_get_uri(webkit_navigation_action_get_request(a));
  if (!uri) return FALSE;
  gboolean web = g_str_has_prefix(uri, "http:") || g_str_has_prefix(uri, "https:");
  if (t == WEBKIT_POLICY_DECISION_TYPE_NEW_WINDOW_ACTION || !web) {
    g_autoptr(GUri) u = g_uri_parse(uri, G_URI_FLAGS_NONE, NULL);
    const char *s = u ? g_uri_get_scheme(u) : NULL;
    gboolean blank = !g_strcmp0(s, "about") || !g_strcmp0(s, "blob") || !g_strcmp0(s, "data") || !g_strcmp0(s, "javascript");
    /* pop-ups: only what MKCinema's page opened; outside apps (magnet:, stremio:): only from the page too, except
       that without the Navigation API the page's own moves can't be told apart (old behaviour) */
    if (!blank) hold(uri, is_ours(uri) && t == WEBKIT_POLICY_DECISION_TYPE_NEW_WINDOW_ACTION ? v : NULL, t != WEBKIT_POLICY_DECISION_TYPE_NEW_WINDOW_ACTION);
    webkit_policy_decision_ignore(d);
    return TRUE;
  }
  return FALSE;
}

/* window.open: never a second window; what the page asked for opens (outside, or in this window for MKCinema's pages) */
static GtkWidget *on_create(WebKitWebView *v, WebKitNavigationAction *a, gpointer x) {
  const char *uri = webkit_uri_request_get_uri(webkit_navigation_action_get_request(a));
  g_autoptr(GUri) u = uri ? g_uri_parse(uri, G_URI_FLAGS_NONE, NULL) : NULL;
  const char *s = u ? g_uri_get_scheme(u) : NULL;
  if (s && g_strcmp0(s, "about") && g_strcmp0(s, "blob") && g_strcmp0(s, "data") && g_strcmp0(s, "javascript")) hold(uri, is_ours(uri) ? v : NULL, FALSE);
  return NULL;
}

static gboolean on_permission(WebKitWebView *v, WebKitPermissionRequest *r, gpointer x) {
  /* voice search: the microphone only for MKCinema's own page */
  if (WEBKIT_IS_USER_MEDIA_PERMISSION_REQUEST(r) && page_is_ours && webkit_user_media_permission_is_for_audio_device(WEBKIT_USER_MEDIA_PERMISSION_REQUEST(r))
      && !webkit_user_media_permission_is_for_video_device(WEBKIT_USER_MEDIA_PERMISSION_REQUEST(r))) webkit_permission_request_allow(r);
  else if (WEBKIT_IS_NOTIFICATION_PERMISSION_REQUEST(r) || WEBKIT_IS_USER_MEDIA_PERMISSION_REQUEST(r)) webkit_permission_request_deny(r);
  else return FALSE;
  return TRUE;
}

static gboolean on_failed(WebKitWebView *v, WebKitLoadEvent ev, char *uri, GError *e, gpointer x) {
  if (g_error_matches(e, WEBKIT_NETWORK_ERROR, WEBKIT_NETWORK_ERROR_CANCELLED) || g_error_matches(e, WEBKIT_POLICY_ERROR, WEBKIT_POLICY_ERROR_FRAME_LOAD_INTERRUPTED_BY_POLICY_CHANGE)) return FALSE;
  webkit_web_view_load_alternate_html(v,
    "<!doctype html><body style='margin:0;min-height:100vh;display:grid;place-items:center;background:#000;color:#f2f2f3;font:16px system-ui;text-align:center'>"
    "<div><div style='font:500 32px Georgia,serif;margin-bottom:10px'>You're offline</div>"
    "<div style='color:#bdbdc5;margin-bottom:26px'>MKCinema needs a connection to load. Check your network, then try again.</div>"
    "<a href='" HOME "' style='display:inline-block;padding:14px 26px;border-radius:999px;background:#e9e6de;color:#0b0b0c;font-weight:600;text-decoration:none'>Try again</a></div>",
    uri, NULL);
  return TRUE;
}

static gboolean on_key(GtkWidget *w, GdkEventKey *k, WebKitWebView *v) {
  if ((k->state & GDK_CONTROL_MASK) && k->keyval == GDK_KEY_q) { gtk_widget_destroy(w); return TRUE; }
  if (k->keyval == GDK_KEY_F5 || ((k->state & GDK_CONTROL_MASK) && k->keyval == GDK_KEY_r)) { webkit_web_view_reload(v); return TRUE; }
  if ((k->state & GDK_MOD1_MASK) && k->keyval == GDK_KEY_Left && webkit_web_view_can_go_back(v)) { webkit_web_view_go_back(v); return TRUE; }
  return FALSE;
}

/* ---- MKC_SELFTEST=1 (the Linux launch test): the request filter and the guard, on MKCinema's privacy page ----
   A YouTube frame (other site) tries a pop-up, an outside-app link and moving the window: all must be dropped. The
   page itself opens another site (must open outside) and one of its own pages (must open in the window). Requests:
   a listed domain must fail, an unlisted one and TMDB must answer. Prints "selftest: PASS" or "selftest: FAIL ..." and
   quits with 0 or 1. */
#define SELFTEST_FRAME_JS \
  "setTimeout(function(){try{window.open('https://example.org/mkc-frame-popup');}catch(e){}" \
  "var a=document.createElement('a');a.href='magnet:?xt=urn:btih:mkcselftest';document.body.appendChild(a);a.click();" \
  "setTimeout(function(){try{top.location.href='https://example.net/mkc-frame-top';}catch(e){}},800);},1500);"
#define SELFTEST_PAGE_JS \
  "var r={};var get=function(u){return fetch(u,{mode:'no-cors',cache:'no-store'}).then(function(x){return x.type==='opaque'?'loaded':x.status;},function(){return 'blocked';});};" \
  "r.popads=await get('https://popads.net/');r.doubleverify=await get('https://cdn.doubleverify.com/');r.control=await get('https://example.com/');" \
  "r.tmdb=await fetch('https://api.themoviedb.org/3/configuration').then(function(x){return x.status;},function(){return 'blocked';});" \
  "var f=document.createElement('iframe');f.src='https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ';f.width=480;f.height=270;document.body.appendChild(f);" \
  "await new Promise(function(ok){setTimeout(ok,6000);});r.still=location.pathname;" \
  "window.open('https://example.com/mkc-page-popup');await new Promise(function(ok){setTimeout(ok,1500);});" \
  "return JSON.stringify(r);"
static GString *selftest_log;
static void selftest_msg(const char *d, GLogLevelFlags l, const char *m, gpointer x) {
  if (selftest_log) g_string_append_printf(selftest_log, "%s\n", m);
  g_log_default_handler(d, l, m, x);
}
static gboolean selftest_end(gpointer v) {
  const char *uri = webkit_web_view_get_uri(v), *log = selftest_log->str;
  const char *bad = !strstr(log, "lists ready") || strstr(log, "some failed") ? "lists not loaded"
    : !strstr(log, "\"popads\":\"blocked\"") ? "popads.net loaded" : !strstr(log, "\"doubleverify\":\"blocked\"") ? "doubleverify loaded"
    : !strstr(log, "\"control\":\"loaded\"") ? "example.com did not load" : !strstr(log, "\"tmdb\":401") && !strstr(log, "\"tmdb\":200") ? "TMDB did not answer"
    : strstr(log, "opened outside https://example.org") ? "the frame's pop-up opened" : strstr(log, "opened outside magnet:") ? "the frame's magnet: link opened"
    : strstr(log, "example.net") && !strstr(log, "stopped example.net") && strstr(log, "opened outside https://example.net") ? "the frame moved the window"
    : !strstr(log, "\"still\":\"/privacy\"") ? "the page was moved away"
    : !strstr(log, "opened outside https://example.com/mkc-page-popup") ? "the page's own pop-up did not open"
    : !uri || !strstr(uri, "/status") ? "the page's own MKCinema pop-up did not open in the window" : NULL;
  if (bad) g_message("selftest: FAIL %s", bad); else g_message("selftest: PASS");
  exit(bad ? 1 : 0);
  return G_SOURCE_REMOVE;
}
static void selftest_done(GObject *v, GAsyncResult *res, gpointer x) {
  g_autoptr(GError) e = NULL;
  g_autoptr(JSCValue) r = webkit_web_view_call_async_javascript_function_finish(WEBKIT_WEB_VIEW(v), res, &e);
  g_autofree char *j = r ? jsc_value_to_string(r) : NULL;
  g_message("selftest: %s", j ? j : e->message);
  /* then the page opens one of its own pages: it must replace the privacy page in the window */
  webkit_web_view_evaluate_javascript(WEBKIT_WEB_VIEW(v), "window.open(location.origin+'/status')", -1, NULL, NULL, NULL, NULL, NULL);
  g_timeout_add_seconds(5, selftest_end, v);
}
static gboolean selftest_later(gpointer v) { selftest_run(v); return G_SOURCE_REMOVE; }
static void selftest_run(WebKitWebView *v) {
  static gboolean ran;
  if (ran) return;
  if (filters_due > 0) { g_timeout_add(500, selftest_later, v); return; } /* lists still compiling */
  ran = TRUE;
  webkit_web_view_call_async_javascript_function(v, SELFTEST_PAGE_JS, -1, NULL, NULL, NULL, NULL, selftest_done, NULL);
}

static WebKitWebView *main_view;
static gboolean first_loaded;
static void load_first(void) {
  if (first_loaded) return;
  first_loaded = TRUE;
  webkit_web_view_load_uri(main_view, selftest ? HOME "privacy" : HOME);
}
/* the lists usually load in a few ms; compiling them (first start after an install or a list update) takes a few
   seconds, and the first page waits up to 10 s for that so it never starts unfiltered */
static gboolean load_first_late(gpointer x) {
  if (!x && filters_compiling && filters_due > 0) { g_timeout_add_seconds(7, load_first_late, GINT_TO_POINTER(1)); return G_SOURCE_REMOVE; }
  load_first();
  return G_SOURCE_REMOVE;
}

static void activate(GtkApplication *app, gpointer x) {
  GList *ws = gtk_application_get_windows(app);
  if (ws) { gtk_window_present(GTK_WINDOW(ws->data)); return; }
  g_autofree char *data = g_build_filename(g_get_user_data_dir(), "mkcinema", NULL);
  g_autofree char *cache = g_build_filename(g_get_user_cache_dir(), "mkcinema", NULL);
  g_autofree char *cookies = g_build_filename(data, "cookies.sqlite", NULL);
  WebKitWebsiteDataManager *dm = webkit_website_data_manager_new("base-data-directory", data, "base-cache-directory", cache, NULL);
  WebKitWebContext *ctx = webkit_web_context_new_with_website_data_manager(dm);
  WebKitCookieManager *cm = webkit_web_context_get_cookie_manager(ctx);
  g_mkdir_with_parents(data, 0700);
  webkit_cookie_manager_set_persistent_storage(cm, cookies, WEBKIT_COOKIE_PERSISTENT_STORAGE_SQLITE);
  webkit_cookie_manager_set_accept_policy(cm, WEBKIT_COOKIE_POLICY_ACCEPT_ALWAYS);

  ucm = webkit_user_content_manager_new();
  WebKitWebView *v = WEBKIT_WEB_VIEW(g_object_new(WEBKIT_TYPE_WEB_VIEW, "web-context", ctx, "user-content-manager", ucm, NULL));
  add_desktop(ucm, v);
  if (selftest) {
    const char *only[] = {"https://www.youtube-nocookie.com/*", NULL};
    WebKitUserScript *fs = webkit_user_script_new(SELFTEST_FRAME_JS, WEBKIT_USER_CONTENT_INJECT_ALL_FRAMES, WEBKIT_USER_SCRIPT_INJECT_AT_DOCUMENT_END, only, NULL);
    webkit_user_content_manager_add_script(ucm, fs);
    webkit_user_script_unref(fs);
  }
  WebKitSettings *s = webkit_web_view_get_settings(v);
  webkit_settings_set_media_playback_requires_user_gesture(s, FALSE);
  webkit_settings_set_enable_fullscreen(s, TRUE);
  webkit_settings_set_enable_media_stream(s, TRUE);
  webkit_settings_set_enable_webaudio(s, TRUE);
  webkit_settings_set_javascript_can_open_windows_automatically(s, TRUE);
  webkit_settings_set_hardware_acceleration_policy(s, WEBKIT_HARDWARE_ACCELERATION_POLICY_ALWAYS);
  g_autofree char *ua = g_strconcat(webkit_settings_get_user_agent(s), " MKCinemaLinux/" VERSION, NULL);
  webkit_settings_set_user_agent(s, ua);
  GdkRGBA black = {0, 0, 0, 1};
  webkit_web_view_set_background_color(v, &black);

  GtkWidget *win = gtk_application_window_new(app);
  gtk_window_set_title(GTK_WINDOW(win), "MKCinema");
  gtk_window_set_default_size(GTK_WINDOW(win), 1440, 900);
  gtk_window_set_icon_name(GTK_WINDOW(win), "mkcinema");
  gtk_container_add(GTK_CONTAINER(win), GTK_WIDGET(v));
  g_signal_connect(v, "decide-policy", G_CALLBACK(on_policy), NULL);
  g_signal_connect(v, "create", G_CALLBACK(on_create), NULL);
  g_signal_connect(v, "permission-request", G_CALLBACK(on_permission), NULL);
  g_signal_connect(v, "load-failed", G_CALLBACK(on_failed), NULL);
  g_signal_connect(v, "load-changed", G_CALLBACK(on_load), NULL);
  g_signal_connect(win, "key-press-event", G_CALLBACK(on_key), v);
  main_view = v;
  filters_start(load_first); /* the first page waits for the lists (see load_first_late) */
  g_timeout_add_seconds(3, load_first_late, NULL);
  gtk_widget_show_all(win);
}

int main(int argc, char **argv) {
  g_set_prgname("mkcinema");
  selftest = !g_strcmp0(g_getenv("MKC_SELFTEST"), "1");
  if (selftest) { selftest_log = g_string_new(NULL); g_log_set_default_handler(selftest_msg, NULL); }
  signal(SIGPIPE, SIG_IGN); /* a helper that has quit must not take the app down with it */
  GtkApplication *app = gtk_application_new("dev.pages.mkcinema", G_APPLICATION_DEFAULT_FLAGS);
  g_signal_connect(app, "activate", G_CALLBACK(activate), NULL);
  int r = g_application_run(G_APPLICATION(app), argc, argv);
  engine_stop();
  discord_stop();
  g_object_unref(app);
  return r;
}
