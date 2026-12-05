// Package filter is MKCinema's request filter for the desktop apps: the same list and rules as the Android app
// (android/.../Filter.java). blocklist.txt and keep.txt are copies of ../../blocklist/ (tools/blocklist/update.py
// writes them; CI checks they match).
//
// The list (180,000+ domains) is kept as a sorted slice of 64-bit FNV-1a hashes of the domains, about 1.4 MB.
// A host is blocked when it, or a domain it belongs to, is listed, and none of them is on the keep list.
package filter

import (
	"bytes"
	_ "embed"
	"encoding/json"
	"net/url"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

//go:embed blocklist.txt
var listText []byte

//go:embed keep.txt
var keepText []byte

var (
	once   sync.Once
	hashes []uint64
	keep   map[string]bool
	// LoadTime is how long the list took to read (after Load).
	LoadTime time.Duration
	// Hits counts blocked requests.
	Hits atomic.Int64
)

// Load reads the lists once; Blocked waits for it. Call it early in a goroutine so start-up doesn't wait.
func Load() int {
	once.Do(func() {
		t0 := time.Now()
		keep = map[string]bool{}
		for _, l := range bytes.Split(keepText, []byte{'\n'}) {
			if d := clean(string(l)); d != "" {
				keep[d] = true
			}
		}
		hashes = parse(listText)
		LoadTime = time.Since(t0)
	})
	return len(hashes)
}

func parse(b []byte) []uint64 {
	h := make([]uint64, 0, bytes.Count(b, []byte{'\n'})+1)
	for len(b) > 0 {
		i := bytes.IndexByte(b, '\n')
		var line []byte
		if i < 0 {
			line, b = b, nil
		} else {
			line, b = b[:i], b[i+1:]
		}
		if x := lineHash(line); x != 0 {
			h = append(h, x)
		}
	}
	sort.Slice(h, func(i, j int) bool { return h[i] < h[j] })
	out := h[:0]
	for i, x := range h {
		if i == 0 || x != h[i-1] {
			out = append(out, x)
		}
	}
	return out
}

const offset, prime = 14695981039346656037, 1099511628211

// lineHash is the hash of the domain on one line of the list, or 0 when the line holds none. The same rules as
// clean: comments after #, the last word of hosts-file lines, "*." and "." in front and "." at the end dropped.
func lineHash(b []byte) uint64 {
	if i := bytes.IndexByte(b, '#'); i >= 0 {
		b = b[:i]
	}
	b = bytes.TrimSpace(b)
	if i := bytes.LastIndexAny(b, " \t"); i >= 0 {
		b = b[i+1:]
	}
	b = bytes.TrimLeft(b, "*.")
	b = bytes.TrimRight(b, ".")
	if len(b) == 0 || bytes.IndexByte(b, '.') < 0 {
		return 0
	}
	x := uint64(offset)
	for _, c := range b {
		if c == '/' || c == ':' || c > 127 {
			return 0
		}
		if c >= 'A' && c <= 'Z' {
			c += 32
		}
		x = (x ^ uint64(c)) * prime
	}
	return x
}

func hash(s string) uint64 {
	x := uint64(offset)
	for i := 0; i < len(s); i++ {
		x = (x ^ uint64(s[i])) * prime
	}
	return x
}

func clean(l string) string {
	if i := strings.IndexByte(l, '#'); i >= 0 {
		l = l[:i]
	}
	f := strings.Fields(strings.ToLower(l))
	if len(f) == 0 {
		return ""
	}
	d := strings.TrimRight(strings.TrimLeft(f[len(f)-1], "*."), ".")
	if !strings.Contains(d, ".") || strings.ContainsAny(d, "/:") {
		return ""
	}
	return d
}

// Blocked reports whether a host (no port) is on the list and not kept.
func Blocked(host string) bool {
	Load()
	h := strings.TrimRight(strings.ToLower(host), ".")
	listed := false
	for at := 0; ; {
		next := strings.IndexByte(h[at:], '.')
		if next < 0 {
			break // a bare top-level name is never checked
		}
		d := h[at:]
		if keep[d] {
			return false
		}
		if !listed {
			x := hash(d)
			i := sort.Search(len(hashes), func(i int) bool { return hashes[i] >= x })
			listed = i < len(hashes) && hashes[i] == x
		}
		at += next + 1
	}
	return listed
}

// BlockedURL reports whether an http(s)/ws(s) address is on a blocked domain.
func BlockedURL(raw string) bool {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Host == "" {
		return false
	}
	switch strings.ToLower(u.Scheme) {
	case "http", "https", "ws", "wss":
		return Blocked(u.Hostname())
	}
	return false
}

// Kept reports whether a host is on the never-block list.
func Kept(host string) bool {
	Load()
	h := strings.ToLower(host)
	for {
		if keep[h] {
			return true
		}
		i := strings.IndexByte(h, '.')
		if i < 0 {
			return false
		}
		h = h[i+1:]
	}
}

// BlockedIn returns the first address on a blocked domain inside a JSON value or a plain address ("" if none):
// the desktop bridge calls (player, downloads) are checked with it.
func BlockedIn(arg string) string {
	var v any
	if err := json.Unmarshal([]byte(arg), &v); err != nil {
		v = arg
	}
	return walk(v)
}

func walk(v any) string {
	switch x := v.(type) {
	case string:
		if BlockedURL(x) {
			return x
		}
	case []any:
		for _, e := range x {
			if s := walk(e); s != "" {
				return s
			}
		}
	case map[string]any:
		for _, e := range x {
			if s := walk(e); s != "" {
				return s
			}
		}
	}
	return ""
}
