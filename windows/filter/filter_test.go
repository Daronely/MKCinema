package filter

import (
	"runtime"
	"testing"
)

func TestList(t *testing.T) {
	var m0, m1 runtime.MemStats
	runtime.GC()
	runtime.ReadMemStats(&m0)
	n := Load()
	runtime.GC()
	runtime.ReadMemStats(&m1)
	t.Logf("%d domains, read in %v, heap %d KB", n, LoadTime, (int64(m1.HeapAlloc)-int64(m0.HeapAlloc))/1024)
	if n < 100000 {
		t.Fatalf("only %d domains", n)
	}
	for _, h := range []string{"popads.net", "c1.popads.net", "WWW.Google-Analytics.com.", "www.googletagmanager.com"} {
		if !Blocked(h) {
			t.Errorf("%s should be blocked", h)
		}
	}
	never := []string{"app.mkcinema.app", "mkcinema.pages.dev", "wogffhgdixgrayowewnf.supabase.co", "image.tmdb.org",
		"www.youtube-nocookie.com", "rr1---sn-a.googlevideo.com", "googleads.g.doubleclick.net", "player.twitch.tv",
		"usher.ttvnw.net", "player.kick.com", "telegram.org", "static.cloudflareinsights.com", "api.real-debrid.com",
		"opensubtitles-v3.strem.io", "cdn.jsdelivr.net", "api.trakt.tv", "graphql.anilist.co", "com", "", "notpopads.net"}
	for _, h := range never {
		if Blocked(h) {
			t.Errorf("%q must never be blocked", h)
		}
	}
	if !BlockedURL("https://c.popads.net/x") || BlockedURL("https://api.themoviedb.org/3") || BlockedURL("mailto:a@popads.net") {
		t.Error("BlockedURL")
	}
	if !Kept("x.y.youtube.com") || Kept("popads.net") {
		t.Error("Kept")
	}
}

func TestLines(t *testing.T) {
	h := parse([]byte("# note\n\n  popads.net  \n0.0.0.0 tracker.example\n*.wild.example\n.dot.example # x\nexample\nhttp://bad.example/p\n"))
	if len(h) != 4 {
		t.Fatalf("got %d hashes, want 4", len(h))
	}
	if lineHash([]byte("Popads.NET")) != hash("popads.net") {
		t.Error("case")
	}
}

func TestBlockedIn(t *testing.T) {
	if BlockedIn(`{"url":"https://a.popads.net/f.mkv","subs":[{"url":"https://x.org/s.srt"}]}`) == "" ||
		BlockedIn(`{"url":"https://dl.real-debrid.com/f.mkv"}`) != "" || BlockedIn("https://c.popads.net/") == "" {
		t.Error("BlockedIn")
	}
}
