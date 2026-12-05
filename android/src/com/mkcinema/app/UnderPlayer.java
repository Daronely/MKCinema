package com.mkcinema.app;

import android.graphics.Color;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.View;
import android.widget.FrameLayout;
import dev.jdtech.mpv.MPVLib;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/** 1.15.0: MKCinema Player under the web player, on phones and tablets. The film plays in mpv on a surface UNDER the
    page; while it plays the page is see-through, so what you see and touch is MKCinema's own web player, 1:1: the same
    controls, Audio & subtitles panel, split screen, calls, X-Ray and skips. The page drives mpv through
    MKAndroid.mpv(cmd, arg), the same commands as the Windows app's MKDesktop.player (windows/mpv/cmd.go), and hears
    mpv's news about 8 times a second through MkAndroidPlayer._ev (windows/mpv/state.go). Every command is checked
    here: the page never passes raw mpv options, local paths or scripts, and films and subtitles come over http(s).
    1.17.7: TVs too. There the decoder draws straight onto the surface (mediacodec_embed, like PlayerActivity), so 4K and
    HDR go to the screen untouched, and the page draws the subtitle text it hears as "stext" (embed has no OSD). */
final class UnderPlayer implements MPVLib.EventObserver, MPVLib.LogObserver, SurfaceHolder.Callback {
    final MainActivity a; final Handler h = new Handler(Looper.getMainLooper());
    SurfaceView sv; volatile MPVLib m; String initErr; boolean shown; volatile boolean hasSurface;
    final Object lock = new Object();
    final Map<String, Object> vals = new HashMap<>(); final Set<String> dirty = new HashSet<>(); final Map<String, Object> extra = new HashMap<>();
    int gen; volatile boolean want; final StringBuilder dbg = new StringBuilder();
    void note(String t) { android.util.Log.i("MKCPlayer", "under: " + t); synchronized (lock) { if (dbg.length() < 600) dbg.append(dbg.length() == 0 ? "" : " | ").append(t); extra.put("log", dbg.toString()); } }

    /** the decoder draws straight onto the screen (TVs; the emulator test can ask for it, see selfTestTv) */
    final boolean tv; static volatile boolean testTv;
    UnderPlayer(MainActivity a) { this.a = a; this.tv = a.tv || testTv; }

    /** 1.19.3: picture subtitles on TVs. Blu-ray (PGS), DVD and DVB subtitles are pictures, not words, so the page can't draw
        them from "stext", and the TV's decoder (mediacodec_embed) leaves nothing for mpv to draw them on: a remux's
        subtitles were listed, picked, and never showed. While one is on, mpv draws the film itself (its GPU output, the
        decoder still in hardware through AImageReader) and puts the subtitle on top, like on phones. Any other choice
        hands the picture back to the TV's decoder. One short blink at each switch; the film keeps its place. */
    volatile boolean picSubs;
    String vo() { return tv && !picSubs ? "mediacodec_embed" : "gpu"; }
    static final Pattern PIC_SUB = Pattern.compile("pgs|dvd_sub|dvb_sub|xsub|vobsub", Pattern.CASE_INSENSITIVE);
    /** after a subtitle change (on the player's thread): the picture output that can show the chosen subtitle */
    void subMode(MPVLib x) {
        if (!tv) return;
        String codec = null; try { codec = x.getPropertyString("current-tracks/sub/codec"); } catch (Throwable ignored) { }
        boolean pic = codec != null && PIC_SUB.matcher(codec).find();
        if (pic == picSubs) return;
        picSubs = pic; PlayTrace.step(pic ? "picsub1" : "picsub0");
        note(pic ? "picture subtitles (" + codec + "): mpv draws the film" : "picture subtitles off: the TV's decoder draws the film");
        output(x, false);
    }
    /** the decoder's output follows the picture output: mediacodec (straight onto the screen) only with mediacodec_embed,
        mediacodec-copy with gpu, as on phones. The switch never happens under a running decoder: changing vo or hwdec
        while the film decodes makes mpv restart the decoder two or three times in a row, and stopping a decoder that
        has only just started is where mpv stopped answering (emulator test, 5 of 5). So the picture is switched off
        first (vid=no: the decoder ends from its steady state, the sound plays on), then the outputs change with no
        decoder alive, the surface view comes back with a fresh surface (the TV's decoder drew on the old one), and
        only then the picture is switched on again: one fresh decoder for the new output. */
    String hwdec() { return tv && !picSubs ? "mediacodec" : "mediacodec-copy"; }
    volatile String vidBack;
    void output(MPVLib x, boolean nextFilm) {
        try {
            String vid = nextFilm ? null : x.getPropertyString("vid"); if (vid == null || vid.isEmpty() || "no".equals(vid)) vid = "auto"; // the next film picks its own picture track
            note("output: picture off (vid " + vid + ")"); x.setPropertyString("vid", "no");
            x.setPropertyString("vo", "null"); x.setPropertyString("hwdec", hwdec());
            note("output: hwdec " + hwdec());
            if (!hasSurface || sv == null || !shown) { x.setPropertyString("vid", vid); return; } // nothing on screen: surfaceCreated sets vo() later
            vidBack = vid;
        } catch (Throwable e) { note("picture output switch failed: " + e.getMessage()); return; }
        h.post(() -> {
            if (sv == null || !shown) { pictureBack(); return; }
            note("output: new surface"); sv.setVisibility(View.GONE);
            h.postDelayed(() -> { if (sv != null && shown) { sv.setVisibility(View.VISIBLE); fit(); } }, 32);
            h.postDelayed(this::pictureBack, 1500); // the surface did not come back: the film still gets its picture track
        });
    }
    /** the picture track comes back on, once, after the new picture output is up */
    void pictureBack() {
        final String v = vidBack; if (v == null) return; vidBack = null;
        try { work.execute(() -> { MPVLib x = m; if (x == null) return; try { x.setPropertyString("vid", v); note("output: picture on, vo " + prop("current-vo") + " hwdec " + hwdec()); } catch (Throwable e) { note("picture did not come back: " + e.getMessage()); } }); }
        catch (Exception ignored) { } // closed
    }

    static final String[] WATCHED = { "time-pos", "duration", "pause", "paused-for-cache", "seeking", "eof-reached", "idle-active",
        "volume", "mute", "speed", "aid", "sid", "secondary-sid", "track-list", "chapter-list", "demuxer-cache-time",
        "video-params/w", "video-params/h", "video-params/gamma", "video-params/primaries", "hwdec-current", "video-codec",
        "audio-codec-name", "audio-params/channel-count", "container-fps", "sub-delay", "audio-delay", "sub-text", "video-params/aspect", "af-metadata/mkvad", "frame-drop-count", "audio-out-params/format", "current-ao" };
    static final Map<String, String> KEYS = new HashMap<>();
    static {
        String[] k = { "time-pos", "t", "duration", "dur", "pause", "paused", "paused-for-cache", "buffering", "eof-reached", "ended",
            "idle-active", "idle", "demuxer-cache-time", "cached", "video-params/w", "w", "video-params/h", "h", "video-params/gamma", "gamma",
            "video-params/primaries", "prim", "track-list", "tracks", "chapter-list", "chapters", "hwdec-current", "hwdec",
            "audio-params/channel-count", "channels", "container-fps", "fps", "sub-text", "stext", "video-params/aspect", "dar", "af-metadata/mkvad", "vad", "frame-drop-count", "drops", "audio-out-params/format", "aout", "current-ao", "aodrv" };
        for (int i = 0; i < k.length; i += 2) KEYS.put(k[i], k[i + 1]);
    }

    // ---- the page's commands (any thread: the JavaScript bridge calls in on its own thread) ----

    /** Returns the answer as text; throws on a refused command (the page sees a rejected promise). Since 1.17.8 the work
        itself runs on the player's own thread, and a film that can't open is reported as news ("end": "error"). */
    String cmd(String c, String arg) throws Exception {
        if (c == null) throw new IllegalArgumentException("not allowed");
        if (arg == null) arg = "";
        switch (c) {
            case "probe": {
                JSONObject o = new JSONObject();
                boolean ok = client() != null; o.put("ok", ok); o.put("api", "android"); o.put("err", ok ? "" : initErr); o.put("tv", a.tv); o.put("embed", tv); o.put("up", ok && !tv && shaderDir != null); o.put("vsr", ""); o.put("fx", 2); return o.toString();
            }
            // 1.17.19: what the HDMI connection says it takes (Sound to a receiver)
            case "audiocaps": return AudioOut.caps(a.getApplicationContext()).toString();
            case "show": { final boolean on = !"0".equals(arg); want = on; if (!on) { wake(); rateBack(); } PlayTrace.step(on ? "show1" : "show0"); a.runOnUiThread(() -> show(on)); return ""; }
            case "get": {
                // 1.17.8: answered from the news already gathered, so the page never waits on the player
                for (String w : WATCHED) if (w.equals(arg)) { String k = KEYS.containsKey(w) ? KEYS.get(w) : w; synchronized (lock) { Object v = vals.get(k); return v == null || v == JSONObject.NULL ? "" : v instanceof Boolean ? ((Boolean) v ? "yes" : "no") : String.valueOf(v); } }
                throw new IllegalArgumentException("not allowed");
            }
        }
        final List<Op> ops = translate(c, arg); // refused commands still fail here, at once
        if ("stop".equals(c)) rateBack(); // 1.19.4
        if ("spdif".equals(c)) PlayTrace.audio(null, 0, AudioOut.clean(arg));
        else if ("open".equals(c)) try { JSONObject r = new JSONObject(arg); PlayTrace.audio(null, 0, r.has("spdif") ? AudioOut.clean(r.optString("spdif")) : ""); } catch (Exception ignored) { }
        if (TRACED.contains(c)) { if ("open".equals(c)) { PlayTrace.film(); PlayTrace.player("under", tv ? "embed" : "gpu"); } PlayTrace.step(c); } // 1.19.1 (see PlayTrace)
        // 1.17.12: on TVs the decoder draws straight onto the surface and mpv's aspect, panscan and zoom don't reach it,
        // so Fit, Fill, Crop bars, the forced shapes and zoom size the picture surface itself (like PlayerActivity.fit)
        if (tv && ("aspect".equals(c) || "fill".equals(c) || "zoom".equals(c))) {
            if ("aspect".equals(c)) ovA = ratio(arg); else if ("fill".equals(c)) fillOn = "1".equals(arg); else zoomK = Double.parseDouble(num(arg, 0.25, 4));
            h.post(this::fit); return "";
        }
        if (client() == null) throw new IllegalStateException(initErr == null ? "no player" : initErr);
        final boolean open = "open".equals(c);
        int g0 = 0;
        if (open) synchronized (lock) { g0 = ++gen; vals.clear(); dirty.clear(); extra.clear(); dbg.setLength(0); openedAt = android.os.SystemClock.uptimeMillis(); loadedMs = -1; earlyA = -1; }
        if (open) { long t = MpvEngine.trimmedMb(); ops.add(0, set("demuxer-max-bytes", (t > 0 ? t : MpvEngine.readAheadMb(a)) + "MiB")); ops.add(1, set("demuxer-max-back-bytes", (t > 0 ? 8 : MpvEngine.backMb(a)) + "MiB")); }
        final int g = g0; final String cc = c, aa = arg;
        // 1.17.8: the page's call returns at once and mpv does the work on its own thread, in order. A JavaScript bridge
        // call blocks the whole page until it returns, and mpv can hold a command while it opens or buffers a film, so a
        // remote press on a TV could wait seconds behind it.
        work.execute(() -> run(cc, aa, ops, open, g));
        return open ? "{\"gen\":" + g + "}" : "";
    }
    /** 1.19.1: the commands kept in PlayTrace's note (what the person did, not every volume step) */
    static final Set<String> TRACED = new HashSet<>(java.util.Arrays.asList("open", "stop", "seek", "aid", "sid", "secondary-sid", "aofix", "spdif",
        "sound", "aeq", "upscale", "motion", "tonemap", "subadd", "speed", "picture", "deband"));
    /** 1.19.2 start timing: when the page asked for the film, which film's loadfile went out, when it loaded, which
        film's first picture was already counted */
    volatile long openedAt, loadedMs = -1; volatile int issued = -1, picGen = -1;
    final Object surf = new Object();
    void wake() { synchronized (surf) { surf.notifyAll(); } }
    final java.util.concurrent.ExecutorService work = java.util.concurrent.Executors.newSingleThreadExecutor(r -> { Thread t = new Thread(r, "mkc-under"); t.setDaemon(true); return t; });
    void run(String c, String arg, List<Op> ops, boolean open, int g) {
        MPVLib x = client(); if (x == null) { if (open) { news("end", "error"); news("err", initErr == null ? "no player" : initErr); } return; }
        try {
            if (open) {
                // the picture surface comes up a moment after "show"; 1.19.2: woken the moment it is there (was checked every 50 ms)
                long end = android.os.SystemClock.uptimeMillis() + 2500;
                synchronized (surf) { while (want && !hasSurface) { long left = end - android.os.SystemClock.uptimeMillis(); if (left <= 0) break; surf.wait(left); } }
                synchronized (lock) { if (g != gen) return; } // a newer film was asked for meanwhile
                if (picSubs) { picSubs = false; output(x, true); } // 1.19.3: each film starts on the TV's decoder
                note("open gen " + g + " surface " + hasSurface + " picture " + wid + " shown " + shown + " after " + (android.os.SystemClock.uptimeMillis() - openedAt) + " ms");
                // 1.19.5: the film opens without a picture output (sound only) until the surface is up; the trace says so
                if (!wid) PlayTrace.step("nowid");
                issued = g;
            }
            Exception last = null;
            for (Op o : ops) {
                try { if (o.prop != null) x.setPropertyString(o.prop, o.val); else x.command(o.args); }
                catch (Exception e) { if (!open || o.args != null) last = e; }
            }
            if (open) { try { put("pause", parse("pause", x.getPropertyString("pause"))); } catch (Exception ignored) { } } // the page hears "playing" even when pause never changes
            if ("aid".equals(c) || "sid".equals(c)) android.util.Log.i("MKCPlayer", "under: " + c + " " + arg + " now " + x.getPropertyString(c));
            if ("sid".equals(c) || "subadd".equals(c) || "subremove".equals(c)) subMode(x); // 1.19.3
            if (last != null) throw last;
        } catch (Throwable e) {
            String m = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
            note(c + " failed: " + m);
            if (open) { news("end", "error"); news("err", "the file could not be opened (" + m + ")"); }
        }
    }

    volatile double ovA = -1, zoomK = 1, earlyA = -1; volatile boolean fillOn;
    /** "-1"/"no" = the film's own shape; "2.35" or "16:9" = a forced shape */
    static double ratio(String a) {
        try { int i = a.indexOf(':'); double r = i > 0 ? Double.parseDouble(a.substring(0, i)) / Double.parseDouble(a.substring(i + 1)) : Double.parseDouble(a); return r > 0.2 && r < 10 ? r : -1; }
        catch (Exception e) { return -1; }
    }
    /** TVs (UI thread): the surface takes the picture's shape, fitted (or, for Fill, covering the screen), times the zoom.
        A surface bigger than the screen is centred and the window crops what sticks out. */
    void fit() {
        if (!tv || sv == null) return;
        int sw = a.root.getWidth(), shh = a.root.getHeight();
        double A = ovA > 0 ? ovA : num("dar");
        if (!(A > 0)) { double w = num("w"), ht = num("h"); A = w > 0 && ht > 0 ? w / ht : 0; }
        if (!(A > 0)) A = earlyA; // 1.19.2: the shape from the file's header, before the first picture is decoded
        FrameLayout.LayoutParams lp;
        if (sw <= 0 || shh <= 0 || !(A > 0)) lp = new FrameLayout.LayoutParams(-1, -1);
        else {
            double W = sw, H = sw / A;
            if (fillOn ? H < shh : H > shh) { H = shh; W = shh * A; }
            W *= zoomK; H *= zoomK;
            int wi = (int) Math.round(W), hi = (int) Math.round(H);
            lp = Math.abs(wi - sw) <= 2 && Math.abs(hi - shh) <= 2 ? new FrameLayout.LayoutParams(-1, -1) : new FrameLayout.LayoutParams(wi, hi, Gravity.CENTER);
        }
        android.view.ViewGroup.LayoutParams o = sv.getLayoutParams();
        boolean same = o instanceof FrameLayout.LayoutParams && o.width == lp.width && o.height == lp.height && ((FrameLayout.LayoutParams) o).gravity == lp.gravity;
        if (!same) { sv.setLayoutParams(lp); note("picture " + lp.width + "x" + lp.height + " on " + sw + "x" + shh); }
    }

    static final class Op { final String prop, val; final String[] args; Op(String p, String v, String[] a) { prop = p; val = v; args = a; } }
    static Op set(String p, String v) { return new Op(p, v, null); }
    static Op run(String... a) { return new Op(null, null, a); }
    static final Pattern LANG = Pattern.compile("^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})?$"), HKEY = Pattern.compile("^[A-Za-z0-9-]{1,64}$"),
        ASPECT = Pattern.compile("^(-1|no|\\d{1,2}(\\.\\d{1,3})?(:\\d{1,2})?)$");

    static boolean webUrl(String s) {
        if (s == null || s.length() > 8000 || s.indexOf('\n') >= 0 || s.indexOf('\r') >= 0 || s.indexOf('\0') >= 0) return false;
        try { java.net.URI u = new java.net.URI(s); String sc = u.getScheme(); return u.getHost() != null && ("http".equalsIgnoreCase(sc) || "https".equalsIgnoreCase(sc)) && !Filter.blocked(u.getHost()); }
        catch (Exception e) { return false; }
    }
    static String langs(String s) {
        StringBuilder b = new StringBuilder(); int n = 0;
        for (String l : (s == null ? "" : s).split(",")) { l = l.trim(); if (LANG.matcher(l).matches() && n++ < 8) b.append(b.length() == 0 ? "" : ",").append(l.toLowerCase(Locale.US)); }
        return b.toString();
    }
    static String clean(String s, int n) {
        StringBuilder b = new StringBuilder(); for (char ch : (s == null ? "" : s).toCharArray()) if (ch >= 32 && ch != 127) b.append(ch);
        return b.length() > n ? b.substring(0, n) : b.toString();
    }
    static String num(String arg, double lo, double hi) {
        double v = Double.parseDouble(arg.trim()); if (Double.isNaN(v) || Double.isInfinite(v)) throw new IllegalArgumentException("not allowed");
        return String.format(Locale.US, "%.4f", Math.max(lo, Math.min(hi, v)));
    }
    static String track(String arg) {
        if ("no".equals(arg) || "auto".equals(arg)) return arg;
        int n = Integer.parseInt(arg.trim()); if (n < 1 || n > 999) throw new IllegalArgumentException("not allowed"); return String.valueOf(n);
    }
    static final Map<String, String> SOUND = new HashMap<>();
    static {
        SOUND.put("off", "");
        SOUND.put("voice", "lavfi=[highpass=f=120,equalizer=f=2500:t=q:w=1.2:g=5,acompressor=threshold=-20dB:ratio=3:attack=10:release=200]");
        SOUND.put("night", "lavfi=[acompressor=threshold=-28dB:ratio=6:attack=5:release=250:makeup=6dB,alimiter=limit=0.9]");
        // Headphones: surround folded to two channels, then each ear hears a little of the other side, like speakers in a room
        SOUND.put("headphones", "lavfi=[aformat=channel_layouts=stereo,crossfeed=strength=0.4:range=0.5]");
    }

    /** 1.17.13: Settings › Subtitles (Style, colour, background box, outline, bold, shadow) for subtitles mpv draws.
        Only fixed property names; colours must be #rrggbb. Same steps as the Windows app's mpv.SubStyle. Fonts are left
        alone on Android: the player only has its built-in subtitle font. */
    static String hex6(String v, String d) { String x = v == null ? "" : v.trim(); if (x.startsWith("#")) x = x.substring(1); return x.matches("^[0-9A-Fa-f]{6}$") ? x.toUpperCase(Locale.US) : d; }
    /** 1.17.18: where Sharp upscaling's shaders were copied (mpv reads shaders from files); null on TVs, whose decoder
        draws straight onto the screen with no shader stage */
    static volatile String shaderDir;
    /** 1.17.21: Vibrance and Anime upscaling (MIT-licensed Anime4K, small model for phones) join the sharpening shaders */
    static final String[] SHADERS = { "mk-sharpen-soft.glsl", "mk-sharpen-crisp.glsl", "mk-vibrance-light.glsl", "mk-vibrance-strong.glsl",
        "Anime4K_Clamp_Highlights.glsl", "Anime4K_Restore_CNN_S.glsl", "Anime4K_Upscale_CNN_x2_S.glsl", "FSR.glsl" };
    static final String[] ANIME = { "Anime4K_Clamp_Highlights.glsl", "Anime4K_Restore_CNN_S.glsl", "Anime4K_Upscale_CNN_x2_S.glsl" };
    static final int[] EQ_BANDS = { 31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000 };
    /** mpv has one shader list, shared by Sharp upscaling and Vibrance: every change rebuilds it (Vibrance first) */
    static volatile String upMode = "off"; static volatile int vibe = 0;
    static List<Op> shaderOps() throws Exception {
        List<Op> ops = new ArrayList<>(); ops.add(run("change-list", "glsl-shaders", "clr", "")); ops.add(set("scale", "lanczos"));
        if (shaderDir == null) { if (vibe > 0 || !"off".equals(upMode)) throw new IllegalArgumentException("no upscaling shaders"); return ops; }
        List<String> l = new ArrayList<>();
        if (vibe > 0) l.add(vibe == 1 ? "mk-vibrance-light.glsl" : "mk-vibrance-strong.glsl");
        if ("soft".equals(upMode) || "crisp".equals(upMode)) l.add("mk-sharpen-" + upMode + ".glsl");
        if ("anime".equals(upMode)) java.util.Collections.addAll(l, ANIME);
        if ("fsr".equals(upMode)) l.add("FSR.glsl"); // AMD FidelityFX Super Resolution 1 on the luma plane
        for (String n : l) { String f = shaderDir + "/" + n; if (!new java.io.File(f).isFile()) throw new IllegalArgumentException("no upscaling shaders"); ops.add(run("change-list", "glsl-shaders", "append", f)); }
        return ops;
    }
    /** 1.17.21 Equalizer: ten bands, a little head-room so boosts don't clip, a limiter last; all flat removes it.
        1.19.5: head-room 0.3 x the biggest boost (was 0.6, which made boosts measure as a volume drop on phone speakers) */
    static List<Op> equalizer(String arg) throws Exception {
        JSONArray g = new JSONObject(arg).getJSONArray("g"); if (g.length() != EQ_BANDS.length) throw new IllegalArgumentException("not allowed");
        List<Op> ops = new ArrayList<>(); ops.add(run("af", "remove", "@mkeq"));
        StringBuilder b = new StringBuilder(); double top = 0;
        for (int i = 0; i < EQ_BANDS.length; i++) {
            double x = g.getDouble(i); if (Double.isNaN(x)) throw new IllegalArgumentException("not allowed");
            x = Math.round(Math.max(-12, Math.min(12, x)) * 10) / 10.0; if (x == 0) continue; top = Math.max(top, x);
            if (b.length() > 0) b.append(','); b.append("equalizer=f=").append(EQ_BANDS[i]).append(":t=o:w=1:g=").append(fmt(x));
        }
        if (b.length() == 0) return ops;
        String chain = top > 0 ? "volume=-" + fmt(Math.round(top * 0.3 * 10) / 10.0) + "dB," + b + ",alimiter=limit=0.97" : b.toString();
        ops.add(run("af", "append", "@mkeq:lavfi=[" + chain + "]")); return ops;
    }
    static String fmt(double x) { return x == Math.rint(x) ? String.valueOf((long) x) : String.valueOf(x); }
    static String copyShaders(android.content.Context c) {
        try {
            java.io.File d = new java.io.File(c.getFilesDir(), "shaders"); if (!d.isDirectory() && !d.mkdirs()) return null;
            for (String n : SHADERS) {
                java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream();
                try (java.io.InputStream in = c.getAssets().open("shaders/" + n)) { byte[] buf = new byte[8192]; int k; while ((k = in.read(buf)) > 0) b.write(buf, 0, k); }
                java.io.File f = new java.io.File(d, n); byte[] want = b.toByteArray();
                if (!f.isFile() || f.length() != want.length) try (java.io.FileOutputStream out = new java.io.FileOutputStream(f)) { out.write(want); }
            }
            return d.getAbsolutePath();
        } catch (Exception e) { android.util.Log.w("MKCPlayer", "under: upscaling shaders: " + e); return null; }
    }
    static List<Op> subStyle(JSONObject o) {
        List<Op> ops = new ArrayList<>();
        String col = hex6(o.optString("color"), "FFFFFF"), bg = hex6(o.optString("bg"), "000000"), sh = o.optString("shadow", "soft");
        double a = o.optDouble("bga", 0); int bga = Double.isNaN(a) ? 0 : (int) Math.round(Math.max(0, Math.min(100, a)) * 2.55);
        boolean outline = o.optBoolean("outline", true), box = bga > 0;
        double off = box ? 0 : "strong".equals(sh) ? 2.5 : "drop".equals(sh) ? 3 : "none".equals(sh) ? 0 : outline ? 1 : 0;
        ops.add(set("sub-color", "#FF" + col));
        ops.add(set("sub-bold", o.optBoolean("bold", false) ? "yes" : "no"));
        ops.add(set("sub-border-style", box ? "background-box" : "outline-and-shadow"));
        ops.add(set("sub-outline-color", "#FF000000"));
        ops.add(set("sub-outline-size", outline ? "2.6" : box ? "0.8" : "0"));
        ops.add(set("sub-shadow-offset", String.format(Locale.US, "%.1f", off)));
        // some mpv versions treat sub-shadow-color as another name for sub-back-color, so the box colour goes last and
        // only one of the two is set
        ops.add(box ? set("sub-back-color", String.format(Locale.US, "#%02X%s", bga, bg)) : set("sub-shadow-color", "drop".equals(sh) ? "#FF000000" : "#C0000000"));
        return ops;
    }

    /** the same checks and steps as the Windows app's mpv.Translate */
    static List<Op> translate(String c, String arg) throws Exception {
        List<Op> ops = new ArrayList<>();
        switch (c) {
            case "open": {
                JSONObject r = new JSONObject(arg); String url = r.optString("url");
                if (!webUrl(url)) throw new IllegalArgumentException("not allowed");
                ops.add(run("change-list", "http-header-fields", "clr", ""));
                String ua = "MKCinema/" + MainActivity.VER + " (Linux; Android) mpv", ref = "";
                JSONObject hd = r.optJSONObject("headers"); List<Op> hf = new ArrayList<>();
                if (hd != null) { java.util.Iterator<String> it = hd.keys(); int n = 0;
                    while (it.hasNext()) { String k = it.next(), v = hd.optString(k);
                        if (!HKEY.matcher(k).matches() || v.indexOf('\n') >= 0 || v.indexOf('\r') >= 0 || v.indexOf('\0') >= 0 || v.length() > 2000 || n >= 16) continue; n++;
                        if ("user-agent".equalsIgnoreCase(k)) ua = v; else if ("referer".equalsIgnoreCase(k)) ref = v; else hf.add(run("change-list", "http-header-fields", "append", k + ": " + v)); } }
                ops.add(set("user-agent", ua)); ops.add(set("referrer", ref)); ops.addAll(hf);
                // 1.19.2: a film from the beginning has no start at all. "start 0" made mpv seek to 0 right after opening,
                // which for an MKV is two more requests to the link (its index, then back): 0.43 s on a 400 ms link.
                double st = r.optDouble("start", 0);
                ops.add(set("start", st > 0 ? num(String.valueOf(st), 0, 1e7) : "none"));
                // 1.19.2: a film that resumes starts on the picture just before the saved second (one keyframe gap earlier
                // at most, usually 1 to 5 s) instead of reading and decoding everything up to that exact second first. The first picture of
                // a resume came 1.3 s sooner on a 400 ms link (bench in the pull request). Exact again after the first
                // picture (see firstPicture); the page's own seeks always ask for exact. "exact": true keeps the old way.
                ops.add(set("hr-seek", st > 0 && !r.optBoolean("exact", false) ? "no" : "default"));
                ops.add(set("alang", langs(r.optString("alang")))); String sl = langs(r.optString("slang"));
                ops.add(set("slang", sl)); ops.add(set("force-media-title", clean(r.optString("title"), 300)));
                if (r.has("spdif")) ops.add(set("audio-spdif", AudioOut.clean(r.optString("spdif"))));
                ops.add(set("sid", sl.isEmpty() ? "no" : "auto")); ops.add(set("aid", "auto")); ops.add(set("pause", "no"));
                ops.add(set("http-proxy", PrivateDns.proxyUrl() == null ? "" : PrivateDns.proxyUrl())); // 1.17.20 Private DNS
                ops.add(run("loadfile", url, "replace")); return ops;
            }
            case "subadd": {
                JSONObject r = new JSONObject(arg); String title = clean(r.optString("title"), 200), lang = r.optString("lang"), text = r.optString("text"), src = r.optString("url");
                if (!text.isEmpty()) { if (text.length() > (8 << 20)) throw new IllegalArgumentException("not allowed"); src = "memory://" + text; }
                else if (!webUrl(src)) throw new IllegalArgumentException("not allowed");
                ops.add(LANG.matcher(lang).matches() ? run("sub-add", src, "select", title, lang.toLowerCase(Locale.US)) : run("sub-add", src, "select", title)); return ops;
            }
            // 1.17.19: surround formats sent to the receiver untouched; "" decodes everything here (the default)
            case "spdif": ops.add(set("audio-spdif", AudioOut.clean(arg))); return ops;
            // 1.19.0: the page restarts a sound output that never started: "stereo" folds to two channels, "sles" tries
            // Android's other output, "reset" goes back to the defaults; each reopens the output
            case "aofix": {
                if ("stereo".equals(arg)) ops.add(set("audio-channels", "stereo"));
                else if ("sles".equals(arg)) { ops.add(set("audio-channels", "stereo")); ops.add(set("ao", "opensles,audiotrack")); }
                else if ("reset".equals(arg)) ops.add(set("ao", "audiotrack,opensles"));
                else throw new IllegalArgumentException("not allowed");
                ops.add(run("ao-reload")); return ops; }
            case "play": ops.add(set("pause", "no")); return ops;
            case "pause": ops.add(set("pause", "yes")); return ops;
            case "stop": ops.add(run("stop")); return ops;
            case "seek": ops.add(run("seek", num(arg, 0, 1e7), "absolute+exact")); return ops;
            case "volume": ops.add(set("volume", num(arg, 0, 200))); return ops;
            case "mute": ops.add(set("mute", "1".equals(arg) || "true".equals(arg) ? "yes" : "no")); return ops;
            case "speed": ops.add(set("speed", num(arg, 0.1, 4))); return ops;
            case "aid": case "sid": case "secondary-sid": ops.add(set(c, track(arg))); return ops;
            case "subremove": { String v = track(arg); if ("no".equals(v) || "auto".equals(v)) throw new IllegalArgumentException("not allowed"); ops.add(run("sub-remove", v)); return ops; }
            case "subdelay": ops.add(set("sub-delay", num(arg, -600, 600))); return ops;
            case "audiodelay": ops.add(set("audio-delay", num(arg, -600, 600))); return ops;
            case "subscale": ops.add(set("sub-scale", num(arg, 0.3, 4))); return ops;
            case "subpos": ops.add(set("sub-pos", num(arg, 0, 150))); return ops;
            case "substyle": return subStyle(new JSONObject(arg));
            // 1.17.15: the page draws text subtitles itself (rounded box, its fonts) from "stext"; mpv keeps picture and ASS subtitles
            case "subdraw": if (!"page".equals(arg) && !"mpv".equals(arg)) throw new IllegalArgumentException("not allowed"); ops.add(set("sub-visibility", "page".equals(arg) ? "no" : "yes")); return ops;
            // 1.17.15: auto-sync hears when people speak: silencedetect per channel, its times come back as "vad" (off: "0")
            case "vad": ops.add(run("af", "remove", "@mkvad")); if (!"0".equals(arg)) ops.add(run("af", "append", "@mkvad:lavfi=[silencedetect=n=" + num(arg, -60, -10) + "dB:d=0.25:mono=1]")); return ops;
            case "aspect": if (!ASPECT.matcher(arg).matches()) throw new IllegalArgumentException("not allowed"); ops.add(set("video-aspect-override", arg)); return ops;
            case "fill": ops.add(set("panscan", "1".equals(arg) ? "1.0" : "0.0")); return ops;
            case "zoom": { double z = Double.parseDouble(num(arg, 0.25, 4)); ops.add(set("video-zoom", String.format(Locale.US, "%.4f", Math.log(z) / Math.log(2)))); return ops; }
            case "eq": { JSONObject o = new JSONObject(arg);
                for (String k : new String[] { "brightness", "contrast", "saturation", "gamma", "hue" }) if (o.has(k)) { double x = o.optDouble(k); if (!Double.isNaN(x)) ops.add(set(k, String.valueOf((int) Math.max(-100, Math.min(100, x))))); }
                return ops; }
            // 1.17.21: a labelled filter, so the equalizer and speech detection stay in place
            case "sound": { String af = SOUND.get(arg); if (af == null) throw new IllegalArgumentException("not allowed"); ops.add(run("af", "remove", "@mksnd")); if (!af.isEmpty()) ops.add(run("af", "append", "@mksnd:" + af)); return ops; }
            case "aeq": return equalizer(arg);
            // 1.17.21 Picture › Enhance: smoother gradients (mpv's deband) and Vibrance (a shader); phones only, the page never sends it on TVs
            case "picfx": { JSONObject o = new JSONObject(arg); int v = o.optInt("vibe", 0); if (v < 0 || v > 2) throw new IllegalArgumentException("not allowed");
                boolean db = o.optBoolean("deband", false); vibe = v; ops.add(set("deband", db ? "yes" : "no"));
                if (db) { ops.add(set("deband-iterations", "2")); ops.add(set("deband-threshold", "40")); ops.add(set("deband-range", "16")); ops.add(set("deband-grain", "24")); }
                ops.addAll(shaderOps()); return ops; }
            // 1.17.21 Smooth motion: frames blended to the screen's refresh rate, so pans don't judder
            case "motion": if ("1".equals(arg)) { ops.add(set("video-sync", "display-resample")); ops.add(set("interpolation", "yes")); ops.add(set("tscale", "oversample")); } else { ops.add(set("interpolation", "no")); ops.add(set("video-sync", "audio")); } return ops;
            // 1.17.21 how HDR films look on a phone screen (phones convert them; TVs get them untouched)
            case "tmstyle": { String tm = "natural".equals(arg) ? "bt.2390" : "bright".equals(arg) ? "mobius" : "film".equals(arg) ? "hable" : null;
                if (tm == null) throw new IllegalArgumentException("not allowed"); ops.add(set("tone-mapping", tm)); ops.add(set("hdr-compute-peak", "yes")); return ops; }
            case "frame": ops.add(run("prev".equals(arg) ? "frame-back-step" : "frame-step")); return ops;
            case "chapter": { int n = Integer.parseInt(arg.trim()); if (n < 0 || n >= 1000) throw new IllegalArgumentException("not allowed"); ops.add(set("chapter", String.valueOf(n))); return ops; }
            case "deband": ops.add(set("deband", "1".equals(arg) ? "yes" : "no")); return ops;
            // 1.17.21: plus Anime (Anime4K, small model). 1.17.18: Sharp upscaling, the same modes as the Windows app's mpv.Upscale (minus the PC graphics card's own
            // super resolution). Phones keep mpv's lanczos scaler for both, because a polar scaler costs battery and heat;
            // the sharpening runs at the film's own size and only when the picture is shown clearly bigger than the file.
            case "upscale": {
                String m = arg; try { m = new JSONObject(arg).optString("mode", arg); } catch (Exception ignored) { }
                if (!"off".equals(m) && !"soft".equals(m) && !"crisp".equals(m) && !"anime".equals(m) && !"fsr".equals(m)) throw new IllegalArgumentException("not allowed");
                String was = upMode; upMode = m;
                try { ops.addAll(shaderOps()); } catch (Exception e) { upMode = was; throw e; }
                return ops;
            }
        }
        throw new IllegalArgumentException("unknown command " + c);
    }

    // ---- the emulator test (debuggable test builds only, see MainActivity.debugTest and tools/android/player-test.sh) ----

    /** Plays the test film under the (blank) page with the page's own commands and logs what mpv reports: both audio
        languages and the subtitle listed, English first, then French and Spanish switched while the film keeps going. */
    static void selfTest(MainActivity a, String film) {
        new Thread(() -> {
            String T = "MKCPlayer";
            try {
                Thread.sleep(3000);
                UnderPlayer u; synchronized (a) { if (a.under == null) a.under = new UnderPlayer(a); u = a.under; }
                android.util.Log.i(T, "under-test: probe " + u.cmd("probe", ""));
                u.cmd("show", "1"); Thread.sleep(1500);
                android.util.Log.i(T, "under-test: open " + u.cmd("open", new JSONObject().put("url", film).put("start", 0).put("alang", "eng").put("title", "Test").toString()));
                double t1 = 0;
                for (int i = 0; i < 40 && (t1 = u.num("t")) < 2; i++) Thread.sleep(500);
                JSONArray tr = u.tracks(); int au = 0, su = 0;
                for (int i = 0; i < tr.length(); i++) { String ty = tr.getJSONObject(i).optString("type"); if ("audio".equals(ty)) au++; else if ("sub".equals(ty)) su++; }
                String a1 = u.str("aid");
                android.util.Log.i(T, "under-test: playing t=" + t1 + " audio=" + au + " subs=" + su + " aid=" + u.str("aid") + " hwdec=" + u.str("hwdec") + " size=" + u.num("w") + "x" + u.num("h"));
                u.cmd("aid", "2"); Thread.sleep(3000);
                double t2 = u.num("t");
                android.util.Log.i(T, "under-test: after aid t=" + t2 + " aid=" + u.str("aid"));
                u.cmd("sid", "1"); Thread.sleep(3000);
                double t3 = u.num("t");
                android.util.Log.i(T, "under-test: after sid t=" + t3 + " sid=" + u.str("sid"));
                String refused; try { u.cmd("open", "{\"url\":\"file:///sdcard/x\"}"); refused = "no"; } catch (Exception e) { refused = "yes"; }
                boolean ok = t1 >= 2 && au == 2 && su == 1 && "1".equals(a1) && "2".equals(u.str("aid")) && "1".equals(u.str("sid")) && t2 > t1 && t3 > t2 && "yes".equals(refused);
                android.util.Log.i(T, "under-test: local path refused=" + refused);
                android.util.Log.i(T, ok ? "under-test: PASS" : "under-test: FAIL");
            } catch (Throwable e) { android.util.Log.e(T, "under-test: FAIL " + e); }
        }).start();
    }
    /** 1.19.3 TV mode on the emulator (the test build's underTestTv): the decoder draws straight onto the surface like
        on a TV. Plays the TV test film (a text subtitle and a Blu-ray picture subtitle), turns the picture subtitle on
        (mpv must take over drawing, the film must keep going; tools/android/player-test.sh checks the subtitle's magenta
        box is on screen), then the text subtitle (the TV's decoder must draw again). */
    static void selfTestTv(MainActivity a, String film) {
        testTv = true;
        new Thread(() -> {
            String T = "MKCPlayer";
            try {
                Thread.sleep(3000);
                UnderPlayer u; synchronized (a) { if (a.under == null) a.under = new UnderPlayer(a); u = a.under; }
                if (!u.tv) { android.util.Log.e(T, "under-tv: FAIL not in TV mode"); return; }
                u.cmd("probe", ""); u.cmd("show", "1"); Thread.sleep(1500);
                u.cmd("open", new JSONObject().put("url", film).put("start", 0).put("alang", "eng").put("title", "Test").toString());
                double t1 = 0;
                for (int i = 0; i < 40 && (t1 = u.num("t")) < 2; i++) Thread.sleep(500);
                JSONArray tr = u.tracks(); String pgs = null, txt = null;
                for (int i = 0; i < tr.length(); i++) { JSONObject o = tr.getJSONObject(i); if (!"sub".equals(o.optString("type"))) continue;
                    if (PIC_SUB.matcher(o.optString("codec")).find()) pgs = String.valueOf(o.optInt("id")); else txt = String.valueOf(o.optInt("id")); }
                String vo1 = u.prop("current-vo");
                android.util.Log.i(T, "under-tv: playing t=" + t1 + " vo=" + vo1 + " hwdec=" + u.str("hwdec") + " picture sub=" + pgs + " text sub=" + txt);
                android.util.Log.i(T, "under-tv: shot before"); Thread.sleep(3000);
                u.cmd("sid", pgs == null ? "no" : pgs); Thread.sleep(4000);
                double t2 = u.num("t"); String vo2 = u.prop("current-vo");
                android.util.Log.i(T, "under-tv: picture subtitle on t=" + t2 + " vo=" + vo2 + " hwdec=" + u.prop("hwdec-current") + " sid=" + u.str("sid"));
                android.util.Log.i(T, "under-tv: shot now"); Thread.sleep(6000);
                double t3 = u.num("t");
                u.cmd("sid", txt == null ? "no" : txt); Thread.sleep(4000);
                double t4 = u.num("t"); String vo3 = u.prop("current-vo");
                android.util.Log.i(T, "under-tv: text subtitle t=" + t4 + " vo=" + vo3 + " hwdec=" + u.prop("hwdec-current") + " stext=" + u.str("stext"));
                boolean ok = t1 >= 2 && pgs != null && txt != null && "mediacodec_embed".equals(vo1) && "gpu".equals(vo2) && "mediacodec_embed".equals(vo3)
                    && !u.picSubs && t2 > t1 && t3 > t2 && t4 > t3;
                android.util.Log.i(T, ok ? "under-tv: PASS" : "under-tv: FAIL");
            } catch (Throwable e) { android.util.Log.e(T, "under-tv: FAIL " + e); }
        }).start();
    }
    String prop(String k) { MPVLib x = m; if (x == null) return ""; try { String v = x.getPropertyString(k); return v == null ? "" : v; } catch (Throwable e) { return ""; } }
    double num(String k) { synchronized (lock) { Object v = vals.get(k); return v instanceof Number ? ((Number) v).doubleValue() : 0; } }
    String str(String k) { synchronized (lock) { Object v = vals.get(k); return v == null ? "" : String.valueOf(v); } }
    JSONArray tracks() { synchronized (lock) { Object v = vals.get("tracks"); return v instanceof JSONArray ? (JSONArray) v : new JSONArray(); } }

    // ---- mpv, created once on first use ----

    synchronized MPVLib client() {
        if (m != null || initErr != null) return m;
        try {
            if (!MpvEngine.available()) { initErr = "this device can't load the player"; return null; }
            MPVLib x = MPVLib.create(a.getApplicationContext());
            String[][] o = { { "config", "no" }, { "load-scripts", "no" }, { "ytdl", "no" }, { "osc", "no" }, { "osd-level", "0" },
                { "input-default-bindings", "no" }, { "terminal", "no" }, { "idle", "yes" }, { "keep-open", "no" },
                { "vo", "null" }, { "gpu-context", "android" }, { "opengl-es", "yes" }, { "hwdec", tv ? "mediacodec" : "mediacodec-copy" }, { "hwdec-codecs", "all" },
                // 1.19.0: phones and tablets get stereo, like the web player: a surround track opened as surround on a tablet's
                // speaker output could fail to start and the film played silent. TVs keep surround for receivers.
                { "ao", "audiotrack,opensles" }, { "audio-channels", tv ? "auto-safe" : "stereo" }, { "force-window", "no" },
                { "cache", "yes" }, { "demuxer-max-bytes", MpvEngine.readAheadMb(a) + "MiB" }, { "demuxer-max-back-bytes", MpvEngine.backMb(a) + "MiB" }, { "demuxer-readahead-secs", "60" },
                { "cache-pause-wait", "2" }, { "network-timeout", "30" },
                { "stream-lavf-o", "reconnect=1,reconnect_streamed=1,reconnect_on_network_error=1,reconnect_delay_max=8" },
                { "sub-font-size", "46" }, { "sub-border-size", "2.6" }, { "sub-shadow-offset", "1" }, { "sub-ass-override", "scale" },
                { "sub-auto", "no" }, { "audio-file-auto", "no" }, { "save-position-on-quit", "no" } };
            String ca = MpvEngine.caFile(a.getApplicationContext()); // https needs a CA file (see MpvEngine.caFile)
            if (ca != null) { x.setOptionString("tls-ca-file", ca); x.setOptionString("tls-verify", "yes"); }
            for (String[] kv : o) x.setOptionString(kv[0], kv[1]);
            x.init();
            if (!tv) shaderDir = copyShaders(a.getApplicationContext());
            x.addObserver(this);
            try { x.addLogObserver(this); x.requestLogMessages("warn"); } catch (Throwable ignored) { } // 1.19.0: sound errors reach the page's log
            for (String w : WATCHED) x.observeProperty(w, 1);
            m = x;
            if (hasSurface && sv != null) { give(sv.getHolder()); pictureBack(); } // the picture surface came up before the player did
            android.util.Log.i("MKCPlayer", "under: mpv ready");
            h.post(pump);
        } catch (Throwable e) { initErr = "the player could not start (" + e.getClass().getSimpleName() + ")"; android.util.Log.w("MKCPlayer", "under: " + initErr); }
        return m;
    }

    // ---- the picture: a surface under the page (UI thread) ----

    void show(boolean on) {
        if (on && sv == null) {
            sv = new SurfaceView(a); sv.getHolder().addCallback(this); sv.setVisibility(View.GONE);
            a.root.addView(sv, 0, new FrameLayout.LayoutParams(-1, -1));
            // 1.17.12: the screen's size can change while a film plays (a TV switching display mode): size the picture again
            if (tv) a.root.addOnLayoutChangeListener((v, l, t, r, bt, ol, ot, or, ob) -> { if (r - l != or - ol || bt - t != ob - ot) h.post(this::fit); });
        }
        shown = on;
        if (sv != null) { below(); sv.setVisibility(on ? View.VISIBLE : View.GONE); if (on) fit(); }
        if (a.web != null) a.web.setBackgroundColor(on ? Color.TRANSPARENT : Color.BLACK);
        android.util.Log.i("MKCPlayer", "under: show " + on);
    }
    /** keeps the surface below the page (the page's WebView can be rebuilt after its renderer stopped) */
    void below() { if (sv != null && a.root.indexOfChild(sv) != 0) { android.view.ViewGroup.LayoutParams lp = sv.getLayoutParams(); a.root.removeView(sv); a.root.addView(sv, 0, lp != null ? lp : new FrameLayout.LayoutParams(-1, -1)); } }

    /** 1.19.5: the picture output only ever runs with a live surface handed to mpv. mpv's TV output (mediacodec_embed)
        asserts in its own "vo" thread that it was given a surface, and that assertion ends the whole app (a native
        crash on a TV, thread "vo", SIGABRT). mpv used to start with that output chosen, before any surface: a film whose
        picture surface was not up yet when it opened (the 2.5 s wait ran out on a busy box, the film was hidden again
        while it opened, or the surface came up in the same moment mpv was made, see client) made mpv start the output
        with no surface and the app closed. Now mpv starts with no picture output ("null"; the sound plays), and the
        output is chosen here, only after the surface is handed over. surfaceCreated (UI thread) and client (the
        page's thread) both come here; one lock keeps a surface going away from crossing a surface being handed over. */
    final Object surfLock = new Object();
    /** mpv holds the live surface and draws on it (false: no surface, or it went away) */
    volatile boolean wid;
    @Override public void surfaceCreated(SurfaceHolder hd) {
        hasSurface = true; // first: client() looks at it after it publishes m, so one of the two always hands the surface over
        give(hd);
        pictureBack(); // 1.19.1: only now, so a film opening meanwhile waits until the picture can really go somewhere
        wake();
    }
    void give(SurfaceHolder hd) {
        synchronized (surfLock) {
            MPVLib x = m; if (x == null || !hasSurface || wid) return;
            android.view.Surface s = hd.getSurface();
            if (s == null || !s.isValid()) { PlayTrace.step("nowid"); note("picture surface not live yet"); return; }
            PlayTrace.step("surf+");
            try {
                x.attachSurface(s); wid = true;
                android.graphics.Rect r = hd.getSurfaceFrame(); if (r.width() > 0) x.setPropertyString("android-surface-size", r.width() + "x" + r.height());
                x.setOptionString("force-window", "yes"); x.setPropertyString("vo", vo());
            } catch (Throwable e) { note("picture surface not taken: " + e.getMessage()); }
        }
    }
    @Override public void surfaceChanged(SurfaceHolder hd, int f, int w, int ht) { MPVLib x = m; if (x != null && w > 0) try { x.setPropertyString("android-surface-size", w + "x" + ht); } catch (Throwable ignored) { } }
    /** 1.19.1: the picture output lets go of the surface, but mpv keeps its handle to it (no detachSurface). Detaching
        deletes that handle at once, while a decoder that is still starting or stopping on mpv's own threads (Back, or a
        copy switch, during the first seconds of a film) can still be handing the same handle to the TV's decoder;
        Android then ends the app (a native crash). The handle is swapped for the new one the next time the surface
        comes up (one small handle per film, freed when mpv closes), and mpv frees the last one itself when it closes. */
    @Override public void surfaceDestroyed(SurfaceHolder hd) {
        synchronized (surfLock) {
            hasSurface = false; MPVLib x = m; if (x == null) return;
            boolean had = wid; wid = false;
            if (!had) return; // mpv never drew on this one
            PlayTrace.step("surf-");
            try { x.setPropertyString("vo", "null"); x.setOptionString("force-window", "no"); } catch (Throwable ignored) { }
        }
    }

    /** the app was closed: mpv goes too */
    void release() {
        h.removeCallbacksAndMessages(null); MPVLib x; synchronized (this) { x = m; m = null; initErr = "closed"; }
        if (x == null) return;
        final MPVLib y = x; // after anything still queued for it
        PlayTrace.step("release");
        // 1.19.1: no detachSurface first (see surfaceDestroyed): destroy() stops mpv, then frees the surface handle
        try { work.execute(() -> { try { y.removeObserver(this); y.removeLogObserver(this); y.setPropertyString("vid", "no"); y.setPropertyString("vo", "null"); } catch (Throwable ignored) { } try { y.destroy(); } catch (Throwable ignored) { } }); work.shutdown(); }
        catch (Exception e) { try { y.removeObserver(this); y.destroy(); } catch (Throwable ignored) { } }
    }
    /** 1.19.1: memory is running low (MainActivity.onTrimMemory): the read-ahead shrinks (see MpvEngine.trimTo, 1.19.5:
        sized for the box) and stays smaller for the next films for 10 minutes. mpv lets go of what is over the new limit
        as the film plays. */
    void trim(int level) {
        final MPVLib x = m; final long mb = MpvEngine.trimTo(a, level);
        PlayTrace.step(level >= 80 ? "trimbg" : level >= 15 ? "trimcrit" : "trimlow");
        if (x == null) return;
        try { work.execute(() -> { if (m != x) return; try { x.setPropertyString("demuxer-max-bytes", mb + "MiB"); x.setPropertyString("demuxer-max-back-bytes", "8MiB"); note("memory low: read-ahead " + mb + " MB"); } catch (Throwable ignored) { } }); }
        catch (Exception ignored) { } // closed
    }

    /** the app went to the background (not picture in picture): the film pauses, like a web video */
    void pauseForBackground() { MPVLib x = m; if (x != null && shown) try { x.setPropertyString("pause", "yes"); } catch (Throwable ignored) { } }

    // ---- mpv's news, gathered and handed to the page at most 8 times a second ----

    void put(String name, Object v) {
        String k = KEYS.containsKey(name) ? KEYS.get(name) : name; boolean shape;
        synchronized (lock) { Object was = vals.put(k, v); dirty.add(k); shape = tv && ("w".equals(k) || "h".equals(k) || "dar".equals(k)) && (was == null ? v != null : !was.equals(v)); }
        if (shape) h.post(this::fit); // 1.17.12: a new film (or a new shape mid-film) resizes the TV picture
        if (TRACE_KEYS.contains(k)) traceKind();
        // 1.19.4 phones and tablets: the screen runs at a whole multiple of the film's frame rate (see SmoothScreen)
        if (!tv && "fps".equals(k) && v instanceof Double) { final float f = ((Double) v).floatValue(); if (f > 0 && f != rateFor) { rateFor = f; h.post(() -> SmoothScreen.film(a, f)); } }
    }
    float rateFor;
    /** 1.19.4: the film closed or was hidden: the screen goes back to the Smooth screen choice */
    void rateBack() { if (tv || rateFor == 0) return; rateFor = 0; h.post(() -> SmoothScreen.apply(a)); }
    static final Set<String> TRACE_KEYS = new HashSet<>(java.util.Arrays.asList("video-codec", "h", "gamma", "hwdec", "audio-codec-name", "channels"));
    /** 1.19.1: the kind of film for PlayTrace (written only when it changes) */
    void traceKind() {
        String g = str("gamma");
        PlayTrace.video(str("video-codec"), (int) num("h"), "pq".equals(g) || "hlg".equals(g), str("hwdec"));
        PlayTrace.audio(str("audio-codec-name"), (int) num("channels"), null);
    }
    void news(String k, Object v) { synchronized (lock) { extra.put(k, v); } }
    static Object parse(String name, String raw) {
        if (raw == null) return JSONObject.NULL;
        switch (name) {
            case "track-list": case "chapter-list": try { return new JSONArray(raw); } catch (Exception e) { return JSONObject.NULL; }
            case "af-metadata/mkvad": try { return new JSONObject(raw); } catch (Exception e) { return JSONObject.NULL; }
            case "pause": case "paused-for-cache": case "seeking": case "eof-reached": case "idle-active": case "mute": return "yes".equals(raw);
            case "aid": case "sid": case "secondary-sid": case "video-codec": case "audio-codec-name": case "hwdec-current": case "video-params/gamma": case "video-params/primaries": case "sub-text": return raw;
        }
        try { double d = Double.parseDouble(raw.trim()); return Double.isNaN(d) || Double.isInfinite(d) ? JSONObject.NULL : d; } catch (Exception e) { return raw; }
    }
    final Runnable pump = new Runnable() { @Override public void run() {
        if (m == null) return;
        String j = null;
        synchronized (lock) {
            if (!dirty.isEmpty() || !extra.isEmpty()) {
                try {
                    JSONObject o = new JSONObject(); o.put("gen", gen);
                    for (String k : dirty) o.put(k, vals.get(k));
                    for (Map.Entry<String, Object> e : extra.entrySet()) o.put(e.getKey(), e.getValue());
                    j = o.toString();
                } catch (Exception ignored) { }
                dirty.clear(); extra.clear();
            }
        }
        if (j != null && a.web != null) a.web.evaluateJavascript("window.MkAndroidPlayer&&MkAndroidPlayer._ev&&MkAndroidPlayer._ev(" + j + ")", null);
        h.postDelayed(this, 125);
    } };

    /** 1.19.0: mpv's own warnings about sound (output, filters, decoder) go to the page's play log; an output that can't
        open is retried once per film in stereo, then with Android's other output */
    int aoTries, aoGen = -1;
    @Override public void logMessage(String prefix, int level, String text) {
        if (prefix == null || text == null || level > 30) return;
        boolean snd = prefix.startsWith("ao") || prefix.startsWith("af") || prefix.startsWith("ad") || prefix.startsWith("lavfi") || ("cplayer".equals(prefix) && text.toLowerCase(Locale.US).contains("audio"));
        if (!snd) return;
        String t = text.trim(); if (t.length() > 140) t = t.substring(0, 140);
        note("mpv " + prefix + ": " + t);
        if (!(text.contains("Could not open/initialize audio device") || text.contains("Failed to initialize audio"))) return;
        final int g; final boolean first; synchronized (lock) { g = gen; if (aoGen != g) { aoGen = g; aoTries = 0; } if (aoTries >= 2) return; first = ++aoTries == 1; }
        work.execute(() -> { MPVLib x = m; if (x == null) return; synchronized (lock) { if (g != gen) return; }
            try { x.setPropertyString("audio-channels", "stereo"); if (!first) x.setPropertyString("ao", "opensles,audiotrack"); x.command(new String[] { "ao-reload" }); note("sound output retried (" + (first ? "stereo" : "other output") + ")"); }
            catch (Throwable e) { note("sound retry failed: " + e.getMessage()); } });
    }
    @Override public void eventProperty(String p) { put(p, JSONObject.NULL); }
    @Override public void eventProperty(String p, long v) { put(p, (double) v); }
    @Override public void eventProperty(String p, double v) { put(p, v); }
    @Override public void eventProperty(String p, boolean v) { put(p, v); }
    @Override public void eventProperty(String p, String v) { put(p, parse(p, v)); }
    @Override public void event(int id) {
        if (id == 8) { // FILE_LOADED
            PlayTrace.step("loaded"); news("loaded", true); if (issued == gen) loadedMs = android.os.SystemClock.uptimeMillis() - openedAt;
            note("file loaded " + loadedMs + " ms after open, size " + str("w") + "x" + str("h") + " hwdec " + str("hwdec") + " tracks " + tracks().length());
            shapeFromHeader();
            flush();
        } else if (id == 21) firstPicture(); // PLAYBACK_RESTART: the first picture is on screen (and again after each seek)
    }
    /** 1.19.2: the page hears about the first picture at once (it used to wait for the next of the 8-a-second news), the
        play log gets "first picture N ms after open", and seeks are exact again after a resume (see translate "open") */
    void firstPicture() {
        final int g; synchronized (lock) { g = gen; if (issued != g || picGen == g || loadedMs < 0) return; picGen = g; }
        long ms = android.os.SystemClock.uptimeMillis() - openedAt;
        PlayTrace.step("pic"); news("pic", ms); note("first picture " + ms + " ms after open (file loaded at " + loadedMs + " ms)");
        flush();
        try { work.execute(() -> { MPVLib x = m; synchronized (lock) { if (x == null || g != gen) return; } try { x.setPropertyString("hr-seek", "default"); } catch (Throwable ignored) { } }); }
        catch (Exception ignored) { } // closed
    }
    /** 1.19.3 (shape: 1.19.2): reads the header facts of the chosen video track once the file is open (Dolby Vision profile on every
        device; on TVs also the shape). TVs: the picture surface takes the film's shape from the file's header as soon as the file is open, before
        the first picture is decoded. It used to keep the screen's (or the last film's) shape until the decoder reported
        the size, so a wide film's first picture showed stretched for a moment, then jumped into shape. */
    void shapeFromHeader() {
        final int g = gen;
        try { work.execute(() -> {
            MPVLib x = m; if (x == null) return;
            try {
                JSONArray t = new JSONArray(x.getPropertyString("track-list"));
                for (int i = 0; i < t.length(); i++) {
                    JSONObject v = t.getJSONObject(i);
                    if (!"video".equals(v.optString("type")) || !v.optBoolean("selected") || v.optBoolean("albumart")) continue;
                    // 1.19.3: Dolby Vision profile 5 has no HDR10 picture underneath; mpv here cannot rebuild its colors
                    // (that needs the gpu-next output), so it shows green/purple. The page hears "dvp" and can pick
                    // another copy of the film. Profiles 7/8 carry an HDR10/SDR picture and play fine.
                    int dvp = v.optInt("dolby-vision-profile", -1);
                    if (dvp >= 0) { synchronized (lock) { if (g != gen) return; } news("dvp", dvp); note("Dolby Vision profile " + dvp); flush(); }
                    if (!tv) return;
                    double w = v.optDouble("demux-w", 0), ht = v.optDouble("demux-h", 0), par = v.optDouble("demux-par", 1);
                    if (!(w > 0 && ht > 0)) return;
                    if (!(par > 0.2 && par < 5)) par = 1;
                    synchronized (lock) { if (g != gen) return; }
                    earlyA = w * par / ht; h.post(this::fit); return;
                }
            } catch (Throwable ignored) { }
        }); } catch (Exception ignored) { } // closed
    }
    /** hands the gathered news to the page now instead of at the next tick */
    void flush() { h.removeCallbacks(pump); h.post(pump); }
    @Override public void eventEndFile(int reason, int error) {
        // reason 0: the end of the film; 4: an error
        note("end-file reason " + reason + " error " + error + " t=" + num("t"));
        if (reason == 0 || reason == 4) PlayTrace.step(reason == 0 ? "eof" : "enderr");
        if (reason == 0) news("end", "eof");
        else if (reason == 4) { news("end", "error"); news("err", "the file could not be opened (" + error + ")"); android.util.Log.w("MKCPlayer", "under: mpv error " + error); }
    }
}
