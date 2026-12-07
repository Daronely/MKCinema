package com.mkcinema.app;

import android.Manifest;
import android.app.Activity;
import android.app.UiModeManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.IntentFilter;
import android.os.Environment;
import android.provider.Settings;
import android.app.PictureInPictureParams;
import android.util.Rational;
import android.database.Cursor;
import android.content.pm.PackageInfo;
import android.content.pm.Signature;
import android.os.ParcelFileDescriptor;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.WebResourceResponse;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.json.JSONObject;

/** MKCinema for Android, Android TV, Google TV and Fire TV: the web app in a full-screen WebView, with hand-off to VLC and other players. */
public class MainActivity extends Activity {
    static final String HOME = "https://mkcinema.pages.dev/";
    static final String HOST = "mkcinema.pages.dev";
    /** 1.8.1: the web app's homes. Pages on these get the MKAndroid bridge; links to them (and to mkcinema.app's front
        page) open in the app on HOST, where the sign-in and settings live. */
    static final String[] APP_HOSTS = { HOST, "app.mkcinema.app" };
    static final Set<String> APP_ORIGINS = new HashSet<>(Arrays.asList("https://" + HOST, "https://app.mkcinema.app"));
    static final int REQ_FILE = 1, REQ_MIC = 2, REQ_VOICE = 3, REQ_VOICE_MIC = 4, REQ_PLAY = 5, REQ_NOTIFY = 6, REQ_MIRROR = 7, REQ_MIRROR_MIC = 8, REQ_LAN = 9;
    // must equal versionName in AndroidManifest.xml (build.sh stops the build when it does not)
    static final String VER = "1.19.6";
    /** YouTube apps for TVs first (Fire TV, Android TV, Google TV), then the phone app. */
    static final String[] YT_APPS = { "com.amazon.firetv.youtube", "com.google.android.youtube.tv", "com.google.android.youtube.googletv", "com.google.android.youtube" };

    WebView web;
    /** 1.15.0: MKCinema Player under the page, made on first use */
    volatile UnderPlayer under;
    /** 1.6.1: the page's renderer was stopped while MKCinema was hidden (see onRenderProcessGone) */
    boolean webDead, resumed;
    /* 1.13.1: a result for the page (TV player closed, Google sign-in came back) waits until the page can take it.
       After Android rebuilt the page to free memory, the call used to reach a page that was still loading and was lost. */
    boolean pageReady;
    final ArrayList<String[]> pagePending = new ArrayList<>();
    void callPage(String fn, String call, String fallback) {
        if (webDead || !pageReady) { pagePending.add(new String[] { fn, call, fallback }); return; }
        deliver(fn, call, fallback, 24);
    }
    void deliver(String fn, String call, String fallback, int tries) {
        final WebView w = web;
        w.evaluateJavascript("(function(){if(window." + fn + "){" + call + ";return 1}return 0})()", (r) -> {
            if ("1".equals(r) || w != web) return;
            if (tries > 0) w.postDelayed(() -> { if (w == web) deliver(fn, call, fallback, tries - 1); }, 500);
            else if (fallback != null) w.evaluateJavascript(fallback, null);
        });
    }
    String lastUrl;
    long goneAt;
    FrameLayout root;
    View customView;
    WebChromeClient.CustomViewCallback customCb;
    ValueCallback<Uri[]> fileCb;
    PermissionRequest pendingPerm;
    String[] pendingWant;
    boolean tv;
    /** 1.17.13: phones draw edge to edge, into the camera cutout and under the status and navigation bars */
    boolean e2e;
    /** Phone picture-in-picture (1.2.6): the page reports when a film plays, and its shape */
    volatile boolean pipPlaying; volatile int pipW = 16, pipH = 9; boolean wasPip;
    volatile String pageHost = "";
    /** 1.8.1: a random key only MKCinema's own page gets (see BRIDGE_JS); every bridge call must carry it, so frames
        from other sites inside the page (trailers, ads) can't use the bridge. New for every WebView. */
    volatile String key = "";
    /** the key reaches the page before its scripts run (androidx.webkit document-start script), or only after it loads */
    boolean docStart;
    /** TV_JS runs once per page load */
    boolean tvJsDone;
    SpeechRecognizer recognizer;
    String voiceLang;

    /** 1.12.0: the open MKCinema screen, so services (AirPlay) can answer the page */
    static volatile MainActivity liveAct;
    static void toPage(String code) { MainActivity a = liveAct; if (a != null && a.web != null) a.js(code); }
    /** 1.16.0: screen mirroring events (offer, candidates, state) for the page, which carries them to the other screen */
    static void mirrorEvent(String json) { toPage("window.MKMirrorNative&&MKMirrorNative.ev(" + JSONObject.quote(json) + ")"); }
    /** 1.16.0: Android's "start recording or casting?" question; the sound question comes first when it is still open */
    void mirrorAsk() {
        try {
            android.media.projection.MediaProjectionManager m = (android.media.projection.MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
            startActivityForResult(m.createScreenCaptureIntent(), REQ_MIRROR);
        } catch (Exception e) { mirrorEvent("{\"t\":\"error\",\"why\":\"no screen capture on this device\"}"); }
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Crashes.install(this); // 1.17.19: a force close is counted next time (see Crashes)
        liveAct = this;
        // test builds only (built with --debug-mode): the emulator test drives the page through WebView debugging
        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
        UiModeManager ui = (UiModeManager) getSystemService(UI_MODE_SERVICE);
        tv = (ui != null && ui.getCurrentModeType() == Configuration.UI_MODE_TYPE_TELEVISION)
                || getPackageManager().hasSystemFeature("android.software.leanback")
                || getPackageManager().hasSystemFeature("amazon.hardware.fire_tv");
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        setContentView(root);
        e2e = !tv && Build.VERSION.SDK_INT >= 30 && webViewMajor() >= 144;
        if (e2e) edgeToEdge();
        // 1.19.6: the request filter's list (assets/blocklist.txt) is read before this, when the process starts (UpdateFiles)
        Iptv.load(this); // 1.10.0: the TV servers the person added (Live TV › Add playlist)
        PrivateDns.boot(getApplicationContext()); // 1.17.20: Private DNS, before the page's first request
        buildWeb();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (!tv) SmoothScreen.apply(this); // 1.19.4 Smooth screen, before the page draws
        if (tv) TvWake.listen(this); // 1.18.1: Live TV channel when the TV wakes (only when the person turned it on)

        if (b != null) web.restoreState(b);
        else if (debugTest() != null) { web.loadUrl("about:blank"); if (getIntent().getBooleanExtra("underTestTv", false)) UnderPlayer.selfTestTv(this, debugTest()); else UnderPlayer.selfTest(this, debugTest()); } // emulator test only
        else web.loadUrl(startUrl(getIntent()));
        if (b == null) channelLink(getIntent()); // 1.18.1: opened by a channel button or shortcut
    }

    /** test builds only (debuggable): the emulator test's film for UnderPlayer.selfTest, or null */
    String debugTest() {
        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) == 0 || getIntent() == null) return null;
        String u = getIntent().getStringExtra("underTest"); return UnderPlayer.webUrl(u) ? u : null;
    }

    /** Creates and sets up the page's WebView (also used to rebuild it after its renderer was stopped). */
    void buildWeb() {
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        // No native scrollbars or edge glow: the WebView flashed a white bar down the right edge at start-up on TVs
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setScrollBarStyle(View.SCROLLBARS_INSIDE_OVERLAY);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        root.addView(web, 0, new FrameLayout.LayoutParams(-1, -1));
        if (under != null) under.below(); // 1.15.0: MKCinema Player's picture stays under the page

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        // 1.19.6: new windows come to onCreateWindow, which opens only the ones MKCinema's own page asked for
        s.setSupportMultipleWindows(true);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setLoadWithOverviewMode(true);
        // 1.2.5: Jellyfin and Emby servers at home usually answer on plain http:// addresses, which the page reaches
        // directly. 1.8.1: plain http:// is only let through to this device and the home network (see cleartext());
        // to anywhere else only pictures and video go, like in a browser (scripts, data and frames are blocked).
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setUseWideViewPort(true);
        s.setUserAgentString(s.getUserAgentString() + " MKCinemaAndroid/" + VER + (tv ? " MKCinemaTV/" + VER : ""));
        // Keep the page's renderer at high priority while MKCinema is on screen
        if (Build.VERSION.SDK_INT >= 26) web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, true);
        key = newKey();
        web.addJavascriptInterface(new Bridge(), "MKAndroid");
        // 1.8.1: hand the key to MKCinema's own pages (main page and same-site frames only) before their scripts run
        docStart = false;
        try {
            if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
                WebViewCompat.addDocumentStartJavaScript(web, bridgeJs(), APP_ORIGINS); docStart = true;
            }
        } catch (Throwable t) { docStart = false; }
        if (tv) { web.setFocusable(true); web.setFocusableInTouchMode(true); web.requestFocus(); immersive(true); }
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);

        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return navigate(r.getUrl(), r.isForMainFrame(), r.isRedirect());
            }
            @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) { pageHost = hostOf(url); iptvOrigin(); tvJsDone = false; giveKey(v); }
            @Override public void doUpdateVisitedHistory(WebView v, String url, boolean reload) { pageHost = hostOf(url); iptvOrigin(); }
            @Override public void onPageCommitVisible(WebView v, String url) { giveKey(v); if (tv && !tvJsDone) { tvJsDone = true; v.evaluateJavascript(TV_JS, null); } if (e2e) v.evaluateJavascript(BARS_JS, null); }
            @Override public void onPageFinished(WebView v, String url) {
                giveKey(v); if (tv && !tvJsDone) { tvJsDone = true; v.evaluateJavascript(TV_JS, null); }
                if (e2e) v.evaluateJavascript(BARS_JS, null);
                if (v == web && url != null && url.startsWith("http")) { pageReady = true; ArrayList<String[]> l = new ArrayList<>(pagePending); pagePending.clear(); for (String[] c : l) deliver(c[0], c[1], c[2], 24); }
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { WebResourceResponse b = filtered(r); return b != null ? b : cleartext(r); }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) v.loadDataWithBaseURL(null, offline(), "text/html", "utf-8", null);
            }
            /* 1.6.1: Android can stop the page's renderer to free memory, most often on 1-2 GB TV sticks while the TV
               player decodes a film over it (the renderer's priority drops once it is hidden). Unhandled, that kills the
               whole app, the film stops and MKCinema reopens on Home. Now the film keeps playing and only the page is
               rebuilt: right away when it is on screen, or when the player closes. */
            @Override public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) {
                if (v != web) return true;
                // the same page stopping again within 15 s reopens on Home instead, so it can't loop
                long now = System.currentTimeMillis();
                lastUrl = now - goneAt < 15000 ? null : v.getUrl(); goneAt = now;
                root.removeView(v);
                try { v.destroy(); } catch (Exception ignored) { }
                pageHost = ""; pageReady = false;
                buildWeb(); // empty until it loads, so every web call stays safe
                if (resumed) reloadWeb();
                else if (tv && playerOpen && !rebuiltBehind && lastUrl != null) {
                    // 1.17.3: rebuild behind the TV player, keeping its priority, so the end of the film doesn't wait for a start-up
                    rebuiltBehind = true; priority(true); reloadWeb(); web.onPause();
                } else webDead = true;
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            /* 1.11.2: Android draws a large grey play button on any video that has no picture yet (while it loads, and
               after it is emptied when the player closes). A see-through picture replaces it. */
            @Override public android.graphics.Bitmap getDefaultVideoPoster() {
                android.graphics.Bitmap b = android.graphics.Bitmap.createBitmap(1, 1, android.graphics.Bitmap.Config.ARGB_8888);
                b.eraseColor(Color.TRANSPARENT); return b;
            }
            @Override public void onShowCustomView(View view, CustomViewCallback cb) {
                if (customView != null) { cb.onCustomViewHidden(); return; }
                customView = view; customCb = cb;
                if (curtain != null && curtain.getParent() != null) { later.removeCallbacks(curtainWatch); curtain.animate().cancel(); root.removeView(curtain); }
                root.addView(view, new FrameLayout.LayoutParams(-1, -1));
                web.setVisibility(View.INVISIBLE); // 1.11.2: INVISIBLE keeps the page laid out, so leaving full screen does not jump
                view.setFocusable(true); view.requestFocus();
                immersive(true);
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
            }
            @Override public void onHideCustomView() { exitFullscreen(); }
            @Override public boolean onCreateWindow(WebView v, boolean dialog, boolean gesture, android.os.Message msg) { return newWindow(msg); }
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                Intent pick = p.createIntent();
                // 1.17.1: a page that asks for several files (Ambient Studio's Add photos) gets a gallery that lets you pick several
                if (p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try { startActivityForResult(pick, REQ_FILE); }
                catch (ActivityNotFoundException e) { fileCb = null; return false; }
                return true;
            }
            /* The microphone (party voice, voice search) and, since 1.9.1, the camera (party cameras). Only MKCinema's own
               page may use them, and Android asks the person first for whichever one they have not allowed yet. */
            @Override public void onPermissionRequest(PermissionRequest req) {
                Uri o = req.getOrigin();
                if (o == null || !HOST.equals(o.getHost())) { req.deny(); return; }
                java.util.ArrayList<String> want = new java.util.ArrayList<>(), ask = new java.util.ArrayList<>();
                for (String r : req.getResources()) {
                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) { want.add(r); if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) ask.add(Manifest.permission.RECORD_AUDIO); }
                    else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) { want.add(r); if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) ask.add(Manifest.permission.CAMERA); }
                }
                if (want.isEmpty()) { req.deny(); return; }
                if (ask.isEmpty()) { req.grant(want.toArray(new String[0])); return; }
                if (pendingPerm != null) pendingPerm.deny();
                pendingPerm = req; pendingWant = want.toArray(new String[0]);
                requestPermissions(ask.toArray(new String[0]), REQ_MIC);
            }
        });
        // the service worker's own requests get the same plain-http rule
        try { ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest r) { WebResourceResponse b = filtered(r); return b != null ? b : cleartext(r); }
        }); } catch (Throwable ignored) { }
        web.setDownloadListener((url, ua, cd, mime, len) -> { if (!url.startsWith("blob:") && !url.startsWith("data:")) open(Uri.parse(url)); });
    }

    /** The page's renderer was stopped: the fresh WebView reopens MKCinema where it was. */
    void reloadWeb() {
        webDead = false;
        String u = lastUrl != null && "https".equals(Uri.parse(lastUrl).getScheme()) && HOST.equals(Uri.parse(lastUrl).getHost()) ? lastUrl : HOME;
        // web 3.20.1: ?rebuilt=1 tells the page it was rebuilt, so it reopens the screen the person was on (its note,
        // mkc:resumeAt, then counts for 30 minutes instead of 10). The page takes the flag out of the address at once.
        if (u.equals(lastUrl)) { try { Uri p = Uri.parse(u); if (p.getQueryParameter("rebuilt") == null) u = p.buildUpon().appendQueryParameter("rebuilt", "1").build().toString(); } catch (Exception ignored) { } }
        web.loadUrl(u);
        if (tv) web.requestFocus();
    }

    /* 1.17.2: while the TV player is open the page is hidden, and Android dropped its renderer within seconds on some
       TVs, so every return from a film (or Next episode) showed the start-up screen again.
       1.17.3: on every TV the page keeps its priority while the TV player is open (it was 3 GB+ only). On a small stick
       Android then frees memory from apps in the background first; if it still stops the page, the page is rebuilt
       right away behind the film (once per film), so it is ready when the film ends instead of starting up then. */
    boolean playerOpen, rebuiltBehind;
    void keepPage(boolean on) {
        playerOpen = on; if (on) rebuiltBehind = false;
        priority(on);
    }
    void priority(boolean keep) {
        if (!tv || Build.VERSION.SDK_INT < 26 || web == null) return;
        try { web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, !keep); } catch (Exception ignored) { }
    }

    String startUrl(Intent i) {
        Uri d = i != null ? i.getData() : null;
        if (d != null && "stremio".equals(d.getScheme())) return HOME + (HOME.contains("#") ? "&" : "#") + "install=" + Uri.encode(d.toString());
        if (authReturn(d)) return HOME + (HOME.contains("#") ? "&" : "#") + "mkauth=" + Uri.encode(d.toString());
        if (resumeLink(d)) return HOME + "#resume?v=" + Uri.encode(d.getQueryParameter("v"));
        return d != null && ourLink(d) ? inApp(d) : HOME;
    }

    static boolean appHost(String h) { for (String a : APP_HOSTS) if (a.equalsIgnoreCase(h)) return true; return false; }
    /** links to the web app on pages.dev or app.mkcinema.app (any page), or to mkcinema.app's front page */
    static boolean ourLink(Uri u) {
        String sc = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.US), h = u.getHost() == null ? "" : u.getHost();
        if (!"https".equals(sc) && !"http".equals(sc)) return false;
        if (appHost(h)) return true;
        String p = u.getPath() == null ? "" : u.getPath();
        return "mkcinema.app".equalsIgnoreCase(h) && (p.isEmpty() || "/".equals(p));
    }
    /** The same link on HOME over https (the app's data lives on mkcinema.pages.dev); mkcinema.app's front page is Home */
    static String inApp(Uri u) {
        String h = u.getHost() == null ? "" : u.getHost();
        String p = appHost(h) && u.getEncodedPath() != null ? u.getEncodedPath().replaceFirst("^/+", "") : "";
        return HOME + p + (u.getEncodedQuery() != null ? "?" + u.getEncodedQuery() : "") + (u.getEncodedFragment() != null ? "#" + u.getEncodedFragment() : "");
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        Uri d = i.getData();
        if (channelLink(i)) return;
        // an addon Install link while MKCinema is open: hand it to the page (it asks first), no reload
        if (d != null && "stremio".equals(d.getScheme())) { web.evaluateJavascript("window.MKInstall?MKInstall(" + JSONObject.quote(d.toString()) + "):location.replace(" + JSONObject.quote(startUrl(i)) + ")", null); return; }
        // 1.12.0: back from Google sign-in (mkcinema://auth?code=...): the page finishes it, no reload
        if (authReturn(d)) { callPage("MKAuthDone", "MKAuthDone(" + JSONObject.quote(d.toString()) + ")", "location.replace(" + JSONObject.quote(startUrl(i)) + ")"); return; }
        // 1.17.0: Resume on the home-screen widget while MKCinema is open: the page plays it, no reload
        if (resumeLink(d)) { callPage("MKResumeLink", "MKResumeLink(" + JSONObject.quote(d.getQueryParameter("v")) + ")", "location.replace(" + JSONObject.quote(startUrl(i)) + ")"); return; }
        if (d != null) web.loadUrl(startUrl(i));
    }
    /** 1.18.1: mkcinema://channel?k=KEY&n=NAME from a remote button (button-mapping app) or an app shortcut: the page tunes it */
    boolean channelLink(Intent i) {
        Uri d = i == null ? null : i.getData();
        if (!ChannelLinks.isLink(d)) return false;
        callPage("MkFeeds", "MkFeeds.Keys.open(" + JSONObject.quote(ChannelLinks.key(d)) + "," + JSONObject.quote(ChannelLinks.name(d)) + ")", null);
        return true;
    }
    /** 1.17.0: the widget's Resume (mkcinema://resume?v=VIDEO_ID). The page only resumes a title that is in its own Continue watching. */
    static boolean resumeLink(Uri d) {
        if (d == null || !"mkcinema".equals(d.getScheme()) || !"resume".equals(d.getHost())) return false;
        String v = d.getQueryParameter("v"); return v != null && !v.isEmpty() && v.length() <= 160;
    }
    /** 1.12.0: the address Google sign-in comes back to (Supabase redirect_to mkcinema://auth) */
    static boolean authReturn(Uri d) { return d != null && "mkcinema".equals(d.getScheme()) && "auth".equals(d.getHost()); }
    /** 1.12.0: Google sign-in in a Custom Tab (Google refuses sign-in inside a WebView). Only the project's own
        Supabase sign-in address is opened; Chrome then returns to mkcinema://auth, which lands in onNewIntent. */
    void openSignIn(String url) {
        Uri u;
        try { u = Uri.parse(url); } catch (Exception e) { return; }
        if (!"https".equals(u.getScheme()) || u.getHost() == null || !u.getHost().endsWith(".supabase.co") || !"/auth/v1/authorize".equals(u.getPath())) return;
        Intent i = new Intent(Intent.ACTION_VIEW, u);
        Bundle extras = new Bundle(); extras.putBinder("android.support.customtabs.extra.SESSION", null); // a Custom Tab without the support library
        i.putExtras(extras);
        i.putExtra("android.support.customtabs.extra.TOOLBAR_COLOR", Color.BLACK);
        try { startActivity(i); } catch (ActivityNotFoundException e) { open(u); }
    }

    /* 1.19.6: pop-ups and leaving the page. MKCinema's own page tells the app, just before it happens, which windows
       it opens and where it goes (pageJs, through the bridge, which frames from other sites can't use). A new window
       or a move away from the page that MKCinema did not ask for (an ad, a player's "Watch on ..." button, a redirect)
       is stopped, so nothing pulls people out of the app. Kept as before: MKCinema's own pages, addon installs
       (which ask first) and the offline page's downloads. localStorage 'mkc:guardOff' = '1' turns this and the request
       filter off (rollback). */
    volatile boolean guardOff, navApi;
    volatile long winAskedUntil;
    final ArrayList<String[]> asked = new ArrayList<>(); // {address, scheme://host, until ms}
    final java.util.concurrent.atomic.AtomicInteger stopped = new java.util.concurrent.atomic.AtomicInteger();

    /** the page says it is about to open (w) a window or go (n) to an address */
    void pageAsks(String kind, String url) {
        long now = System.currentTimeMillis();
        if ("w".equals(kind)) { winAskedUntil = now + 2500; return; }
        if (url == null || url.length() > 8000) return;
        Uri u; try { u = Uri.parse(url); } catch (Exception e) { return; }
        synchronized (asked) {
            asked.add(new String[] { url, origin(u), String.valueOf(now + 4000) });
            while (asked.size() > 12) asked.remove(0);
        }
    }
    boolean pageAsked(Uri u) {
        long now = System.currentTimeMillis();
        String s = u.toString(), o = origin(u);
        synchronized (asked) {
            for (int i = asked.size() - 1; i >= 0; i--) {
                String[] a = asked.get(i);
                if (Long.parseLong(a[2]) < now) { asked.remove(i); continue; }
                if (a[0].equals(s) || a[1].equals(o)) { asked.remove(i); return true; }
            }
        }
        return false;
    }
    static String origin(Uri u) {
        String sc = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.US), h = u.getHost() == null ? "" : u.getHost().toLowerCase(Locale.US);
        return sc + "://" + h;
    }
    /** about:, blob:, data: and javascript: stay where they are, as before */
    static boolean inert(String sc) { return "about".equals(sc) || "blob".equals(sc) || "data".equals(sc) || "javascript".equals(sc); }
    /** MKCinema's own pages, addon install links (the page asks first) and the offline page's downloads */
    static boolean ours(Uri u) {
        String sc = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.US);
        return ("https".equals(sc) && HOST.equals(u.getHost())) || ourLink(u) || "stremio".equals(sc) || "mkdl".equals(sc);
    }
    void stopOut(String what, Uri u) {
        stopped.incrementAndGet();
        android.util.Log.i("MKCFilter", "stopped " + what + (u != null && u.getHost() != null ? " to " + u.getHost() : ""));
    }

    /** Every move of the page or one of its frames */
    boolean navigate(Uri u, boolean main, boolean redirect) {
        String sc = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.US);
        if (!main) {
            // frames keep loading their own pages; a frame opening another app (intent:, market:, ...) is stopped
            if ("http".equals(sc) || "https".equals(sc) || inert(sc)) return false;
            if (guardOff) return route(u);
            stopOut("frame link", u); return true;
        }
        if (guardOff || inert(sc) || ours(u) || pageAsked(u)) return route(u);
        // WebViews before Chromium 102 can't tell the page's own moves from a frame's: they keep working as before
        if (!navApi && !redirect) return route(u);
        stopOut(redirect ? "redirect" : "move", u); return true;
    }

    /** window.open / target="_blank": only right after MKCinema's page asked for one. The window is never shown: its
        first address goes where a link from the page goes (route), then it is thrown away. */
    boolean newWindow(android.os.Message msg) {
        boolean mine = guardOff || System.currentTimeMillis() < winAskedUntil;
        winAskedUntil = 0;
        if (!mine) { stopOut("pop-up", null); return false; }
        final WebView pop = new WebView(this);
        final boolean[] done = { false };
        pop.setWebViewClient(new WebViewClient() {
            boolean take(WebView v, Uri u) {
                String sc = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.US);
                if (done[0]) return true;
                if ("about".equals(sc)) return false; // window.open('about:blank') first, address set later (AllDebrid sign-in)
                done[0] = true;
                later.post(() -> {
                    if (web != null && !route(u) && !inert(sc)) web.loadUrl(u.toString());
                    try { v.stopLoading(); v.destroy(); } catch (Exception ignored) { }
                });
                return true;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return take(v, r.getUrl()); }
            @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) { if (url != null && !done[0]) try { take(v, Uri.parse(url)); } catch (Exception ignored) { } }
        });
        later.postDelayed(() -> { if (!done[0]) { done[0] = true; try { pop.destroy(); } catch (Exception ignored) { } } }, 60000);
        ((WebView.WebViewTransport) msg.obj).setWebView(pop);
        msg.sendToTarget();
        return true;
    }

    /** a request to a blocked domain from the page (never the page itself) gets an empty answer */
    WebResourceResponse filtered(WebResourceRequest r) {
        if (guardOff || r.isForMainFrame()) return null;
        Uri u = r.getUrl();
        String sc = u.getScheme();
        if (!"https".equalsIgnoreCase(sc) && !"http".equalsIgnoreCase(sc) && !"wss".equalsIgnoreCase(sc) && !"ws".equalsIgnoreCase(sc)) return null;
        if (!Filter.blocked(u.getHost())) return null;
        if (Filter.hits.incrementAndGet() <= 50) android.util.Log.i("MKCFilter", "blocked " + u.getHost());
        Map<String, String> h = new java.util.HashMap<>();
        h.put("Access-Control-Allow-Origin", "*"); h.put("Cache-Control", "no-store");
        return new WebResourceResponse("text/plain", "utf-8", 204, "No Content", h, new java.io.ByteArrayInputStream(new byte[0]));
    }

    /** Keeps MKCinema pages in the app; sends players, stores and other sites to the right app. */
    boolean route(Uri u) {
        String sc = u.getScheme() == null ? "" : u.getScheme();
        // only https://mkcinema.pages.dev stays as it is; http:// and the other homes of the web app open there
        if ("https".equals(sc) && HOST.equals(u.getHost())) return false;
        if (ourLink(u)) { web.loadUrl(inApp(u)); return true; }
        if ("stremio".equals(sc)) { web.evaluateJavascript("window.MKInstall&&MKInstall(" + JSONObject.quote(u.toString()) + ")", null); return true; }
        if ("intent".equals(sc)) {
            try {
                Intent i = Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME);
                i.addCategory(Intent.CATEGORY_BROWSABLE);
                i.setComponent(null); i.setSelector(null);
                try { startActivity(i); return true; }
                catch (ActivityNotFoundException e) {
                    String fb = i.getStringExtra("browser_fallback_url");
                    if (fb != null) open(Uri.parse(fb));
                    else if (i.getPackage() != null) open(Uri.parse("market://details?id=" + i.getPackage()));
                }
            } catch (Exception ignored) { }
            return true;
        }
        // 1.4.0: a download picked on the "You're offline" page
        if ("mkdl".equals(sc)) {
            Intent i = Downloads.playIntent(this, Uri.decode(u.getSchemeSpecificPart()), 0);
            if (i != null) try { startActivityForResult(i, REQ_PLAY); } catch (Exception ignored) { }
            return true;
        }
        if ("about".equals(sc) || "blob".equals(sc) || "data".equals(sc) || "javascript".equals(sc)) return false;
        open(u);
        return true;
    }

    void open(Uri u) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
        catch (ActivityNotFoundException e) {
            if ("market".equals(u.getScheme())) open(Uri.parse("https://play.google.com/store/apps/details?" + u.getQuery()));
        }
    }

    /** 1.17.16: black over the whole window while a film closes from full screen on a phone. It lifts (fading) once
        full screen has ended and the phone is upright, after 1.2 s if the phone stays sideways (auto-rotate), 2.4 s at most. */
    View curtain; long curtainT0;
    void curtainOn() {
        if (curtain == null) { curtain = new View(this); curtain.setBackgroundColor(Color.BLACK); curtain.setClickable(true); }
        curtain.animate().cancel(); curtain.setAlpha(1f);
        if (curtain.getParent() == null) root.addView(curtain, new FrameLayout.LayoutParams(-1, -1)); else curtain.bringToFront();
        curtainT0 = android.os.SystemClock.uptimeMillis(); curtainUp = 0;
        later.removeCallbacks(curtainWatch); later.postDelayed(curtainWatch, 120);
    }
    final Runnable curtainWatch = new Runnable() { @Override public void run() {
        if (curtain == null || curtain.getParent() == null) return;
        long age = android.os.SystemClock.uptimeMillis() - curtainT0;
        boolean upright = root.getHeight() > root.getWidth();
        if (customView == null && upright && curtainUp == 0) curtainUp = age;
        if ((customView == null && curtainUp > 0 && age - curtainUp > 220) || (customView == null && age > 1200) || age > 2400) {
            android.util.Log.i("MKCPlayer", "curtain lifts after " + age + " ms, upright " + upright + ", full screen " + (customView != null));
            curtainUp = 0; curtainOff(); return;
        }
        later.postDelayed(this, 60);
    } };
    long curtainUp;
    void curtainOff() {
        if (curtain == null || curtain.getParent() == null) return;
        final View c = curtain;
        c.animate().alpha(0f).setDuration(260).withEndAction(() -> { if (c.getParent() != null && c.getAlpha() == 0f) root.removeView(c); }).start();
    }

    void exitFullscreen() {
        if (customView == null) return;
        root.removeView(customView);
        customView = null;
        web.setVisibility(View.VISIBLE);
        if (tv) web.requestFocus();
        immersive(tv);
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        if (customCb != null) customCb.onCustomViewHidden();
        customCb = null;
    }

    @SuppressWarnings("deprecation")
    void immersive(boolean on) {
        if (e2e) {
            // 1.17.13: the bars hide for full-screen video and come back after; the page stays edge to edge throughout
            android.view.WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                if (on) { c.setSystemBarsBehavior(android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); c.hide(android.view.WindowInsets.Type.systemBars()); }
                else c.show(android.view.WindowInsets.Type.systemBars());
            }
            return;
        }
        View d = getWindow().getDecorView();
        d.setSystemUiVisibility(on ? View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION : 0);
        if (Build.VERSION.SDK_INT >= 28) getWindow().getAttributes().layoutInDisplayCutoutMode = on
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
                : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT;
        // 1.17.13: the cutout mode only reaches the window once the attributes are set again
        if (!tv && Build.VERSION.SDK_INT >= 28) getWindow().setAttributes(getWindow().getAttributes());
    }

    /** the installed WebView's major version (0 when unknown). From 144 WebView hands the page the bars and the
        cutout as env(safe-area-inset-*), which the page already uses for iPhones, so it can lay itself out around them. */
    static int webViewMajor() {
        try {
            PackageInfo p = WebView.getCurrentWebViewPackage();
            String v = p == null ? null : p.versionName;
            if (v == null) return 0;
            int dot = v.indexOf('.');
            return Integer.parseInt(dot < 0 ? v : v.substring(0, dot));
        } catch (Throwable t) { return 0; }
    }

    /** 1.17.13: phones use the whole screen. The page is drawn under see-through status and navigation bars and
        into the camera cutout; WebView passes those areas to the page as safe-area insets, so its menus stay clear
        of them. The keyboard still shrinks the page from below, as before. */
    void edgeToEdge() {
        android.view.Window w = getWindow();
        w.setDecorFitsSystemWindows(false);
        w.setStatusBarColor(Color.TRANSPARENT);
        w.setNavigationBarColor(Color.TRANSPARENT);
        w.setStatusBarContrastEnforced(false);
        w.setNavigationBarContrastEnforced(false);
        WindowManager.LayoutParams a = w.getAttributes();
        a.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
        w.setAttributes(a);
        barIcons(false);
        root.setOnApplyWindowInsetsListener((v, in) -> {
            android.graphics.Insets ime = in.getInsets(android.view.WindowInsets.Type.ime());
            int pad = customView != null ? 0 : ime.bottom;
            if (v.getPaddingBottom() != pad) v.setPadding(0, 0, 0, pad);
            if (pad == 0) return in;
            // the keyboard covers the navigation bar, so the page gets no bottom inset while it is up
            android.graphics.Insets nav = in.getInsets(android.view.WindowInsets.Type.navigationBars());
            return new android.view.WindowInsets.Builder(in)
                .setInsets(android.view.WindowInsets.Type.ime(), android.graphics.Insets.NONE)
                .setInsets(android.view.WindowInsets.Type.navigationBars(), android.graphics.Insets.of(nav.left, nav.top, nav.right, 0))
                .build();
        });
    }

    /** dark status and navigation bar icons on the light looks, light icons on the dark ones */
    void barIcons(boolean lightPage) {
        if (!e2e) return;
        android.view.WindowInsetsController c = getWindow().getInsetsController();
        if (c == null) return;
        int m = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
        c.setSystemBarsAppearance(lightPage ? m : 0, m);
    }

    /** follows the page's theme-color (set by Settings › Appearance) for the bar icons */
    static final String BARS_JS = "(function(){if(window.__mkBars)return;window.__mkBars=1;var l=null;"
        + "function f(){var m=document.querySelector('meta[name=theme-color]'),c=m?m.getAttribute('content')||'':'';"
        + "if(c!==l&&window.MKAndroid&&MKAndroid.bars){l=c;MKAndroid.bars(c)}}f();"
        + "try{new MutationObserver(f).observe(document.head||document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['content']})}catch(e){}})()";

    static boolean lightColor(String c) {
        if (c == null) return false;
        c = c.trim();
        if (!c.matches("#[0-9a-fA-F]{6}")) return false;
        int r = Integer.parseInt(c.substring(1, 3), 16), g = Integer.parseInt(c.substring(3, 5), 16), b = Integer.parseInt(c.substring(5, 7), 16);
        return (0.299 * r + 0.587 * g + 0.114 * b) > 160;
    }

    String offline() {
        String dls = Downloads.offlineList(this);
        return "<!doctype html><meta name=viewport content='width=device-width,initial-scale=1'><style>a.d{display:flex;flex-direction:column;gap:3px;text-align:left;padding:14px 18px;margin:0 0 10px;border-radius:14px;background:#141417;border:1px solid rgba(255,255,255,.1);color:#f2f2f3;text-decoration:none}a.d small{color:#9d9da6}</style><body style='margin:0;min-height:100vh;display:grid;place-items:center;background:#000;color:#f2f2f3;font:16px system-ui;text-align:center'>"
            + "<div style='padding:24px;width:min(460px,100%);box-sizing:border-box'><div style='font:500 30px Georgia,serif;margin-bottom:10px'>You're offline</div>"
            + "<div style='color:#bdbdc5;margin-bottom:26px'>MKCinema needs a connection to load. Check your Wi-Fi or data, then try again." + (dls.isEmpty() ? "" : " Your downloads still play:") + "</div>"
            + dls
            + "<a href='" + HOME + "' style='display:inline-block;margin-top:16px;padding:14px 26px;border-radius:999px;background:#e9e6de;color:#0b0b0c;font-weight:600;text-decoration:none'>Try again</a></div>";
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        if (req == REQ_MIRROR) {
            if (res != RESULT_OK || data == null) { mirrorEvent("{\"t\":\"denied\"}"); return; }
            MirrorService.consent = data; MirrorService.consentCode = res;
            Intent i = new Intent(this, MirrorService.class);
            try { if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i); }
            catch (Exception e) { mirrorEvent("{\"t\":\"error\",\"why\":\"could not start\"}"); }
            return;
        }
        if (req == REQ_PLAY) {
            keepPage(false);
            int pos = data != null ? data.getIntExtra("pos", -1) : -1, dur = data != null ? data.getIntExtra("dur", -1) : -1;
            boolean ended = data != null && data.getBooleanExtra("ended", false), next = data != null && data.getBooleanExtra("next", false);
            String err = data != null ? data.getStringExtra("error") : null, act = data != null ? data.getStringExtra("action") : null;
            // 1.6.1: act is "sources" (show the film's source list) or "web" (keep watching in MKCinema's own player)
            if (err != null) callPage("MKNative", "if(typeof MKLog!=='undefined')MKLog.add('play',"+JSONObject.quote("android player could not play: " + err + " (" + Build.MODEL + ", app " + VER + ")")+")", null); // 1.15.2: the reason reaches Send log
            callPage("MKNative", "MKNative.done(" + pos + "," + dur + "," + ended + "," + next + "," + (err == null ? "null" : JSONObject.quote(err)) + "," + (act == null ? "null" : JSONObject.quote(act)) + ")", null);
            if (tv) web.requestFocus();
            return;
        }
        if (req == REQ_VOICE) {
            ArrayList<String> r = res == RESULT_OK && data != null ? data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS) : null;
            if (r != null && !r.isEmpty()) voiceDone(r.get(0), ""); else voiceDone(null, res == RESULT_OK ? "nomatch" : "cancelled");
            return;
        }
        if (req == REQ_FILE && fileCb != null) {
            fileCb.onReceiveValue(pickedFiles(res, data));
            fileCb = null;
        } else super.onActivityResult(req, res, data);
    }

    /** The files picked for the page. Several picked at once arrive in the intent's ClipData, which parseResult ignores
        (it reads one data URI only), so a multi-select gave the page one photo or none before 1.17.1. */
    static Uri[] pickedFiles(int res, Intent data) {
        if (res != RESULT_OK || data == null) return null;
        android.content.ClipData clip = data.getClipData();
        if (clip != null && clip.getItemCount() > 0) {
            ArrayList<Uri> out = new ArrayList<>();
            for (int i = 0; i < clip.getItemCount(); i++) { Uri u = clip.getItemAt(i).getUri(); if (u != null) out.add(u); }
            if (!out.isEmpty()) return out.toArray(new Uri[0]);
        }
        return WebChromeClient.FileChooserParams.parseResult(res, data);
    }

    boolean lanGranted() {
        if (Build.VERSION.SDK_INT >= 33) return checkSelfPermission("android.permission.READ_MEDIA_VIDEO") == PackageManager.PERMISSION_GRANTED;
        return checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
    }

    @Override public void onRequestPermissionsResult(int req, String[] p, int[] g) {
        if (req == REQ_LAN) { final boolean ok = lanGranted(); web.evaluateJavascript("window.MKLanPerm&&MKLanPerm(" + ok + ")", null); return; }
        if (req == REQ_NOTIFY) {
            boolean ok = g.length > 0 && g[0] == PackageManager.PERMISSION_GRANTED;
            EpisodeAlerts.setEnabled(getApplicationContext(), ok);
            web.evaluateJavascript("window.MKEpPerm&&MKEpPerm(" + ok + ")", null);
            return;
        }
        if (req == REQ_MIRROR_MIC) { mirrorAsk(); return; } // refused: the picture still goes, without sound
        if (req == REQ_VOICE_MIC) {
            if (g.length > 0 && g[0] == PackageManager.PERMISSION_GRANTED) listen(voiceLang); else voiceDone(null, "denied");
            return;
        }
        if (req == REQ_MIC && pendingPerm != null) {
            // grant what the person allowed; a camera refusal still lets the microphone through, and the other way round
            java.util.ArrayList<String> ok = new java.util.ArrayList<>();
            for (String r : pendingWant) {
                String perm = PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r) ? Manifest.permission.CAMERA : Manifest.permission.RECORD_AUDIO;
                if (checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED) ok.add(r);
            }
            if (ok.isEmpty()) pendingPerm.deny(); else pendingPerm.grant(ok.toArray(new String[0]));
            pendingPerm = null; pendingWant = null;
        }
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        if (customView != null) {
            // 1.17.9: on a phone, Back while a film fills the screen closes the film and returns to the page it came from
            // (the page answers true); otherwise, or with an older page, it only leaves full screen as before
            if (tv) { exitFullscreen(); return; }
            // 1.17.16: a black curtain goes over everything first, so the film is never seen turning upright while it
            // closes (the picture of MKCinema Player is a surface under the page, which the page's own cover can't hide)
            curtainOn();
            web.evaluateJavascript("(function(){try{return !!(window.MKFsBack&&MKFsBack())}catch(e){return false}})()", r -> {
                android.util.Log.i("MKCPlayer", "back in full screen: page closed the film " + r);
                if (!"true".equals(r)) { exitFullscreen(); return; }
                later.postDelayed(this::exitFullscreen, 700); // the page leaves full screen itself; this is the safety net
            });
            return;
        }
        if (!tv) { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); return; }
        // On a TV remote, Back closes whatever MKCinema has open first, then goes home, then leaves the app.
        web.evaluateJavascript(TV_BACK_JS, r -> {
            if ("true".equals(r)) return;
            if (web.canGoBack()) web.goBack(); else super.onBackPressed();
        });
    }

    /** TV remotes: media keys drive the player. Arrows and OK reach the page, which already does D-pad navigation. */
    @Override public boolean dispatchKeyEvent(KeyEvent e) {
        // 1.17.16: phones: Back (the key or the swipe) while a film fills the screen always comes here first, so the
        // WebView's own full-screen view can never just leave full screen and turn the film upright
        if (!tv && customView != null && e.getKeyCode() == KeyEvent.KEYCODE_BACK) {
            if (e.getAction() == KeyEvent.ACTION_UP && !e.isCanceled()) onBackPressed();
            return true;
        }
        if (tv && e.getAction() == KeyEvent.ACTION_DOWN) {
            String k = null;
            switch (e.getKeyCode()) {
                case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: case KeyEvent.KEYCODE_MEDIA_PLAY: case KeyEvent.KEYCODE_MEDIA_PAUSE: k = " "; break;
                case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD: k = "l"; break;
                case KeyEvent.KEYCODE_MEDIA_REWIND: k = "j"; break;
                case KeyEvent.KEYCODE_MEDIA_NEXT: k = "n"; break;
                case KeyEvent.KEYCODE_MENU: k = "o"; break;
                // 1.18.1: the colour buttons open the Live TV channel the person gave them (Settings › Music and Live TV)
                case KeyEvent.KEYCODE_PROG_RED: case KeyEvent.KEYCODE_PROG_GREEN: case KeyEvent.KEYCODE_PROG_YELLOW: case KeyEvent.KEYCODE_PROG_BLUE: {
                    String c = e.getKeyCode() == KeyEvent.KEYCODE_PROG_RED ? "red" : e.getKeyCode() == KeyEvent.KEYCODE_PROG_GREEN ? "green" : e.getKeyCode() == KeyEvent.KEYCODE_PROG_YELLOW ? "yellow" : "blue";
                    web.evaluateJavascript("window.MkFeeds&&MkFeeds.Keys.press('" + c + "')", null); return true;
                }
                case KeyEvent.KEYCODE_SEARCH: case KeyEvent.KEYCODE_VOICE_ASSIST:
                    web.evaluateJavascript("window.MKVoiceSearch?MKVoiceSearch():(window.MKTV&&MKTV.key('/'))", null); return true;
            }
            if (k != null) { web.evaluateJavascript("window.MKTV&&MKTV.key(" + (k.equals(" ") ? "' '" : "'" + k + "'") + ")", null); return true; }
        }
        return super.dispatchKeyEvent(e);
    }

    /** The remote's search button, where the system hands it to the app. */
    @Override public boolean onSearchRequested() {
        web.evaluateJavascript("window.MKVoiceSearch?MKVoiceSearch():(window.MKTV&&MKTV.key('/'))", null);
        return true;
    }

    /** 1.10.0: the CORS answer for the person's TV servers names the MKCinema page on screen */
    void iptvOrigin() { if (appHost(pageHost)) Iptv.origin = "https://" + pageHost.toLowerCase(Locale.US); }

    /** "https://host" of a page, so the bridge only answers MKCinema itself over HTTPS. */
    static String hostOf(String url) { try { Uri u = Uri.parse(url); return "https".equals(u.getScheme()) && u.getHost() != null ? u.getHost() : ""; } catch (Exception e) { return ""; } }

    /** Voice search for the page: WebViews have no Web Speech API, so the app runs the system speech recognizer. */
    class Bridge {
        /** a call counts only with this WebView's key (which only MKCinema's own page has) while
            the main page is MKCinema. The page never passes the key itself: BRIDGE_JS wraps every method. */
        boolean ok(String k) {
            String mine = key;
            return k != null && !mine.isEmpty() && appHost(pageHost)
                && MessageDigest.isEqual(k.getBytes(java.nio.charset.StandardCharsets.UTF_8), mine.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        }
        @JavascriptInterface public boolean voice(String k, String lang) {
            if (!ok(k)) return false;
            Intent i = speechIntent(lang);
            boolean screen = i.resolveActivity(getPackageManager()) != null;
            boolean service = SpeechRecognizer.isRecognitionAvailable(MainActivity.this);
            if (!screen && !service) return false;
            runOnUiThread(() -> voiceStart(lang, screen));
            return true;
        }
        @JavascriptInterface public void bars(String k, String color) { if (ok(k)) { boolean l = lightColor(color); runOnUiThread(() -> barIcons(l)); } }
        @JavascriptInterface public void voiceStop(String k) { if (ok(k)) runOnUiThread(() -> { if (recognizer != null) recognizer.cancel(); }); }
        /** 1.17.5: the installed package's own versionName, so an update can never report an older version than it is
            (1.17.4 reported 1.17.3, and the page offered the same update again after every install) */
        @JavascriptInterface public String version(String k) {
            if (!ok(k)) return "";
            try { String v = getPackageManager().getPackageInfo(getPackageName(), 0).versionName; if (v != null && !v.isEmpty()) return v; } catch (Exception ignored) { }
            return VER;
        }
        /* 1.16.0: screen mirroring. json: {ice:[…], to, maxSide, fps, kbps, sound}. Events come back on MKMirrorNative.ev */
        @JavascriptInterface public boolean mirrorStart(String k, String json) {
            if (!ok(k) || tv || json == null || json.length() > 20000 || Build.VERSION.SDK_INT < 21 || MirrorService.running()) return false;
            MirrorService.config = json;
            boolean sound = Build.VERSION.SDK_INT >= 29 && json.contains("\"sound\":true");
            runOnUiThread(() -> {
                if (sound && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIRROR_MIC);
                else mirrorAsk();
            });
            return true;
        }
        @JavascriptInterface public void mirrorSignal(String k, String json) { if (ok(k) && json != null && json.length() < 100000) MirrorService.signal(json); }
        @JavascriptInterface public void mirrorStop(String k) { if (ok(k)) MirrorService.stopNow(getApplicationContext()); }
        @JavascriptInterface public boolean mirrorOn(String k) { return ok(k) && MirrorService.running(); }
        @JavascriptInterface public boolean signIn(String k, String url) { if (!ok(k) || url == null || url.length() > 4000) return false; runOnUiThread(() -> openSignIn(url)); return true; }
        /** 1.6.0: frame-rate matching for the in-app player on TVs (the page measures the film's fps; 0 restores the TV's mode) */
        @JavascriptInterface public void fps(String k, float f) { if (!ok(k)) return; runOnUiThread(() -> { if (tv) TvExtras.matchFrameRate(MainActivity.this, f); else SmoothScreen.film(MainActivity.this, f); }); }
        /** 1.19.4 Smooth screen (phones and tablets): {"max": highest refresh rate at this resolution, "on": chosen}; "" on TVs */
        @JavascriptInterface public String hz(String k) {
            if (!ok(k) || tv) return "";
            final float[] m = { 0 }; final java.util.concurrent.CountDownLatch done = new java.util.concurrent.CountDownLatch(1);
            runOnUiThread(() -> { try { m[0] = SmoothScreen.max(MainActivity.this); } finally { done.countDown(); } });
            try { done.await(1, java.util.concurrent.TimeUnit.SECONDS); } catch (InterruptedException ignored) { }
            return "{\"max\":" + Math.round(m[0]) + ",\"on\":" + SmoothScreen.on(MainActivity.this) + "}";
        }
        @JavascriptInterface public void hzSet(String k, boolean on) { if (ok(k) && !tv) runOnUiThread(() -> SmoothScreen.set(MainActivity.this, on)); }
        /** 1.6.0: Continue watching on the Android TV / Google TV home screen */
        @JavascriptInterface public void watchNext(String k, String json) { if (!tv || !ok(k) || json == null || json.length() > 4000) return; final android.content.Context c = getApplicationContext(); TvExtras.later(() -> TvExtras.watchNext(c, json)); }
        /** 1.17.11: the whole Continue watching list for the home screen row (start-up and going to the background) */
        @JavascriptInterface public void watchNextAll(String k, String json) { if (!tv || !ok(k) || json == null || json.length() > 60000) return; final android.content.Context c = getApplicationContext(); TvExtras.later(() -> TvExtras.watchNextAll(c, json)); }
        /** 1.17.0 Continue watching widget: is one on the home screen, and what it shows (see ContinueWidget.sync) */
        @JavascriptInterface public boolean widgetOn(String k) { return ok(k) && !tv && ContinueWidget.placed(getApplicationContext()); }
        @JavascriptInterface public void widgetSync(String k, String json) { if (!ok(k) || tv || json == null || json.length() > 20000) return; final android.content.Context c = getApplicationContext(); new Thread(() -> ContinueWidget.sync(c, json)).start(); }
        @JavascriptInterface public void watchNextRemove(String k, String id) { if (!tv || !ok(k) || id == null) return; final android.content.Context c = getApplicationContext(); TvExtras.later(() -> TvExtras.removeWatchNext(c, id)); }
        /** 1.3.0: torrent engine on this device; returns the local address, or "error: ..." */
        @JavascriptInterface public String p2pStart(String k) { return ok(k) ? P2P.start(getApplicationContext()) : "error: not allowed here"; }
        @JavascriptInterface public void p2pStop(String k) { if (ok(k)) P2P.stop(getApplicationContext()); }
        @JavascriptInterface public boolean p2pAvailable(String k) { return ok(k) && new java.io.File(getApplicationInfo().nativeLibraryDir, "libmkp2p.so").exists(); }
        /** 1.4.0 offline downloads (TVs too from 1.8.0): {url, headers, file, subUrl, wifiOnly, meta, size, vol} → id or "error: ..." */
        @JavascriptInterface public String dlStart(String k, String json) {
            if (!ok(k)) return "error: not allowed here";
            return Downloads.start(getApplicationContext(), json);
        }
        /** 1.8.0: storage for downloads, [{vol, removable, free, total}]; vol 1+ is a USB drive or SD card */
        /** 1.18.0: the kind of device this copy of the app runs as, so updates can fetch the APK made for it
         *  (arm64-v8a or armeabi-v7a; anything else gets the APK with both) */
        @JavascriptInterface public String abi(String k) {
            if (!ok(k)) return "";
            String a = Build.SUPPORTED_ABIS.length > 0 ? Build.SUPPORTED_ABIS[0] : "";
            if (!android.os.Process.is64Bit()) a = Build.SUPPORTED_32_BIT_ABIS.length > 0 ? Build.SUPPORTED_32_BIT_ABIS[0] : "";
            return a;
        }
        /** 1.18.0 Your own files: SMB and NFS shares and USB drives through the helper (Lan.java) */
        @JavascriptInterface public String lanStart(String k) { return ok(k) ? Lan.start(getApplicationContext()) : "error: not allowed here"; }
        @JavascriptInterface public void lanStop(String k) { if (ok(k)) Lan.stop(); }
        @JavascriptInterface public boolean lanAvailable(String k) { return ok(k) && Lan.available(getApplicationContext()); }
        @JavascriptInterface public String lanVolumes(String k) { return ok(k) ? Lan.volumes(getApplicationContext()) : "[]"; }
        @JavascriptInterface public String lanResolve(String k, String host) { return ok(k) ? Lan.resolve(host) : ""; }
        /** whether the app may read films and music on the device's drives; lanAsk asks once and answers MKLanPerm(ok) */
        @JavascriptInterface public boolean lanPerm(String k) { return ok(k) && lanGranted(); }
        @JavascriptInterface public void lanAsk(String k) {
            if (!ok(k)) return;
            if (lanGranted()) { runOnUiThread(() -> web.evaluateJavascript("window.MKLanPerm&&MKLanPerm(true)", null)); return; }
            runOnUiThread(() -> requestPermissions(Build.VERSION.SDK_INT >= 33 ? new String[]{"android.permission.READ_MEDIA_VIDEO", "android.permission.READ_MEDIA_AUDIO"}
                : new String[]{Manifest.permission.READ_EXTERNAL_STORAGE}, REQ_LAN));
        }
        @JavascriptInterface public String dlSpace(String k) { return ok(k) ? Downloads.space(getApplicationContext()) : "[]"; }
        /** 1.8.0: Slow internet mode: the TV player keeps minutes of the film ready instead of seconds */
        @JavascriptInterface public boolean setSlow(String k, boolean on) {
            if (!ok(k)) return false;
            getSharedPreferences("mk", MODE_PRIVATE).edit().putBoolean("slow", on).apply();
            return true;
        }
        /** 1.5.0 new-episode notifications (phones and tablets): turn on/off; "on", "off", "asking" or "tv" */
        @JavascriptInterface public String epEnable(String k, boolean on) {
            if (!ok(k)) return "off";
            if (tv) return "tv";
            if (on && Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                runOnUiThread(() -> requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, REQ_NOTIFY));
                return "asking";
            }
            EpisodeAlerts.setEnabled(getApplicationContext(), on);
            return on ? "on" : "off";
        }
        @JavascriptInterface public boolean epOn(String k) { return ok(k) && !tv && EpisodeAlerts.enabled(getApplicationContext()); }
        /** the series to watch for: {shows:[{id, name, reached}]} (reached = season*1000+episode) */
        @JavascriptInterface public void epSync(String k, String json) { if (ok(k) && !tv && json != null && json.length() < 200000) EpisodeAlerts.sync(getApplicationContext(), json); }
        @JavascriptInterface public String dlList(String k) { return ok(k) ? Downloads.list(getApplicationContext()) : "[]"; }
        @JavascriptInterface public boolean dlRemove(String k, String id) { return ok(k) && id != null && Downloads.remove(getApplicationContext(), id); }
        /** Plays a finished download in the app's player; it reports back through MKNative.done like the TV player. */
        @JavascriptInterface public boolean dlPlay(String k, String id, int startMs) {
            if (!ok(k) || id == null) return false;
            Intent i = Downloads.playIntent(MainActivity.this, id, startMs);
            if (i == null) return false;
            runOnUiThread(() -> { try { startActivityForResult(i, REQ_PLAY); } catch (Exception ignored) { } });
            return true;
        }
        /** Phones: the page says a film is playing (or stopped) and its frame size, so leaving the app shrinks it into a window. */
        @JavascriptInterface public void pipState(String k, boolean playing, int w, int h) {
            if (!ok(k) || tv) return;
            pipPlaying = playing; if (w > 0 && h > 0) { pipW = w; pipH = h; }
            if (Build.VERSION.SDK_INT >= 31) runOnUiThread(() -> { try { setPictureInPictureParams(pipParams()); } catch (Exception ignored) { } });
        }
        /** Phones: the player's picture-in-picture button (WebViews have no requestPictureInPicture). */
        @JavascriptInterface public boolean pip(String k) {
            if (!ok(k) || tv || Build.VERSION.SDK_INT < 26) return false;
            runOnUiThread(MainActivity.this::enterPip);
            return true;
        }
        /** The TV player: {url, title, sub, startMs, subUrl, matchRate}. 1.8.1: http(s) addresses only (films on this
            device play through dlPlay, never a file:// or content:// address from the page). */
        /** 1.10.0: the addresses of the TV services the person added in Live TV (JSON array of URLs). Only these hosts
            get past cleartext() and CORS, fetched by the app (Iptv). Returns how many hosts were kept, or -1. */
        @JavascriptInterface public int iptvHosts(String k, String json) {
            if (!ok(k) || json == null || json.length() > 20000) return -1;
            return Iptv.set(getApplicationContext(), json);
        }
        /** 1.17.20: the headers the app sends for the person's TV servers when the page asks (Stalker portals, see Iptv.HDR_OK) */
        @JavascriptInterface public String iptvHeaders(String k) { return ok(k) ? android.text.TextUtils.join(",", Iptv.HDR_OK) : ""; }
        /** 1.11.0 live TV recording (RecService): {url, headers, name, channel, stopAt, catchup, meta} → id or "error: ..." */
        @JavascriptInterface public String recStart(String k, String json) {
            if (!ok(k) || json == null || json.length() > 20000) return "error: not allowed here";
            return RecService.start(getApplicationContext(), json);
        }
        @JavascriptInterface public boolean recStop(String k, String id) { return ok(k) && id != null && RecService.stop(id); }
        /** a programme from the guide: {id, url, headers, name, channel, logo, start, end}; an exact alarm starts it, app open or not */
        @JavascriptInterface public boolean recPlan(String k, String json) { return ok(k) && json != null && json.length() < 20000 && RecService.plan(getApplicationContext(), json); }
        @JavascriptInterface public boolean recUnplan(String k, String id) { return ok(k) && id != null && RecService.unplan(getApplicationContext(), id); }
        // 1.17.19: what the HDMI connection says it takes, for Settings > Sound to a receiver
        // 1.17.20 Private DNS (PrivateDns): the saved choice and what is running, change it (applies at once), check the service
        @JavascriptInterface public String dnsGet(String k) { return ok(k) ? PrivateDns.state(getApplicationContext()) : "{}"; }
        @JavascriptInterface public String dnsSet(String k, String json) { return ok(k) && json != null && json.length() < 1000 ? PrivateDns.set(getApplicationContext(), json) : "error: not allowed here"; }
        @JavascriptInterface public String dnsTest(String k, String json) { return ok(k) && (json == null || json.length() < 1000) ? PrivateDns.test(getApplicationContext(), json) : "{}"; }
        /** 1.18.1: Live TV channel when the TV wakes (TVs only): {on, name} in, state out */
        /** 1.18.1: the channels that have buttons, for shortcuts outside the app ([{k, n, b}]) */
        @JavascriptInterface public void chSync(String k, String json) { if (ok(k) && json != null && json.length() < 30000) { final android.content.Context c = getApplicationContext(); new Thread(() -> ChannelLinks.sync(c, json)).start(); } }
        /** 1.18.1: channel buttons from anywhere (KeyService): state, Android's accessibility settings, and "press the button now" */
        @JavascriptInterface public String keySvc(String k) { if (!ok(k)) return "{}"; try { return new JSONObject().put("on", KeyService.enabled(getApplicationContext())).put("live", KeyService.live != null).put("tv", tv).toString(); } catch (Exception e) { return "{}"; } }
        @JavascriptInterface public boolean keyPerm(String k) {
            if (!ok(k)) return false;
            for (String a : new String[] { android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS, android.provider.Settings.ACTION_SETTINGS }) {
                try { Intent i = new Intent(a).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); if (i.resolveActivity(getPackageManager()) == null) continue; startActivity(i); return true; } catch (Exception ignored) { }
            }
            return false;
        }
        @JavascriptInterface public boolean keyLearn(String k) { return ok(k) && KeyService.learn(); }
        @JavascriptInterface public String wakeGet(String k) { return ok(k) && tv ? TvWake.state(getApplicationContext(), tv) : "{}"; }
        @JavascriptInterface public String wakeSet(String k, String json) { return ok(k) && tv && json != null && json.length() < 1000 ? TvWake.set(getApplicationContext(), json, tv) : "{}"; }
        @JavascriptInterface public boolean wakePerm(String k) { return ok(k) && tv && TvWake.askPermission(MainActivity.this); }
        @JavascriptInterface public String audioCaps(String k) { return ok(k) ? AudioOut.caps(getApplicationContext()).toString() : "{}"; }
        /** 1.20.0: what this TV does with Dolby Vision (see DvFallback.caps): the page can send profile 7 films to the
            TV player screen when they would show as Dolby Vision there */
        @JavascriptInterface public String dvCaps(String k) { try { return ok(k) ? DvFallback.caps(getApplicationContext()) : "{}"; } catch (Throwable t) { return "{}"; } }
        /** 1.17.19: how the app closed by itself since the page last asked (see Crashes), as a JSON list of short keys */
        @JavascriptInterface public String exits(String k) { return ok(k) ? Crashes.take(getApplicationContext()) : "[]"; }
        /** 1.19.1: details of the newest force close, read once right after exits() (see Crashes.detail) */
        @JavascriptInterface public String crashes(String k) { return ok(k) ? Crashes.takeDetail(getApplicationContext()) : "[]"; }
        @JavascriptInterface public boolean play(String k, String json) {
            if (!ok(k)) return false;
            try {
                JSONObject o = new JSONObject(json);
                String url = o.getString("url"), subUrl = o.optString("subUrl", "");
                if (!webUrl(url) || !(subUrl.isEmpty() || webUrl(subUrl))) return false;
                Intent i = new Intent(MainActivity.this, PlayerActivity.class)
                    .putExtra("url", url).putExtra("title", o.optString("title")).putExtra("sub", o.optString("sub"))
                    .putExtra("startMs", o.optInt("startMs", 0)).putExtra("subUrl", subUrl).putExtra("matchRate", o.optBoolean("matchRate", true)).putExtra("audioLang", o.optString("audioLang", ""))
                    .putExtra("headers", o.has("headers") ? o.getJSONObject("headers").toString() : "")
                    .putExtra("engine", o.optString("engine", getSharedPreferences("mk", MODE_PRIVATE).getString("engine", "exo")))
                    .putExtra("slow", getSharedPreferences("mk", MODE_PRIVATE).getBoolean("slow", false))
                    // 1.9.0: skip times (seconds), whether a next episode exists, auto-skip, and libass styling (on unless turned off)
                    .putExtra("skips", o.has("skips") && o.optJSONObject("skips") != null && o.getJSONObject("skips").toString().length() < 4000 ? o.getJSONObject("skips").toString() : "")
                    .putExtra("hasNext", o.optBoolean("hasNext", false)).putExtra("autoSkip", o.optBoolean("autoSkip", false))
                    .putExtra("autoNext", o.optBoolean("autoNext", false)).putExtra("upNextAt", o.optInt("upNextAt", 45))
                    .putExtra("zap", o.optBoolean("zap", false)).putExtra("zapFlip", o.optBoolean("zapFlip", false))
                    .putExtra("ass", o.optBoolean("ass", true))
                    // 1.20.0: Dolby Vision profile 7 shown as 8.1 where the TV only takes 8 (on unless the page turns it off)
                    .putExtra("dv81", o.optBoolean("dv81", true))
                    // 1.17.19: Settings › Playback › Clock on screen: "off", "controls" or "always"
                    .putExtra("clock", o.optString("clock", "off"));
                if (o.has("spdif")) i.putExtra("spdif", AudioOut.clean(o.optString("spdif"))); // 1.17.19: Sound to a receiver
                runOnUiThread(() -> { try { keepPage(true); startActivityForResult(i, REQ_PLAY); } catch (Exception ignored) { keepPage(false); } });
                return true;
            } catch (Exception e) { return false; }
        }
        /** 1.15.0: MKCinema Player under the web player (phones and tablets, see UnderPlayer): the page's MkNative sends
            the same commands as to the Windows app. The answer is the result, or "ERR:" and why. */
        @JavascriptInterface public String mpv(String k, String c, String arg) {
            if (!ok(k)) return "ERR:not allowed here";
            try {
                UnderPlayer u; synchronized (MainActivity.this) { if (under == null) under = new UnderPlayer(MainActivity.this); u = under; }
                return u.cmd(c, arg);
            } catch (Throwable e) { return "ERR:" + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()); }
        }
        /** 1.7.0: the TV player's engine, from Settings › Playback (see PlayerActivity.maybeStart for the names) */
        @JavascriptInterface public boolean setEngine(String k, String e) {
            // 1.14.0: "mpv" (MKCinema Player, the default; older pages send "exo" for it), "exoplayer", "system"
            if (!ok(k) || !("exo".equals(e) || "mpv".equals(e) || "exoplayer".equals(e) || "system".equals(e))) return false;
            getSharedPreferences("mk", MODE_PRIVATE).edit().putString("engine", e).apply();
            return true;
        }
        /** Updates: downloads the new APK and opens the system installer over this app; settings and sign-in stay.
            1.8.1: only from MKCinema's own download addresses, and only an APK signed with this app's key. */
        @JavascriptInterface public boolean update(String k, String url) {
            if (!ok(k)) return false;
            if (!updateUrlOk(url)) { js("window.toast&&toast('Update rejected: that is not an MKCinema download','err',6000)"); return false; }
            runOnUiThread(() -> startUpdate(url, false));
            return true;
        }
        /** 1.13.0: automatic updates. The new APK downloads in the background and installs a few minutes after you leave
            the app (never while a film, a recording, a download or AirPlay is running). On Android 12 and later it installs
            without asking once MKCinema has installed an update of its own before; otherwise the page offers Install.
            False when this app may not install apps yet (the page then shows its usual Update bar). */
        @JavascriptInterface public boolean updateAuto(String k, String url) {
            if (!ok(k) || !updateUrlOk(url)) return false;
            if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) return false;
            if (autoState == 1 || autoState == 2) return true;
            runOnUiThread(() -> startUpdate(url, true));
            return true;
        }
        /** 1.13.0: installs an update that already downloaded, with the system's Install prompt */
        @JavascriptInterface public boolean updateInstall(String k) {
            if (!ok(k)) return false;
            File apk = UpdateFiles.file(MainActivity.this); if (!apk.exists()) return false;
            // 1.17.4: the timed install after leaving the app must not run a second time
            runOnUiThread(() -> later.removeCallbacks(autoInstall)); if (autoState == 2) autoState = 3;
            new Thread(() -> { String why = checkApk(apk); if (why != null) { apk.delete(); autoState = 0; updFail("the downloaded file was refused: " + why); return; } if (!installApk(apk, false)) { autoState = 2; updFail("the installer could not start"); } }).start();
            return true;
        }
        /** 1.17.4: how the update download is going, so the page can show a progress line and Install.
            {"a": 0 none | 1 downloading by itself | 2 downloaded and checked | 3 installing, "auto": by itself,
             "st": 1 starting, 2 downloading, 0 not downloading (same numbers as DownloadManager used before 1.17.10),
             "d": bytes so far, "t": total bytes (-1 unknown), "why": paused reason} */
        @JavascriptInterface public String updateProgress(String k) {
            if (!ok(k)) return "null";
            JSONObject o = new JSONObject();
            try {
                o.put("a", autoState).put("auto", updAuto).put("st", 0).put("d", 0).put("t", -1).put("err", updErr);
                // 1.17.10: the app downloads the update itself (see download), so the numbers come from there
                o.put("st", dlSt).put("d", dlDone).put("t", dlTotal);
            } catch (Exception e) { return "null"; }
            return o.toString();
        }
        /** Trailers on TVs: hands a YouTube video id to the YouTube app, whose player uses the TV's video hardware.
            False when no YouTube app takes it, so the page plays the trailer itself. */
        @JavascriptInterface public boolean youtube(String k, String id) {
            if (!ok(k) || id == null || !id.matches("[A-Za-z0-9_-]{6,20}")) return false;
            PackageManager pm = getPackageManager();
            Uri watch = Uri.parse("https://www.youtube.com/watch?v=" + id);
            for (String pkg : YT_APPS) {
                for (Uri u : new Uri[] { watch, Uri.parse("vnd.youtube:" + id) }) {
                    Intent i = new Intent(Intent.ACTION_VIEW, u).setPackage(pkg).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    if (i.resolveActivity(pm) == null) continue;
                    runOnUiThread(() -> { try { startActivity(i); } catch (Exception ignored) { } });
                    return true;
                }
            }
            return false;
        }
        /** 1.8.1: the Exit button of the TV's "Leaving MKCinema?" prompt */
        @JavascriptInterface public void exit(String k) { if (ok(k)) runOnUiThread(MainActivity.this::finishAndRemoveTask); }
        /** 1.12.0: AirPlay to an Apple TV (AirPlayService): find TVs, send a link, the TV's code, controls */
        @JavascriptInterface public boolean apScan(String k) { if (!ok(k) || tv) return false; runOnUiThread(() -> AirPlayService.scan(MainActivity.this)); return true; }
        @JavascriptInterface public String apPlay(String k, String json) { if (!ok(k) || tv || json == null || json.length() > 20000) return "error: not allowed here"; return AirPlayService.play(MainActivity.this, json); }
        @JavascriptInterface public void apPin(String k, String pin) { if (ok(k)) AirPlayService.pin(pin); }
        @JavascriptInterface public void apCtl(String k, String cmd, String arg) { if (ok(k) && cmd != null) AirPlayService.ctl(cmd, arg); }
        @JavascriptInterface public void apForget(String k, String id) { if (ok(k) && id != null) AirPlayService.forget(getApplicationContext(), id); }
        /** 1.12.2: add a TV the scan can't see, by its address; and what the scan heard */
        @JavascriptInterface public void apAdd(String k, String ip) { if (ok(k) && !tv && ip != null && ip.length() < 64) AirPlayService.probeLater(getApplicationContext(), ip, true); }
        /** 1.19.6: the page is about to open a window (w) or go to an address (n); see pageAsks */
        @JavascriptInterface public void out(String k, String kind, String url) { if (ok(k)) pageAsks(kind, url); }
        /** 1.19.6: the page's guard is in place (nav: it reports its own moves), or turned off (localStorage 'mkc:guardOff') */
        @JavascriptInterface public void guard(String k, boolean nav, boolean off) { if (ok(k)) { navApi = nav; guardOff = off; } }
        /** 1.19.6: {"list":domains,"blocked":requests,"stopped":windows and moves} since the app started */
        @JavascriptInterface public String filterStats(String k) {
            if (!ok(k)) return "{}";
            return "{\"list\":" + Filter.size() + ",\"blocked\":" + Filter.hits.get() + ",\"stopped\":" + stopped.get() + ",\"off\":" + guardOff + ",\"loadMs\":" + Filter.loadMs + "}";
        }
        @JavascriptInterface public String apDiag(String k) { return ok(k) ? AirPlayService.diag() : "[]"; }
        @JavascriptInterface public String apState(String k) {
            if (!ok(k)) return "{}";
            try { return new JSONObject().put("state", AirPlayService.session == null ? "idle" : AirPlayService.lastState).put("pos", AirPlayService.lastPos).put("dur", AirPlayService.lastDur)
                .put("tv", AirPlayService.current == null ? "" : AirPlayService.current.name).put("kind", AirPlayService.current == null ? "" : AirPlayService.current.kind).toString(); } catch (Exception e) { return "{}"; }
        }
    }

    /** Every MKAndroid method, for BRIDGE_JS */
    static final String[] BRIDGE_METHODS = { "voice", "voiceStop", "version", "fps", "watchNext", "watchNextRemove", "p2pStart", "p2pStop",
        "p2pAvailable", "dlStart", "dlSpace", "setSlow", "epEnable", "epOn", "epSync", "dlList", "dlRemove", "dlPlay", "pipState", "pip", "play",
        "setEngine", "update", "youtube", "exit", "iptvHosts", "iptvHeaders", "recStart", "recStop", "recPlan", "recUnplan",
        "apScan", "apPlay", "apPin", "apCtl", "apForget", "apState", "signIn", "apAdd", "apDiag", "updateAuto", "updateInstall", "updateProgress", "mpv",
        "mirrorStart", "mirrorSignal", "mirrorStop", "mirrorOn", "widgetOn", "widgetSync", "watchNextAll", "bars", "audioCaps",
        "dnsGet", "dnsSet", "dnsTest", "lanStart", "lanStop", "lanAvailable", "lanVolumes", "lanResolve", "lanPerm", "lanAsk", "abi",
        "wakeGet", "wakeSet", "wakePerm", "chSync", "keySvc", "keyPerm", "keyLearn", "exits", "crashes", "hz", "hzSet", "out", "guard", "filterStats", "dvCaps" };

    static String newKey() {
        byte[] b = new byte[24]; new SecureRandom().nextBytes(b);
        StringBuilder sb = new StringBuilder(); for (byte x : b) sb.append(String.format(Locale.US, "%02x", x & 0xff));
        return sb.toString();
    }

    /* 1.19.6: part of bridgeJs (raw = the bridge, K = the key). Tells the app about the page's own window.open calls,
       link taps and (Chromium 102+, the Navigation API, which reports only moves the page itself makes) every move
       away, just before each happens; frames from other sites can't reach any of it. */
    static final String GUARD_JS = "if(typeof raw.out==='function'){"
        + "var ask=function(t,u){try{raw.out(K,t,String(u==null?'':u));}catch(x){}};"
        + "var op=window.open;window.open=function(u){ask('w',u);return op.apply(window,arguments);};"
        + "document.addEventListener('click',function(e){var a=e.target;while(a&&a.nodeName!=='A'&&a.nodeName!=='AREA')a=a.parentNode;"
        + "if(!a||!a.href)return;var t=(a.getAttribute('target')||'').toLowerCase();"
        + "if(t&&t!=='_self'&&t!=='_top'&&t!=='_parent')ask('w',a.href);else ask('n',a.href);},true);"
        + "var nav=window.top===window&&!!(window.navigation&&window.navigation.addEventListener);"
        + "if(nav)window.navigation.addEventListener('navigate',function(e){ask('n',e.destination&&e.destination.url);});"
        + "var off=false;try{off=localStorage.getItem('mkc:guardOff')==='1';}catch(x){}"
        + "if(window.top===window)try{raw.guard(K,nav,off);}catch(x){}}";

    /** Runs in MKCinema's own pages only: swaps window.MKAndroid for an object with the same methods that adds the
        key as the first argument, so the web app calls MKAndroid as before. Frames from other sites see only the raw
        bridge, which refuses calls without the key. */
    String bridgeJs() {
        StringBuilder names = new StringBuilder();
        for (String n : BRIDGE_METHODS) names.append(names.length() == 0 ? "" : ",").append('"').append(n).append('"');
        StringBuilder hosts = new StringBuilder();
        for (String h : APP_HOSTS) hosts.append(hosts.length() == 0 ? "" : ",").append('"').append(h).append('"');
        return "(function(){try{"
            + "if(location.protocol!=='https:'||[" + hosts + "].indexOf(location.hostname)<0)return;"
            + "var raw=window.MKAndroid;if(!raw||raw.__mk)return;"
            + "var K='" + key + "',w={};"
            + "[" + names + "].forEach(function(n){if(typeof raw[n]!=='function')return;"
            + "w[n]=function(){var a=[K];for(var i=0;i<arguments.length;i++)a.push(arguments[i]);return raw[n].apply(raw,a);};});"
            + "Object.defineProperty(w,'__mk',{value:true});"
            + "try{Object.defineProperty(window,'MKAndroid',{value:Object.freeze(w),writable:false,configurable:false,enumerable:true});}catch(e){window.MKAndroid=w;}"
            + GUARD_JS
            + "}catch(e){}})()";
    }

    /** When the WebView can't run a document-start script, the key goes to the main page as early as possible instead. */
    void giveKey(WebView v) {
        if (docStart || v != web) return;
        String u = v.getUrl();
        if (u == null || !appHost(hostOf(u))) return;
        v.evaluateJavascript(bridgeJs(), null);
    }

    /** An http or https address (the player and its subtitles take nothing else from the page) */
    static boolean webUrl(String u) {
        if (u == null) return false;
        String l = u.toLowerCase(Locale.US);
        return (l.startsWith("https://") || l.startsWith("http://")) && !Filter.blockedUrl(u); // 1.19.6: never a blocked domain
    }

    /** plain http:// from the page goes only to this device and the home network (Jellyfin, Emby, the torrent
        engine on 127.0.0.1). Elsewhere only pictures and video may load over http, like in a browser: scripts, frames
        and data are blocked, so nobody on the network can rewrite what MKCinema runs or reads. */
    static WebResourceResponse cleartext(WebResourceRequest r) {
        // 1.10.0: the person's own TV servers (Xtream or playlist) are fetched by the app itself, see Iptv
        WebResourceResponse tv = Iptv.intercept(r);
        if (tv != null) return tv;
        try {
            Uri u = r.getUrl();
            if (!"http".equalsIgnoreCase(u.getScheme()) || r.isForMainFrame() || lanHost(u.getHost())) return null;
            String accept = null, range = null;
            Map<String, String> hd = r.getRequestHeaders();
            if (hd != null) for (Map.Entry<String, String> e : hd.entrySet()) {
                if ("accept".equalsIgnoreCase(e.getKey())) accept = e.getValue();
                else if ("range".equalsIgnoreCase(e.getKey())) range = e.getValue();
            }
            String a = accept == null ? "" : accept.toLowerCase(Locale.US);
            if (range != null || a.startsWith("image/") || a.startsWith("video/") || a.startsWith("audio/")) return null;
            return new WebResourceResponse("text/plain", "utf-8", 403, "Blocked", new java.util.HashMap<>(), new java.io.ByteArrayInputStream(new byte[0]));
        } catch (Exception e) { return null; }
    }

    /** This device or the home network: localhost, private, link-local and CGNAT (Tailscale) addresses, .local/.lan names and one-word names */
    static boolean lanHost(String h) {
        if (h == null || h.isEmpty()) return false;
        h = h.toLowerCase(Locale.US);
        if (h.startsWith("[") && h.endsWith("]")) h = h.substring(1, h.length() - 1);
        if (h.equals("localhost") || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".lan") || h.endsWith(".home.arpa") || h.endsWith(".internal")) return true;
        if (h.contains(":")) return h.equals("::1") || h.startsWith("fe8") || h.startsWith("fe9") || h.startsWith("fea") || h.startsWith("feb") || h.startsWith("fc") || h.startsWith("fd");
        if (h.matches("\\d{1,3}(\\.\\d{1,3}){3}")) {
            String[] p = h.split("\\."); int a = Integer.parseInt(p[0]), b = Integer.parseInt(p[1]);
            return a == 10 || a == 127 || (a == 169 && b == 254) || (a == 172 && b >= 16 && b <= 31) || (a == 192 && b == 168) || (a == 100 && b >= 64 && b <= 127);
        }
        return !h.contains(".");
    }

    /** updates come only over https from MKCinema's site or this project's GitHub releases */
    static boolean updateUrlOk(String url) {
        try {
            if (url == null) return false;
            Uri u = Uri.parse(url);
            if (!"https".equals(u.getScheme()) || u.getUserInfo() != null || u.getPort() != -1 || u.getHost() == null) return false;
            String h = u.getHost().toLowerCase(Locale.US), p = u.getPath() == null ? "" : u.getPath();
            if (p.contains("..") || !p.toLowerCase(Locale.US).endsWith(".apk")) return false;
            if (h.equals("mkcinema.app") || h.equals("app.mkcinema.app")) return true;
            return h.equals("github.com") && p.startsWith("/itbelikethatbruh/mkcinema/releases/download/");
        } catch (Exception e) { return false; }
    }

    static final String UPD_FILE = "MKCinema-update.apk";
    static volatile boolean updAuto;
    /** 1.17.6: why the last update failed ("" while none did); shown on the page, and kept in the app log */
    static volatile String updErr = "";
    static void updFail(String why) {
        updErr = why == null || why.isEmpty() ? "it stopped for an unknown reason" : why;
        toPage("window.MkUpdProg&&MkUpdProg.fail&&MkUpdProg.fail(" + JSONObject.quote(updErr) + ");"
            + "if(typeof MKLog!=='undefined')MKLog.add('update'," + JSONObject.quote("android update failed: " + updErr + " (" + Build.MODEL + ", Android " + Build.VERSION.RELEASE + ", app " + VER + ")") + ")");
    }
    /** a DownloadManager failure in plain words */
    static String dlWhy(Cursor cur) {
        try {
            int st = cur.getInt(cur.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)), r = cur.getInt(cur.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
            if (st != DownloadManager.STATUS_FAILED) return "the download did not finish (status " + st + ")";
            if (r >= 400 && r < 600) return "the server answered " + r;
            switch (r) {
                case DownloadManager.ERROR_INSUFFICIENT_SPACE: return "there is not enough free space";
                case DownloadManager.ERROR_DEVICE_NOT_FOUND: return "storage is not available";
                case DownloadManager.ERROR_TOO_MANY_REDIRECTS: return "the link redirected too many times";
                case DownloadManager.ERROR_HTTP_DATA_ERROR: case DownloadManager.ERROR_CANNOT_RESUME: return "the connection broke";
                default: return "the download failed (code " + r + ")";
            }
        } catch (Exception e) { return "the download failed"; }
    }
    /** 0 nothing, 1 downloading, 2 ready to install when the app is left, 3 installing */
    static volatile int autoState = 0;
    final android.os.Handler later = new android.os.Handler(android.os.Looper.getMainLooper());
    final Runnable autoInstall = () -> {
        if (autoState != 2 || resumed) return;
        // never under a film, a recording, a download or an AirPlay session: try again later
        if (pipPlaying || PlayerActivity.open || !RecService.jobs.isEmpty() || DlService.running || AirPlayService.session != null) { later.postDelayed(this.autoInstall, 10 * 60_000L); return; }
        autoState = 3;
        new Thread(() -> { File apk = UpdateFiles.file(this); String bad = checkApk(apk); if (bad == null) installApk(apk, true); else { apk.delete(); autoState = 0; updFail("the downloaded file was refused: " + bad); } }).start();
    };
    void startUpdate(String url) { startUpdate(url, false); }
    void startUpdate(String url, boolean auto) {
        if (!auto && Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            try { startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))); } catch (Exception ignored) { }
            web.evaluateJavascript("window.toast&&toast('Allow MKCinema to install apps, then press Update again','info',7000)", null);
            return;
        }
        // 1.17.10: downloaded by the app itself. Android's DownloadManager stayed queued at 0 bytes on some phones
        // (owner's phone, 1.17.8 -> 1.17.9) and nothing could get it moving.
        later.removeCallbacks(autoInstall); if (!auto) autoState = 0;
        File old = UpdateFiles.file(this); if (old.exists()) old.delete(); // an older copy must never be installed in place of this one
        final int gen = ++updGen;
        updAuto = auto; updErr = ""; dlDone = 0; dlTotal = -1; dlSt = 1; if (auto) autoState = 1;
        clearOldDownloads();
        new Thread(() -> download(url, gen, auto), "mk-update").start();
    }

    static volatile int updGen = 0, dlSt = 0;
    static volatile long dlDone = 0, dlTotal = -1;

    /** 1.17.10: downloads the update straight into the app's private storage (no other app can swap it there), with
        up to 3 tries, then checks it is MKCinema signed with this app's key, and only then installs it (UpdateFiles).
        A newer startUpdate (gen) makes this one stop. */
    void download(String url, int gen, boolean auto) {
        File apk = UpdateFiles.file(this), part = new File(apk.getPath() + ".part");
        String why = null;
        for (int tryNo = 1; tryNo <= 3 && gen == updGen; tryNo++) {
            java.net.HttpURLConnection c = null;
            try {
                apk.getParentFile().mkdirs(); part.delete(); dlDone = 0; dlSt = 1;
                c = (java.net.HttpURLConnection) Filter.check(new java.net.URL(url)).openConnection();
                c.setInstanceFollowRedirects(true); c.setConnectTimeout(20000); c.setReadTimeout(30000);
                int code = c.getResponseCode();
                if (!"https".equals(c.getURL().getProtocol())) { why = "the download link left https"; break; }
                if (code != 200) { why = "the server answered " + code; if (code >= 400 && code < 500) break; continue; }
                dlTotal = c.getContentLengthLong(); dlSt = 2;
                try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(part)) {
                    byte[] b = new byte[65536]; int n;
                    while ((n = in.read(b)) > 0) { if (gen != updGen) return; out.write(b, 0, n); dlDone += n; }
                }
                if (dlTotal > 0 && dlDone != dlTotal) { why = "the connection broke"; continue; }
                if (!part.renameTo(apk)) { why = "the update could not be saved"; break; }
                why = null; break;
            } catch (java.net.UnknownHostException e) { why = "there is no internet connection";
            } catch (java.net.SocketTimeoutException e) { why = "the connection timed out";
            } catch (java.io.IOException e) { why = e.getMessage() != null && e.getMessage().contains("ENOSPC") ? "there is not enough free space" : "the connection broke (" + e.getClass().getSimpleName() + ")";
            } catch (Exception e) { why = "the download could not start: " + e.getClass().getSimpleName();
            } finally { if (c != null) c.disconnect(); }
            if (gen != updGen) return;
            try { Thread.sleep(3000L * tryNo); } catch (InterruptedException ie) { return; }
        }
        if (gen != updGen) return;
        dlSt = 0;
        if (why != null) { part.delete(); if (auto) autoState = 0; updFail(why); return; }
        afterDownload(apk, auto);
    }

    void afterDownload(File apk, boolean auto) {
        try {
            String bad = checkApk(apk);
            if (bad != null) { apk.delete(); if (auto) autoState = 0; updFail("the downloaded file was refused: " + bad); return; }
            if (auto) {
                autoState = 2;
                js("window.MkAutoUpd&&MkAutoUpd.ready()");
                runOnUiThread(() -> { if (!resumed) { later.removeCallbacks(autoInstall); later.postDelayed(autoInstall, 3 * 60_000L); } });
                return;
            }
            if (installApk(apk, false)) return;
            Uri cu = Uri.parse("content://" + getPackageName() + ".update/" + UPD_FILE);
            Intent inst = new Intent(Intent.ACTION_VIEW).setDataAndType(cu, "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            runOnUiThread(() -> { try { startActivity(inst); } catch (Exception e) { updFail("the installer could not open"); } });
        } catch (Exception e) { apk.delete(); if (auto) autoState = 0; updFail("the update could not be saved: " + e.getClass().getSimpleName()); }
    }

    /** 1.17.10: update downloads that older versions left queued in Android's DownloadManager (they could block it) */
    void clearOldDownloads() {
        try {
            DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
            ArrayList<Long> ids = new ArrayList<>();
            try (Cursor cur = dm.query(new DownloadManager.Query())) {
                while (cur != null && cur.moveToNext()) {
                    if ("MKCinema update".equals(cur.getString(cur.getColumnIndexOrThrow(DownloadManager.COLUMN_TITLE)))) ids.add(cur.getLong(cur.getColumnIndexOrThrow(DownloadManager.COLUMN_ID)));
                }
            }
            long[] a = new long[ids.size()]; for (int i = 0; i < a.length; i++) a[i] = ids.get(i);
            if (a.length > 0) dm.remove(a);
        } catch (Exception ignored) { }
    }

    /** 1.13.0: installs through the system's package installer session, so MKCinema becomes the app that installed
        itself and later updates (Android 12+) can install without a prompt. The result arrives in UpdateResult.
        False when the session could not be made (the caller then opens the installer the old way). */
    boolean installApk(File apk, boolean silent) {
        try {
            android.content.pm.PackageInstaller pi = getPackageManager().getPackageInstaller();
            android.content.pm.PackageInstaller.SessionParams sp = new android.content.pm.PackageInstaller.SessionParams(android.content.pm.PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            sp.setAppPackageName(getPackageName());
            if (Build.VERSION.SDK_INT >= 31) sp.setRequireUserAction(silent ? android.content.pm.PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED : android.content.pm.PackageInstaller.SessionParams.USER_ACTION_REQUIRED);
            int sid = pi.createSession(sp);
            try (android.content.pm.PackageInstaller.Session s = pi.openSession(sid)) {
                try (InputStream in = new java.io.FileInputStream(apk); OutputStream out = s.openWrite("base.apk", 0, apk.length())) {
                    byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) out.write(b, 0, n);
                    s.fsync(out);
                }
                Intent cb = new Intent(this, UpdateResult.class).setPackage(getPackageName()).putExtra("silent", silent);
                int fl = android.app.PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? android.app.PendingIntent.FLAG_MUTABLE : 0);
                s.commit(android.app.PendingIntent.getBroadcast(this, sid, cb, fl).getIntentSender());
            }
            return true;
        } catch (Exception e) { if (silent) autoState = 2; return false; }
    }

    /** null when apk is MKCinema signed with the same key as this app (or a key this app's key was rotated to), else why not */
    @SuppressWarnings("deprecation")
    String checkApk(File apk) {
        PackageManager pm = getPackageManager();
        int fl = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES | PackageManager.GET_SIGNATURES : PackageManager.GET_SIGNATURES;
        PackageInfo a = pm.getPackageArchiveInfo(apk.getPath(), fl);
        if (a == null) return "the file is not an app";
        if (!getPackageName().equals(a.packageName)) return "it is a different app";
        PackageInfo me;
        try { me = pm.getPackageInfo(getPackageName(), fl); } catch (Exception e) { return "this app's key could not be read"; }
        Set<String> mine = certs(me, false), theirs = certs(a, true);
        if (mine.isEmpty() || theirs.isEmpty() || !theirs.containsAll(mine)) return "it is not signed by MKCinema";
        long av = Build.VERSION.SDK_INT >= 28 ? a.getLongVersionCode() : a.versionCode, mv = Build.VERSION.SDK_INT >= 28 ? me.getLongVersionCode() : me.versionCode;
        if (av < mv) return "it is older than this app";
        return null;
    }

    /** SHA-256 of the signing certificates; with history, also the keys the signer was rotated from */
    @SuppressWarnings("deprecation")
    static Set<String> certs(PackageInfo pi, boolean history) {
        Set<String> out = new HashSet<>();
        Signature[] sigs = null;
        if (Build.VERSION.SDK_INT >= 28 && pi.signingInfo != null) {
            sigs = pi.signingInfo.hasMultipleSigners() || !history ? pi.signingInfo.getApkContentsSigners() : pi.signingInfo.getSigningCertificateHistory();
        }
        if (sigs == null || sigs.length == 0) sigs = pi.signatures;
        if (sigs == null) return out;
        try {
            for (Signature s : sigs) {
                byte[] d = MessageDigest.getInstance("SHA-256").digest(s.toByteArray());
                StringBuilder sb = new StringBuilder(); for (byte x : d) sb.append(String.format(Locale.US, "%02x", x & 0xff));
                out.add(sb.toString());
            }
        } catch (Exception e) { out.clear(); }
        return out;
    }

    Intent speechIntent(String lang) {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_WEB_SEARCH);
        if (lang != null && !lang.isEmpty()) i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        i.putExtra(RecognizerIntent.EXTRA_PROMPT, "Search MKCinema");
        return i;
    }

    /** The system's own listening screen first (Android TV / Google TV), then the recognizer service with the app's mic. */
    void voiceStart(String lang, boolean screen) {
        if (screen) {
            try { startActivityForResult(speechIntent(lang), REQ_VOICE); return; }
            catch (Exception e) { /* fall through to the service */ }
        }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { voiceDone(null, "unavailable"); return; }
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            voiceLang = lang; requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_VOICE_MIC); return;
        }
        listen(lang);
    }

    void listen(String lang) {
        try {
            if (recognizer == null) recognizer = SpeechRecognizer.createSpeechRecognizer(this);
            recognizer.setRecognitionListener(new RecognitionListener() {
                @Override public void onReadyForSpeech(Bundle b) { }
                @Override public void onBeginningOfSpeech() { }
                @Override public void onRmsChanged(float v) { }
                @Override public void onBufferReceived(byte[] b) { }
                @Override public void onEndOfSpeech() { }
                @Override public void onEvent(int t, Bundle b) { }
                @Override public void onPartialResults(Bundle b) {
                    ArrayList<String> r = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    if (r != null && !r.isEmpty()) js("window.MKVoice&&MKVoice.nativePartial(" + JSONObject.quote(r.get(0)) + ")");
                }
                @Override public void onResults(Bundle b) {
                    ArrayList<String> r = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    if (r != null && !r.isEmpty()) voiceDone(r.get(0), ""); else voiceDone(null, "nomatch");
                }
                @Override public void onError(int e) {
                    voiceDone(null, e == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ? "denied"
                        : e == SpeechRecognizer.ERROR_NO_MATCH || e == SpeechRecognizer.ERROR_SPEECH_TIMEOUT ? "nomatch"
                        : e == SpeechRecognizer.ERROR_CLIENT ? "cancelled" : "error");
                }
            });
            Intent i = speechIntent(lang); i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            recognizer.startListening(i);
        } catch (Exception e) { voiceDone(null, "unavailable"); }
    }

    void voiceDone(String text, String err) {
        js("window.MKVoice&&MKVoice.nativeDone(" + (text == null ? "null" : JSONObject.quote(text)) + "," + JSONObject.quote(err) + ")");
    }

    void js(String code) { runOnUiThread(() -> web.evaluateJavascript(code, null)); }

    /** Runs on every page load on a TV: a 1280x720 layout for viewing from the sofa, and helpers for the remote. */
    static final String TV_JS = "(function(){"
        + "var m=document.querySelector('meta[name=viewport]');"
        + "if(!m){m=document.createElement('meta');m.name='viewport';document.head.appendChild(m);}"
        + "var c='width=1280, viewport-fit=cover';if(m.content!==c)m.content=c;"
        + "document.documentElement.classList.add('tv');"
        + "if(window.MKTV)return;"
        + "window.MKTV={key:function(k){document.dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true}));return true;}};"
        + "})()";

    /** Returns true when the page handled Back itself. */
    static final String TV_BACK_JS = "(function(){try{"
        + "var ids=['remote','castLayer','partyLayer','player','trailer','tour','stremioImport','palette','epSheet','askLayer','tastePick','settings','addons','detail','noSrc','rcLayer'];"
        + "var open=ids.some(function(i){var e=document.getElementById(i);return e&&!e.hidden;});"
        + "if(open&&typeof back==='function'){back();return true;}"
        + "if(document.fullscreenElement){document.exitFullscreen();return true;}"
        + "var h=document.querySelector('#tabs .tab');"
        + "if(h&&!h.classList.contains('on')){h.click();return true;}"
        + "}catch(e){}return false;})()";

    PictureInPictureParams pipParams() {
        // Android accepts shapes between 1:2.39 and 2.39:1
        double r = Math.max(1 / 2.39, Math.min(2.39, (double) pipW / pipH));
        PictureInPictureParams.Builder b = new PictureInPictureParams.Builder().setAspectRatio(new Rational((int) Math.round(r * 1000), 1000));
        if (Build.VERSION.SDK_INT >= 31) b.setAutoEnterEnabled(pipPlaying).setSeamlessResizeEnabled(true);
        return b.build();
    }
    void enterPip() {
        if (Build.VERSION.SDK_INT < 26 || tv) return;
        try { if (!getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)) return; enterPictureInPictureMode(pipParams()); } catch (Exception ignored) { }
    }
    @Override protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        // Android 12+ enters by itself (setAutoEnterEnabled); older phones need the call
        if (pipPlaying && Build.VERSION.SDK_INT >= 26 && Build.VERSION.SDK_INT < 31) enterPip();
    }
    @Override public void onPictureInPictureModeChanged(boolean in, Configuration c) {
        super.onPictureInPictureModeChanged(in, c);
        if (in) wasPip = true;
        if (web != null) web.evaluateJavascript("window.MKPip&&MKPip.mode(" + in + ")", null);
    }
    /** 1.19.1: Android warns that memory is running low (in front: RUNNING_LOW 10, RUNNING_CRITICAL 15; behind: COMPLETE
        80). A TV box then ends the app soon after (err:app_exit:low_memory), so the film's read-ahead shrinks at once
        (see UnderPlayer.trim) and the page hears it (window.MkTrim, which can count it and drop pictures it isn't showing). */
    @Override public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level != TRIM_MEMORY_RUNNING_LOW && level != TRIM_MEMORY_RUNNING_CRITICAL && level != TRIM_MEMORY_COMPLETE) return;
        android.util.Log.w("MKCPlayer", "memory running low (" + level + ")");
        UnderPlayer u = under; if (u != null) u.trim(level); else MpvEngine.trimTo(this, level); // 1.19.5: the next film opens smaller too
        if (web != null) { final int lv = level; runOnUiThread(() -> { try { web.evaluateJavascript("window.MkTrim&&MkTrim(" + lv + ")", null); } catch (Throwable ignored) { } }); }

        pushCritical(level);
    }

    /** 1.19.5: WebView hears Android's "running critical" (15) only as a moderate warning, which frees none of its cache of
        decoded pictures (in tests that cache was most of the page's memory on TV Home and only a critical warning emptied
        it). On boxes with 2.5 GB or less, while the app is on screen, pass that warning on as critical, at most once a
        minute. Pictures are decoded again when next drawn. Off on one device: SharedPreferences mk/memPushOff = true. */
    private long lastPush;
    private void pushCritical(int level) {
        try {
            if (level != TRIM_MEMORY_RUNNING_CRITICAL || !resumed) return;
            if (getSharedPreferences("mk", MODE_PRIVATE).getBoolean("memPushOff", false)) return;
            if (MpvEngine.ramTenths(this) > 25) return;
            long now = android.os.SystemClock.elapsedRealtime(); if (now - lastPush < 60_000L) return; lastPush = now;
            android.util.Log.w("MKCPlayer", "passing the low-memory warning on to the page as critical");
            getApplication().onTrimMemory(TRIM_MEMORY_COMPLETE); // reaches the ComponentCallbacks WebView registered on the app
        } catch (Throwable ignored) { }
    }

    @Override protected void onStop() {
        super.onStop();
        // 1.13.0: a downloaded update installs a few minutes after the app is left (see autoInstall)
        if (autoState == 2) { later.removeCallbacks(autoInstall); later.postDelayed(autoInstall, 3 * 60_000L); }
        // The window was swiped away: stop the film instead of playing on unseen
        if (wasPip && web != null) { wasPip = false; web.evaluateJavascript("window.MKPip&&MKPip.closed()", null); }
    }

    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); web.saveState(b); }
    @Override protected void onPause() {
        super.onPause(); resumed = false;
        if (under != null && !(Build.VERSION.SDK_INT >= 24 && isInPictureInPictureMode())) under.pauseForBackground();
        // In the picture-in-picture window the page keeps playing
        if (!(Build.VERSION.SDK_INT >= 24 && isInPictureInPictureMode())) web.onPause();
        CookieManager.getInstance().flush();
    }
    @Override protected void onResume() { super.onResume(); resumed = true; later.removeCallbacks(autoInstall); if (UpdateResult.ask) { UpdateResult.ask = false; js("window.MkAutoUpd&&MkAutoUpd.ask()"); } web.onResume(); if (webDead) reloadWeb(); if (tv && TvWake.take()) wakeTune(); js("window.MkFeeds&&MkFeeds.Keys.svc&&MkFeeds.Keys.svc()"); if (wasPip && !(Build.VERSION.SDK_INT >= 24 && isInPictureInPictureMode())) wasPip = false; }
    /** 1.18.1: the page tunes the person's wake channel (it closes Ambient Mode first and skips kids' seats) */
    void wakeTune() { callPage("MkFeeds", "MkFeeds.Wake.play('the TV waking up')", null); }
    @Override protected void onDestroy() { if (liveAct == this) liveAct = null; if (isFinishing()) new Thread(() -> { P2P.stop(getApplicationContext()); Lan.stop(); }).start(); if (recognizer != null) recognizer.destroy(); if (under != null) under.release(); if (web != null) { ((ViewGroup) web.getParent()).removeView(web); web.destroy(); } super.onDestroy(); }
}
