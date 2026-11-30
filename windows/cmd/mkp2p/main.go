// mkp2p is the torrent engine as a small program, for the Android and TV app. The app starts it with the cache
// folder, reads the local address from the first line it prints, and stops it by closing its input (which also
// happens if the app is killed). Everything it downloaded is deleted when it stops.
//
// With -pass it runs the pass server instead (package pass): the Mac app uses it so the web app can read hosts
// without CORS and open the person's own plain-http TV service. It prints its base address the same way.
//
// With -discord it shows what is playing on the person's Discord profile, for the Mac and Linux apps: it prints
// "ready", then reads one status per line (the page's JSON, or an empty line to clear it) until its input closes,
// and clears the status as it stops.
//
// With -lan it runs the helper for the person's own files (package lan): SMB and NFS shares on their network and
// drives plugged into the device, served to MKCinema's own player on 127.0.0.1. MKC_LAN_ROOTS lists the local folders
// it may read (separated by the system's list separator, ':' on Android). It prints its base address the same way.
//
// Private DNS (Mac app 1.3.3): when MKC_DNS holds the person's choice ({"mode":"cloudflare"} and so on, see package
// doh), every mode looks names up over DNS-over-HTTPS. With -dns it runs the 127.0.0.1 proxy the Mac app points its
// page at and prints the proxy's address; with -dns-test it prints one line of JSON ({"ok":true,"ms":42}) and exits.
package main

import (
	"bufio"
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log"
	"net"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"mkcinema/discord"
	"mkcinema/doh"
	"mkcinema/lan"
	"mkcinema/p2p"
	"mkcinema/pass"
)

func main() {
	dir := flag.String("dir", "", "cache folder (its p2p subfolder is wiped)")
	keep := flag.Int("keep", 1, "torrents kept at once")
	reserveMB := flag.Int64("reserve-mb", 600, "stop when free space falls below this")
	conns := flag.Int("conns", 30, "peer connections per torrent")
	passOnly := flag.Bool("pass", false, "run the pass server (CORS and plain-http TV) instead of the torrent engine")
	discordOnly := flag.Bool("discord", false, "show what is playing on Discord, one status per input line")
	dnsOnly := flag.Bool("dns", false, "run the private DNS proxy (choice in MKC_DNS) and print its address")
	lanOnly := flag.Bool("lan", false, "run the helper for the person's own files on network shares and drives")
	dnsTest := flag.Bool("dns-test", false, "check the private DNS service (choice in MKC_DNS) and print the result as JSON")
	flag.Parse()
	var dnsRes *doh.Resolver
	var dnsCfg doh.Config
	if json.Unmarshal([]byte(os.Getenv("MKC_DNS")), &dnsCfg) == nil && dnsCfg.On() {
		dnsRes = doh.New(dnsCfg)
	}
	if *dnsTest {
		if dnsRes == nil {
			fmt.Println(`{"ok":false,"why":"off"}`)
			return
		}
		ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
		d, err := dnsRes.Test(ctx)
		cancel()
		out := map[string]any{"ok": err == nil, "ms": d.Milliseconds(), "name": dnsCfg.Name()}
		if err != nil {
			out["why"] = err.Error()
		}
		b, _ := json.Marshal(out)
		fmt.Println(string(b))
		return
	}
	if *dnsOnly {
		log.SetOutput(os.Stderr)
		if dnsRes == nil {
			fmt.Println("error: private DNS is off")
			os.Exit(2)
		}
		dnsRes.InstallDefault()
		p, err := doh.Serve(dnsRes)
		if err != nil {
			fmt.Println("error: " + err.Error())
			os.Exit(1)
		}
		fmt.Println(p.URL())
		waitStop()
		p.Close()
		return
	}
	if *discordOnly {
		log.SetOutput(os.Stderr)
		fmt.Println("ready")
		presence(os.Stdin)
		return
	}
	if *lanOnly {
		log.SetOutput(os.Stderr)
		androidDNS()
		if dnsRes != nil {
			dnsRes.InstallDefault()
		}
		var roots []string
		if v := os.Getenv("MKC_LAN_ROOTS"); v != "" {
			roots = filepath.SplitList(v)
		}
		s, err := lan.Start(roots)
		if err != nil {
			fmt.Println("error: " + err.Error())
			os.Exit(1)
		}
		fmt.Println(s.Base)
		waitStop()
		s.Close()
		return
	}
	if *passOnly {
		log.SetOutput(os.Stderr)
		if dnsRes != nil {
			dnsRes.InstallDefault()
		}
		s, err := pass.Start()
		if err != nil {
			fmt.Println("error: " + err.Error())
			os.Exit(1)
		}
		fmt.Println(s.Base)
		waitStop()
		s.Close()
		return
	}
	if *dir == "" {
		fmt.Println("error: -dir is required")
		os.Exit(2)
	}
	log.SetOutput(os.Stderr)
	androidDNS()
	if dnsRes != nil { // private DNS: trackers and web seeds are looked up over DNS-over-HTTPS too
		dnsRes.InstallDefault()
	}
	e, err := p2p.StartOpts(*dir, p2p.Options{Keep: *keep, Reserve: *reserveMB << 20, Conns: *conns})
	if err != nil {
		fmt.Println("error: " + err.Error())
		os.Exit(1)
	}
	fmt.Println(e.Base)
	waitStop()
	e.Close()
}

// waitStop returns when the app closes our input (or quits or crashes), or on SIGTERM/SIGINT
func waitStop() {
	stop := make(chan struct{}, 2)
	go func() { _, _ = io.Copy(io.Discard, os.Stdin); stop <- struct{}{} }()
	sig := make(chan os.Signal, 1)
	signal.Notify(sig, syscall.SIGTERM, syscall.SIGINT)
	go func() { <-sig; stop <- struct{}{} }()
	<-stop
}

// presence sets the Discord status from each line it reads, and clears it when the input ends.
func presence(in io.Reader) {
	sc := bufio.NewScanner(in)
	sc.Buffer(make([]byte, 0, 4096), 16384)
	for sc.Scan() {
		line := sc.Text()
		if line == "" || line == "null" {
			discord.Clear()
			continue
		}
		a, err := discord.Parse(line)
		if err != nil {
			log.Printf("discord: %v", err)
			continue
		}
		discord.Set(a)
	}
	discord.Clear()
}

// androidDNS: Android has no /etc/resolv.conf, so Go's own resolver would ask 127.0.0.1 and fail. Names go to public
// DNS instead (a NAS is usually typed as an address; a .local or bare name falls back to the system through the app).
func androidDNS() {
	if _, err := os.Stat("/etc/resolv.conf"); err != nil {
		servers := []string{"1.1.1.1:53", "8.8.8.8:53", "9.9.9.9:53"}
		net.DefaultResolver = &net.Resolver{PreferGo: true, Dial: func(ctx context.Context, network, _ string) (net.Conn, error) {
			d := net.Dialer{Timeout: 3 * time.Second}
			var last error
			for _, s := range servers {
				c, err := d.DialContext(ctx, network, s)
				if err == nil {
					return c, nil
				}
				last = err
			}
			return nil, last
		}}
	}
}
