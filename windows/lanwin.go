//go:build windows

package main

// Your files on Windows (window.MKDesktop.lan): the same helper the Android app uses (package lan), run inside the
// app. It reads the person's own films, music and books from folders on this computer's drives, from network shares
// (SMB, NFS) and from WebDAV folders, and serves them to MKCinema's own player on 127.0.0.1 behind a random token.
// Started the first time the page asks (Settings › Your files), stopped when the app closes.

import (
	"encoding/json"
	"os"
	"path/filepath"
	"sync"

	"golang.org/x/sys/windows"

	"mkcinema/lan"
)

var (
	lanMu  sync.Mutex
	lanSrv *lan.Server
)

type lanVol struct {
	Name      string `json:"name"`
	Path      string `json:"path"`
	Removable bool   `json:"removable,omitempty"`
}

// lanVolumes: the person's own media folders first, then every drive (USB drives say so)
func lanVolumes() []lanVol {
	var out []lanVol
	for _, k := range []struct {
		id   *windows.KNOWNFOLDERID
		name string
	}{{windows.FOLDERID_Videos, "Videos"}, {windows.FOLDERID_Music, "Music"}, {windows.FOLDERID_Downloads, "Downloads"}, {windows.FOLDERID_Documents, "Documents"}} {
		if p, err := windows.KnownFolderPath(k.id, 0); err == nil && p != "" {
			if st, err := os.Stat(p); err == nil && st.IsDir() {
				out = append(out, lanVol{Name: k.name, Path: p})
			}
		}
	}
	mask, _ := windows.GetLogicalDrives()
	for i := 0; i < 26; i++ {
		if mask&(1<<uint(i)) == 0 {
			continue
		}
		root := string(rune('A'+i)) + `:\`
		p, _ := windows.UTF16PtrFromString(root)
		t := windows.GetDriveType(p)
		if t != windows.DRIVE_FIXED && t != windows.DRIVE_REMOVABLE && t != windows.DRIVE_REMOTE {
			continue
		}
		name := root
		label := make([]uint16, 261)
		if windows.GetVolumeInformation(p, &label[0], uint32(len(label)), nil, nil, nil, nil, 0) == nil {
			if l := windows.UTF16ToString(label); l != "" {
				name = l + " (" + root[:2] + ")"
			}
		}
		out = append(out, lanVol{Name: name, Path: root, Removable: t == windows.DRIVE_REMOVABLE})
	}
	return out
}

// mkLan("start") returns the helper's base address; mkLan("volumes") the folders and drives as JSON.
func mkLan(cmd string) (string, error) {
	switch cmd {
	case "volumes":
		b, _ := json.Marshal(lanVolumes())
		return string(b), nil
	case "start":
		lanMu.Lock()
		defer lanMu.Unlock()
		if lanSrv == nil {
			var roots []string
			for _, v := range lanVolumes() {
				roots = append(roots, filepath.Clean(v.Path))
			}
			s, err := lan.Start(roots)
			if err != nil {
				return "", err
			}
			lanSrv = s
		}
		return lanSrv.Base, nil
	}
	return "", nil
}

func stopLan() {
	lanMu.Lock()
	defer lanMu.Unlock()
	lanSrv.Close()
	lanSrv = nil
}
