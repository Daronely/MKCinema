package lan

import (
	"bytes"
	"crypto/rand"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// A drive folder end to end: listing, the scan, a whole file and ranges through the read-ahead, and the guards.
// (SMB and NFS were tried against real Samba and NFS-Ganesha servers; they need a server, so they aren't run here.)
func TestDirSource(t *testing.T) {
	root := t.TempDir()
	film := filepath.Join(root, "Films", "Heat (1995)")
	if err := os.MkdirAll(film, 0o755); err != nil {
		t.Fatal(err)
	}
	_ = os.MkdirAll(filepath.Join(root, "@eaDir"), 0o755)
	_ = os.WriteFile(filepath.Join(root, "@eaDir", "x.mkv"), []byte("thumb"), 0o644)
	data := make([]byte, 3*chunk+12345)
	_, _ = rand.Read(data)
	if err := os.WriteFile(filepath.Join(film, "Heat.1995.mkv"), data, 0o644); err != nil {
		t.Fatal(err)
	}
	_ = os.WriteFile(filepath.Join(film, "Heat.1995.en.srt"), []byte("1"), 0o644)
	_ = os.WriteFile(filepath.Join(film, "notes.txt"), []byte("x"), 0o644)

	s, err := Start([]string{root})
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
	src := map[string]any{"id": "usb", "kind": "dir", "share": root}

	ls := post("ls", map[string]any{"src": src, "path": "Films"})
	if items, _ := ls["items"].([]any); len(items) != 1 || items[0].(map[string]any)["name"] != "Heat (1995)" {
		t.Fatalf("ls: %v", ls)
	}
	w := post("walk", map[string]any{"src": src})
	files, _ := w["files"].([]any)
	var got []string
	for _, f := range files {
		got = append(got, f.(map[string]any)["p"].(string))
	}
	if strings.Join(got, ",") != "Films/Heat (1995)/Heat.1995.en.srt,Films/Heat (1995)/Heat.1995.mkv" {
		t.Fatalf("walk: %v", got)
	}
	if e := post("ls", map[string]any{"src": map[string]any{"kind": "dir", "share": "/etc"}}); e["error"] == nil {
		t.Fatal("a folder outside the drives was read")
	}
	if e := post("ls", map[string]any{"src": src, "path": "../../etc"}); e["error"] == nil && len(e["items"].([]any)) > 0 {
		if items := e["items"].([]any); items[0].(map[string]any)["name"] != "Films" {
			t.Fatal("a path left the folder")
		}
	}

	post("add", src)
	u := s.Base + "/f/usb/Films/Heat%20%281995%29/Heat.1995.mkv"
	r, err := http.Get(u)
	if err != nil {
		t.Fatal(err)
	}
	all, _ := io.ReadAll(r.Body)
	r.Body.Close()
	if !bytes.Equal(all, data) {
		t.Fatalf("whole file differs (%d of %d bytes)", len(all), len(data))
	}
	for _, rg := range [][2]int{{0, 99}, {chunk - 10, chunk + 10}, {2*chunk + 5, 3*chunk + 12344}} {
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
	for _, bad := range []string{"/f/usb/../../etc/passwd", "/f/nope/x.mkv", "/f/usb/%2e%2e/%2e%2e/etc/passwd"} {
		r, err := http.Get(s.Base + bad)
		if err == nil {
			r.Body.Close()
			if r.StatusCode == 200 {
				t.Fatalf("%s answered 200", bad)
			}
		}
	}
	if r, err := http.Get(strings.Replace(s.Base, s.token, "0000", 1) + "/f/usb/Films/Heat%20%281995%29/Heat.1995.mkv"); err == nil {
		r.Body.Close()
		if r.StatusCode == 200 {
			t.Fatal("wrong token answered")
		}
	}
}

func TestExplain(t *testing.T) {
	for in, want := range map[string]string{
		"response error: The attempted logon is invalid.":    "login",
		"dial tcp 10.0.0.9:445: connect: connection refused": "refused",
		"dial tcp 10.0.0.9:111: i/o timeout":                 "unreachable",
		"MNT3ERR_ACCES":                                      "denied",
		"MNT3ERR_NOENT":                                      "missing",
	} {
		if got, _ := explain(fmt.Errorf("%s", in)); got != want {
			t.Errorf("%q: %s, want %s", in, got, want)
		}
	}
}
