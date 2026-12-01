package lan

import (
	"errors"
	"io"
	"net"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/vmware/go-nfs-client/nfs"
	"github.com/vmware/go-nfs-client/nfs/rpc"
	"github.com/vmware/go-nfs-client/nfs/xdr"
)

// NFS version 3, the way Kodi reads a NAS. The client library sends one call at a time on its connection, so every
// call here holds mu. Most NAS boxes only answer apps that use a "privileged" port (below 1024), which apps on Android
// can't: the person turns on "Allow connections from non-privileged ports" (Synology) or "insecure" (Linux) once.
type nfsFS struct {
	mu  sync.Mutex
	mnt *nfs.Mount
	tgt *nfs.Target
}

func nfsHost(h string) string {
	h = strings.TrimSpace(strings.TrimPrefix(h, "nfs://"))
	h = strings.TrimRight(h, "/")
	if host, _, err := net.SplitHostPort(h); err == nil {
		return host
	}
	return strings.Trim(h, "[]")
}

func nfsAuth(src Source) rpc.Auth {
	return rpc.NewAuthUnix("mkcinema", src.UID, src.GID).Auth()
}

func dialNFS(src Source) (fsys, error) {
	host := nfsHost(src.Host)
	if err := reachable(host, "111"); err != nil {
		return nil, err
	}
	mnt, err := nfs.DialMount(host)
	if err != nil {
		return nil, err
	}
	mnt.SetTimeout(20 * time.Second)
	export := "/" + strings.Trim(src.Share, "/")
	tgt, err := mnt.Mount(export, nfsAuth(src))
	if err != nil {
		mnt.Close()
		return nil, err
	}
	tgt.SetTimeout(30 * time.Second)
	return &nfsFS{mnt: mnt, tgt: tgt}, nil
}

// reachable fails fast (with a timeout error the page explains) when nothing answers, instead of hanging
func reachable(host, port string) error {
	c, err := net.DialTimeout("tcp", net.JoinHostPort(host, port), 6*time.Second)
	if err != nil {
		return err
	}
	return c.Close()
}

// nfsExports asks the server which folders it shares (MOUNTPROC3_EXPORT)
func nfsExports(src Source) ([]Entry, error) {
	host := nfsHost(src.Host)
	if err := reachable(host, "111"); err != nil {
		return nil, err
	}
	mnt, err := nfs.DialMount(host)
	if err != nil {
		return nil, err
	}
	defer mnt.Close()
	mnt.SetTimeout(15 * time.Second)
	type exportArgs struct{ rpc.Header }
	res, err := mnt.Call(&exportArgs{rpc.Header{Rpcvers: 2, Prog: nfs.MountProg, Vers: nfs.MountVers, Proc: nfs.MountProc3Export, Cred: rpc.AuthNull, Verf: rpc.AuthNull}})
	if err != nil {
		return nil, err
	}
	out := []Entry{}
	for {
		more, err := xdr.ReadUint32(res)
		if err != nil || more == 0 {
			break
		}
		dir, err := xdr.ReadOpaque(res)
		if err != nil {
			break
		}
		for { // the groups allowed to mount it: read and skip
			g, err := xdr.ReadUint32(res)
			if err != nil || g == 0 {
				break
			}
			if _, err := xdr.ReadOpaque(res); err != nil {
				break
			}
		}
		out = append(out, Entry{Name: string(dir), Dir: true})
	}
	return out, nil
}

func (f *nfsFS) list(p string) ([]Entry, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	ents, err := f.tgt.ReadDirPlus(p)
	if err != nil {
		return nil, nfsErr(err)
	}
	out := make([]Entry, 0, len(ents))
	for _, e := range ents {
		if e.FileName == "." || e.FileName == ".." {
			continue
		}
		it := Entry{Name: e.FileName, Dir: e.IsDir(), MTime: e.ModTime().Unix()}
		if !it.Dir {
			it.Size = e.Size()
		}
		out = append(out, it)
	}
	return out, nil
}

// nfsErr gives the library's bare status words the meaning explain() looks for
func nfsErr(err error) error {
	if err == nil {
		return nil
	}
	if os.IsNotExist(err) {
		return os.ErrNotExist
	}
	return err
}

type nfsFile struct {
	fs   *nfsFS
	f    *nfs.File
	size int64
}

func (f *nfsFile) Size() int64  { return f.size }
func (f *nfsFile) Close() error { return nil }

// ReadAt reads at off. The library reads at most the server's preferred size per call, so this loops.
func (f *nfsFile) ReadAt(p []byte, off int64) (int, error) {
	f.fs.mu.Lock()
	defer f.fs.mu.Unlock()
	if _, err := f.f.Seek(off, io.SeekStart); err != nil {
		return 0, err
	}
	n := 0
	for n < len(p) {
		m, err := f.f.Read(p[n:])
		n += m
		if err != nil {
			if err == io.EOF && n > 0 {
				return n, io.EOF
			}
			return n, err
		}
		if m == 0 {
			return n, io.ErrUnexpectedEOF
		}
	}
	return n, nil
}

func (f *nfsFS) open(p string) (reader, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	info, _, err := f.tgt.Lookup(p)
	if err != nil {
		return nil, nfsErr(err)
	}
	if info.IsDir() {
		return nil, errors.New("that is a folder")
	}
	fl, err := f.tgt.Open(p)
	if err != nil {
		return nil, nfsErr(err)
	}
	return &nfsFile{fs: f, f: fl, size: info.Size()}, nil
}

func (f *nfsFS) close() {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.tgt != nil {
		f.tgt.Close()
	}
	if f.mnt != nil {
		_ = f.mnt.Unmount()
		f.mnt.Close()
	}
}
