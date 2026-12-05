package com.mkcinema.app;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;

/** 1.19.6: the page's request filter. assets/blocklist.txt (one domain a line) is read once at start-up into a set;
    a request to a listed domain, or to any of its subdomains, gets an empty answer instead of going out. Only the
    page's pictures, scripts, data and frames are checked, never the page itself.

    KEEP lists the domains that are never blocked, whatever blocklist.txt says: MKCinema itself, sign-in, the film
    and subtitle services, debrid services, and everything the official YouTube, Twitch, Kick and Telegram players
    load (they stop playing when parts of them are cut out, so they are left exactly as they are).

    Plain Java (no Android classes), so tools/android/FilterTest.java can test it on any computer. */
final class Filter {
    private Filter() { }

    static final String[] KEEP = {
        // MKCinema and its own services
        "mkcinema.app", "mkcinema.pages.dev", "supabase.co", "supabase.in", "cloudflareinsights.com", "cloudflare.com",
        "jsdelivr.net", "unpkg.com", "githubusercontent.com", "github.com",
        // titles, artwork, ratings, lists
        "themoviedb.org", "tmdb.org", "metahub.space", "fanart.tv", "trakt.tv", "simkl.com", "myanimelist.net", "anilist.co",
        "kitsu.io", "kitsu.app", "mdblist.com", "imdb.com", "omdbapi.com",
        // addons and subtitles
        "strem.io", "stremio.com", "opensubtitles.com", "opensubtitles.org",
        // debrid services (all of them, the same way)
        "real-debrid.com", "alldebrid.com", "premiumize.me", "debrid-link.com", "debrid-link.fr", "torbox.app", "offcloud.com",
        "easydebrid.com",
        // the official players and what they load
        "youtube.com", "youtube-nocookie.com", "youtu.be", "googlevideo.com", "ytimg.com", "ggpht.com", "google.com",
        "googleapis.com", "gstatic.com", "doubleclick.net", "googlesyndication.com", "googleadservices.com",
        "twitch.tv", "ttvnw.net", "jtvnw.net", "twitchcdn.net", "twitchsvc.net", "live-video.net", "amazon-adsystem.com",
        "kick.com", "telegram.org", "telegram.me", "t.me"
    };

    private static final Set<String> keep = new HashSet<>();
    static { for (String k : KEEP) keep.add(k); }

    private static volatile Set<String> blocked = Collections.emptySet();
    static final AtomicInteger hits = new AtomicInteger();

    /** Reads the list (comments with #, blank lines, "0.0.0.0 host" and "*.host" lines are all fine). */
    static int load(InputStream in) throws IOException {
        Set<String> s = new HashSet<>();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
            String line;
            while ((line = r.readLine()) != null) {
                String d = clean(line);
                if (d != null) s.add(d);
            }
        }
        blocked = s;
        return s.size();
    }

    static String clean(String line) {
        int hash = line.indexOf('#');
        String l = (hash >= 0 ? line.substring(0, hash) : line).trim().toLowerCase(Locale.US);
        if (l.isEmpty()) return null;
        String[] parts = l.split("\\s+");
        l = parts[parts.length - 1]; // hosts-file lines: "0.0.0.0 tracker.example"
        while (l.startsWith("*.") || l.startsWith(".")) l = l.substring(l.charAt(0) == '*' ? 2 : 1);
        while (l.endsWith(".")) l = l.substring(0, l.length() - 1);
        if (l.isEmpty() || l.indexOf('.') < 0 || l.indexOf('/') >= 0 || l.indexOf(':') >= 0) return null;
        return l;
    }

    /** true when host, or a domain it belongs to, is listed and none of them is kept */
    static boolean blocked(String host) {
        Set<String> b = blocked;
        if (host == null || host.isEmpty() || b.isEmpty()) return false;
        String h = host.toLowerCase(Locale.US);
        while (h.endsWith(".")) h = h.substring(0, h.length() - 1);
        boolean listed = false;
        for (String d = h; d != null; d = parent(d)) {
            if (keep.contains(d)) return false;
            if (b.contains(d)) listed = true;
        }
        return listed;
    }

    static boolean kept(String host) {
        if (host == null) return false;
        for (String d = host.toLowerCase(Locale.US); d != null; d = parent(d)) if (keep.contains(d)) return true;
        return false;
    }

    /** "a.b.example.com" -> "b.example.com" -> "example.com" -> null (a bare top-level name is never checked) */
    static String parent(String d) {
        int i = d.indexOf('.');
        if (i < 0) return null;
        String p = d.substring(i + 1);
        return p.indexOf('.') < 0 ? null : p;
    }

    static int size() { return blocked.size(); }
}
