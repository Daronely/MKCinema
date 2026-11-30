package com.mkcinema.app;

import android.accessibilityservice.AccessibilityService;
import android.content.ComponentName;
import android.content.Context;
import android.provider.Settings;
import android.text.TextUtils;
import android.view.KeyEvent;
import android.view.accessibility.AccessibilityEvent;

import org.json.JSONObject;

/** 1.18.1: MKCinema channel buttons, from anywhere on the TV (opt-in, off until the person turns it on in Android's
    accessibility settings). Android only lets an app see remote buttons while another app is on screen through an
    accessibility service. This one asks for key events only (no window content, no text, no events from other apps,
    see res/xml/mk_key_service.xml). It looks at each button press, and only a button the person gave a Live TV channel in
    MKCinema is kept: it opens MKCinema on that channel. Every other press goes on untouched. Nothing is stored or sent.
    "Learn": the page asks for the next button press, so any remote button (app buttons too, where Android hands them over)
    can be chosen by pressing it. Back, Home, OK and the arrows can't be taken, so the remote always keeps working. */
public class KeyService extends AccessibilityService {
    static volatile KeyService live;
    private static volatile long learnUntil;
    private int downCode = -1;

    static boolean enabled(Context c) {
        try {
            String on = Settings.Secure.getString(c.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
            if (TextUtils.isEmpty(on)) return false;
            ComponentName me = new ComponentName(c, KeyService.class);
            for (String s : on.split(":")) { ComponentName n = ComponentName.unflattenFromString(s); if (me.equals(n)) return true; }
        } catch (Exception ignored) { }
        return false;
    }
    /** the next button press (within 20 s) is reported to the page instead of acting */
    static boolean learn() { if (live == null) return false; learnUntil = System.currentTimeMillis() + 20_000L; return true; }

    static boolean reserved(int c) {
        switch (c) {
            case KeyEvent.KEYCODE_BACK: case KeyEvent.KEYCODE_HOME: case KeyEvent.KEYCODE_DPAD_CENTER: case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_DPAD_UP: case KeyEvent.KEYCODE_DPAD_DOWN: case KeyEvent.KEYCODE_DPAD_LEFT: case KeyEvent.KEYCODE_DPAD_RIGHT:
            case KeyEvent.KEYCODE_POWER: case KeyEvent.KEYCODE_SLEEP: case KeyEvent.KEYCODE_WAKEUP: case KeyEvent.KEYCODE_TV_POWER:
            case KeyEvent.KEYCODE_VOLUME_UP: case KeyEvent.KEYCODE_VOLUME_DOWN: case KeyEvent.KEYCODE_VOLUME_MUTE: case KeyEvent.KEYCODE_MENU:
                return true;
        }
        return false;
    }
    /** the page's name for a button: "red"… for the colour buttons, "kc:CODE" for any other */
    static String slot(int c) {
        switch (c) {
            case KeyEvent.KEYCODE_PROG_RED: return "red";
            case KeyEvent.KEYCODE_PROG_GREEN: return "green";
            case KeyEvent.KEYCODE_PROG_YELLOW: return "yellow";
            case KeyEvent.KEYCODE_PROG_BLUE: return "blue";
        }
        return "kc:" + c;
    }
    static String label(int c) {
        String s = KeyEvent.keyCodeToString(c);
        if (s.startsWith("KEYCODE_")) s = s.substring(8);
        return s.replace('_', ' ').toLowerCase(java.util.Locale.US);
    }

    @Override protected void onServiceConnected() {
        live = this;
        TvWake.listen(getApplicationContext()); // the app now stays ready, so the wake channel works more often too
        MainActivity.toPage("window.MkFeeds&&MkFeeds.Keys.svc(true)");
    }
    @Override public boolean onUnbind(android.content.Intent i) { if (live == this) live = null; MainActivity.toPage("window.MkFeeds&&MkFeeds.Keys.svc(false)"); return super.onUnbind(i); }
    @Override public void onAccessibilityEvent(AccessibilityEvent e) { }
    @Override public void onInterrupt() { }

    @Override protected boolean onKeyEvent(KeyEvent e) {
        int c = e.getKeyCode();
        if (reserved(c)) return false;
        // the release of a press this service took is taken too, so the app on screen never sees half a press
        if (e.getAction() == KeyEvent.ACTION_UP) { if (c == downCode) { downCode = -1; return true; } return false; }
        if (e.getAction() != KeyEvent.ACTION_DOWN || e.getRepeatCount() > 0) return c == downCode;
        if (learnUntil > System.currentTimeMillis()) {
            learnUntil = 0; downCode = c;
            MainActivity.toPage("window.MkFeeds&&MkFeeds.Keys.learned(" + JSONObject.quote(slot(c)) + "," + JSONObject.quote(label(c)) + ")");
            return true;
        }
        String s = slot(c);
        for (JSONObject o : ChannelLinks.list(this)) {
            if (!s.equals(o.optString("b"))) continue;
            downCode = c;
            try { startActivity(ChannelLinks.open(this, o.optString("k"), o.optString("n"))); } catch (Exception ignored) { }
            return true;
        }
        return false;
    }
}
