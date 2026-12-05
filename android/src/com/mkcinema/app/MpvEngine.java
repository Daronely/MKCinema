package com.mkcinema.app;

import android.app.ActivityManager;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.view.SurfaceHolder;
import dev.jdtech.mpv.MPVLib;
import java.io.File;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** 1.14.0: mpv (libmpv, the engine of mpv and many VLC-class players), MKCinema Player's main engine. It reads every
    container and codec FFmpeg knows, decodes DTS, TrueHD, AC3 and E-AC3 itself (no TV decoder needed, so those tracks
    are never hidden), and switches audio and subtitle tracks instantly, without reloading or jumping back.

    Two ways of drawing the picture:
    - phones and tablets: mpv's own GPU renderer with hardware decoding (copy-back), so subtitles keep their full ASS
      styling and picture subtitles (PGS, VobSub) show.
    - TVs: the decoder draws straight onto the screen (mediacodec_embed), the same path as the TV's own player, so 4K
      stays smooth on small TV boxes and HDR stays HDR. mpv can't draw over that picture, so text subtitles come back
      through sub-text and PlayerActivity shows them; picture subtitles can't be shown in this mode (the track list
      says so, and the person can switch engine in Settings). */
class MpvEngine implements Engine, MPVLib.EventObserver {
    final Context ctx; final Listener l; final Handler h = new Handler(Looper.getMainLooper());
    boolean hrBack; String spdif = ""; MPVLib m; boolean embed, loaded, ended, dead, fpsSent, slow, held, live; int w, ht; String lastErr = "";
    /** 1.17.17: opens paused; PlayerActivity calls play() once the TV is ready for the picture */
    public boolean holdStart() { held = true; return true; }
    /** 1.17.17: the mpv being shut down after Back (see release), so the next film waits for it to let go of the
        decoders and the sound output */
    static volatile Thread closing;
    static boolean closing() { Thread t = closing; return t != null && t.isAlive(); }
    static void awaitClosed(long ms) { Thread t = closing; if (t != null) try { t.join(ms); } catch (InterruptedException ignored) { } }
    volatile double pos, dur; volatile boolean paused;

    MpvEngine(Context ctx, Listener l, boolean embed) { this.ctx = ctx; this.l = l; this.embed = embed; }
    public String name() { return "mpv"; }

    /** false when libmpv can't load on this device (missing ABI, old Android): PlayerActivity uses ExoPlayer instead */
    static boolean available() {
        try { Class.forName("dev.jdtech.mpv.MPVLib", true, MpvEngine.class.getClassLoader()); return true; }
        catch (Throwable t) { return false; }
    }

    /** 1.17.19: how much film the player may read ahead, from how much memory the box has. The read-ahead is native
        memory, not the app heap (largeHeap and the memory class don't cover it), and it is the biggest thing the app
        holds while a film plays.
        1.19.5: sized for the box from the first film. TV boxes with 1.5 and 2 GB were ended by Android for memory many
        times a day (often while a film played, the page still alive underneath), and the old sizes (150 MB at 1.5 GB,
        256 MB at 2 GB, plus 32 MB behind) only shrank after Android's memory warning, which on those boxes often comes
        too late. The read-ahead only has to ride out a stall of the link: a debrid link refills it far faster than the
        film plays (100 Mbit/s fills 96 MB in about 8 s), so a smaller one still keeps:
        - 1 GB and Android's low-memory flag: 64 MB ahead, 8 MB behind (about 50 s of a 10 Mbit/s 1080p film)
        - 1.5 GB (Fire TV Stick 4K class): 96 MB ahead, 16 MB behind (about 75 s of 1080p, 10 to 15 s of a 4K remux)
        - 2 GB (Fire TV Stick 4K Max, Chromecast with Google TV): 160 MB ahead, 24 MB behind (16 to 25 s of a 4K remux)
        - 3 GB (Shield): 384 MB, more: 512 MB, both with 32 MB behind, as before. */
    static int ramTenths(Context c) {
        try {
            ActivityManager am = (ActivityManager) c.getSystemService(Context.ACTIVITY_SERVICE);
            if (am.isLowRamDevice()) return 0;
            ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo(); am.getMemoryInfo(mi);
            return (int) Math.min(1000L, mi.totalMem * 10L / (1L << 30)); // tenths of a GB
        } catch (Exception e) { return 18; } // unknown: treated as a 2 GB box
    }
    static long readAheadMb(Context c) { int t = ramTenths(c); return t < 12 ? 64L : t < 18 ? 96L : t < 28 ? 160L : t < 38 ? 384L : 512L; }
    /** 1.19.5: what the player keeps behind the playing position (for going back a few seconds without reading again) */
    static long backMb(Context c) { int t = ramTenths(c); return t < 12 ? 8L : t < 18 ? 16L : t < 28 ? 24L : 32L; }

    /** 1.19.5 (1.19.1 in UnderPlayer): Android's memory warning (in front: RUNNING_LOW 10, RUNNING_CRITICAL 15; behind:
        COMPLETE 80). The read-ahead shrinks to two thirds of the box's size (48 to 96 MB), or half when critical (32 to
        48 MB), 8 MB behind, and the next films keep the smaller size for 10 minutes. Both players (under the page and
        the TV player screen) share it. Returns the new size. */
    static volatile long trimmedAt, trimmed;
    static long trimTo(Context c, int level) {
        long ra = readAheadMb(c), mb = level >= 15 && level < 20 ? Math.min(48L, Math.max(32L, ra / 2)) : Math.min(96L, Math.max(48L, ra * 2 / 3));
        mb = Math.min(mb, ra);
        trimmedAt = android.os.SystemClock.uptimeMillis(); long was = trimmed; trimmed = was == 0 ? mb : Math.min(was, mb);
        return trimmed;
    }
    /** the smaller size, for 10 minutes after a memory warning (0: none) */
    static long trimmedMb() {
        if (trimmed > 0 && android.os.SystemClock.uptimeMillis() - trimmedAt < 600_000L) return trimmed;
        trimmed = 0; return 0;
    }
    /** the TV player screen heard the memory warning (on its own thread, like every other call to mpv here) */
    void trim(int level) {
        long mb = trimTo(ctx, level);
        if (m == null || live) return; // a live channel keeps its pause buffer on disk, not in memory
        PlayTrace.step(level >= 80 ? "trimbg" : level >= 15 ? "trimcrit" : "trimlow");
        try { m.setPropertyString("demuxer-max-bytes", mb + "MiB"); m.setPropertyString("demuxer-max-back-bytes", "8MiB"); } catch (Throwable ignored) { }
        android.util.Log.w("MKCPlayer", "memory low (" + level + "): read-ahead " + mb + " MB");
    }

    /** the read-ahead for this film. Slow internet mode keeps more, but on boxes under 3 GB at most half as much again
        (1.19.5: it used to take a third of the app's memory class, which on a 1.5 GB box undid the size above) */
    long bufferMb() {
        long ra = readAheadMb(ctx), t = trimmedMb();
        if (t > 0) return t;
        if (ramTenths(ctx) < 28) return slow ? ra * 3 / 2 : ra;
        int mb = 256;
        try { mb = ((ActivityManager) ctx.getSystemService(Context.ACTIVITY_SERVICE)).getLargeMemoryClass(); } catch (Exception ignored) { }
        return Math.max(ra, Math.max(48L, Math.min(slow ? 300L : 160L, mb / 3L)));
    }

    void opt(String k, String v) { m.setOptionString(k, v); }

    /** 1.15.3: FFmpeg inside libmpv uses mbedTLS, which has no Android certificate store, so every https link failed to
        open at once (mpv error -13) until it is given a CA file. The Mozilla bundle ships in assets/cacert.pem and is
        copied once into the app's files folder. Returns its path, or null (then mpv keeps its default). */
    static String caFile(Context c) {
        try {
            File f = new File(c.getFilesDir(), "cacert.pem");
            long want = 0;
            try (java.io.InputStream in = c.getAssets().open("cacert.pem")) { want = in.available(); }
            if (!f.isFile() || f.length() != want) {
                try (java.io.InputStream in = c.getAssets().open("cacert.pem"); java.io.FileOutputStream out = new java.io.FileOutputStream(f)) {
                    byte[] buf = new byte[16384]; int n; while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                }
            }
            return f.getAbsolutePath();
        } catch (Exception e) { return null; }
    }

    public void open(String url, Map<String, String> headers, File subs, String audioLang, int startMs, SurfaceHolder holder) {
        try {
            PlayTrace.film(); PlayTrace.player("act", embed ? "embed" : "gpu"); PlayTrace.step("open"); PlayTrace.audio(null, 0, spdif); // 1.19.1
            m = MPVLib.create(ctx);
            { String ca = caFile(ctx); if (ca != null) { opt("tls-ca-file", ca); opt("tls-verify", "yes"); } }
            opt("config", "no"); opt("load-scripts", "no"); opt("ytdl", "no"); opt("osc", "no"); opt("osd-level", "0");
            opt("input-default-bindings", "no"); opt("terminal", "no"); opt("idle", "yes"); opt("keep-open", "no");
            // 1.19.5: no picture output until a surface is handed over (attach): mpv's TV output (mediacodec_embed) stops
            // the whole app (an assertion in mpv's "vo" thread) when it starts without one
            opt("vo", "null");
            if (embed) opt("hwdec", "mediacodec");
            else { opt("gpu-context", "android"); opt("opengl-es", "yes"); opt("hwdec", "mediacodec-copy"); }
            opt("hwdec-codecs", "all");
            opt("ao", "audiotrack,opensles"); opt("audio-channels", embed || !spdif.isEmpty() ? "auto-safe" : "stereo"); // 1.19.0: phones and tablets in stereo
            if (!spdif.isEmpty()) opt("audio-spdif", spdif); // 1.17.19: Sound to a receiver (AudioOut)
            // a large read-ahead so debrid links ride out slow patches; Slow internet mode keeps more
            opt("cache", "yes"); opt("demuxer-max-bytes", bufferMb() + "MiB"); opt("demuxer-max-back-bytes", (trimmedMb() > 0 ? 8 : backMb(ctx)) + "MiB");
            opt("demuxer-readahead-secs", slow ? "240" : "60"); opt("cache-pause-wait", slow ? "10" : "2");
            opt("network-timeout", "30");
            // 1.17.18 pause live TV: a live channel keeps what it has read in a file in the app's cache (a quarter of the
            // free space, 64 MB to 2 GB, half behind and half ahead), so Pause holds the channel and Left goes back in it.
            // mpv deletes the file itself; the folder is emptied again on each channel.
            if (live) {
                File dir = new File(ctx.getCacheDir(), "timeshift"); File[] old = dir.listFiles(); if (old != null) for (File f : old) f.delete(); dir.mkdirs();
                long mb = Math.max(64L, Math.min(2048L, dir.getUsableSpace() / 4L / (1L << 20)));
                opt("cache-on-disk", "yes"); opt("demuxer-cache-dir", dir.getAbsolutePath());
                opt("demuxer-max-bytes", (mb / 2) + "MiB"); opt("demuxer-max-back-bytes", (mb / 2) + "MiB");
                opt("cache-secs", "7200"); opt("demuxer-readahead-secs", "7200"); opt("force-seekable", "yes");
                android.util.Log.i("MKCPlayer", "live channel: keeps up to " + mb + " MB to pause and go back");
            }
            opt("stream-lavf-o", "reconnect=1,reconnect_streamed=1,reconnect_on_network_error=1,reconnect_delay_max=8");
            // subtitles: big and readable at a distance, files' own styling kept
            opt("sub-font-size", "46"); opt("sub-border-size", "2.6"); opt("sub-shadow-offset", "1"); opt("sub-ass-override", "scale");
            opt("sub-auto", "no"); opt("audio-file-auto", "no"); opt("save-position-on-quit", "no");
            String ua = null; StringBuilder hf = new StringBuilder();
            if (headers != null) for (Map.Entry<String, String> e : headers.entrySet()) {
                String k = e.getKey(), v = e.getValue(); if (k == null || v == null || v.indexOf('\n') >= 0 || v.indexOf('\r') >= 0) continue;
                if ("user-agent".equalsIgnoreCase(k)) { ua = v; continue; }
                if ("referer".equalsIgnoreCase(k)) { opt("referrer", v); continue; }
                if (hf.length() > 0) hf.append(','); hf.append(k).append(": ").append(v.replace(",", "\\,"));
            }
            opt("user-agent", ua != null ? ua : "MKCinema/" + MainActivity.VER + " (Linux; Android) mpv");
            if (hf.length() > 0) opt("http-header-fields", hf.toString());
            if (audioLang != null && !audioLang.isEmpty() && !"any".equals(audioLang)) opt("alang", audioLang + ",eng");
            if (held) opt("pause", "yes");
            // 1.19.2: a resume starts on the picture just before the saved second (see UnderPlayer, translate "open"),
            // exact again after the first picture
            if (startMs > 0) { opt("start", String.format(Locale.US, "%.3f", startMs / 1000.0)); opt("hr-seek", "no"); hrBack = true; }
            m.init();
            m.addObserver(this);
            m.observeProperty("time-pos", 5); m.observeProperty("duration", 5); m.observeProperty("pause", 3);
            m.observeProperty("paused-for-cache", 3); m.observeProperty("video-params/dw", 4); m.observeProperty("video-params/dh", 4);
            m.observeProperty("container-fps", 5);
            if (embed) m.observeProperty("sub-text", 1);
            if (holder != null) attach(holder);
            // a file from another app (content://): mpv reads it through a file descriptor it closes itself
            String src = url;
            if (url.startsWith("content://")) {
                android.os.ParcelFileDescriptor fd = ctx.getContentResolver().openFileDescriptor(android.net.Uri.parse(url), "r");
                src = "fdclose://" + fd.detachFd();
            }
            String px = PrivateDns.proxyUrl(); // 1.17.20 Private DNS: FFmpeg sends http and https (CONNECT) through it
            m.setPropertyString("http-proxy", px == null ? "" : px);
            m.command(new String[] { "loadfile", src, "replace" });
            if (subs != null) addSubs(subs);
        } catch (Throwable e) { h.post(() -> l.error("mpv-open:" + e.getClass().getSimpleName(), true)); }
    }

    /** the surface goes to mpv first, then the picture output that draws on it (1.19.5: never a picture output without
        a live surface, see open). A surface that is already gone is skipped: surfaceCreated brings the next one. */
    void attach(SurfaceHolder holder) {
        android.view.Surface s = holder.getSurface();
        if (s == null || !s.isValid()) { PlayTrace.step("nowid"); android.util.Log.w("MKCPlayer", "mpv: no live surface yet, picture waits"); return; }
        m.attachSurface(s);
        android.graphics.Rect r = holder.getSurfaceFrame();
        if (r.width() > 0) m.setPropertyString("android-surface-size", r.width() + "x" + r.height());
        m.setOptionString("force-window", "yes");
        m.setPropertyString("vo", embed ? "mediacodec_embed" : "gpu");
    }
    public void surface(SurfaceHolder holder) {
        if (m == null) return;
        // 1.19.1: no detachSurface (see UnderPlayer.surfaceDestroyed): attach() swaps the handle, destroy() frees it
        if (holder == null) { PlayTrace.step("surf-"); m.setPropertyString("vo", "null"); m.setOptionString("force-window", "no"); }
        else { PlayTrace.step("surf+"); attach(holder); }
    }
    public void resized(int width, int height) { if (m != null && width > 0) m.setPropertyString("android-surface-size", width + "x" + height); }

    public boolean playing() { return m != null && loaded && !paused && !ended; }
    public void play() {
        if (m == null) return;
        if (ended) { ended = false; m.command(new String[] { "seek", "0", "absolute" }); }
        m.setPropertyBoolean("pause", false);
    }
    public void pause() { if (m != null) m.setPropertyBoolean("pause", true); }
    /** 1.17.18: mpv's demuxer-cache-state (a node, read as JSON): the first seekable range, and the cache's end */
    @Override public long[] liveRange() {
        if (m == null || !live) return null;
        try {
            String j = m.getPropertyString("demuxer-cache-state"); if (j == null || j.isEmpty()) return null;
            org.json.JSONObject o = new org.json.JSONObject(j); org.json.JSONArray r = o.optJSONArray("seekable-ranges");
            double end = o.optDouble("cache-end", -1), start = -1;
            if (r != null && r.length() > 0) { org.json.JSONObject x = r.getJSONObject(r.length() - 1); start = x.optDouble("start", -1); end = Math.max(end, x.optDouble("end", -1)); }
            if (start < 0 || end <= start) return null;
            return new long[] { (long) (start * 1000), (long) (end * 1000) };
        } catch (Exception e) { return null; }
    }
    public long pos() { return (long) (Math.max(0, pos) * 1000); }
    public long dur() { return (long) (Math.max(0, dur) * 1000); }
    public void seek(long ms) { if (m != null) { ended = false; m.command(new String[] { "seek", String.format(Locale.US, "%.3f", ms / 1000.0), "absolute" }); } }

    static String codecName(String c, String profile) {
        if (c == null) return "";
        switch (c) {
            case "dts": return profile != null && profile.contains("MA") ? "DTS-HD MA" : profile != null && profile.contains("HD") ? "DTS-HD" : "DTS";
            case "truehd": return "TrueHD";
            case "eac3": return "E-AC3";
            case "ac3": return "AC3";
            case "aac": return "AAC";
            case "opus": return "Opus";
            case "flac": return "FLAC";
            case "mp3": return "MP3";
            case "vorbis": return "Vorbis";
            case "subrip": return "SRT";
            case "ass": case "ssa": return "ASS";
            case "hdmv_pgs_subtitle": return "PGS";
            case "dvd_subtitle": return "VobSub";
            case "webvtt": return "WebVTT";
            case "mov_text": return "Text";
            default: return c.startsWith("pcm") ? "PCM" : c.toUpperCase(Locale.US);
        }
    }
    static boolean picture(String c) { return "hdmv_pgs_subtitle".equals(c) || "dvd_subtitle".equals(c) || "dvb_subtitle".equals(c); }

    public List<Track> tracks(boolean wantSubs) {
        List<Track> out = new ArrayList<>(); if (m == null) return out;
        try {
            JSONArray a = new JSONArray(m.getPropertyString("track-list")); int n = 1;
            for (int i = 0; i < a.length(); i++) {
                JSONObject t = a.getJSONObject(i);
                if (!(wantSubs ? "sub" : "audio").equals(t.optString("type"))) continue;
                String codec = t.optString("codec"), title = t.optString("title", "");
                if (t.optBoolean("external") && title.isEmpty()) title = "Downloaded";
                int ch = t.optInt("demux-channel-count", 0);
                String label = Labels.track(t.optString("lang", ""), title, null, wantSubs ? 0 : ch, n++);
                String c = codecName(codec, t.optString("codec-profile", ""));
                if (t.optBoolean("forced")) label += "  ·  Forced";
                if (!c.isEmpty()) label += "  ·  " + c;
                if (wantSubs && embed && picture(codec)) label += " (needs ExoPlayer engine on TVs)";
                out.add(new Track(String.valueOf(t.getInt("id")), label, t.optBoolean("selected")));
            }
        } catch (Exception ignored) { }
        return out;
    }
    public boolean select(boolean wantSubs, String id) {
        if (m == null) return false;
        try { Integer.parseInt(id); m.setPropertyString(wantSubs ? "sid" : "aid", id); android.util.Log.i("MKCPlayer", (wantSubs ? "sid " : "aid ") + id + " now " + m.getPropertyString(wantSubs ? "sid" : "aid") + " at " + pos); if (wantSubs && embed) h.post(() -> l.text("", null, 0)); return true; }
        catch (Exception e) { return false; }
    }
    public void subsOff() { if (m != null) m.setPropertyString("sid", "no"); l.text("", null, 0); }
    /** subtitles that arrive after the film started are added live, no reopening */
    public void addSubs(File f) { if (m != null && f != null) m.command(new String[] { "sub-add", f.getAbsolutePath(), "select", "Downloaded" }); }
    public void release() {
        dead = true; h.removeCallbacksAndMessages(null);
        PlayTrace.step("release");
        // 1.19.1: destroy() alone: it stops mpv first and only then frees the surface handle. Detaching first deleted
        // the handle while mpv's decoder could still be using it (a native crash on some TV boxes)
        if (m != null) { MPVLib x = m; m = null; try { x.removeObserver(this); x.destroy(); } catch (Throwable ignored) { } }
    }
    /** 1.17.17: mpv shuts down on its own thread, the way UnderPlayer does it. On a slow TV box (Fire TV Stick) closing
        the decoders, the sound output and a network read in progress can take a while, and it used to run on the screen's
        thread, so Back seemed to do nothing until it finished. The screen now closes at once. Switching to another engine
        after an error still uses release(), which waits, so two players never hold the TV's decoders at once. */
    void releaseAsync() {
        dead = true; h.removeCallbacksAndMessages(null);
        if (m == null) return;
        final MPVLib x = m; m = null;
        try { x.removeObserver(this); } catch (Throwable ignored) { }
        Thread t = new Thread(() -> {
            long t0 = android.os.SystemClock.uptimeMillis();
            // 1.19.1: the picture output lets go of the surface first (the screen may take it away 1.5 s after Back),
            // then mpv stops and frees the surface handle itself; no detachSurface (see release)
            // 1.19.3: the picture track goes off first, so the decoder ends from its steady state. vo=null alone made
            // mpv start a new decoder for the null output, and destroy() right after that sometimes never came back
            // (the emulator test: "mpv closed in" missing 3 runs of 11), which leaves a thread holding a decoder
            try { x.setPropertyString("vid", "no"); } catch (Throwable ignored) { }
            try { x.setPropertyString("vo", "null"); } catch (Throwable ignored) { }
            try { x.destroy(); } catch (Throwable ignored) { }
            android.util.Log.i("MKCPlayer", "mpv closed in " + (android.os.SystemClock.uptimeMillis() - t0) + " ms");
        }, "mpv-close");
        closing = t;
        PlayTrace.step("release");
        try { t.start(); } catch (Throwable e) { closing = null; try { x.destroy(); } catch (Throwable ignored) { } }
    }

    // ---- libmpv events (on mpv's thread) ----
    @Override public void event(int id) {
        if (id == 8) PlayTrace.step("loaded");
        if (id == 8) h.post(() -> { if (dead || loaded) return; loaded = true; ended = false; android.util.Log.i("MKCPlayer", "mpv ready " + (embed ? "embed" : "gpu")); l.ready(); }); // FILE_LOADED
        else if (id == 21) h.post(() -> { // PLAYBACK_RESTART (first picture on screen, and after a seek)
            if (dead) return;
            if (hrBack && m != null) { hrBack = false; try { m.setPropertyString("hr-seek", "default"); } catch (Throwable ignored) { } }
            l.buffering(false); l.firstFrame();
        });
    }
    @Override public void eventEndFile(int reason, int error) {
        // reason 0: the end of the film; 4: an error (it never started, or the connection failed for good)
        if (reason == 0 || reason == 4) PlayTrace.step(reason == 0 ? "eof" : "enderr");
        h.post(() -> {
            if (dead) return;
            if (reason == 0) { ended = true; l.ended(); }
            else if (reason == 4) { android.util.Log.w("MKCPlayer", "mpv error " + error); l.error("mpv:" + error, !loaded); }
        });
    }
    @Override public void eventProperty(String p) { if ("sub-text".equals(p)) h.post(() -> { if (!dead) l.text("", null, 0); }); }
    @Override public void eventProperty(String p, long v) {
        if ("video-params/dw".equals(p)) w = (int) v; else if ("video-params/dh".equals(p)) ht = (int) v; else return;
        if (w > 0 && ht > 0) { PlayTrace.video(null, ht, false, null); final int a = w, b = ht; h.post(() -> { if (!dead) l.size(a, b, 1f); }); }
    }
    @Override public void eventProperty(String p, double v) {
        if ("time-pos".equals(p)) pos = v;
        else if ("duration".equals(p)) dur = v;
        else if ("container-fps".equals(p) && v > 0 && !fpsSent) { fpsSent = true; final float f = (float) v; h.post(() -> { if (!dead) l.frameRate(f); }); }
    }
    @Override public void eventProperty(String p, boolean v) {
        if ("pause".equals(p)) paused = v;
        else if ("paused-for-cache".equals(p)) h.post(() -> { if (!dead && loaded) l.buffering(v); });
    }
    @Override public void eventProperty(String p, String v) {
        if ("sub-text".equals(p)) h.post(() -> { if (!dead) l.text(v == null ? "" : v, null, 0); });
    }
}
