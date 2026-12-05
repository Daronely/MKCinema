package com.mkcinema.app;

import java.io.ByteArrayInputStream;
import java.io.FileInputStream;
import java.nio.charset.StandardCharsets;

/** Tests the Android app's request filter (android/src/com/mkcinema/app/Filter.java) on any computer with Java:
    sh tools/android/filter-test.sh */
public class FilterTest {
    static int bad;
    static void is(boolean want, boolean got, String what) {
        if (want != got) { bad++; System.out.println("FAIL " + what + ": wanted " + want); } else System.out.println("ok   " + what);
    }
    public static void main(String[] a) throws Exception {
        String list = "# note\n\n  popads.net  \n0.0.0.0 tracker.example\n*.wild.example\n.dot.example # trailing note\n"
            + "doubleclick.net\nads.youtube.com\ncdn.kick.com\nexample\nhttp://bad.example/path\n";
        int n = Filter.load(new ByteArrayInputStream(list.getBytes(StandardCharsets.UTF_8)));
        is(true, n == 7, "reads 7 usable lines (got " + n + ")");
        is(true, Filter.blocked("popads.net"), "listed domain");
        is(true, Filter.blocked("c1.popads.net"), "subdomain of a listed domain");
        is(true, Filter.blocked("A.B.POPADS.NET."), "case and trailing dot");
        is(false, Filter.blocked("notpopads.net"), "a name that only ends the same");
        is(true, Filter.blocked("x.tracker.example"), "hosts-file line");
        is(true, Filter.blocked("deep.wild.example"), "*. line");
        is(true, Filter.blocked("dot.example"), ". line with a note");
        is(false, Filter.blocked("example"), "a bare top-level name is never listed");
        is(false, Filter.blocked("googleads.g.doubleclick.net"), "kept: official players' parts stay, even when listed");
        is(false, Filter.blocked("ads.youtube.com"), "kept: youtube.com covers its subdomains");
        is(false, Filter.blocked("cdn.kick.com"), "kept: kick.com");
        is(false, Filter.blocked(null), "no host");
        is(false, Filter.blocked(""), "empty host");
        is(true, Filter.blockedUrl("https://c1.popads.net/x?y=1"), "blockedUrl: an address on a listed domain");
        is(false, Filter.blockedUrl("https://api.themoviedb.org/3"), "blockedUrl: an address elsewhere");
        is(false, Filter.blockedUrl("not a url"), "blockedUrl: not an address");
        boolean threw = false; try { Filter.check(new java.net.URL("https://x.popads.net/")); } catch (java.io.IOException e) { threw = true; }
        is(true, threw, "check: a connection to a listed domain is refused");
        if (a.length > 1) {
            java.util.Set<String> file = new java.util.TreeSet<>(), code = new java.util.TreeSet<>(java.util.Arrays.asList(Filter.KEEP));
            for (String l : java.nio.file.Files.readAllLines(java.nio.file.Paths.get(a[1]))) { String d = Filter.clean(l); if (d != null) file.add(d); }
            is(true, file.equals(code), "Filter.KEEP is the same as blocklist/keep.txt" + (file.equals(code) ? "" : ": file " + file + " code " + code));
        }
        if (a.length > 0) {
            Runtime rt = Runtime.getRuntime();
            for (int i = 0; i < 3; i++) { System.gc(); Thread.sleep(50); }
            long before = rt.totalMemory() - rt.freeMemory();
            int m = Filter.load(new FileInputStream(a[0]));
            for (int i = 0; i < 3; i++) { System.gc(); Thread.sleep(50); }
            long after = rt.totalMemory() - rt.freeMemory();
            System.out.println("     list: " + m + " domains, read in " + Filter.loadMs + " ms, kept in memory: about " + (m * 8 / 1024) + " KB (heap grew " + ((after - before) / 1024) + " KB)");
            is(true, m > 50, "the app's blocklist.txt reads (" + m + " domains)");
            long t0 = System.nanoTime(); int hitsN = 0;
            for (int i = 0; i < 100000; i++) if (Filter.blocked("img" + (i % 50) + ".cdn.some-film-site" + (i % 7) + ".com")) hitsN++;
            System.out.println("     100,000 lookups of a 4-part host: " + ((System.nanoTime() - t0) / 1000000) + " ms");
            String[] mustPlay = { "app.mkcinema.app", "mkcinema.pages.dev", "wogffhgdixgrayowewnf.supabase.co", "image.tmdb.org", "api.themoviedb.org",
                "www.youtube-nocookie.com", "rr1---sn-a.googlevideo.com", "i.ytimg.com", "googleads.g.doubleclick.net", "player.twitch.tv",
                "video-weaver.fra05.hls.ttvnw.net", "static-cdn.jtvnw.net", "player.kick.com", "kick.com", "telegram.org", "static.cloudflareinsights.com",
                "api.real-debrid.com", "api.alldebrid.com", "www.premiumize.me", "api.torbox.app", "opensubtitles-v3.strem.io", "v3-cinemeta.strem.io",
                "cdn.jsdelivr.net", "api.trakt.tv", "graphql.anilist.co" };
            for (String h : mustPlay) is(false, Filter.blocked(h), "never blocked: " + h);
            for (String h : Filter.KEEP) is(false, Filter.blocked(h), "kept: " + h);
            is(true, Filter.blocked("www.google-analytics.com"), "blocked: www.google-analytics.com");
            is(true, Filter.blocked("c.popads.net"), "blocked: c.popads.net");
        }
        System.out.println(bad == 0 ? "PASS" : bad + " FAILED");
        System.exit(bad == 0 ? 0 : 1);
    }
}
