package com.mkcinema.app;

import android.content.Context;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** 1.19.1: what the native player was doing when the app was closed by a crash. Android's own exit record says only
    THAT the app died in native code (mpv, FFmpeg, the TV's decoder or sound driver); this keeps the last few player
    steps (open, picture surface up or down, stop, track switch, seek, sound output reload, memory warning) and the kind
    of film (codec, height, HDR, hardware or software decoding, sound codec and channels, receiver passthrough), so the
    next start can say e.g. "died 2 s after the picture surface went away, HEVC 2160 HDR, E-AC3 6 ch".
    Only short fixed words and numbers: no title, link, account or anything typed.
    The note is a tiny file written straight away on every step (no buffered prefs), so it survives the process dying a
    moment later. Crashes.take reads it for a native crash, ANR or low-memory exit and clears it. */
final class PlayTrace {
    private static File f;
    private static final Object L = new Object();
    private static final int N = 4;
    private static final String[] step = new String[N];
    private static final long[] at = new long[N];
    private static String path = "-", mode = "-", vc = "-", hw = "-", ac = "-", sp = "-";
    private static int height, ch; private static boolean hdr;

    /** once per process, before anything is written: the last run's note moves aside, so this run's first steps never
        overwrite what the player was doing when the last run died */
    static void init(Context c) {
        synchronized (L) {
            if (f != null) return;
            File d = c.getApplicationContext().getFilesDir(); f = new File(d, "playtrace");
            if (f.isFile()) { File p = new File(d, "playtrace.prev"); p.delete(); if (!f.renameTo(p)) f.delete(); }
        }
    }

    /** which player and how it draws: "under" (the player under the page) or "act" (the TV player screen); "embed" or "gpu" */
    static void player(String p, String m) { synchronized (L) { path = word(p, 6); mode = word(m, 6); write(); } }

    /** one of a few fixed step words; kept with the time it happened */
    static void step(String s) {
        synchronized (L) {
            for (int i = N - 1; i > 0; i--) { step[i] = step[i - 1]; at[i] = at[i - 1]; }
            step[0] = word(s, 10); at[0] = System.currentTimeMillis();
            write();
        }
    }

    /** the film's kind, as mpv reports it (only written when it changes) */
    static void video(String codec, int h, boolean isHdr, String hwdec) {
        synchronized (L) {
            String c = codec == null ? vc : word(first(codec), 6), w = hwdec == null ? hw : ("no".equals(hwdec) || hwdec.isEmpty() ? "sw" : "hw");
            int hb = h > 0 ? bucket(h) : height;
            if (c.equals(vc) && w.equals(hw) && hb == height && isHdr == hdr) return;
            vc = c; hw = w; height = hb; hdr = isHdr; write();
        }
    }
    static void audio(String codec, int channels, String spdif) {
        synchronized (L) {
            String c = codec == null ? ac : word(first(codec), 6), s = spdif == null ? sp : (spdif.isEmpty() ? "-" : "pt");
            int n = channels > 0 ? Math.min(channels, 16) : ch;
            if (c.equals(ac) && n == ch && s.equals(sp)) return;
            ac = c; ch = n; sp = s; write();
        }
    }
    /** a new film: the kind of film starts over (the steps carry on) */
    static void film() { synchronized (L) { vc = "-"; hw = "-"; ac = "-"; height = 0; ch = 0; hdr = false; } }

    static int bucket(int h) { return h <= 480 ? 480 : h <= 720 ? 720 : h <= 1088 ? 1080 : h <= 1600 ? 1440 : 2160; }
    static String first(String s) { String x = s.trim(); int i = x.indexOf(' '); return (i > 0 ? x.substring(0, i) : x).toLowerCase(Locale.US); }
    static String word(String s, int n) { String x = s == null ? "" : s.replaceAll("[^A-Za-z0-9_+-]", ""); if (x.isEmpty()) x = "-"; return x.length() > n ? x.substring(0, n) : x; }

    private static void write() {
        if (f == null) return;
        StringBuilder b = new StringBuilder();
        b.append(path).append(' ').append(mode).append(' ').append(vc).append(' ').append(height).append(' ').append(hdr ? "hdr" : "sdr").append(' ').append(hw)
            .append(' ').append(ac).append(' ').append(ch).append(' ').append(sp);
        for (int i = 0; i < N; i++) if (step[i] != null) b.append(' ').append(step[i]).append('@').append(at[i]);
        try (FileOutputStream o = new FileOutputStream(f)) { o.write(b.toString().getBytes(StandardCharsets.US_ASCII)); } catch (Exception ignored) { }
    }

    /** For an exit at time ts: two count keys (without the "diag:crash:<why>:" start), the film's kind and the last
        steps with how long before the exit each happened. Empty when the player was never used since the last read. */
    static String[] take(Context c, long ts) {
        init(c);
        String s; File pf = new File(c.getApplicationContext().getFilesDir(), "playtrace.prev");
        synchronized (L) {
            try (FileInputStream in = new FileInputStream(pf)) { byte[] b = new byte[512]; int n = in.read(b); s = n > 0 ? new String(b, 0, n, StandardCharsets.US_ASCII) : ""; }
            catch (Exception e) { s = ""; }
        }
        String[] p = s.trim().split(" ");
        if (p.length < 9) return new String[0];
        String kind = "play:" + p[0] + ":" + p[1] + ":" + p[2] + ":" + p[3] + ":" + p[4] + ":" + p[5] + ":" + p[6] + ":" + p[7] + ":" + p[8];
        StringBuilder st = new StringBuilder("steps");
        for (int i = 9; i < p.length && i < 12; i++) {
            int k = p[i].indexOf('@'); if (k <= 0) continue;
            long t; try { t = Long.parseLong(p[i].substring(k + 1)); } catch (Exception e) { continue; }
            st.append(':').append(p[i], 0, k).append(age(ts - t));
        }
        return new String[] { kind, st.toString() };
    }
    /** how long before the exit: "<2s" "<10s" "<1m" "<10m" ">10m" (or "?" for a step after it, the clock moved) */
    static String age(long ms) { return ms < 0 ? "?" : ms < 2000 ? "<2s" : ms < 10000 ? "<10s" : ms < 60000 ? "<1m" : ms < 600000 ? "<10m" : ">10m"; }

    /** read once: the last run's note goes after an exit was counted with it */
    static void done(Context c) { new File(c.getApplicationContext().getFilesDir(), "playtrace.prev").delete(); }
}
