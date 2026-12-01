package com.mkcinema.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** 1.18.1: a Live TV channel on a remote button.
    In MKCinema the page maps number and colour buttons to channels itself. For a button that works from anywhere (the TV's
    home screen, another app, or straight after the TV wakes) a button-mapping app or the TV's own shortcut settings opens
    a channel link: mkcinema://channel?k=KEY&n=NAME. This class keeps the channels the person gave buttons to (synced by the
    page with MKAndroid.chSync), offers them as app shortcuts (long-press menu, ShortcutManager) and as "MKCinema channel"
    in the classic shortcut picker that button-mapping apps list (CREATE_SHORTCUT, the Pick activity below).
    The link only names a channel; the page looks it up in the person's own playlists, so a link can't add or play anything else. */
final class ChannelLinks {
    private ChannelLinks() { }
    static final String PREFS = "mkch";

    static boolean isLink(Uri d) { return d != null && "mkcinema".equals(d.getScheme()) && "channel".equals(d.getHost()) && key(d) != null; }
    static String key(Uri d) { String k = d.getQueryParameter("k"); return k != null && !k.isEmpty() && k.length() <= 600 ? k : null; }
    static String name(Uri d) { String n = d.getQueryParameter("n"); return n == null ? "" : n.length() > 120 ? n.substring(0, 120) : n; }
    static Uri link(String k, String n) { return new Uri.Builder().scheme("mkcinema").authority("channel").appendQueryParameter("k", k).appendQueryParameter("n", n).build(); }

    /** [{k, n, b}] from the page: the channel's key, its name, and the button it has in MKCinema ("1"…"9", "red"…) */
    static void sync(Context c, String json) {
        JSONArray keep = new JSONArray();
        try { JSONArray a = new JSONArray(json); for (int i = 0; i < a.length() && keep.length() < 20; i++) { JSONObject o = a.optJSONObject(i); if (o != null && !o.optString("k").isEmpty() && o.optString("k").length() <= 600) keep.put(new JSONObject().put("k", o.optString("k")).put("n", o.optString("n")).put("b", o.optString("b"))); } }
        catch (Exception ignored) { }
        prefs(c).edit().putString("list", keep.toString()).apply();
        publish(c);
    }
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
    static List<JSONObject> list(Context c) {
        List<JSONObject> out = new ArrayList<>();
        try { JSONArray a = new JSONArray(prefs(c).getString("list", "[]")); for (int i = 0; i < a.length(); i++) { JSONObject o = a.optJSONObject(i); if (o != null) out.add(o); } } catch (Exception ignored) { }
        return out;
    }

    static Intent open(Context c, String k, String n) {
        return new Intent(Intent.ACTION_VIEW, link(k, n), c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    }
    static int icon(Context c) { int i = c.getResources().getIdentifier("ic_launcher", "drawable", c.getPackageName()); return i != 0 ? i : android.R.drawable.ic_media_play; }

    /** App shortcuts (Android 7.1+): the first four channels in the long-press menu and in launchers that list shortcuts */
    static void publish(Context c) {
        if (Build.VERSION.SDK_INT < 25) return;
        try {
            android.content.pm.ShortcutManager sm = c.getSystemService(android.content.pm.ShortcutManager.class);
            if (sm == null) return;
            List<android.content.pm.ShortcutInfo> all = new ArrayList<>();
            int max = Math.min(4, sm.getMaxShortcutCountPerActivity());
            for (JSONObject o : list(c)) {
                if (all.size() >= max) break;
                String n = o.optString("n"); if (n.isEmpty()) n = "Live TV";
                all.add(new android.content.pm.ShortcutInfo.Builder(c, "ch" + Integer.toHexString(o.optString("k").hashCode()))
                    .setShortLabel(n.length() > 24 ? n.substring(0, 24) : n).setLongLabel(n)
                    .setIcon(android.graphics.drawable.Icon.createWithResource(c, icon(c)))
                    .setIntent(open(c, o.optString("k"), o.optString("n"))).build());
            }
            sm.setDynamicShortcuts(all);
        } catch (Exception ignored) { /* a launcher without shortcuts */ }
    }

    /** "MKCinema channel" in the shortcut picker of button-mapping apps and launchers (the classic CREATE_SHORTCUT) */
    public static class Pick extends Activity {
        @Override protected void onCreate(Bundle b) {
            super.onCreate(b);
            final List<JSONObject> l = list(this);
            if (l.isEmpty()) {
                Toast.makeText(this, "First give a channel a button in MKCinema: Settings › Music and Live TV › Live TV buttons.", Toast.LENGTH_LONG).show();
                setResult(RESULT_CANCELED); finish(); return;
            }
            String[] names = new String[l.size()];
            for (int i = 0; i < names.length; i++) { String n = l.get(i).optString("n"); names[i] = n.isEmpty() ? "Live TV" : n; }
            new AlertDialog.Builder(this).setTitle("Which channel?").setItems(names, (d, i) -> {
                JSONObject o = l.get(i);
                Intent r = new Intent();
                r.putExtra(Intent.EXTRA_SHORTCUT_INTENT, open(this, o.optString("k"), o.optString("n")));
                r.putExtra(Intent.EXTRA_SHORTCUT_NAME, names[i]);
                r.putExtra(Intent.EXTRA_SHORTCUT_ICON_RESOURCE, Intent.ShortcutIconResource.fromContext(this, icon(this)));
                setResult(RESULT_OK, r); finish();
            }).setOnCancelListener(d -> { setResult(RESULT_CANCELED); finish(); }).show();
        }
    }
}
