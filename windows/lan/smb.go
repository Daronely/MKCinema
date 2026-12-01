package lan

import (
	"context"
	"net"
	"strings"
	"sync"
	"time"

	"github.com/hirochachacha/go-smb2"
)

// SMB 2 and 3: Windows shares, Synology, QNAP, TrueNAS, Unraid, a router's USB port, macOS file sharing.
type smbFS struct {
	conn  net.Conn
	sess  *smb2.Session
	share *smb2.Share
	mu    sync.Mutex
}

func smbLogin(ctx context.Context, src Source) (net.Conn, *smb2.Session, error) {
	d := net.Dialer{Timeout: 8 * time.Second}
	conn, err := d.DialContext(ctx, "tcp", hostPort(src.Host, "445"))
	if err != nil {
		return nil, nil, err
	}
	user := src.User
	if user == "" {
		user = "guest"
	}
	dl := &smb2.Dialer{Initiator: &smb2.NTLMInitiator{User: user, Password: src.Pass, Domain: src.Domain}}
	_ = conn.SetDeadline(time.Now().Add(15 * time.Second))
	sess, err := dl.DialContext(ctx, conn)
	if err != nil {
		conn.Close()
		return nil, nil, err
	}
	_ = conn.SetDeadline(time.Time{})
	return conn, sess, nil
}

func dialSMB(src Source) (fsys, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	conn, sess, err := smbLogin(ctx, src)
	if err != nil {
		return nil, err
	}
	share, err := sess.Mount(strings.Trim(strings.ReplaceAll(src.Share, "/", `\`), `\`))
	if err != nil {
		_ = sess.Logoff()
		conn.Close()
		return nil, err
	}
	return &smbFS{conn: conn, sess: sess, share: share}, nil
}

// smbShares lists what a server shares, leaving out the hidden admin shares (C$, IPC$)
func smbShares(ctx context.Context, src Source) ([]Entry, error) {
	conn, sess, err := smbLogin(ctx, src)
	if err != nil {
		return nil, err
	}
	defer conn.Close()
	defer sess.Logoff()
	names, err := sess.ListSharenames()
	if err != nil {
		return nil, err
	}
	out := []Entry{}
	for _, n := range names {
		if strings.HasSuffix(n, "$") {
			continue
		}
		out = append(out, Entry{Name: n, Dir: true})
	}
	return out, nil
}

func smbPath(p string) string { return strings.ReplaceAll(p, "/", `\`) }

func (f *smbFS) list(p string) ([]Entry, error) {
	infos, err := f.share.ReadDir(smbPath(p))
	if err != nil {
		return nil, err
	}
	out := make([]Entry, 0, len(infos))
	for _, i := range infos {
		e := Entry{Name: i.Name(), Dir: i.IsDir(), MTime: i.ModTime().Unix()}
		if !e.Dir {
			e.Size = i.Size()
		}
		out = append(out, e)
	}
	return out, nil
}

type smbFile struct {
	*smb2.File
	size int64
}

func (f smbFile) Size() int64 { return f.size }

func (f *smbFS) open(p string) (reader, error) {
	fl, err := f.share.Open(smbPath(p))
	if err != nil {
		return nil, err
	}
	st, err := fl.Stat()
	if err != nil {
		fl.Close()
		return nil, err
	}
	return smbFile{fl, st.Size()}, nil
}

func (f *smbFS) close() {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.share != nil {
		_ = f.share.Umount()
	}
	if f.sess != nil {
		_ = f.sess.Logoff()
	}
	if f.conn != nil {
		f.conn.Close()
	}
}
