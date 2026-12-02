package lan

import (
	"context"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"path"
	"strconv"
	"strings"
	"time"
)

// WebDAV: a NAS's WebDAV service (Synology, QNAP, TrueNAS), Nextcloud and ownCloud, cloud drives that offer WebDAV,
// and any of the 40+ cloud services rclone knows when the person runs `rclone serve webdav` at home. Host is the
// address of the WebDAV folder (http:// or https://), Share a folder below it ("" or "/" for the top).
type davFS struct {
	root *url.URL
	user string
	pass string
	hc   *http.Client
}

func dialDAV(src Source) (fsys, error) {
	h := strings.TrimSpace(src.Host)
	if h == "" {
		return nil, errors.New("type the WebDAV address")
	}
	if !strings.Contains(h, "://") {
		h = "http://" + h
	}
	h = strings.Replace(strings.Replace(h, "davs://", "https://", 1), "dav://", "http://", 1)
	u, err := url.Parse(h)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		return nil, errors.New("that is not a WebDAV address")
	}
	if u.User != nil { // user:pass@ in the address works too
		if src.User == "" {
			src.User = u.User.Username()
		}
		if p, ok := u.User.Password(); ok && src.Pass == "" {
			src.Pass = p
		}
		u.User = nil
	}
	u.RawQuery, u.Fragment = "", ""
	u.Path = strings.TrimRight(u.Path, "/") + "/" + strings.Trim(src.Share, "/")
	u.Path = strings.TrimRight(u.Path, "/") + "/"
	u.RawPath = ""
	tr := http.DefaultTransport.(*http.Transport).Clone()
	tr.MaxIdleConnsPerHost = 8
	tr.ResponseHeaderTimeout = 20 * time.Second
	d := &davFS{root: u, user: src.User, pass: src.Pass, hc: &http.Client{Transport: tr}}
	// one look at the top folder, so a wrong address or password is said when the folder is added
	if _, err := d.list(""); err != nil {
		return nil, err
	}
	return d, nil
}

func (d *davFS) at(p string) *url.URL {
	u := *d.root
	u.Path = d.root.Path + strings.TrimLeft(p, "/")
	u.RawPath = ""
	return &u
}

// davErr carries the server's answer so explain() can say it in plain words
type davErr struct{ code int }

func (e davErr) Error() string {
	switch e.code {
	case http.StatusUnauthorized:
		return "logon failure: wrong password"
	case http.StatusForbidden:
		return "access_denied"
	case http.StatusNotFound:
		return "not found"
	case http.StatusMethodNotAllowed, http.StatusNotImplemented:
		return "connection refused: not a WebDAV folder"
	}
	return fmt.Sprintf("the WebDAV server answered %d", e.code)
}

func (d *davFS) do(ctx context.Context, method string, u *url.URL, hdr map[string]string, body io.Reader) (*http.Response, error) {
	req, err := http.NewRequestWithContext(ctx, method, u.String(), body)
	if err != nil {
		return nil, err
	}
	if d.user != "" || d.pass != "" {
		req.SetBasicAuth(d.user, d.pass)
	}
	req.Header.Set("User-Agent", "MKCinema")
	for k, v := range hdr {
		req.Header.Set(k, v)
	}
	return d.hc.Do(req)
}

const propfind = `<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:getcontentlength/><d:getlastmodified/></d:prop></d:propfind>`

type msResp struct {
	Href     string `xml:"href"`
	Propstat []struct {
		Status string `xml:"status"`
		Prop   struct {
			Type struct {
				Coll *struct{} `xml:"collection"`
			} `xml:"resourcetype"`
			Len string `xml:"getcontentlength"`
			Mod string `xml:"getlastmodified"`
		} `xml:"prop"`
	} `xml:"propstat"`
}

func (d *davFS) propfind(p string, depth string) ([]msResp, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	u := d.at(p)
	if depth == "1" && !strings.HasSuffix(u.Path, "/") {
		u.Path += "/"
	}
	r, err := d.do(ctx, "PROPFIND", u, map[string]string{"Depth": depth, "Content-Type": "application/xml; charset=utf-8"}, strings.NewReader(propfind))
	if err != nil {
		return nil, err
	}
	defer r.Body.Close()
	if r.StatusCode != 207 {
		return nil, davErr{r.StatusCode}
	}
	var ms struct {
		R []msResp `xml:"response"`
	}
	if err := xml.NewDecoder(io.LimitReader(r.Body, 32<<20)).Decode(&ms); err != nil {
		return nil, fmt.Errorf("the WebDAV folder list could not be read: %w", err)
	}
	return ms.R, nil
}

func hrefPath(h string) string {
	if u, err := url.Parse(strings.TrimSpace(h)); err == nil {
		return u.Path // already unescaped
	}
	return h
}

func (d *davFS) list(p string) ([]Entry, error) {
	rs, err := d.propfind(p, "1")
	if err != nil {
		return nil, err
	}
	self := strings.TrimRight(d.at(p).Path, "/")
	var out []Entry
	for _, r := range rs {
		hp := strings.TrimRight(hrefPath(r.Href), "/")
		if hp == self || hp == "" {
			continue
		}
		name := path.Base(hp)
		if name == "." || name == "/" {
			continue
		}
		e := Entry{Name: name}
		for _, ps := range r.Propstat {
			if ps.Status != "" && !strings.Contains(ps.Status, " 200") {
				continue
			}
			if ps.Prop.Type.Coll != nil {
				e.Dir = true
			}
			if n, err := strconv.ParseInt(strings.TrimSpace(ps.Prop.Len), 10, 64); err == nil {
				e.Size = n
			}
			if t, err := http.ParseTime(strings.TrimSpace(ps.Prop.Mod)); err == nil {
				e.MTime = t.Unix()
			}
		}
		if strings.HasSuffix(strings.TrimSpace(r.Href), "/") {
			e.Dir = true
		}
		out = append(out, e)
	}
	return out, nil
}

type davFile struct {
	d    *davFS
	u    *url.URL
	size int64
}

func (d *davFS) open(p string) (reader, error) {
	rs, err := d.propfind(p, "0")
	if err != nil {
		return nil, err
	}
	var size int64 = -1
	for _, r := range rs {
		for _, ps := range r.Propstat {
			if n, err := strconv.ParseInt(strings.TrimSpace(ps.Prop.Len), 10, 64); err == nil {
				size = n
			}
		}
	}
	if size < 0 {
		return nil, errors.New("the server did not say how big that file is")
	}
	return &davFile{d: d, u: d.at(p), size: size}, nil
}

func (f *davFile) Size() int64  { return f.size }
func (f *davFile) Close() error { return nil }

// ReadAt asks the server for exactly the bytes wanted (HTTP Range)
func (f *davFile) ReadAt(b []byte, off int64) (int, error) {
	if off >= f.size {
		return 0, io.EOF
	}
	end := off + int64(len(b)) - 1
	if end >= f.size {
		end = f.size - 1
	}
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	r, err := f.d.do(ctx, http.MethodGet, f.u, map[string]string{"Range": fmt.Sprintf("bytes=%d-%d", off, end)}, nil)
	if err != nil {
		return 0, err
	}
	defer r.Body.Close()
	switch r.StatusCode {
	case http.StatusPartialContent:
	case http.StatusOK: // a server without Range support: skip to the offset
		if _, err := io.CopyN(io.Discard, r.Body, off); err != nil {
			return 0, err
		}
	default:
		return 0, davErr{r.StatusCode}
	}
	n, err := io.ReadFull(r.Body, b[:end-off+1])
	if err == nil && int64(n) < int64(len(b)) {
		err = io.EOF
	}
	if errors.Is(err, io.ErrUnexpectedEOF) && int64(n) == end-off+1 {
		err = nil
	}
	return n, err
}

func (d *davFS) close() { d.hc.CloseIdleConnections() }
