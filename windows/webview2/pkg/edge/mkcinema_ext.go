//go:build windows
// +build windows

package edge

// Extra WebView2 events MKCinema needs: video fullscreen, links that open a
// new window, and recovering when the web engine crashes.

import (
	"unsafe"

	"golang.org/x/sys/windows"
)

// eventHandler is a minimal COM object with an Invoke(sender, args) method.
type eventHandler struct {
	vtbl *eventHandlerVtbl
	fn   func(sender, args uintptr) uintptr
}

type eventHandlerVtbl struct {
	QueryInterface uintptr
	AddRef         uintptr
	Release        uintptr
	Invoke         uintptr
}

var sharedEventVtbl = &eventHandlerVtbl{
	QueryInterface: windows.NewCallback(func(this, _, out uintptr) uintptr {
		if out != 0 {
			*(*uintptr)(unsafe.Pointer(out)) = this
		}
		return 0
	}),
	AddRef:  windows.NewCallback(func(this uintptr) uintptr { return 1 }),
	Release: windows.NewCallback(func(this uintptr) uintptr { return 1 }),
	Invoke: windows.NewCallback(func(this, sender, args uintptr) uintptr {
		h := (*eventHandler)(unsafe.Pointer(this))
		if h.fn != nil {
			return h.fn(sender, args)
		}
		return 0
	}),
}

// Handlers live for the whole process; keep them reachable so the GC never frees them.
var keepHandlers []*eventHandler

func (e *Chromium) addEvent(add ComProc, fn func(sender, args uintptr) uintptr) bool {
	if e.webview == nil {
		return false
	}
	h := &eventHandler{vtbl: sharedEventVtbl, fn: fn}
	keepHandlers = append(keepHandlers, h)
	var token _EventRegistrationToken
	r, _, _ := add.Call(
		uintptr(unsafe.Pointer(e.webview)),
		uintptr(unsafe.Pointer(h)),
		uintptr(unsafe.Pointer(&token)),
	)
	return int32(r) >= 0
}

// OnFullScreenChanged calls fn with true when a page element (the video
// player) enters fullscreen and false when it leaves.
func (e *Chromium) OnFullScreenChanged(fn func(full bool)) bool {
	return e.addEvent(e.webview.vtbl.AddContainsFullScreenElementChanged, func(sender, _ uintptr) uintptr {
		var v int32
		_, _, _ = e.webview.vtbl.GetContainsFullScreenElement.Call(
			uintptr(unsafe.Pointer(e.webview)),
			uintptr(unsafe.Pointer(&v)),
		)
		fn(v != 0)
		return 0
	})
}

// OnNewWindow calls fn with the address a page wants to open in a new window, and the address of the frame that
// asked for it ("" on runtimes before 1.0.2420, which don't say). When fn returns true the popup is cancelled
// (the caller handled it).
func (e *Chromium) OnNewWindow(fn func(uri, source string) bool) bool {
	return e.addEvent(e.webview.vtbl.AddNewWindowRequested, func(_, args uintptr) uintptr {
		if args == 0 {
			return 0
		}
		// ICoreWebView2NewWindowRequestedEventArgs: IUnknown(3), get_Uri, put_NewWindow,
		// get_NewWindow, put_Handled, ...
		vt := *(*[7]uintptr)(unsafe.Pointer(*(*uintptr)(unsafe.Pointer(args))))
		var p *uint16
		_, _, _ = ComProc(vt[3]).Call(args, uintptr(unsafe.Pointer(&p)))
		uri := ""
		if p != nil {
			uri = windows.UTF16PtrToString(p)
			windows.CoTaskMemFree(unsafe.Pointer(p))
		}
		source := ""
		if a3 := queryInterface(args, &iidNewWindowRequestedEventArgs3); a3 != 0 {
			// ICoreWebView2NewWindowRequestedEventArgs3: ... get_OriginalSourceFrameInfo (12); FrameInfo: get_Source (4)
			vt3 := (*[13]uintptr)(unsafe.Pointer(*(*uintptr)(unsafe.Pointer(a3))))
			var fi uintptr
			if r, _, _ := ComProc(vt3[12]).Call(a3, uintptr(unsafe.Pointer(&fi))); int32(r) >= 0 && fi != 0 {
				source = takeString(fi, 4)
				release(fi)
			}
			release(a3)
		}
		if fn(uri, source) {
			_, _, _ = ComProc(vt[6]).Call(args, 1)
		}
		return 0
	})
}

// OnNavigationStarting calls fn before the top-level page navigates (iframes don't trigger it), with the address
// and whether the navigation is a server redirect. When fn returns false the navigation is cancelled.
func (e *Chromium) OnNavigationStarting(fn func(uri string, redirected bool) bool) bool {
	return e.addEvent(e.webview.vtbl.AddNavigationStarting, func(_, args uintptr) uintptr {
		if args == 0 {
			return 0
		}
		// ICoreWebView2NavigationStartingEventArgs: IUnknown(3), get_Uri, get_IsUserInitiated, get_IsRedirected,
		// get_RequestHeaders, get_Cancel, put_Cancel, get_NavigationId
		vt := *(*[10]uintptr)(unsafe.Pointer(*(*uintptr)(unsafe.Pointer(args))))
		var p *uint16
		_, _, _ = ComProc(vt[3]).Call(args, uintptr(unsafe.Pointer(&p)))
		uri := ""
		if p != nil {
			uri = windows.UTF16PtrToString(p)
			windows.CoTaskMemFree(unsafe.Pointer(p))
		}
		var redirected int32
		_, _, _ = ComProc(vt[5]).Call(args, uintptr(unsafe.Pointer(&redirected)))
		if !fn(uri, redirected != 0) {
			_, _, _ = ComProc(vt[8]).Call(args, 1)
		}
		return 0
	})
}

// OnProcessFailed calls fn with the COREWEBVIEW2_PROCESS_FAILED_KIND
// (0 browser exited, 1 page renderer exited, 2 page unresponsive, ...).
func (e *Chromium) OnProcessFailed(fn func(kind int32)) bool {
	return e.addEvent(e.webview.vtbl.AddProcessFailed, func(_, args uintptr) uintptr {
		var kind int32 = -1
		if args != 0 {
			vt := *(*[4]uintptr)(unsafe.Pointer(*(*uintptr)(unsafe.Pointer(args))))
			_, _, _ = ComProc(vt[3]).Call(args, uintptr(unsafe.Pointer(&kind)))
		}
		fn(kind)
		return 0
	})
}

// Reload reloads the current page.
func (e *Chromium) Reload() {
	if e.webview != nil {
		_, _, _ = e.webview.vtbl.Reload.Call(uintptr(unsafe.Pointer(e.webview)))
	}
}

// queryInterface returns obj's interface iid (to Release with release), or 0 when obj doesn't have it.
func queryInterface(obj uintptr, iid *windows.GUID) uintptr {
	if obj == 0 {
		return 0
	}
	vt := *(*[3]uintptr)(unsafe.Pointer(*(*uintptr)(unsafe.Pointer(obj))))
	var out uintptr
	r, _, _ := ComProc(vt[0]).Call(obj, uintptr(unsafe.Pointer(iid)), uintptr(unsafe.Pointer(&out)))
	if int32(r) < 0 {
		return 0
	}
	return out
}

func release(obj uintptr) {
	if obj != 0 {
		vt := *(*[3]uintptr)(unsafe.Pointer(*(*uintptr)(unsafe.Pointer(obj))))
		_, _, _ = ComProc(vt[2]).Call(obj)
	}
}

// takeString reads an LPWSTR out-parameter getter (method index m of obj) and frees it.
func takeString(obj uintptr, m int) string {
	vt := (*[16]uintptr)(unsafe.Pointer(*(*uintptr)(unsafe.Pointer(obj))))
	var p *uint16
	r, _, _ := ComProc(vt[m]).Call(obj, uintptr(unsafe.Pointer(&p)))
	if int32(r) < 0 || p == nil {
		return ""
	}
	s := windows.UTF16PtrToString(p)
	windows.CoTaskMemFree(unsafe.Pointer(p))
	return s
}

// IIDs from WebView2.h (SDK 1.0.3912.50)
var (
	iidCoreWebView2_22              = windows.GUID{Data1: 0xdb75dfc7, Data2: 0xa857, Data3: 0x4632, Data4: [8]byte{0xa3, 0x98, 0x69, 0x69, 0xdd, 0xe2, 0x6c, 0x0a}}
	iidNewWindowRequestedEventArgs3 = windows.GUID{Data1: 0x842bed3c, Data2: 0x6ad6, Data3: 0x4dd9, Data4: [8]byte{0xb9, 0x38, 0x28, 0xc9, 0x66, 0x67, 0xad, 0x66}}
)

// FilterAllRequests asks for a WebResourceRequested event for every http(s) request: the page's, and (WebView2
// runtimes from 1.0.2365, through ICoreWebView2_22) those of frames from other sites, service workers and shared
// workers too. It returns false when only the page's own requests can be seen (older runtimes).
func (e *Chromium) FilterAllRequests() bool {
	if e.webview == nil {
		return false
	}
	all := true
	w22 := queryInterface(uintptr(unsafe.Pointer(e.webview)), &iidCoreWebView2_22)
	defer release(w22)
	for _, pat := range []string{"http://*", "https://*", "ws://*", "wss://*"} {
		p, _ := windows.UTF16PtrFromString(pat)
		if w22 != 0 {
			// ICoreWebView2_22: ... AddWebResourceRequestedFilterWithRequestSourceKinds is method 123
			vt := (*[125]uintptr)(unsafe.Pointer(*(*uintptr)(unsafe.Pointer(w22))))
			r, _, _ := ComProc(vt[123]).Call(w22, uintptr(unsafe.Pointer(p)), 0, 0xffffffff) // context ALL, source kinds ALL
			if int32(r) >= 0 {
				continue
			}
		}
		all = false
		_, _, _ = e.webview.vtbl.AddWebResourceRequestedFilter.Call(uintptr(unsafe.Pointer(e.webview)), uintptr(unsafe.Pointer(p)), 0)
	}
	return all
}

// EmptyResponse answers a WebResourceRequested event with 204 No Content, so the request never goes out.
func (e *Chromium) EmptyResponse(args *ICoreWebView2WebResourceRequestedEventArgs) bool {
	if e.environment == nil || args == nil {
		return false
	}
	resp, _ := e.environment.CreateWebResourceResponse(nil, 204, "No Content", "Access-Control-Allow-Origin: *\r\nCache-Control: no-store")
	if resp == nil {
		return false
	}
	_ = args.PutResponse(resp)
	release(uintptr(unsafe.Pointer(resp)))
	return true
}
