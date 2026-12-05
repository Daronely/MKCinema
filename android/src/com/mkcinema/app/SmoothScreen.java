package com.mkcinema.app;

import android.app.Activity;
import android.app.UiModeManager;
import android.content.Context;
import android.content.res.Configuration;
import android.os.Build;
import android.os.PowerManager;
import android.view.Display;
import android.view.Window;
import android.view.WindowManager;

/**
 * 1.19.4 Smooth screen, phones and tablets only (TVs keep TvExtras / PlayerActivity frame-rate matching, and nothing
 * here runs on a TV). Many phones let an app drop to 60 Hz whenever nobody is touching the screen, and some hold
 * every app they don't know at 60 Hz. With Smooth screen on, MKCinema asks for the screen's highest refresh rate at the
 * current resolution (90, 120, 144 Hz), so menus, rows, the Home banner and films stay at it. Battery Saver wins: the
 * request is dropped while it is on. Off (the default) leaves the choice to the phone.
 * Films in the MKCinema player: the page measures the film's frame rate and calls film(); the screen then runs at a
 * whole multiple of it (24 fps on a 60/120 Hz phone = 120 Hz), so pans don't judder. Phone panels switch rates without
 * a blank, unlike TVs over HDMI. fps 0 (the film closed) goes back to the Smooth screen choice.
 */
final class SmoothScreen {
    private SmoothScreen() {}

    static boolean tv(Context c) {
        UiModeManager ui = (UiModeManager) c.getSystemService(Context.UI_MODE_SERVICE);
        return (ui != null && ui.getCurrentModeType() == Configuration.UI_MODE_TYPE_TELEVISION)
                || c.getPackageManager().hasSystemFeature("android.software.leanback")
                || c.getPackageManager().hasSystemFeature("amazon.hardware.fire_tv");
    }

    static boolean on(Context c) { return c.getSharedPreferences("mk", Context.MODE_PRIVATE).getBoolean("hz", false); }

    @SuppressWarnings("deprecation")
    private static Display display(Activity a) { return a.getWindowManager().getDefaultDisplay(); }

    /** modes at the current resolution, or an empty list (API < 23 has no modes) */
    private static java.util.List<Display.Mode> modes(Activity a) {
        java.util.List<Display.Mode> out = new java.util.ArrayList<>();
        if (Build.VERSION.SDK_INT < 23) return out;
        try {
            Display d = display(a); Display.Mode cur = d.getMode();
            for (Display.Mode m : d.getSupportedModes())
                if (m.getPhysicalWidth() == cur.getPhysicalWidth() && m.getPhysicalHeight() == cur.getPhysicalHeight()) out.add(m);
        } catch (Exception ignored) { }
        return out;
    }

    /** the highest refresh rate at the current resolution (0 when unknown) */
    static float max(Activity a) {
        float best = 0; for (Display.Mode m : modes(a)) best = Math.max(best, m.getRefreshRate());
        return best;
    }

    private static Display.Mode top(Activity a) {
        Display.Mode best = null;
        for (Display.Mode m : modes(a)) if (best == null || m.getRefreshRate() > best.getRefreshRate()) best = m;
        return best;
    }

    private static boolean saver(Context c) {
        try { PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE); return pm != null && pm.isPowerSaveMode(); }
        catch (Exception e) { return false; }
    }

    private static void ask(Activity a, int modeId) {
        Window w = a.getWindow(); WindowManager.LayoutParams lp = w.getAttributes();
        if (lp.preferredDisplayModeId != modeId) { lp.preferredDisplayModeId = modeId; w.setAttributes(lp); }
    }

    /** puts the window back to the Smooth screen choice: highest rate when on, the phone's own choice when off */
    static void apply(Activity a) {
        if (a == null || Build.VERSION.SDK_INT < 23 || tv(a)) return;
        Display.Mode m = on(a) && !saver(a) ? top(a) : null;
        ask(a, m == null ? 0 : m.getModeId());
    }

    static void set(Activity a, boolean v) {
        a.getSharedPreferences("mk", Context.MODE_PRIVATE).edit().putBoolean("hz", v).apply();
        apply(a);
    }

    /** a film of fps frames a second plays: run the screen at a whole multiple of it (lowest one, or the highest one with
        Smooth screen on). No multiple, or fps <= 0: back to the Smooth screen choice. */
    static void film(Activity a, float fps) {
        if (a == null || Build.VERSION.SDK_INT < 23 || tv(a)) return;
        if (fps < 20 || fps > 70 || saver(a)) { apply(a); return; }
        final float want = Math.abs(fps - 24) < 0.6 ? 23.976f : fps;
        final boolean high = on(a);
        Display.Mode best = null;
        for (Display.Mode m : modes(a)) {
            float r = m.getRefreshRate() / want;
            if (Math.round(r) < 1 || Math.abs(r - Math.round(r)) >= 0.01f) continue;
            if (best == null || (high ? m.getRefreshRate() > best.getRefreshRate() : m.getRefreshRate() < best.getRefreshRate())) best = m;
        }
        if (best == null) { apply(a); return; }
        ask(a, best.getModeId());
    }
}
