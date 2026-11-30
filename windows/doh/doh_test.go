package doh

import (
	"bufio"
	"context"
	"crypto/tls"
	"crypto/x509"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"golang.org/x/net/dns/dnsmessage"
)

// fakeDoH answers every *.test name with 127.0.0.1 and everything else with "no such name".
func fakeDoH(t *testing.T, hits *atomic.Int64) *httptest.Server {
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.Header.Get("Content-Type") != "application/dns-message" {
			http.Error(w, "bad", 400)
			return
		}
		hits.Add(1)
		q, _ := io.ReadAll(r.Body)
		var p dnsmessage.Parser
		h, err := p.Start(q)
		if err != nil {
			http.Error(w, "bad", 400)
			return
		}
		qs, _ := p.Question()
		rh := dnsmessage.Header{ID: h.ID, Response: true, RecursionAvailable: true}
		known := strings.HasSuffix(qs.Name.String(), ".test.")
		if !known {
			rh.RCode = dnsmessage.RCodeNameError
		}
		b := dnsmessage.NewBuilder(nil, rh)
		_ = b.StartQuestions()
		_ = b.Question(qs)
		_ = b.StartAnswers()
		if known && qs.Type == dnsmessage.TypeA {
			_ = b.AResource(dnsmessage.ResourceHeader{Name: qs.Name, Class: dnsmessage.ClassINET, TTL: 300}, dnsmessage.AResource{A: [4]byte{127, 0, 0, 1}})
		}
		m, _ := b.Finish()
		w.Header().Set("Content-Type", "application/dns-message")
		_, _ = w.Write(m)
	}))
	t.Cleanup(srv.Close)
	return srv
}

func newTestResolver(t *testing.T, srv *httptest.Server) *Resolver {
	r := New(Config{Mode: "custom", URL: srv.URL + "/dns-query"})
	pool := x509.NewCertPool()
	pool.AddCert(srv.Certificate())
	r.testTLS(&tls.Config{RootCAs: pool})
	return r
}

func TestConfig(t *testing.T) {
	dir := t.TempDir()
	f := filepath.Join(dir, "dns.json")
	if c := Load(f); c.On() || c.Mode != "off" {
		t.Fatalf("missing file should be off, got %+v", c)
	}
	if err := Save(f, Config{Mode: "custom", URL: "http://plain.example/dns-query"}); err == nil {
		t.Fatal("plain http DNS address accepted")
	}
	if err := Save(f, Config{Mode: "quad9", URL: "https://ignored"}); err != nil {
		t.Fatal(err)
	}
	if c := Load(f); !c.On() || c.Mode != "quad9" || c.URL != "" || c.Name() != "Quad9" {
		t.Fatalf("got %+v", c)
	}
}

func TestLookupCacheAndFallback(t *testing.T) {
	var hits atomic.Int64
	r := newTestResolver(t, fakeDoH(t, &hits))
	ctx := context.Background()
	ips, private, err := r.LookupIP(ctx, "films.test")
	if err != nil || !private || len(ips) != 1 || !ips[0].Equal(net.IPv4(127, 0, 0, 1)) {
		t.Fatalf("films.test: %v %v %v", ips, private, err)
	}
	n := hits.Load()
	if _, _, err := r.LookupIP(ctx, "films.test"); err != nil || hits.Load() != n {
		t.Fatalf("second lookup should come from the cache (hits %d -> %d)", n, hits.Load())
	}
	// home-network names never reach the service
	n = hits.Load()
	_, _, _ = r.LookupIP(ctx, "nas.local")
	if hits.Load() != n {
		t.Fatal("a .local name was sent to the DNS service")
	}
	// IP addresses are used as they are
	if ips, _, _ := r.LookupIP(ctx, "192.168.1.20"); len(ips) != 1 || ips[0].String() != "192.168.1.20" {
		t.Fatalf("ip literal: %v", ips)
	}
	// "localhost" is not known to the service: the system answers (fallback, not private)
	if ips, private, err := r.LookupIP(ctx, "localhost"); err != nil || private || len(ips) == 0 {
		t.Fatalf("localhost: %v %v %v", ips, private, err)
	}
	if d, err := r.Test(ctx); err == nil {
		t.Fatalf("test of a name the fake service doesn't know should fail, took %v", d)
	}
}

func TestServiceDown(t *testing.T) {
	r := New(Config{Mode: "custom", URL: "https://127.0.0.1:1/dns-query"})
	if _, err := r.Test(context.Background()); err == nil {
		t.Fatal("test should fail when the service is down")
	}
	// lookups still work through the system
	if _, private, err := r.LookupIP(context.Background(), "localhost"); err != nil || private {
		t.Fatalf("fallback: %v %v", private, err)
	}
	_, _, _ = r.LookupIP(context.Background(), "example.com") // the system may or may not answer here
	if r.Missed.Load() == 0 {
		t.Fatal("fallback not counted")
	}
}

func TestProxyConnectAndPlain(t *testing.T) {
	var hits atomic.Int64
	r := newTestResolver(t, fakeDoH(t, &hits))
	p, err := Serve(r)
	if err != nil {
		t.Fatal(err)
	}
	defer p.Close()
	site := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		fmt.Fprintf(w, "secure %s %s", req.Host, req.Header.Get("Range"))
	}))
	defer site.Close()
	plain := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		if req.Header.Get("Proxy-Connection") != "" {
			t.Error("Proxy-Connection passed on")
		}
		fmt.Fprintf(w, "plain %s %s", req.Host, req.URL.RequestURI())
	}))
	defer plain.Close()
	_, sport, _ := net.SplitHostPort(strings.TrimPrefix(site.URL, "https://"))
	_, pport, _ := net.SplitHostPort(strings.TrimPrefix(plain.URL, "http://"))
	pu, _ := url.Parse(p.URL())
	tr := site.Client().Transport.(*http.Transport).Clone()
	tr.Proxy = http.ProxyURL(pu)
	tr.TLSClientConfig.InsecureSkipVerify = true // the test site's certificate names 127.0.0.1, not films.test
	cl := &http.Client{Transport: tr, Timeout: 10 * time.Second}

	n := hits.Load()
	req, _ := http.NewRequest("GET", "https://films.test:"+sport+"/clip.mkv", nil)
	req.Header.Set("Range", "bytes=0-9")
	resp, err := cl.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	b, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if string(b) != "secure films.test:"+sport+" bytes=0-9" {
		t.Fatalf("https through proxy: %q", b)
	}
	if hits.Load() == n {
		t.Fatal("proxy did not ask the DNS service")
	}
	for i := 0; i < 2; i++ { // two plain requests in a row (each on its own connection)
		resp, err = cl.Get("http://films.test:" + pport + "/a?b=" + fmt.Sprint(i))
		if err != nil {
			t.Fatal(err)
		}
		b, _ = io.ReadAll(resp.Body)
		resp.Body.Close()
		if string(b) != fmt.Sprintf("plain films.test:%s /a?b=%d", pport, i) {
			t.Fatalf("http through proxy: %q", b)
		}
	}
	// an unknown public name fails cleanly with 502 (after the system fallback also fails)
	c, _ := net.Dial("tcp", p.Addr)
	fmt.Fprintf(c, "CONNECT nothing-here.invalid:443 HTTP/1.1\r\nHost: nothing-here.invalid:443\r\n\r\n")
	line, _ := bufio.NewReader(c).ReadString('\n')
	c.Close()
	if !strings.Contains(line, "502") {
		t.Fatalf("unknown host: %q", line)
	}
}

func TestInstallDefault(t *testing.T) {
	var hits atomic.Int64
	r := newTestResolver(t, fakeDoH(t, &hits))
	pg, dial := net.DefaultResolver.PreferGo, net.DefaultResolver.Dial
	defer func() { net.DefaultResolver.PreferGo, net.DefaultResolver.Dial = pg, dial }()
	r.InstallDefault()
	addrs, err := net.DefaultResolver.LookupHost(context.Background(), "player.test")
	if err != nil || len(addrs) == 0 || addrs[0] != "127.0.0.1" {
		t.Fatalf("default resolver: %v %v", addrs, err)
	}
	if hits.Load() == 0 {
		t.Fatal("default resolver did not use the DNS service")
	}
}
