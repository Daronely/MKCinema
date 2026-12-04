package com.mkcinema.app;

import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import org.json.JSONArray;

/** 1.17.19: why the app closed by itself last time, so a force close shows up in the page's anonymous error counts
    (err:app_exit:<why>) instead of going unseen. Only the kind of exit and the app's own class and method are kept:
    no film, link, account or anything typed. The page asks once after it starts (Bridge.exits) and the list is then cleared.
    Java crashes are caught here (the handler then hands over to Android as before, so the app still closes the normal
    way); crashes inside the video engines (mpv, libass) and "app not responding" come from Android's own exit list (Android 11+). */
final class Crashes {
    static volatile boolean installed;

    static void install(Context c) {
        if (installed) return; installed = true;
        final Context app = c.getApplicationContext();
        PlayTrace.init(app); // 1.19.1: the last run's player note moves aside before this run writes one
        final Thread.UncaughtExceptionHandler prev = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((t, e) -> {
            try { add(app, "java:" + where(e)); } catch (Throwable ignored) { }
            if (prev != null) prev.uncaughtException(t, e);
        });
    }

    /** "IllegalStateException@PlayerActivity.tick" : the exception's class, and the first frame in MKCinema's own code */
    static String where(Throwable e) {
        Throwable root = e; for (int i = 0; i < 6 && root.getCause() != null; i++) root = root.getCause();
        String at = "";
        for (Throwable x : new Throwable[] { e, root }) {
            for (StackTraceElement s : x.getStackTrace()) {
                String cl = s.getClassName();
                if (cl.startsWith("com.mkcinema.app.")) { at = cl.substring(17).replace('$', '_') + "." + s.getMethodName(); break; }
            }
            if (!at.isEmpty()) break;
        }
        return clean(root.getClass().getSimpleName() + (at.isEmpty() ? "" : "@" + at));
    }

    static String clean(String s) { String x = s.replaceAll("[^A-Za-z0-9_.@:-]", ""); return x.length() > 70 ? x.substring(0, 70) : x; }

    static synchronized void add(Context c, String key) {
        SharedPreferences sp = c.getSharedPreferences("mk", Context.MODE_PRIVATE);
        JSONArray a; try { a = new JSONArray(sp.getString("exits", "[]")); } catch (Exception e) { a = new JSONArray(); }
        if (a.length() >= 8) return;
        a.put(key);
        sp.edit().putString("exits", a.toString()).commit(); // commit, not apply: the process is about to end
    }

    /** the exits since the page last asked, as a JSON list of short keys; cleared once read */
    static synchronized String take(Context c) {
        SharedPreferences sp = c.getSharedPreferences("mk", Context.MODE_PRIVATE);
        JSONArray out; try { out = new JSONArray(sp.getString("exits", "[]")); } catch (Exception e) { out = new JSONArray(); }
        long seen = sp.getLong("exitSeen", 0), newest = seen; boolean detailDone = false;
        if (Build.VERSION.SDK_INT >= 30) {
            try {
                ActivityManager am = (ActivityManager) c.getSystemService(Context.ACTIVITY_SERVICE);
                for (ApplicationExitInfo x : am.getHistoricalProcessExitReasons(null, 0, 8)) {
                    long ts = x.getTimestamp(); if (ts <= seen) continue; newest = Math.max(newest, ts);
                    // the first time this runs there is no earlier mark: count nothing older than a day
                    if (seen == 0 && ts < System.currentTimeMillis() - 86_400_000L) continue;
                    String why;
                    switch (x.getReason()) {
                        case ApplicationExitInfo.REASON_CRASH_NATIVE: why = "native"; break;
                        case ApplicationExitInfo.REASON_ANR: why = "anr"; break;
                        case ApplicationExitInfo.REASON_LOW_MEMORY: why = "low_memory"; break;
                        case ApplicationExitInfo.REASON_EXCESSIVE_RESOURCE_USAGE: why = "resources"; break;
                        case ApplicationExitInfo.REASON_INITIALIZATION_FAILURE: why = "init"; break;
                        default: why = null; // Java crashes come from the handler above (with where); the rest are normal closes
                    }
                    // 1.18.4: Android also ends apps that sit unseen in the background to free memory; that is a normal
                    // clean-up the person never sees, not a force close, so it is counted apart (":bg")
                    if (why != null && x.getImportance() >= ActivityManager.RunningAppProcessInfo.IMPORTANCE_CACHED) why += ":bg";
                    if (why != null && out.length() < 12) out.put(why + (PlayerActivity.class.getName().equals(topActivity(x)) ? ":player" : ""));
                    // 1.19.1: for the newest force close only, what died and what the player was doing (see detail)
                    if (why != null && !why.endsWith(":bg") && !detailDone) { detailDone = true; detail(c, x, why, sp); }
                }
            } catch (Throwable ignored) { }
        }
        sp.edit().putString("exits", "[]").putLong("exitSeen", newest).apply();
        PlayTrace.done(c);
        return out.toString();
    }

    // ---- 1.19.1: what the crash was (MKAndroid.crashes, read by the page right after exits) ----

    /** Short count keys about the newest force close, read once by the page as diag:crash:*. Only fixed words: the
        signal, the thread's name, the library and function the crash happened in (these are names in the app's own and
        Android's code), a kind of abort message (never its text) and PlayTrace's note. Nothing about the person. */
    static synchronized String takeDetail(Context c) {
        SharedPreferences sp = c.getSharedPreferences("mk", Context.MODE_PRIVATE);
        String j = sp.getString("crashDetail", "[]"); sp.edit().putString("crashDetail", "[]").apply();
        return j;
    }

    static void detail(Context c, ApplicationExitInfo x, String why, SharedPreferences sp) {
        JSONArray d = new JSONArray(); String w = why.replace(":", "_"); String base = "diag:crash:" + w + ":";
        try {
            long ts = x.getTimestamp();
            for (String k : PlayTrace.take(c, ts)) put(d, base + k);
            put(d, base + "api" + Build.VERSION.SDK_INT + ":" + abiShort() + ":ram" + ramGb(c));
            if (Build.VERSION.SDK_INT >= 31 && x.getReason() == ApplicationExitInfo.REASON_CRASH_NATIVE) {
                try (java.io.InputStream in = x.getTraceInputStream()) { if (in != null) for (String k : Tombstone.keys(readAll(in, 4 << 20))) put(d, base + k); else put(d, base + "notrace"); }
            } else if (x.getReason() == ApplicationExitInfo.REASON_ANR) {
                try (java.io.InputStream in = x.getTraceInputStream()) { if (in != null) for (String k : anrKeys(new String(readAll(in, 2 << 20), java.nio.charset.StandardCharsets.UTF_8))) put(d, base + k); else put(d, base + "notrace"); }
            }
        } catch (Throwable e) { put(d, base + "detail_fail:" + e.getClass().getSimpleName()); }
        sp.edit().putString("crashDetail", d.toString()).apply();
    }
    static void put(JSONArray d, String k) { if (d.length() < 10) d.put(key(k)); }
    /** the page's own rule for count keys: these characters only, 64 at most */
    static String key(String k) { String x = k.replaceAll("[^A-Za-z0-9_.:=/+-]", "_"); return x.length() > 64 ? x.substring(0, 64) : x; }
    static String abiShort() { String a = Build.SUPPORTED_ABIS.length > 0 ? Build.SUPPORTED_ABIS[0] : "?"; return a.startsWith("arm64") ? "a64" : a.startsWith("armeabi") ? "a32" : a.startsWith("x86_64") ? "x64" : "x86"; }
    static String ramGb(Context c) {
        try { ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo(); ((ActivityManager) c.getSystemService(Context.ACTIVITY_SERVICE)).getMemoryInfo(mi);
            long g10 = mi.totalMem * 10L / (1L << 30); return g10 < 12 ? "1" : g10 < 18 ? "1.5" : g10 < 28 ? "2" : g10 < 38 ? "3" : "4+"; }
        catch (Throwable e) { return "?"; }
    }
    static byte[] readAll(java.io.InputStream in, int max) throws java.io.IOException {
        java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream(); byte[] buf = new byte[16384]; int n;
        while ((n = in.read(buf)) > 0 && b.size() < max) b.write(buf, 0, n);
        return b.toByteArray();
    }

    /** An ANR's trace is Android's text dump of every thread; the main thread's top frames say what held it up, e.g.
        "anr:main:MPVLib.nativeSetPropertyString<UnderPlayer.surfaceDestroyed" (class and method names only). */
    static String[] anrKeys(String t) {
        int i = t.indexOf("\"main\""); if (i < 0) return new String[] { "anr:nomain" };
        String[] lines = t.substring(i, Math.min(t.length(), i + 20000)).split("\n");
        String top = null, ours = null; int seen = 0;
        for (String l : lines) {
            l = l.trim(); if (!l.startsWith("at ")) { if (seen > 0 && l.isEmpty()) break; continue; }
            String m = l.substring(3); int p = m.indexOf('('); if (p > 0) m = m.substring(0, p);
            int dot = m.lastIndexOf('.'); if (dot <= 0) continue;
            String cls = m.substring(0, dot), meth = m.substring(dot + 1), simple = cls.substring(cls.lastIndexOf('.') + 1).replace('$', '_');
            if (top == null) top = simple + "." + meth;
            if (ours == null && cls.startsWith("com.mkcinema.")) ours = simple + "." + meth;
            if (++seen > 40 || (top != null && ours != null)) break;
        }
        return new String[] { "anr:main:" + (top == null ? "?" : top) + (ours != null && !ours.equals(top) ? "<" + ours : "") };
    }

    /** Android doesn't say which screen was open; the description sometimes names it */
    static String topActivity(ApplicationExitInfo x) {
        try { String d = String.valueOf(x.getDescription()); return d.contains("PlayerActivity") ? PlayerActivity.class.getName() : ""; } catch (Throwable e) { return ""; }
    }
}
