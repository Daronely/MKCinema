package com.mkcinema.app;

import java.io.IOException;
import java.io.InputStream;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;

/** 1.19.6: the request filter. assets/blocklist.txt (one domain a line, from blocklist/ in the repo) is read once at start-up;
    a request to a listed domain, or to any of its subdomains, gets an empty answer instead of going out. Only the
    page's pictures, scripts, data and frames are checked, never the page itself.

    KEEP (the same as blocklist/keep.txt; FilterTest checks) lists the domains that are never blocked, whatever blocklist.txt says: MKCinema itself, sign-in, the film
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

    /* 1.19.6: the list (180,000+ domains) is kept as a sorted array of 64-bit hashes of the domains: about 1.4 MB,
       against 15-20 MB as a set of strings, which matters on 1 GB TVs. Lookups hash each parent of the host and
       binary-search it. Two different domains sharing a 64-bit hash is about 1 in 10^9 for the whole list. */
    private static volatile long[] blocked = new long[0];
    static final AtomicInteger hits = new AtomicInteger();
    static volatile long loadMs = -1;

    /** Reads the list (comments with #, blank lines, "0.0.0.0 host" and "*.host" lines are all fine). Works on the
        bytes directly, so no String is made per line. */
    static int load(InputStream in) throws IOException {
        long t0 = System.nanoTime();
        long[] h = new long[1 << 16];
        int n = 0;
        byte[] buf = new byte[1 << 16], line = new byte[512];
        int len = 0; boolean skip = false;
        try (InputStream s = in) {
            for (int r; (r = s.read(buf)) > 0; ) {
                for (int i = 0; i < r; i++) {
                    byte b = buf[i];
                    if (b == '\n' || b == '\r') {
                        if (!skip && len > 0) { long x = lineHash(line, len); if (x != 0) { if (n == h.length) h = java.util.Arrays.copyOf(h, n * 2); h[n++] = x; } }
                        len = 0; skip = false;
                    } else if (!skip) {
                        if (len == line.length) skip = true; else line[len++] = b;
                    }
                }
            }
            if (!skip && len > 0) { long x = lineHash(line, len); if (x != 0) { if (n == h.length) h = java.util.Arrays.copyOf(h, n + 1); h[n++] = x; } }
        }
        long[] a = java.util.Arrays.copyOf(h, n);
        java.util.Arrays.sort(a);
        int m = 0;
        for (int i = 0; i < a.length; i++) if (m == 0 || a[i] != a[m - 1]) a[m++] = a[i];
        blocked = m == a.length ? a : java.util.Arrays.copyOf(a, m);
        loadMs = (System.nanoTime() - t0) / 1000000;
        return m;
    }

    /** One line of the list to the hash of its domain, or 0 when the line holds none (see clean) */
    static long lineHash(byte[] b, int len) {
        int e = len;
        for (int i = 0; i < len; i++) if (b[i] == '#') { e = i; break; }
        while (e > 0 && b[e - 1] <= ' ') e--;
        int s = e;
        while (s > 0 && b[s - 1] > ' ') s--; // the last word ("0.0.0.0 host" lines)
        while (s < e && (b[s] == '*' || b[s] == '.')) s++;
        while (e > s && b[e - 1] == '.') e--;
        if (e <= s) return 0;
        boolean dot = false;
        long x = 0xcbf29ce484222325L;
        for (int i = s; i < e; i++) {
            int c = b[i] & 0xff;
            if (c == '/' || c == ':' || c > 127) return 0;
            if (c == '.') dot = true;
            if (c >= 'A' && c <= 'Z') c += 32;
            x = (x ^ c) * 0x100000001b3L;
        }
        return dot ? x : 0;
    }
    /** FNV-1a 64 of a lowercase domain, the same as lineHash */
    static long hash(String d, int from) {
        long x = 0xcbf29ce484222325L;
        for (int i = from; i < d.length(); i++) x = (x ^ (d.charAt(i) & 0xff)) * 0x100000001b3L;
        return x;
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
        long[] b = blocked;
        if (host == null || host.isEmpty() || b.length == 0) return false;
        String h = host.toLowerCase(Locale.US);
        while (h.endsWith(".")) h = h.substring(0, h.length() - 1);
        boolean listed = false;
        for (int at = 0; at >= 0; ) {
            int next = h.indexOf('.', at);
            if (next < 0) break; // a bare top-level name is never checked
            String d = at == 0 ? h : h.substring(at);
            if (keep.contains(d)) return false;
            if (!listed && java.util.Arrays.binarySearch(b, hash(h, at)) >= 0) listed = true;
            at = next + 1;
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

    static int size() { return blocked.length; }

    /** 1.19.6: the same check for the app's own connections (players, downloads, recordings, TV servers): true when
        the address is on a blocked domain. Anything that isn't an address with a host is left to the caller. */
    static boolean blockedUrl(String url) {
        if (url == null) return false;
        try { return blocked(new java.net.URI(url.trim()).getHost()); } catch (Exception e) { return false; }
    }

    /** Throws before a connection to a blocked domain is opened (each redirect step is checked too). */
    static java.net.URL check(java.net.URL u) throws IOException {
        if (u != null && blocked(u.getHost())) { hits.incrementAndGet(); throw new IOException("blocked: " + u.getHost()); }
        return u;
    }
}
