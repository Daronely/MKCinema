// Package doh is private DNS for the Windows and Mac apps: the app looks up the addresses of the sites it talks to
// (addons, services, video hosts) over an encrypted DNS-over-HTTPS connection instead of the network's own DNS.
//
// It covers three paths, all sharing one Resolver (and its cache):
//   - the app's own Go code (helpers, downloads, the torrent engine): InstallDefault makes net.DefaultResolver ask
//     the Resolver;
//   - the page (WebView2 / WKWebView) and the built-in player (libmpv): both are pointed at Proxy, a small HTTP proxy
//     on 127.0.0.1 that looks names up here and then connects straight to the site. HTTPS stays end to end: the proxy
//     only sees the host name and port of a CONNECT, never the content.
//
// If the DNS-over-HTTPS service can't be reached (or doesn't know a name, as with names on the home network), the
// lookup falls back to the system's DNS, so turning this on never leaves the app unable to connect.
// What it does not hide: the site's name still travels in the TLS handshake (SNI), and the sites still see the
// computer's IP address. It is not a VPN.
package doh

import (
	"bytes"
	"context"
	"crypto/tls"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"golang.org/x/net/dns/dnsmessage"
)

// Config is what the person picked in Settings › Streams & addons › Private DNS. Mode is "off", a provider name
// (cloudflare, quad9, google) or "custom" with URL.
type Config struct {
	Mode string `json:"mode"`
	URL  string `json:"url,omitempty"`
}

type provider struct {
	url  string
	ips  []string // reached straight at these addresses, so a network that blocks the provider's name can't stop it
	name string
}

var providers = map[string]provider{
	"cloudflare": {"https://cloudflare-dns.com/dns-query", []string{"1.1.1.1", "1.0.0.1", "2606:4700:4700::1111"}, "Cloudflare"},
	"quad9":      {"https://dns.quad9.net/dns-query", []string{"9.9.9.9", "149.112.112.112", "2620:fe::fe"}, "Quad9"},
	"google":     {"https://dns.google/dns-query", []string{"8.8.8.8", "8.8.4.4", "2001:4860:4860::8888"}, "Google"},
}

// On reports whether private DNS is turned on with a usable service.
func (c Config) On() bool { return c.Mode != "" && c.Mode != "off" && c.Check() == nil }

// Check says what is wrong with a custom address, if anything.
func (c Config) Check() error {
	if c.Mode == "" || c.Mode == "off" {
		return nil
	}
	if _, ok := providers[c.Mode]; ok {
		return nil
	}
	if c.Mode != "custom" {
		return errors.New("unknown DNS service")
	}
	u, err := url.Parse(strings.TrimSpace(c.URL))
	if err != nil || u.Scheme != "https" || u.Host == "" || u.User != nil || len(c.URL) > 300 {
		return errors.New("type a DNS-over-HTTPS address starting with https://")
	}
	return nil
}

// Name is the service's display name ("Cloudflare", or the custom address's host).
func (c Config) Name() string {
	if p, ok := providers[c.Mode]; ok {
		return p.name
	}
	if u, err := url.Parse(c.URL); err == nil {
		return u.Hostname()
	}
	return ""
}

// Load reads the saved choice; a missing or broken file means off.
func Load(path string) Config {
	var c Config
	b, err := os.ReadFile(path)
	if err != nil || json.Unmarshal(b, &c) != nil || c.Check() != nil {
		return Config{Mode: "off"}
	}
	if c.Mode == "" {
		c.Mode = "off"
	}
	return c
}

// Save writes the choice (it takes effect the next time the app starts).
func Save(path string, c Config) error {
	if err := c.Check(); err != nil {
		return err
	}
	if c.Mode != "custom" {
		c.URL = ""
	}
	c.URL = strings.TrimSpace(c.URL)
	b, _ := json.Marshal(c)
	_ = os.MkdirAll(filepath.Dir(path), 0o755)
	tmp := path + ".tmp"
	if err := os.WriteFile(tmp, b, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, path)
}

// Resolver asks one DNS-over-HTTPS service, caches answers for their lifetime (30 s to 10 min) and falls back to the
// system's DNS when the service can't help.
type Resolver struct {
	Cfg    Config
	url    string
	cl     *http.Client
	sys    *net.Resolver // the system's own resolver (never this one: no loops)
	mu     sync.Mutex
	cache  map[cacheKey]cached
	Asked  atomic.Int64 // answers from the private service
	Missed atomic.Int64 // lookups that fell back to the system's DNS
}

type cacheKey struct {
	name string
	typ  dnsmessage.Type
}

type cached struct {
	msg  []byte
	till time.Time
}

// New makes a Resolver for c (which must be On).
func New(c Config) *Resolver {
	r := &Resolver{Cfg: c, sys: &net.Resolver{}, cache: map[cacheKey]cached{}}
	d := &net.Dialer{Timeout: 5 * time.Second, Resolver: r.sys, KeepAlive: 30 * time.Second}
	dial := d.DialContext
	if p, ok := providers[c.Mode]; ok {
		r.url = p.url
		// The provider is reached at its fixed addresses (its certificate is still checked against its name).
		dial = func(ctx context.Context, network, _ string) (net.Conn, error) {
			var last error
			for _, ip := range p.ips {
				conn, err := d.DialContext(ctx, network, net.JoinHostPort(ip, "443"))
				if err == nil {
					return conn, nil
				}
				last = err
			}
			return nil, last
		}
	} else {
		r.url = strings.TrimSpace(c.URL)
	}
	r.cl = &http.Client{Timeout: 6 * time.Second, Transport: &http.Transport{
		DialContext: dial, ForceAttemptHTTP2: true, TLSHandshakeTimeout: 5 * time.Second,
		TLSClientConfig: &tls.Config{MinVersion: tls.VersionTLS12}, MaxIdleConns: 4, IdleConnTimeout: 90 * time.Second,
		Proxy: nil, // never through a proxy (least of all our own)
	}}
	return r
}

// testTLS lets the package's tests trust their own DNS server.
func (r *Resolver) testTLS(c *tls.Config) { r.cl.Transport.(*http.Transport).TLSClientConfig = c }

// Exchange sends one DNS message over HTTPS (RFC 8484) and returns the answer, from the cache when it is fresh.
// The answer's ID always matches the question's.
func (r *Resolver) Exchange(ctx context.Context, q []byte) ([]byte, error) {
	var p dnsmessage.Parser
	h, err := p.Start(q)
	if err != nil {
		return nil, err
	}
	qs, err := p.Question()
	if err != nil {
		return nil, err
	}
	key := cacheKey{strings.ToLower(qs.Name.String()), qs.Type}
	r.mu.Lock()
	c, ok := r.cache[key]
	r.mu.Unlock()
	if ok && time.Now().Before(c.till) {
		return withID(c.msg, h.ID), nil
	}
	body := append([]byte(nil), q...)
	body[0], body[1] = 0, 0 // RFC 8484: ID 0 makes answers cache-friendly
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, r.url, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/dns-message")
	req.Header.Set("Accept", "application/dns-message")
	resp, err := r.cl.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("DNS service answered %s", resp.Status)
	}
	msg, err := io.ReadAll(io.LimitReader(resp.Body, 64<<10))
	if err != nil {
		return nil, err
	}
	ttl, err := minTTL(msg)
	if err != nil {
		return nil, err
	}
	r.mu.Lock()
	if len(r.cache) > 2000 {
		r.cache = map[cacheKey]cached{}
	}
	r.cache[key] = cached{msg, time.Now().Add(ttl)}
	r.mu.Unlock()
	return withID(msg, h.ID), nil
}

func withID(m []byte, id uint16) []byte {
	out := append([]byte(nil), m...)
	out[0], out[1] = byte(id>>8), byte(id)
	return out
}

// minTTL is how long an answer may be kept: its shortest record lifetime, between 30 seconds and 10 minutes.
func minTTL(m []byte) (time.Duration, error) {
	var p dnsmessage.Parser
	if _, err := p.Start(m); err != nil {
		return 0, err
	}
	if err := p.SkipAllQuestions(); err != nil {
		return 0, err
	}
	ttl := uint32(600)
	for {
		h, err := p.AnswerHeader()
		if err == dnsmessage.ErrSectionDone {
			break
		}
		if err != nil {
			return 0, err
		}
		if h.TTL < ttl {
			ttl = h.TTL
		}
		if err := p.SkipAnswer(); err != nil {
			return 0, err
		}
	}
	if ttl < 30 {
		ttl = 30
	}
	return time.Duration(ttl) * time.Second, nil
}

// local names (this computer, the home network) are never sent to the DNS service.
func local(host string) bool {
	h := strings.TrimSuffix(strings.ToLower(host), ".")
	if !strings.Contains(h, ".") {
		return true
	}
	for _, s := range []string{".local", ".lan", ".home", ".home.arpa", ".internal", ".localdomain", ".localhost"} {
		if strings.HasSuffix(h, s) {
			return true
		}
	}
	return false
}

func (r *Resolver) ask(ctx context.Context, host string, t dnsmessage.Type) ([]net.IP, error) {
	name, err := dnsmessage.NewName(strings.TrimSuffix(host, ".") + ".")
	if err != nil {
		return nil, err
	}
	b := dnsmessage.NewBuilder(nil, dnsmessage.Header{RecursionDesired: true})
	b.EnableCompression()
	_ = b.StartQuestions()
	_ = b.Question(dnsmessage.Question{Name: name, Type: t, Class: dnsmessage.ClassINET})
	q, err := b.Finish()
	if err != nil {
		return nil, err
	}
	a, err := r.Exchange(ctx, q)
	if err != nil {
		return nil, err
	}
	var p dnsmessage.Parser
	h, err := p.Start(a)
	if err != nil {
		return nil, err
	}
	if h.RCode != dnsmessage.RCodeSuccess && h.RCode != dnsmessage.RCodeNameError {
		return nil, fmt.Errorf("DNS service answered %v", h.RCode)
	}
	_ = p.SkipAllQuestions()
	var ips []net.IP
	for {
		ah, err := p.AnswerHeader()
		if err != nil {
			break
		}
		switch ah.Type {
		case dnsmessage.TypeA:
			rr, err := p.AResource()
			if err == nil {
				ips = append(ips, net.IP(rr.A[:]))
			}
		case dnsmessage.TypeAAAA:
			rr, err := p.AAAAResource()
			if err == nil {
				ips = append(ips, net.IP(rr.AAAA[:]))
			}
		default:
			_ = p.SkipAnswer()
		}
	}
	return ips, nil
}

// errNoAnswer: the service knows no address for the name (it may still exist on the home network).
var errNoAnswer = errors.New("no address")

// LookupIP returns host's addresses, IPv4 first. private is false when the answer came from the system's DNS.
func (r *Resolver) LookupIP(ctx context.Context, host string) (ips []net.IP, private bool, err error) {
	if ip := net.ParseIP(strings.Trim(host, "[]")); ip != nil {
		return []net.IP{ip}, true, nil
	}
	if !local(host) {
		ctx2, cancel := context.WithTimeout(ctx, 6*time.Second)
		defer cancel()
		v4, err4 := r.ask(ctx2, host, dnsmessage.TypeA)
		var v6 []net.IP
		var err6 error
		if len(v4) == 0 {
			v6, err6 = r.ask(ctx2, host, dnsmessage.TypeAAAA)
		}
		if all := append(v4, v6...); len(all) > 0 {
			r.Asked.Add(1)
			return all, true, nil
		}
		if err4 == nil && err6 == nil {
			err4 = errNoAnswer
		}
		r.Missed.Add(1)
	}
	addrs, err := r.sys.LookupIPAddr(ctx, host)
	if err != nil {
		return nil, false, err
	}
	for _, a := range addrs {
		if a.IP.To4() != nil {
			ips = append(ips, a.IP)
		}
	}
	for _, a := range addrs {
		if a.IP.To4() == nil {
			ips = append(ips, a.IP)
		}
	}
	return ips, false, nil
}

// DialContext connects to addr ("host:port"), looking host up here.
func (r *Resolver) DialContext(ctx context.Context, network, addr string) (net.Conn, error) {
	host, port, err := net.SplitHostPort(addr)
	if err != nil {
		return nil, err
	}
	ips, _, err := r.LookupIP(ctx, host)
	if err != nil {
		return nil, err
	}
	d := net.Dialer{Timeout: 10 * time.Second, KeepAlive: 30 * time.Second}
	var last error = errNoAnswer
	for i, ip := range ips {
		if i >= 4 {
			break
		}
		c, err := d.DialContext(ctx, network, net.JoinHostPort(ip.String(), port))
		if err == nil {
			return c, nil
		}
		last = err
	}
	return nil, last
}

// Test looks up a well-known name through the service only (no fallback, no cache) and says how long it took.
func (r *Resolver) Test(ctx context.Context) (time.Duration, error) {
	r.mu.Lock()
	delete(r.cache, cacheKey{"mkcinema.app.", dnsmessage.TypeA})
	r.mu.Unlock()
	t := time.Now()
	ips, err := r.ask(ctx, "mkcinema.app", dnsmessage.TypeA)
	if err == nil && len(ips) == 0 {
		err = errNoAnswer
	}
	return time.Since(t), err
}

// InstallDefault makes the program's own lookups (net.DefaultResolver) go through r. The Go resolver hands each DNS
// message to dnsConn, which asks the service and, if it can't be reached, the system's DNS server Go found.
func (r *Resolver) InstallDefault() {
	net.DefaultResolver.PreferGo = true
	net.DefaultResolver.Dial = func(ctx context.Context, network, server string) (net.Conn, error) {
		return &dnsConn{r: r, ctx: ctx, server: server}, nil
	}
}

// dnsConn is a net.Conn that answers the Go resolver's DNS messages (TCP framing: a 2-byte length, then the message).
type dnsConn struct {
	r      *Resolver
	ctx    context.Context
	server string
	in     bytes.Buffer
	out    bytes.Buffer
}

func (c *dnsConn) Write(b []byte) (int, error) {
	c.in.Write(b)
	for c.in.Len() >= 2 {
		n := int(c.in.Bytes()[0])<<8 | int(c.in.Bytes()[1])
		if c.in.Len() < 2+n {
			break
		}
		q := make([]byte, n)
		c.in.Next(2)
		c.in.Read(q)
		a, err := c.answer(q)
		if err != nil {
			return 0, err
		}
		c.out.Write([]byte{byte(len(a) >> 8), byte(len(a))})
		c.out.Write(a)
	}
	return len(b), nil
}

func (c *dnsConn) answer(q []byte) ([]byte, error) {
	var p dnsmessage.Parser
	if _, err := p.Start(q); err == nil {
		if qs, err := p.Question(); err == nil && !local(qs.Name.String()) {
			if a, err := c.r.Exchange(c.ctx, q); err == nil {
				c.r.Asked.Add(1)
				return a, nil
			}
		}
	}
	// the system's own DNS server, as Go would have asked it
	c.r.Missed.Add(1)
	d := net.Dialer{Timeout: 4 * time.Second}
	u, err := d.DialContext(c.ctx, "udp", c.server)
	if err != nil {
		return nil, err
	}
	defer u.Close()
	_ = u.SetDeadline(time.Now().Add(5 * time.Second))
	if _, err := u.Write(q); err != nil {
		return nil, err
	}
	buf := make([]byte, 4096)
	n, err := u.Read(buf)
	if err != nil {
		return nil, err
	}
	return buf[:n], nil
}

func (c *dnsConn) Read(b []byte) (int, error) {
	if c.out.Len() == 0 {
		return 0, io.EOF
	}
	return c.out.Read(b)
}

func (c *dnsConn) Close() error                       { return nil }
func (c *dnsConn) LocalAddr() net.Addr                { return &net.TCPAddr{IP: net.IPv4(127, 0, 0, 1)} }
func (c *dnsConn) RemoteAddr() net.Addr               { return &net.TCPAddr{IP: net.IPv4(127, 0, 0, 1), Port: 53} }
func (c *dnsConn) SetDeadline(t time.Time) error      { return nil }
func (c *dnsConn) SetReadDeadline(t time.Time) error  { return nil }
func (c *dnsConn) SetWriteDeadline(t time.Time) error { return nil }
