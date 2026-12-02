// Package lan reads the person's own films, shows and music from their network shares (SMB, the Windows and NAS
// kind, and NFS, the Kodi kind) and from drives plugged into the device (USB drives on an Android TV box), and hands
// them to MKCinema's own player over http on 127.0.0.1.
//
// Endpoints (all under the random token in Base, so other apps on the device can't use them):
//
//	POST /add   {"id":"…","kind":"smb|nfs|dav|dir","host":"…","share":"…","user":"…","pass":"…","domain":"…"}
//	            remembers a source for /f. The page sends every source again after the helper restarts.
//	POST /ls    {"src":{…},"path":"Films"}       → {"items":[{"name":"…","dir":true,"size":0,"mtime":0}]}
//	            With smb and no share it lists the shares; with nfs and no share it lists the exports.
//	POST /walk  {"src":{…},"path":"","media":"video|audio|books|all","max":50000}  → {"files":[{"p":"Films/x.mkv","size":1,"mtime":1}],"more":false}
//	GET  /f/<id>/<path>                          → the file, with Range support, read ahead in 1 MB steps
//
// Passwords live only in this process's memory and in the page's own device storage; they never go anywhere but the
// person's own server.
package lan

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

// Source is one place the person added: an SMB share, an NFS export or a folder on a drive.
type Source struct {
	ID     string `json:"id"`
	Kind   string `json:"kind"` // smb, nfs, dav, dir
	Host   string `json:"host"` // smb/nfs: name or address, optionally with :port; dav: the WebDAV address
	Share  string `json:"share"`
	User   string `json:"user,omitempty"`
	Pass   string `json:"pass,omitempty"`
	Domain string `json:"domain,omitempty"`
	UID    uint32 `json:"uid,omitempty"` // nfs: the user and group the server sees (0 by default, like Kodi)
	GID    uint32 `json:"gid,omitempty"`
}

func (s Source) key() string {
	return strings.Join([]string{s.Kind, strings.ToLower(s.Host), s.Share, s.User, s.Pass, s.Domain, fmt.Sprint(s.UID, s.GID)}, "\x00")
}

// Entry is one item in a folder.
type Entry struct {
	Name  string `json:"name"`
	Dir   bool   `json:"dir,omitempty"`
	Size  int64  `json:"size,omitempty"`
	MTime int64  `json:"mtime,omitempty"`
}

// fsys is what each kind of source can do.
type fsys interface {
	list(p string) ([]Entry, error)
	open(p string) (reader, error)
	close()
}

// reader reads a file at any offset; size is known up front.
type reader interface {
	io.ReaderAt
	io.Closer
	Size() int64
}

// Server is the running helper.
type Server struct {
	Base  string
	token string
	srv   *http.Server
	roots []string

	mu      sync.Mutex
	sources map[string]Source // by id
	conns   map[string]*held  // by Source.key
}

type held struct {
	fs   fsys
	used time.Time
	err  error
	busy int
}

// Start listens on a free port of 127.0.0.1. roots limits which local folders "dir" sources may read (an empty list
// allows none).
func Start(roots []string) (*Server, error) {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	s := &Server{token: hex.EncodeToString(b), roots: roots, sources: map[string]Source{}, conns: map[string]*held{}}
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return nil, err
	}
	mux := http.NewServeMux()
	p := "/" + s.token
	mux.HandleFunc(p+"/add", s.add)
	mux.HandleFunc(p+"/ls", s.ls)
	mux.HandleFunc(p+"/walk", s.walk)
	mux.HandleFunc(p+"/f/", s.file)
	s.srv = &http.Server{Handler: cors(mux), ReadHeaderTimeout: 10 * time.Second}
	go func() { _ = s.srv.Serve(ln) }()
	go s.reap()
	s.Base = fmt.Sprintf("http://127.0.0.1:%d/%s", ln.Addr().(*net.TCPAddr).Port, s.token)
	log.Printf("lan: helper on %s", ln.Addr())
	return s, nil
}

// Close stops the helper and hangs up on every server.
func (s *Server) Close() {
	if s == nil {
		return
	}
	_ = s.srv.Close()
	s.mu.Lock()
	for k, h := range s.conns {
		h.fs.close()
		delete(s.conns, k)
	}
	s.mu.Unlock()
}

func cors(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Range")
		w.Header().Set("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges")
		w.Header().Set("Access-Control-Allow-Private-Network", "true")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		h.ServeHTTP(w, r)
	})
}

// reap hangs up on servers nobody used for two minutes
func (s *Server) reap() {
	for {
		time.Sleep(30 * time.Second)
		s.mu.Lock()
		for k, h := range s.conns {
			if h.busy == 0 && time.Since(h.used) > 2*time.Minute {
				h.fs.close()
				delete(s.conns, k)
			}
		}
		s.mu.Unlock()
	}
}

// get returns a connected file system for src, connecting if needed. done must be called after use.
func (s *Server) get(src Source) (fsys, func(bad bool), error) {
	k := src.key()
	s.mu.Lock()
	h := s.conns[k]
	if h != nil {
		h.busy++
		h.used = time.Now()
		s.mu.Unlock()
		return h.fs, s.release(k, h), nil
	}
	s.mu.Unlock()
	f, err := s.connect(src)
	if err != nil {
		return nil, nil, err
	}
	s.mu.Lock()
	if old := s.conns[k]; old != nil { // someone else connected meanwhile: use theirs
		f.close()
		old.busy++
		old.used = time.Now()
		s.mu.Unlock()
		return old.fs, s.release(k, old), nil
	}
	h = &held{fs: f, used: time.Now(), busy: 1}
	s.conns[k] = h
	s.mu.Unlock()
	return f, s.release(k, h), nil
}

func (s *Server) release(k string, h *held) func(bool) {
	return func(bad bool) {
		s.mu.Lock()
		defer s.mu.Unlock()
		h.busy--
		h.used = time.Now()
		if bad && s.conns[k] == h { // a broken connection is dropped, the next call connects again
			delete(s.conns, k)
			if h.busy == 0 {
				go h.fs.close()
			}
		}
	}
}

func (s *Server) connect(src Source) (fsys, error) {
	switch src.Kind {
	case "smb":
		return dialSMB(src)
	case "nfs":
		return dialNFS(src)
	case "dav":
		return dialDAV(src)
	case "dir":
		root := filepath.Clean(src.Share)
		if !s.allowed(root) {
			return nil, errors.New("that folder is not on a drive this app may read")
		}
		return dirFS(root), nil
	}
	return nil, fmt.Errorf("unknown kind %q", src.Kind)
}

func (s *Server) allowed(p string) bool {
	if !filepath.IsAbs(p) {
		return false
	}
	for _, r := range s.roots {
		r = filepath.Clean(r)
		pre := r
		if !strings.HasSuffix(pre, string(filepath.Separator)) { // a drive root (C:\ or /) already ends in one
			pre += string(filepath.Separator)
		}
		if p == r || strings.HasPrefix(p, pre) {
			return true
		}
	}
	return false
}

// with runs fn on a connected src, connecting once more if the old connection broke
func (s *Server) with(src Source, fn func(fsys) error) error {
	for try := 0; try < 2; try++ {
		f, done, err := s.get(src)
		if err != nil {
			return err
		}
		err = fn(f)
		broken := err != nil && isNetErr(err)
		done(broken)
		if !broken {
			return err
		}
	}
	return errors.New("the server stopped answering")
}

func isNetErr(err error) bool {
	var ne net.Error
	return errors.As(err, &ne) || errors.Is(err, io.ErrUnexpectedEOF) || errors.Is(err, io.EOF) || errors.Is(err, net.ErrClosed) ||
		strings.Contains(err.Error(), "broken pipe") || strings.Contains(err.Error(), "connection reset")
}

/* ---------------- http ---------------- */

func readJSON(w http.ResponseWriter, r *http.Request, v any) bool {
	if r.Method != http.MethodPost {
		http.Error(w, "POST only", http.StatusMethodNotAllowed)
		return false
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(v); err != nil {
		writeErr(w, err)
		return false
	}
	return true
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	_ = json.NewEncoder(w).Encode(v)
}

// writeErr answers 200 with {"error": "<plain words>", "why": "<code>"} so the page can explain what to change
func writeErr(w http.ResponseWriter, err error) {
	why, msg := explain(err)
	writeJSON(w, map[string]string{"error": msg, "why": why})
}

func (s *Server) add(w http.ResponseWriter, r *http.Request) {
	var src Source
	if !readJSON(w, r, &src) {
		return
	}
	if src.ID == "" {
		writeErr(w, errors.New("id missing"))
		return
	}
	s.mu.Lock()
	s.sources[src.ID] = src
	s.mu.Unlock()
	writeJSON(w, map[string]bool{"ok": true})
}

func cleanRel(p string) (string, error) {
	p = strings.ReplaceAll(p, "\\", "/")
	p = path.Clean("/" + p)
	if strings.Contains(p, "/../") || strings.HasSuffix(p, "/..") {
		return "", errors.New("bad path")
	}
	return strings.TrimPrefix(p, "/"), nil
}

func (s *Server) ls(w http.ResponseWriter, r *http.Request) {
	var q struct {
		Src  Source `json:"src"`
		Path string `json:"path"`
	}
	if !readJSON(w, r, &q) {
		return
	}
	rel, err := cleanRel(q.Path)
	if err != nil {
		writeErr(w, err)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 25*time.Second)
	defer cancel()
	var items []Entry
	switch {
	case q.Src.Share == "" && q.Src.Kind == "smb":
		items, err = smbShares(ctx, q.Src)
	case q.Src.Share == "" && q.Src.Kind == "nfs":
		items, err = nfsExports(q.Src)
	default:
		err = s.with(q.Src, func(f fsys) error {
			var e error
			items, e = f.list(rel)
			return e
		})
	}
	if err != nil {
		writeErr(w, err)
		return
	}
	sortEntries(items)
	if items == nil {
		items = []Entry{}
	}
	writeJSON(w, map[string]any{"items": items})
}

func sortEntries(items []Entry) {
	sort.SliceStable(items, func(i, j int) bool {
		if items[i].Dir != items[j].Dir {
			return items[i].Dir
		}
		return strings.ToLower(items[i].Name) < strings.ToLower(items[j].Name)
	})
}

// Video, subtitle and music file endings the library cares about.
var (
	videoExt = set("mkv", "mp4", "m4v", "avi", "mov", "wmv", "ts", "m2ts", "mts", "webm", "mpg", "mpeg", "vob", "flv", "ogv", "3gp", "divx", "iso")
	subExt   = set("srt", "ass", "ssa", "vtt", "sub", "sup")
	audioExt = set("mp3", "flac", "m4a", "m4b", "aac", "ogg", "oga", "opus", "wav", "wma", "alac", "aiff", "aif", "ape", "wv", "dsf", "dff")
	bookExt  = set("epub", "pdf", "cbz", "cbr")
	// album and book covers next to the music: cover.jpg, folder.jpg, front.png
	coverName = set("cover.jpg", "cover.jpeg", "cover.png", "folder.jpg", "folder.jpeg", "folder.png", "front.jpg", "front.jpeg", "front.png", "albumart.jpg")
)

// wanted says whether a file belongs in a walk for media (video also brings subtitles, audio brings covers)
func wanted(media, name string) bool {
	e := ext(name)
	switch media {
	case "audio":
		return audioExt[e] || coverName[strings.ToLower(name)]
	case "books":
		return bookExt[e]
	case "all":
		return videoExt[e] || subExt[e] || audioExt[e] || bookExt[e] || coverName[strings.ToLower(name)]
	}
	return videoExt[e] || subExt[e]
}

func set(xs ...string) map[string]bool {
	m := map[string]bool{}
	for _, x := range xs {
		m[x] = true
	}
	return m
}

func ext(name string) string { return strings.ToLower(strings.TrimPrefix(path.Ext(name), ".")) }

// skipDir leaves out folders no film lives in: system, recycle bin, thumbnails and sample folders
func skipDir(name string) bool {
	n := strings.ToLower(name)
	return strings.HasPrefix(n, ".") || strings.HasPrefix(n, "@") || strings.HasPrefix(n, "#") || strings.HasPrefix(n, "$") ||
		n == "#recycle" || n == "lost+found" || n == "system volume information" || n == "sample" || n == "samples" ||
		n == "extrafanart" || n == "featurettes" || n == "trailers" || n == "android" || n == ".thumbnails"
}

type found struct {
	P     string `json:"p"`
	Size  int64  `json:"size"`
	MTime int64  `json:"mtime,omitempty"`
}

func (s *Server) walk(w http.ResponseWriter, r *http.Request) {
	var q struct {
		Src   Source `json:"src"`
		Path  string `json:"path"`
		Media string `json:"media"`
		Max   int    `json:"max"`
	}
	if !readJSON(w, r, &q) {
		return
	}
	rel, err := cleanRel(q.Path)
	if err != nil {
		writeErr(w, err)
		return
	}
	if q.Max <= 0 || q.Max > 200000 {
		q.Max = 50000
	}
	var files []found
	more := false
	start := time.Now()
	err = s.with(q.Src, func(f fsys) error {
		files = files[:0]
		var visit func(dir string, depth int) error
		visit = func(dir string, depth int) error {
			if depth > 14 || r.Context().Err() != nil {
				return nil
			}
			items, err := f.list(dir)
			if err != nil {
				if dir == rel {
					return err
				}
				return nil // one unreadable folder doesn't stop the scan
			}
			for _, it := range items {
				p := it.Name
				if dir != "" {
					p = dir + "/" + it.Name
				}
				if it.Dir {
					if !skipDir(it.Name) {
						if err := visit(p, depth+1); err != nil {
							return err
						}
					}
					continue
				}
				if wanted(q.Media, it.Name) {
					if len(files) >= q.Max {
						more = true
						return nil
					}
					files = append(files, found{P: p, Size: it.Size, MTime: it.MTime})
				}
			}
			return nil
		}
		return visit(rel, 0)
	})
	if err != nil {
		writeErr(w, err)
		return
	}
	if files == nil {
		files = []found{}
	}
	writeJSON(w, map[string]any{"files": files, "more": more, "ms": time.Since(start).Milliseconds()})
}

// file serves /f/<id>/<path> with Range support
func (s *Server) file(w http.ResponseWriter, r *http.Request) {
	rest := strings.TrimPrefix(r.URL.Path, "/"+s.token+"/f/")
	i := strings.IndexByte(rest, '/')
	if i <= 0 {
		http.NotFound(w, r)
		return
	}
	s.mu.Lock()
	src, ok := s.sources[rest[:i]]
	s.mu.Unlock()
	if !ok {
		http.Error(w, "unknown source: add it again", http.StatusGone)
		return
	}
	rel, err := cleanRel(rest[i+1:])
	if err != nil || rel == "" {
		http.NotFound(w, r)
		return
	}
	var f reader
	var done func(bool)
	for try := 0; try < 2; try++ {
		var fs fsys
		fs, done, err = s.get(src)
		if err != nil {
			break
		}
		f, err = fs.open(rel)
		if err == nil {
			break
		}
		done(isNetErr(err))
		done = nil
		if !isNetErr(err) {
			break
		}
	}
	if err != nil {
		why, msg := explain(err)
		code := http.StatusBadGateway
		if why == "missing" {
			code = http.StatusNotFound
		} else if why == "denied" || why == "login" {
			code = http.StatusForbidden
		}
		http.Error(w, msg, code)
		return
	}
	defer done(false)
	defer f.Close()
	ra := newAhead(f, f.Size())
	defer ra.Close()
	w.Header().Set("Accept-Ranges", "bytes")
	if ct := mimeOf(rel); ct != "" {
		w.Header().Set("Content-Type", ct)
	}
	http.ServeContent(w, r, path.Base(rel), time.Time{}, ra)
}

func mimeOf(p string) string {
	switch ext(p) {
	case "mkv":
		return "video/x-matroska"
	case "mp4", "m4v":
		return "video/mp4"
	case "webm":
		return "video/webm"
	case "ts", "m2ts", "mts":
		return "video/mp2t"
	case "avi":
		return "video/x-msvideo"
	case "mov":
		return "video/quicktime"
	case "srt":
		return "application/x-subrip"
	case "vtt":
		return "text/vtt"
	case "epub":
		return "application/epub+zip"
	case "pdf":
		return "application/pdf"
	case "cbz":
		return "application/vnd.comicbook+zip"
	case "jpg", "jpeg":
		return "image/jpeg"
	case "png":
		return "image/png"
	case "m4b":
		return "audio/mp4"
	case "mp3":
		return "audio/mpeg"
	case "flac":
		return "audio/flac"
	case "m4a", "aac":
		return "audio/mp4"
	case "ogg", "oga", "opus":
		return "audio/ogg"
	case "wav":
		return "audio/wav"
	}
	return "application/octet-stream"
}

// explain turns an error into a short code and plain words for the page
func explain(err error) (string, string) {
	m := strings.ToLower(err.Error())
	switch {
	case errors.Is(err, fs.ErrNotExist) || strings.Contains(m, "noent") || strings.Contains(m, "not found") || strings.Contains(m, "object_name_not_found") || strings.Contains(m, "object_path_not_found") || strings.Contains(m, "bad_network_name"):
		return "missing", "That folder or share was not found on the server."
	case strings.Contains(m, "logon_failure") || strings.Contains(m, "logon is invalid") || strings.Contains(m, "logon failure") || strings.Contains(m, "account_") || strings.Contains(m, "wrong_password") || strings.Contains(m, "password"):
		return "login", "The server did not accept that user name and password."
	case strings.Contains(m, "access_denied") || strings.Contains(m, "acces") || strings.Contains(m, "perm") || strings.Contains(m, "permission"):
		return "denied", "The server refused access to that folder."
	case strings.Contains(m, "connection refused"):
		return "refused", "The server is on, but it is not sharing over this kind of connection."
	case strings.Contains(m, "no such host") || strings.Contains(m, "i/o timeout") || strings.Contains(m, "no route") || strings.Contains(m, "network is unreachable") || strings.Contains(m, "deadline"):
		return "unreachable", "The server did not answer. Check that it is on and on the same network."
	}
	return "other", err.Error()
}

/* ---------------- read ahead ---------------- */

// ahead reads 1 MB pieces ahead of the player on a background goroutine, so a server a few milliseconds away still
// keeps up with a UHD remux (one round trip per megabyte, not per 32 KB).
type ahead struct {
	src  io.ReaderAt
	size int64
	pos  int64

	mu      sync.Mutex
	chunks  map[int64][]byte // by chunk start
	errs    map[int64]error
	pending map[int64]bool
	cond    *sync.Cond
	closed  bool
}

const chunk = 1 << 20
const window = 6 // chunks kept in flight/ready ahead of the read position

func newAhead(src io.ReaderAt, size int64) *ahead {
	a := &ahead{src: src, size: size, chunks: map[int64][]byte{}, errs: map[int64]error{}, pending: map[int64]bool{}}
	a.cond = sync.NewCond(&a.mu)
	return a
}

func (a *ahead) Close() error {
	a.mu.Lock()
	a.closed = true
	a.cond.Broadcast()
	a.mu.Unlock()
	return nil
}

func (a *ahead) Seek(off int64, whence int) (int64, error) {
	switch whence {
	case io.SeekStart:
	case io.SeekCurrent:
		off += a.pos
	case io.SeekEnd:
		off += a.size
	}
	if off < 0 {
		return 0, errors.New("negative position")
	}
	a.pos = off
	return off, nil
}

// fetch starts reading the chunk at c if it isn't ready or on its way; a.mu is held
func (a *ahead) fetch(c int64) {
	if c >= a.size || a.chunks[c] != nil || a.pending[c] || a.errs[c] != nil {
		return
	}
	a.pending[c] = true
	go func() {
		n := int64(chunk)
		if c+n > a.size {
			n = a.size - c
		}
		b := make([]byte, n)
		got, err := a.src.ReadAt(b, c)
		if err == io.EOF && int64(got) == n {
			err = nil
		}
		a.mu.Lock()
		delete(a.pending, c)
		if err != nil && int64(got) < n {
			a.errs[c] = err
		} else {
			a.chunks[c] = b[:got]
		}
		a.cond.Broadcast()
		a.mu.Unlock()
	}()
}

func (a *ahead) Read(p []byte) (int, error) {
	if a.pos >= a.size {
		return 0, io.EOF
	}
	c := a.pos - a.pos%chunk
	a.mu.Lock()
	defer a.mu.Unlock()
	// drop what lies behind, keep a window ahead going
	for k := range a.chunks {
		if k < c || k > c+window*chunk {
			delete(a.chunks, k)
		}
	}
	for i := int64(0); i <= window; i++ {
		a.fetch(c + i*chunk)
	}
	for a.chunks[c] == nil && a.errs[c] == nil && !a.closed {
		a.cond.Wait()
	}
	if a.closed {
		return 0, errors.New("closed")
	}
	if err := a.errs[c]; err != nil {
		delete(a.errs, c)
		return 0, err
	}
	b := a.chunks[c]
	o := a.pos - c
	if o >= int64(len(b)) {
		return 0, io.ErrUnexpectedEOF
	}
	n := copy(p, b[o:])
	a.pos += int64(n)
	return n, nil
}

/* ---------------- local folders (USB drives) ---------------- */

type dirFS string

func (d dirFS) full(p string) string { return filepath.Join(string(d), filepath.FromSlash(p)) }

func (d dirFS) list(p string) ([]Entry, error) {
	des, err := os.ReadDir(d.full(p))
	if err != nil {
		return nil, err
	}
	out := make([]Entry, 0, len(des))
	for _, de := range des {
		e := Entry{Name: de.Name(), Dir: de.IsDir()}
		if info, err := de.Info(); err == nil {
			if info.Mode()&os.ModeSymlink != 0 { // follow links to folders and files
				if st, err := os.Stat(d.full(path.Join(p, de.Name()))); err == nil {
					info = st
					e.Dir = st.IsDir()
				}
			}
			if !e.Dir {
				e.Size = info.Size()
			}
			e.MTime = info.ModTime().Unix()
		}
		out = append(out, e)
	}
	return out, nil
}

type osFile struct {
	*os.File
	size int64
}

func (f osFile) Size() int64 { return f.size }

func (d dirFS) open(p string) (reader, error) {
	f, err := os.Open(d.full(p))
	if err != nil {
		return nil, err
	}
	st, err := f.Stat()
	if err != nil || st.IsDir() {
		f.Close()
		return nil, fs.ErrNotExist
	}
	return osFile{f, st.Size()}, nil
}

func (d dirFS) close() {}

// hostPort adds the default port when the person typed only a name or address
func hostPort(h string, port string) string {
	h = strings.TrimSpace(h)
	h = strings.TrimPrefix(strings.TrimPrefix(h, "smb://"), "nfs://")
	h = strings.TrimRight(h, "/")
	if _, _, err := net.SplitHostPort(h); err == nil {
		return h
	}
	if strings.Count(h, ":") > 1 && !strings.HasPrefix(h, "[") { // bare IPv6
		return net.JoinHostPort(h, port)
	}
	return net.JoinHostPort(h, port)
}
