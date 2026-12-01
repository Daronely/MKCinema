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
        long seen = sp.getLong("exitSeen", 0), newest = seen;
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
                }
            } catch (Throwable ignored) { }
        }
        sp.edit().putString("exits", "[]").putLong("exitSeen", newest).apply();
        return out.toString();
    }

    /** Android doesn't say which screen was open; the description sometimes names it */
    static String topActivity(ApplicationExitInfo x) {
        try { String d = String.valueOf(x.getDescription()); return d.contains("PlayerActivity") ? PlayerActivity.class.getName() : ""; } catch (Throwable e) { return ""; }
    }
}
