//go:build windows

package main

// Pop-ups, leaving the page and the request filter in the Windows app (the same rules as the Android app):
//   - a request for a domain on the list (mkcinema/filter) gets an empty answer: the page's own requests and, on
//     WebView2 runtimes from 1.0.2365, those of other sites' frames (players, addon pages) and workers too
//   - a new window opens only when MKCinema's own page asked for it, never for another site's frame
//   - the page moves to another site (opened in the browser) only when MKCinema's page made the move: the page
//     reports its own moves (guardJS, through the mkOut binding, which only MKCinema's top page has); a move or a
//     redirect started elsewhere is stopped
// localStorage 'mkc:guardOff' = '1' turns all of it off (rollback).

import (
	"log"
	"net/url"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/jchv/go-webview2/pkg/edge"

	"mkcinema/filter"
	"mkcinema/origins"
)

// guardJS runs in MKCinema's top page only (desktopInit checks the page first).
const guardJS = `if(window.top===window&&window.mkOut){var mkAsk=function(u){try{window.mkOut('n',String(u==null?'':u))}catch(e){}};
try{if(localStorage.getItem('mkc:guardOff')==='1')window.mkOut('off','1')}catch(e){}
if(window.navigation&&window.navigation.addEventListener)window.navigation.addEventListener('navigate',function(e){mkAsk(e.destination&&e.destination.url)});
else window.mkOut('legacy','1');
document.addEventListener('click',function(e){var a=e.target;while(a&&a.nodeName!=='A'&&a.nodeName!=='AREA')a=a.parentNode;if(a&&a.href)mkAsk(a.href)},true);}`

var guard = struct {
	sync.Mutex
	off, legacy atomic.Bool
	asked       map[string]time.Time // sites (scheme://host) the page said it is about to go to
	waiting     map[string]time.Time // moves held back until the page says they are its own
	held        map[string]string    // the address of each held move
	stopped     atomic.Int64
}{asked: map[string]time.Time{}, waiting: map[string]time.Time{}, held: map[string]string{}}

// mkOut is bound for the page: ("n", address) = the page is about to go there; ("off", "1"); ("legacy", "1").
func mkOut(kind, arg string) (string, error) {
	switch kind {
	case "off":
		guard.off.Store(true)
	case "legacy":
		guard.legacy.Store(true)
	case "n":
		if len(arg) > 8000 {
			return "", nil
		}
		guard.Lock()
		now := time.Now()
		k := originOf(arg)
		_, held := guard.waiting[k]
		to := guard.held[k]
		if held {
			delete(guard.waiting, k)
			delete(guard.held, k)
		} else {
			guard.asked[k] = now.Add(4 * time.Second)
		}
		for k, t := range guard.asked {
			if now.After(t) {
				delete(guard.asked, k)
			}
		}
		guard.Unlock()
		if held {
			log.Printf("opening %s in the browser", hostOf(arg))
			openExternal(to)
		}
	}
	return "", nil
}

// pageAsked reports (and uses up) the page's own word for a move to uri; when there is none yet the move is held
// for 2 seconds in case the page's word is still on its way.
func pageAsked(uri string) bool {
	guard.Lock()
	defer guard.Unlock()
	now := time.Now()
	k := originOf(uri)
	if t, ok := guard.asked[k]; ok && now.Before(t) {
		delete(guard.asked, k)
		return true
	}
	for w, t := range guard.waiting {
		if now.After(t) {
			delete(guard.waiting, w)
			delete(guard.held, w)
			guard.stopped.Add(1)
			log.Printf("stopped a move to %s (not from MKCinema's page)", strings.TrimPrefix(strings.TrimPrefix(w, "https://"), "http://"))
		}
	}
	guard.waiting[k] = now.Add(2 * time.Second)
	guard.held[k] = uri
	return false
}

func originOf(raw string) string {
	u, err := url.Parse(raw)
	if err != nil {
		return raw
	}
	return strings.ToLower(u.Scheme) + "://" + strings.ToLower(u.Host)
}

func hostOf(raw string) string {
	if u, err := url.Parse(raw); err == nil {
		return u.Hostname()
	}
	return ""
}

// setupFilter answers requests for blocked domains with nothing (see filter).
func setupFilter(c *edge.Chromium) {
	c.WebResourceRequestedCallback = func(req *edge.ICoreWebView2WebResourceRequest, args *edge.ICoreWebView2WebResourceRequestedEventArgs) {
		if guard.off.Load() || req == nil {
			return
		}
		uri, err := req.GetUri()
		if err != nil && uri == "" {
			return
		}
		if h := hostOf(uri); h != "" && filter.Blocked(h) && c.EmptyResponse(args) {
			if filter.Hits.Add(1) <= 50 {
				log.Printf("blocked %s", h)
			}
		}
	}
	all := c.FilterAllRequests()
	log.Printf("request filter: %d domains, read in %v, frames from other sites covered: %v", filter.Load(), filter.LoadTime, all)
}

// fromOtherSite reports whether a new window was asked for by a frame that isn't MKCinema's (source "" = unknown,
// older runtimes, which keep the old behaviour).
func fromOtherSite(source string) bool {
	if source == "" || guard.off.Load() {
		return false
	}
	u, err := url.Parse(source)
	if err != nil {
		return true
	}
	sc := strings.ToLower(u.Scheme)
	if sc == "about" || sc == "data" || sc == "blob" {
		return false // the page's own blank or generated windows
	}
	return !origins.AppHost(u.Hostname())
}
