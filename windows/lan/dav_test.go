package lan

import (
	"bytes"
	"crypto/rand"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"testing"

	"golang.org/x/net/webdav"
)

// A WebDAV folder (the kind `rclone serve webdav`, Nextcloud and NAS WebDAV services give) end to end: wrong
// password, listing, the scan with music, covers and books, a whole file and ranges.
func TestDAVSource(t *testing.T) {
	root := t.TempDir()
	film := filepath.Join(root, "Films", "Heat (1995)")
	album := filepath.Join(root, "Music", "Miles Davis", "Kind of Blue")
	for _, d := range []string{film, album, filepath.Join(root, "Books")} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			t.Fatal(err)
		}
	}
	data := make([]byte, 2*chunk+777)
	_, _ = rand.Read(data)
	_ = os.WriteFile(filepath.Join(film, "Heat.1995.mkv"), data, 0o644)
	_ = os.WriteFile(filepath.Join(film, "Heat.1995.en.srt"), []byte("1"), 0o644)
	_ = os.WriteFile(filepath.Join(album, "01 So What.flac"), []byte("f"), 0o644)
	_ = os.WriteFile(filepath.Join(album, "cover.jpg"), []byte("j"), 0o644)
	_ = os.WriteFile(filepath.Join(root, "Books", "Dune.epub"), []byte("e"), 0o644)
	_ = os.WriteFile(filepath.Join(root, "Books", "Saga 01.cbz"), []byte("c"), 0o644)

	dav := &webdav.Handler{Prefix: "/dav", FileSystem: webdav.Dir(root), LockSystem: webdav.NewMemLS()}
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if u, p, ok := r.BasicAuth(); !ok || u != "me" || p != "pw" {
			w.Header().Set("WWW-Authenticate", `Basic realm="x"`)
			http.Error(w, "no", http.StatusUnauthorized)
			return
		}
		dav.ServeHTTP(w, r)
	}))
	defer ts.Close()

	s, err := Start(nil)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	post := func(ep string, body any) map[string]any {
		b, _ := json.Marshal(body)
		r, err := http.Post(s.Base+"/"+ep, "application/json", bytes.NewReader(b))
		if err != nil {
			t.Fatal(err)
		}
		defer r.Body.Close()
		var out map[string]any
		_ = json.NewDecoder(r.Body).Decode(&out)
		return out
	}

	if e := post("ls", map[string]any{"src": map[string]any{"kind": "dav", "host": ts.URL + "/dav", "user": "me", "pass": "nope"}}); e["why"] != "login" {
		t.Fatalf("wrong password: %v", e)
	}
	src := map[string]any{"id": "cloud", "kind": "dav", "host": ts.URL + "/dav/", "user": "me", "pass": "pw"}
	ls := post("ls", map[string]any{"src": src})
	var names []string
	for _, it := range ls["items"].([]any) {
		m := it.(map[string]any)
		names = append(names, fmt.Sprintf("%v %v", m["name"], m["dir"]))
	}
	if strings.Join(names, ",") != "Books true,Films true,Music true" {
		t.Fatalf("ls: %v", ls)
	}
	walk := func(media string) string {
		w := post("walk", map[string]any{"src": src, "media": media})
		var got []string
		for _, f := range w["files"].([]any) {
			got = append(got, f.(map[string]any)["p"].(string))
		}
		sort.Strings(got)
		return strings.Join(got, ",")
	}
	if g := walk("video"); g != "Films/Heat (1995)/Heat.1995.en.srt,Films/Heat (1995)/Heat.1995.mkv" {
		t.Fatalf("walk video: %s", g)
	}
	if g := walk("audio"); g != "Music/Miles Davis/Kind of Blue/01 So What.flac,Music/Miles Davis/Kind of Blue/cover.jpg" {
		t.Fatalf("walk audio: %s", g)
	}
	if g := walk("books"); g != "Books/Dune.epub,Books/Saga 01.cbz" {
		t.Fatalf("walk books: %s", g)
	}
	if g := walk("all"); strings.Count(g, ",") != 5 {
		t.Fatalf("walk all: %s", g)
	}
	// a folder below the address works as the share
	sub := map[string]any{"id": "films", "kind": "dav", "host": ts.URL + "/dav", "share": "/Films", "user": "me", "pass": "pw"}
	if l := post("ls", map[string]any{"src": sub}); len(l["items"].([]any)) != 1 {
		t.Fatalf("share: %v", l)
	}

	post("add", src)
	u := s.Base + "/f/cloud/Films/Heat%20%281995%29/Heat.1995.mkv"
	r, err := http.Get(u)
	if err != nil {
		t.Fatal(err)
	}
	all, _ := io.ReadAll(r.Body)
	r.Body.Close()
	if !bytes.Equal(all, data) {
		t.Fatalf("whole file differs (%d of %d bytes)", len(all), len(data))
	}
	for _, rg := range [][2]int{{0, 99}, {chunk - 10, chunk + 10}, {2*chunk + 5, 2*chunk + 776}} {
		q, _ := http.NewRequest("GET", u, nil)
		q.Header.Set("Range", fmt.Sprintf("bytes=%d-%d", rg[0], rg[1]))
		r, err := http.DefaultClient.Do(q)
		if err != nil {
			t.Fatal(err)
		}
		b, _ := io.ReadAll(r.Body)
		r.Body.Close()
		if r.StatusCode != 206 || !bytes.Equal(b, data[rg[0]:rg[1]+1]) {
			t.Fatalf("range %v: status %d, %d bytes", rg, r.StatusCode, len(b))
		}
	}
	if r, err := http.Get(s.Base + "/f/cloud/Books/Dune.epub"); err != nil || r.Header.Get("Content-Type") != "application/epub+zip" {
		t.Fatalf("book type: %v %v", err, r.Header)
	}
}
