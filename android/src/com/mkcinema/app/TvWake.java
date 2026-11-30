package com.mkcinema.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;

import org.json.JSONObject;

/** 1.18.1: "Open my Live TV channel when the TV wakes up" (opt-in, set in Settings › Home › Ambient Mode).
    The page chooses the channel and turns this on with MKAndroid.wakeSet; the app keeps only on/off and the channel's
    name here (the channel itself stays in the page). When the screen comes back on after at least a minute off, MKCinema
    comes to the front and the page tunes the channel (window.MkFeeds.Wake.play). Android 10+ lets an app in the
    background open a screen only with "Display over other apps" (wakePerm opens that setting); without it the channel
    still starts when MKCinema was the open app as the TV went to sleep. TVs that boot fully at power-on are covered by
    BOOT_COMPLETED. Nothing is sent anywhere. */
final class TvWake {
    private TvWake() { }
    static final String PREFS = "mkwake";
    static final long MIN_OFF = 60_000L;
    private static BroadcastReceiver screen;
    private static long offAt;
    /** when the page should tune the channel: the next time it can within 5 minutes (MainActivity.onResume takes it) */
    private static volatile long pendingAt;
    static synchronized boolean take() { boolean go = pendingAt > 0 && System.currentTimeMillis() - pendingAt < 5 * 60_000L; pendingAt = 0; return go; }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
    static boolean on(Context c) { return prefs(c).getBoolean("on", false); }

    /** Background screen starts are allowed (Android 9 and older, or "Display over other apps" given) */
    static boolean canOpen(Context c) { return Build.VERSION.SDK_INT < 29 || Settings.canDrawOverlays(c); }

    static String state(Context c, boolean tv) {
        try {
            return new JSONObject().put("on", on(c)).put("name", prefs(c).getString("name", "")).put("tv", tv)
                .put("canOpen", canOpen(c)).put("needsPerm", Build.VERSION.SDK_INT >= 29).toString();
        } catch (Exception e) { return "{}"; }
    }

    static String set(Context c, String json, boolean tv) {
        try {
            JSONObject o = new JSONObject(json);
            String name = o.optString("name", "");
            if (name.length() > 120) name = name.substring(0, 120);
            prefs(c).edit().putBoolean("on", o.optBoolean("on", false)).putString("name", name).apply();
            if (on(c)) listen(c); else unlisten(c);
        } catch (Exception ignored) { }
        return state(c, tv);
    }

    /** Opens Android's "Display over other apps" screen for MKCinema. False where the device has none (some Fire TVs). */
    static boolean askPermission(Context c) {
        if (Build.VERSION.SDK_INT < 29) return true;
        Intent[] tries = {
            new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + c.getPackageName())),
            new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION),
        };
        for (Intent i : tries) {
            try { i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); if (i.resolveActivity(c.getPackageManager()) == null) continue; c.startActivity(i); return true; }
            catch (Exception ignored) { }
        }
        return false;
    }

    /** Screen on/off can't be declared in the manifest; this listens for as long as the app's process lives. */
    static synchronized void listen(Context ctx) {
        final Context app = ctx.getApplicationContext();
        if (screen != null || !on(app)) return;
        screen = new BroadcastReceiver() {
            @Override public void onReceive(Context c, Intent i) {
                String a = i.getAction();
                if (Intent.ACTION_SCREEN_OFF.equals(a)) { offAt = System.currentTimeMillis(); return; }
                if (!Intent.ACTION_SCREEN_ON.equals(a) || offAt == 0) return;
                long off = System.currentTimeMillis() - offAt; offAt = 0;
                if (off >= MIN_OFF && on(app)) wake(app, "the TV waking up");
            }
        };
        IntentFilter f = new IntentFilter(); f.addAction(Intent.ACTION_SCREEN_OFF); f.addAction(Intent.ACTION_SCREEN_ON);
        try {
            if (Build.VERSION.SDK_INT >= 33) app.registerReceiver(screen, f, Context.RECEIVER_NOT_EXPORTED);
            else app.registerReceiver(screen, f);
        } catch (Exception e) { screen = null; }
    }

    static synchronized void unlisten(Context ctx) {
        if (screen == null) return;
        try { ctx.getApplicationContext().unregisterReceiver(screen); } catch (Exception ignored) { }
        screen = null; offAt = 0;
    }

    /** Brings MKCinema to the front (after the TV's own home screen has come up) and leaves the tune for onResume */
    static void wake(Context app, String why) {
        pendingAt = System.currentTimeMillis();
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            MainActivity a = MainActivity.liveAct;
            if (a != null && a.resumed) { if (take()) a.wakeTune(); return; }
            try {
                app.startActivity(new Intent(app, MainActivity.class).putExtra("mkWake", why)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT));
            } catch (Exception ignored) { /* Android refused a background start: the tune waits for the next open */ }
        }, 2500);
    }

    /** TVs that start from cold at power-on: listen again, and open on the channel */
    public static class Boot extends BroadcastReceiver {
        @Override public void onReceive(Context c, Intent i) {
            if (!Intent.ACTION_BOOT_COMPLETED.equals(i.getAction()) && !"android.intent.action.QUICKBOOT_POWERON".equals(i.getAction())) return;
            Context app = c.getApplicationContext();
            if (!on(app)) return;
            listen(app);
            wake(app, "the TV starting");
        }
    }
}
