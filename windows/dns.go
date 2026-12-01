//go:build windows

package main

// Private DNS (1.6.5): Settings › Streams & addons › Private DNS. When it is on, the page (WebView2), the player
// (libmpv) and the app's own Go code look names up over DNS-over-HTTPS (package doh). WebView2 takes its proxy only
// when it starts, so a change applies after a restart, which the page offers (mkDNS("restart")).

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"time"

	"golang.org/x/sys/windows"

	"mkcinema/doh"
)

var (
	dnsNow   doh.Config // what this run uses
	dnsRes   *doh.Resolver
	dnsProxy *doh.Proxy
	dnsHwnd  uintptr
	dnsQuit  func()
)

func dnsFile() string { return filepath.Join(dataDir, "dns.json") }

// startPrivateDNS runs before WebView2 starts. It returns the browser arguments that point the page at the proxy
// (empty when private DNS is off or could not start; then everything works as before).
func startPrivateDNS() string {
	dnsNow = doh.Load(dnsFile())
	if !dnsNow.On() {
		return ""
	}
	r := doh.New(dnsNow)
	p, err := doh.Serve(r)
	if err != nil {
		log.Printf("private dns: could not start: %v", err)
		dnsNow = doh.Config{Mode: "off"}
		return ""
	}
	r.InstallDefault()
	dnsRes, dnsProxy = r, p
	log.Printf("private dns: on (%s)", dnsNow.Name())
	// This computer, the home network and plain names (NAS, receivers, the app's own 127.0.0.1 helpers) go direct.
	return " --proxy-server=" + p.URL() + " --proxy-bypass-list=<local>;127.0.0.1;localhost;[::1];10.0.0.0/8;172.16.0.0/12;192.168.0.0/16;169.254.0.0/16;*.local"
}

// dnsPlayerProxy is the proxy libmpv uses for http and https addresses ("" when private DNS is off).
func dnsPlayerProxy() string {
	if dnsProxy == nil {
		return ""
	}
	return dnsProxy.URL()
}

type dnsState struct {
	Mode    string `json:"mode"`
	URL     string `json:"url"`
	Active  string `json:"active"`  // what this run uses
	Restart bool   `json:"restart"` // the saved choice differs from what is running
	Asked   int64  `json:"asked"`
	Missed  int64  `json:"missed"`
	Needs   string `json:"needs"` // "restart": a change applies after the app restarts
}

func dnsGet() dnsState {
	saved := doh.Load(dnsFile())
	s := dnsState{Mode: saved.Mode, URL: saved.URL, Active: dnsNow.Mode, Needs: "restart"}
	if s.Active == "" {
		s.Active = "off"
	}
	s.Restart = saved.Mode != s.Active || (saved.Mode == "custom" && saved.URL != dnsNow.URL)
	if dnsRes != nil {
		s.Asked, s.Missed = dnsRes.Asked.Load(), dnsRes.Missed.Load()
	}
	return s
}

// mkDNS(cmd, arg): get → state json; set (config json) → state json; test (config json) → {ok, ms, why};
// restart → the app closes and opens again with the saved choice.
func mkDNS(cmd, arg string) (string, error) {
	switch cmd {
	case "get":
		b, _ := json.Marshal(dnsGet())
		return string(b), nil
	case "set":
		var c doh.Config
		if err := json.Unmarshal([]byte(arg), &c); err != nil {
			return "", err
		}
		if err := doh.Save(dnsFile(), c); err != nil {
			return "", err
		}
		b, _ := json.Marshal(dnsGet())
		return string(b), nil
	case "test":
		var c doh.Config
		if json.Unmarshal([]byte(arg), &c) != nil || !c.On() {
			c = doh.Load(dnsFile())
		}
		if !c.On() {
			return `{"ok":false,"why":"off"}`, nil
		}
		ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
		defer cancel()
		d, err := doh.New(c).Test(ctx)
		out := map[string]any{"ok": err == nil, "ms": d.Milliseconds(), "name": c.Name()}
		if err != nil {
			out["why"] = err.Error()
		}
		b, _ := json.Marshal(out)
		return string(b), nil
	case "restart":
		if dnsQuit == nil {
			return "", errors.New("not ready")
		}
		exe, err := os.Executable()
		if err != nil {
			return "", err
		}
		savePlacement(dnsHwnd)
		if instanceLock != 0 {
			_ = windows.CloseHandle(instanceLock)
			instanceLock = 0
		}
		cmd := exec.Command(exe)
		// the new copy waits for this one (and its web engine) to close: WebView2 refuses new options while it runs
		cmd.Env = append(os.Environ(), "MKC_WAIT_PID="+strconv.Itoa(os.Getpid()))
		if err := cmd.Start(); err != nil {
			return "", err
		}
		go func() { time.Sleep(150 * time.Millisecond); dnsQuit() }()
		return "", nil
	}
	return "", errors.New("unknown command")
}

// waitForOldCopy: after a restart, wait (up to 15 s) for the previous copy to close, plus a moment for its web
// engine processes to let go of the data folder.
func waitForOldCopy() bool {
	pid, err := strconv.Atoi(os.Getenv("MKC_WAIT_PID"))
	os.Unsetenv("MKC_WAIT_PID")
	if err != nil || pid <= 0 {
		return false
	}
	h, err := windows.OpenProcess(windows.SYNCHRONIZE, false, uint32(pid))
	if err == nil {
		_, _ = windows.WaitForSingleObject(h, 15000)
		_ = windows.CloseHandle(h)
	}
	time.Sleep(1200 * time.Millisecond)
	return true
}
