package doh

import (
	"bufio"
	"context"
	"io"
	"log"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

// Proxy is the small HTTP proxy the page and the player are pointed at: it looks names up with the Resolver and
// connects straight to the site. It listens on 127.0.0.1 only. HTTPS goes through CONNECT, so it stays encrypted end
// to end; plain http requests are passed on one per connection.
type Proxy struct {
	Addr string // 127.0.0.1:PORT
	r    *Resolver
	ln   net.Listener
	once sync.Once
}

// Serve starts a Proxy on a free port.
func Serve(r *Resolver) (*Proxy, error) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return nil, err
	}
	p := &Proxy{Addr: ln.Addr().String(), r: r, ln: ln}
	go p.loop()
	return p, nil
}

// URL is the proxy's address as browsers and mpv take it.
func (p *Proxy) URL() string { return "http://" + p.Addr }

// Close stops taking new connections.
func (p *Proxy) Close() { _ = p.ln.Close() }

func (p *Proxy) loop() {
	for {
		c, err := p.ln.Accept()
		if err != nil {
			return
		}
		go p.serve(c)
	}
}

func (p *Proxy) serve(c net.Conn) {
	defer c.Close()
	_ = c.SetReadDeadline(time.Now().Add(30 * time.Second))
	br := bufio.NewReaderSize(c, 16<<10)
	req, err := http.ReadRequest(br)
	if err != nil {
		return
	}
	_ = c.SetReadDeadline(time.Time{})
	p.once.Do(func() { log.Printf("private dns: first connection through the proxy") })
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	if req.Method == http.MethodConnect {
		host := req.Host
		if _, _, err := net.SplitHostPort(host); err != nil {
			host = net.JoinHostPort(host, "443")
		}
		up, err := p.r.DialContext(ctx, "tcp", host)
		if err != nil {
			log.Printf("private dns: %s: %v", hostOnly(host), err)
			_, _ = io.WriteString(c, "HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
			return
		}
		defer up.Close()
		if _, err := io.WriteString(c, "HTTP/1.1 200 Connection established\r\n\r\n"); err != nil {
			return
		}
		pipe(c, br, up)
		return
	}
	if req.URL == nil || req.URL.Host == "" || req.URL.Scheme != "http" {
		_, _ = io.WriteString(c, "HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
		return
	}
	host := req.URL.Host
	if _, _, err := net.SplitHostPort(host); err != nil {
		host = net.JoinHostPort(host, "80")
	}
	up, err := p.r.DialContext(ctx, "tcp", host)
	if err != nil {
		log.Printf("private dns: %s: %v", hostOnly(host), err)
		_, _ = io.WriteString(c, "HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
		return
	}
	defer up.Close()
	req.Header.Del("Proxy-Connection")
	req.Header.Del("Proxy-Authorization")
	req.Close = true // one request per connection: the next one may be for another site
	req.RequestURI = ""
	go func() { _ = req.Write(up) }()
	_, _ = io.Copy(c, up)
}

// pipe copies both ways until either side closes (br holds bytes the client already sent).
func pipe(c net.Conn, br *bufio.Reader, up net.Conn) {
	done := make(chan struct{}, 2)
	go func() {
		if n := br.Buffered(); n > 0 {
			b, _ := br.Peek(n)
			_, _ = up.Write(b)
		}
		_, _ = io.Copy(up, c)
		if t, ok := up.(*net.TCPConn); ok {
			_ = t.CloseWrite()
		}
		done <- struct{}{}
	}()
	go func() {
		_, _ = io.Copy(c, up)
		if t, ok := c.(*net.TCPConn); ok {
			_ = t.CloseWrite()
		}
		done <- struct{}{}
	}()
	<-done
	<-done
}

func hostOnly(hp string) string {
	h, _, err := net.SplitHostPort(hp)
	if err != nil {
		return hp
	}
	return strings.ToLower(h)
}
