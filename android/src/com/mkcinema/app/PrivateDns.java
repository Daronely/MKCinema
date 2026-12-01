package com.mkcinema.app;

import android.content.Context;
import android.content.SharedPreferences;

import androidx.webkit.ProxyConfig;
import androidx.webkit.ProxyController;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Proxy;
import java.net.ProxySelector;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketAddress;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicLong;

import javax.net.ssl.HostnameVerifier;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLSocketFactory;

/** 1.17.20 Private DNS (Settings › Streams & addons › Private DNS).

    When it is on, the app looks up the addresses of the sites it talks to (addons, services, video hosts) over an
    encrypted DNS-over-HTTPS connection (Cloudflare, Quad9, Google or the person's own address) instead of the
    network's DNS. One small HTTP proxy on 127.0.0.1 does the lookups and then connects straight to the site; HTTPS
    stays encrypted end to end (the proxy only sees host and port of a CONNECT). Everything is pointed at it:
      - the page: androidx.webkit ProxyController (every WebView in the app, video included);
      - the app's own requests and ExoPlayer: the process-wide ProxySelector (HttpURLConnection follows it);
      - MKCinema Player (libmpv): its http-proxy option (FFmpeg sends https through CONNECT), see proxyUrl().
    This device, the home network and plain names (NAS, receivers, Cast, AirPlay, DLNA) never go through it. If the
    DNS service can't be reached, or doesn't know a name, the lookup falls back to the network's DNS, so turning this
    on never cuts the app off. Not covered: the torrent engine (its own program; it already asks public DNS servers
    directly) and screen mirroring's peer-to-peer link. It is not a VPN: the sites still see the device's address,
    and the site's name still travels in the TLS handshake (SNI). */
final class PrivateDns {
    private PrivateDns() { }

    /** mode, DoH address, the provider's name (its certificate is checked against it), fixed addresses */
    static final String[][] PROVIDERS = {
        { "cloudflare", "https://cloudflare-dns.com/dns-query", "cloudflare-dns.com", "1.1.1.1,1.0.0.1" },
        { "quad9", "https://dns.quad9.net/dns-query", "dns.quad9.net", "9.9.9.9,149.112.112.112" },
        { "google", "https://dns.google/dns-query", "dns.google", "8.8.8.8,8.8.4.4" },
    };

    static volatile String mode = "off", custom = "";
    static volatile Server server;
    static final AtomicLong asked = new AtomicLong(), missed = new AtomicLong();
    private static ProxySelector before;
    private static boolean booted;
    static volatile boolean webOk;

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("mkc_dns", Context.MODE_PRIVATE); }

    /** Whether this device's WebView can take a proxy (without it the page would keep using the network's DNS). */
    static boolean supported() {
        try { return WebViewFeature.isFeatureSupported(WebViewFeature.PROXY_OVERRIDE); } catch (Throwable t) { return false; }
    }

    /** Applies the saved choice once per process (MainActivity, and services that may start without it). */
    static synchronized void boot(Context c) {
        if (booted) return;
        booted = true;
        SharedPreferences p = prefs(c);
        String m = p.getString("mode", "off"), u = p.getString("url", "");
        if (!"off".equals(m) && valid(m, u) == null) apply(c, m, u);
    }

    /** null when fine, otherwise what to tell the person */
    static String valid(String m, String u) {
        if ("off".equals(m)) return null;
        for (String[] p : PROVIDERS) if (p[0].equals(m)) return null;
        if (!"custom".equals(m)) return "unknown DNS service";
        try {
            URL x = new URL(u == null ? "" : u.trim());
            if (!"https".equals(x.getProtocol()) || x.getHost().isEmpty() || x.getUserInfo() != null || u.length() > 300) throw new Exception();
        } catch (Exception e) { return "Type a DNS-over-HTTPS address starting with https://"; }
        return null;
    }

    static String state(Context c) {
        JSONObject o = new JSONObject();
        try {
            SharedPreferences p = prefs(c);
            o.put("mode", p.getString("mode", "off")).put("url", p.getString("url", "")).put("active", server != null ? mode : "off")
                .put("supported", supported()).put("web", webOk).put("asked", asked.get()).put("missed", missed.get()).put("needs", "");
        } catch (Exception ignored) { }
        return o.toString();
    }

    /** Saves and applies a choice right away ({"mode":"quad9"} or {"mode":"custom","url":"https://…"}). */
    static synchronized String set(Context c, String json) {
        try {
            JSONObject o = new JSONObject(json);
            String m = o.optString("mode", "off"), u = o.optString("url", "").trim();
            String bad = valid(m, u);
            if (bad != null) return "error: " + bad;
            if (!"custom".equals(m)) u = "";
            prefs(c).edit().putString("mode", m).putString("url", u).apply();
            apply(c, m, u);
            return state(c);
        } catch (Exception e) { return "error: " + e.getMessage(); }
    }

    /** Looks up a well-known name through the service only (no cache, no fallback): {"ok":true,"ms":42,"name":"Quad9"} */
    static String test(Context c, String json) {
        JSONObject r = new JSONObject();
        try {
            String m = mode, u = custom;
            if (json != null && !json.isEmpty()) { JSONObject o = new JSONObject(json); m = o.optString("mode", m); u = o.optString("url", u).trim(); }
            if ("off".equals(m) || valid(m, u) != null) return r.put("ok", false).put("why", "off").toString();
            Doh d = new Doh(m, u);
            long t = System.nanoTime();
            List<InetAddress> ips = d.ask("mkcinema.app", 1);
            r.put("ms", (System.nanoTime() - t) / 1000000L).put("name", d.name).put("ok", !ips.isEmpty());
            if (ips.isEmpty()) r.put("why", "no address");
        } catch (Exception e) { try { r.put("ok", false).put("why", String.valueOf(e.getMessage())); } catch (Exception ignored) { } }
        return r.toString();
    }

    /** The proxy for MKCinema Player (libmpv's http-proxy), or null when Private DNS is off. */
    static String proxyUrl() { Server s = server; return s == null ? null : "http://127.0.0.1:" + s.port; }

    private static void apply(Context c, String m, String u) {
        Server old = server;
        server = null;
        if (old != null) old.close();
        mode = "off"; custom = "";
        if (!"off".equals(m)) {
            try { server = new Server(new Doh(m, u)); mode = m; custom = u; }
            catch (IOException e) { android.util.Log.w("MKCinema", "private dns: could not start: " + e); }
        }
        // the app's own requests and ExoPlayer
        if (before == null) before = ProxySelector.getDefault();
        ProxySelector.setDefault(server != null ? new Sel(server.port, before) : before);
        // the page
        webOk = false;
        if (!supported()) return;
        try {
            ProxyController pc = ProxyController.getInstance();
            Runnable done = () -> { };
            if (server != null) {
                ProxyConfig.Builder b = new ProxyConfig.Builder().addProxyRule("127.0.0.1:" + server.port).bypassSimpleHostnames();
                for (String r : new String[] { "127.0.0.1", "localhost", "[::1]", "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "169.254.0.0/16", "*.local" }) b.addBypassRule(r);
                try { pc.setProxyOverride(b.build(), Runnable::run, done); }
                catch (IllegalArgumentException e) { // a WebView that doesn't take one of those rules: the proxy goes direct for them anyway
                    pc.setProxyOverride(new ProxyConfig.Builder().addProxyRule("127.0.0.1:" + server.port).bypassSimpleHostnames().addBypassRule("127.0.0.1").addBypassRule("localhost").build(), Runnable::run, done);
                }
                webOk = true;
            } else pc.clearProxyOverride(Runnable::run, done);
        } catch (Throwable t) { android.util.Log.w("MKCinema", "private dns: page proxy: " + t); }
    }

    /** names and addresses that stay on this device or the home network */
    static boolean local(String host) {
        String h = host.toLowerCase(Locale.ROOT);
        if (h.endsWith(".")) h = h.substring(0, h.length() - 1);
        if (h.startsWith("[")) return true; // IPv6 literal
        if (h.indexOf('.') < 0) return true;
        for (String s : new String[] { ".local", ".lan", ".home", ".home.arpa", ".internal", ".localdomain", ".localhost" }) if (h.endsWith(s)) return true;
        if (h.matches("[0-9.]+")) {
            return h.startsWith("127.") || h.startsWith("10.") || h.startsWith("192.168.") || h.startsWith("169.254.")
                || h.matches("172\\.(1[6-9]|2[0-9]|3[01])\\..*");
        }
        return false;
    }

    static boolean literal(String h) { return h.matches("[0-9.]+") || h.indexOf(':') >= 0; }

    /** ProxySelector: http and https to public names go through the proxy; everything else as before. */
    static final class Sel extends ProxySelector {
        final int port; final ProxySelector prev;
        Sel(int port, ProxySelector prev) { this.port = port; this.prev = prev; }
        @Override public List<Proxy> select(URI u) {
            String s = u == null ? null : u.getScheme(), h = u == null ? null : u.getHost();
            if (s != null && h != null && ("http".equalsIgnoreCase(s) || "https".equalsIgnoreCase(s)) && !local(h))
                return Collections.singletonList(new Proxy(Proxy.Type.HTTP, new InetSocketAddress(InetAddress.getLoopbackAddress(), port)));
            return prev != null ? prev.select(u) : Collections.singletonList(Proxy.NO_PROXY);
        }
        @Override public void connectFailed(URI u, SocketAddress sa, IOException e) { if (prev != null) prev.connectFailed(u, sa, e); }
    }

    /** One DNS-over-HTTPS service with a small cache, falling back to the network's DNS. */
    static final class Doh {
        final String url, host, name; final String[] ips;
        final ConcurrentHashMap<String, Object[]> cache = new ConcurrentHashMap<>(); // name|type -> {List<InetAddress>, Long till}

        Doh(String m, String u) {
            String[] p = null;
            for (String[] x : PROVIDERS) if (x[0].equals(m)) p = x;
            if (p != null) { url = p[1]; host = p[2]; ips = p[3].split(","); name = Character.toUpperCase(m.charAt(0)) + m.substring(1); }
            else { url = u; host = null; ips = null; String n = u; try { n = new URL(u).getHost(); } catch (Exception ignored) { } name = n; }
        }

        /** The addresses for host (IPv4 first), from the service or, failing that, the network's DNS. */
        List<InetAddress> lookup(String h) throws IOException {
            if (literal(h)) return Collections.singletonList(InetAddress.getByName(h.replace("[", "").replace("]", "")));
            if (!local(h)) {
                try {
                    List<InetAddress> r = ask(h, 1);
                    if (r.isEmpty()) r = ask(h, 28);
                    if (!r.isEmpty()) { asked.incrementAndGet(); return r; }
                } catch (IOException e) { /* the service can't be reached: the network's DNS below */ }
                missed.incrementAndGet();
            }
            List<InetAddress> out = new ArrayList<>();
            for (InetAddress a : InetAddress.getAllByName(h)) if (a.getAddress().length == 4) out.add(a);
            for (InetAddress a : InetAddress.getAllByName(h)) if (a.getAddress().length != 4) out.add(a);
            return out;
        }

        /** type 1 = A, 28 = AAAA */
        List<InetAddress> ask(String h, int type) throws IOException {
            String key = h.toLowerCase(Locale.ROOT) + "|" + type;
            Object[] c = cache.get(key);
            if (c != null && (Long) c[1] > System.currentTimeMillis()) { @SuppressWarnings("unchecked") List<InetAddress> l = (List<InetAddress>) c[0]; return l; }
            byte[] q = query(h, type);
            IOException last = new IOException("no DNS service address");
            for (int i = 0; i < (ips == null ? 1 : ips.length); i++) {
                try {
                    byte[] a = post(ips == null ? url : "https://" + ips[i] + new URL(url).getFile(), q);
                    long[] ttl = { 600 };
                    List<InetAddress> l = parse(a, h, type, ttl);
                    cache.put(key, new Object[] { l, System.currentTimeMillis() + Math.max(30, ttl[0]) * 1000L });
                    if (cache.size() > 2000) cache.clear();
                    return l;
                } catch (IOException e) { last = e; }
            }
            throw last;
        }

        private byte[] post(String at, byte[] q) throws IOException {
            HttpURLConnection c = (HttpURLConnection) new URL(at).openConnection(Proxy.NO_PROXY); // never through a proxy
            try {
                if (host != null && c instanceof HttpsURLConnection) {
                    // reached at its fixed address; the certificate is still checked against the service's name (and SNI carries it)
                    HttpsURLConnection s = (HttpsURLConnection) c;
                    final HostnameVerifier v = HttpsURLConnection.getDefaultHostnameVerifier();
                    s.setHostnameVerifier((hn, sess) -> v.verify(host, sess));
                    s.setSSLSocketFactory(new Sni((SSLSocketFactory) SSLSocketFactory.getDefault(), host));
                }
                c.setConnectTimeout(4000); c.setReadTimeout(5000);
                c.setDoOutput(true); c.setRequestMethod("POST");
                c.setRequestProperty("Content-Type", "application/dns-message");
                c.setRequestProperty("Accept", "application/dns-message");
                c.setFixedLengthStreamingMode(q.length);
                try (OutputStream o = c.getOutputStream()) { o.write(q); }
                if (c.getResponseCode() != 200) throw new IOException("DNS service answered " + c.getResponseCode());
                try (InputStream in = c.getInputStream()) { return readAll(in, 65536); } // closing the stream keeps the connection for the next lookup
            } catch (IOException e) { c.disconnect(); throw e; }
        }

        static byte[] query(String h, int type) throws IOException {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            b.write(new byte[] { 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0 }); // ID 0, recursion desired, one question
            for (String l : h.replaceAll("\\.$", "").split("\\.")) {
                byte[] x = l.getBytes(StandardCharsets.US_ASCII);
                if (x.length == 0 || x.length > 63) throw new IOException("bad name");
                b.write(x.length); b.write(x);
            }
            b.write(0); b.write(0); b.write(type); b.write(0); b.write(1);
            return b.toByteArray();
        }

        static int skipName(byte[] m, int i) throws IOException {
            while (true) {
                if (i >= m.length) throw new IOException("short answer");
                int n = m[i] & 0xff;
                if (n == 0) return i + 1;
                if ((n & 0xc0) == 0xc0) return i + 2;
                i += n + 1;
            }
        }

        static List<InetAddress> parse(byte[] m, String h, int type, long[] ttl) throws IOException {
            if (m.length < 12) throw new IOException("short answer");
            int rcode = m[3] & 0x0f;
            if (rcode != 0 && rcode != 3) throw new IOException("DNS service answered code " + rcode);
            int qd = ((m[4] & 0xff) << 8) | (m[5] & 0xff), an = ((m[6] & 0xff) << 8) | (m[7] & 0xff), i = 12;
            for (int k = 0; k < qd; k++) i = skipName(m, i) + 4;
            List<InetAddress> out = new ArrayList<>();
            for (int k = 0; k < an; k++) {
                i = skipName(m, i);
                if (i + 10 > m.length) throw new IOException("short answer");
                int t = ((m[i] & 0xff) << 8) | (m[i + 1] & 0xff);
                long tl = ((long) (m[i + 4] & 0xff) << 24) | ((m[i + 5] & 0xff) << 16) | ((m[i + 6] & 0xff) << 8) | (m[i + 7] & 0xff);
                int len = ((m[i + 8] & 0xff) << 8) | (m[i + 9] & 0xff);
                i += 10;
                if (i + len > m.length) throw new IOException("short answer");
                if (t == type && ((type == 1 && len == 4) || (type == 28 && len == 16))) {
                    byte[] a = new byte[len]; System.arraycopy(m, i, a, 0, len);
                    out.add(InetAddress.getByAddress(h, a));
                    ttl[0] = Math.min(ttl[0], tl);
                }
                i += len;
            }
            return out;
        }
    }

    /** SSLSocketFactory that names the DNS service in the TLS handshake (SNI) although it is reached by address. */
    static final class Sni extends SSLSocketFactory {
        final SSLSocketFactory d; final String host;
        Sni(SSLSocketFactory d, String host) { this.d = d; this.host = host; }
        @Override public String[] getDefaultCipherSuites() { return d.getDefaultCipherSuites(); }
        @Override public String[] getSupportedCipherSuites() { return d.getSupportedCipherSuites(); }
        @Override public Socket createSocket(Socket s, String h, int p, boolean auto) throws IOException { return d.createSocket(s, host, p, auto); }
        @Override public Socket createSocket(String h, int p) throws IOException { return d.createSocket(h, p); }
        @Override public Socket createSocket(String h, int p, InetAddress la, int lp) throws IOException { return d.createSocket(h, p, la, lp); }
        @Override public Socket createSocket(InetAddress h, int p) throws IOException { return d.createSocket(h, p); }
        @Override public Socket createSocket(InetAddress h, int p, InetAddress la, int lp) throws IOException { return d.createSocket(h, p, la, lp); }
    }

    static byte[] readAll(InputStream in, int max) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        for (int n; (n = in.read(buf)) > 0; ) { b.write(buf, 0, n); if (b.size() > max) throw new IOException("answer too long"); }
        return b.toByteArray();
    }

    /** The proxy on 127.0.0.1: CONNECT for https (bytes passed through untouched), absolute http:// requests one per
        connection (the next request on a kept-alive connection may be for another site). */
    static final class Server {
        final Doh doh; final ServerSocket ss; final int port;
        final ExecutorService pool = Executors.newCachedThreadPool(r -> { Thread t = new Thread(r, "mkc-dns"); t.setDaemon(true); return t; });

        Server(Doh doh) throws IOException {
            this.doh = doh;
            ss = new ServerSocket(0, 64, InetAddress.getByName("127.0.0.1"));
            port = ss.getLocalPort();
            pool.execute(() -> { while (!ss.isClosed()) { try { Socket c = ss.accept(); pool.execute(() -> serve(c)); } catch (IOException e) { return; } } });
        }

        void close() { try { ss.close(); } catch (IOException ignored) { } pool.shutdown(); }

        void serve(Socket c) {
            Socket up = null;
            try {
                c.setSoTimeout(30000);
                InputStream in = c.getInputStream(); OutputStream out = c.getOutputStream();
                ByteArrayOutputStream head = new ByteArrayOutputStream();
                int st = 0;
                while (st < 4) { // until the blank line after the headers
                    int b = in.read();
                    if (b < 0) return;
                    head.write(b);
                    if (head.size() > 32768) return;
                    st = (b == '\r' && (st == 0 || st == 2)) ? st + 1 : (b == '\n' && (st == 1 || st == 3)) ? st + 1 : (b == '\r' ? 1 : 0);
                }
                String h = new String(head.toByteArray(), StandardCharsets.ISO_8859_1);
                int eol = h.indexOf("\r\n");
                String[] rl = h.substring(0, eol).split(" ");
                if (rl.length != 3) return;
                if ("CONNECT".equalsIgnoreCase(rl[0])) {
                    String[] hp = hostPort(rl[1], 443);
                    up = dial(hp[0], Integer.parseInt(hp[1]));
                    if (up == null) { out.write("HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes(StandardCharsets.ISO_8859_1)); return; }
                    out.write("HTTP/1.1 200 Connection established\r\n\r\n".getBytes(StandardCharsets.ISO_8859_1)); out.flush();
                    c.setSoTimeout(0);
                    pump(c, up);
                    return;
                }
                if (!rl[1].regionMatches(true, 0, "http://", 0, 7)) { out.write("HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes(StandardCharsets.ISO_8859_1)); return; }
                String rest = rl[1].substring(7);
                int slash = rest.indexOf('/');
                String auth = slash < 0 ? rest : rest.substring(0, slash), path = slash < 0 ? "/" : rest.substring(slash);
                String[] hp = hostPort(auth, 80);
                up = dial(hp[0], Integer.parseInt(hp[1]));
                if (up == null) { out.write("HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes(StandardCharsets.ISO_8859_1)); return; }
                StringBuilder fw = new StringBuilder(rl[0]).append(' ').append(path).append(' ').append(rl[2]).append("\r\n");
                for (String line : h.substring(eol + 2).split("\r\n")) {
                    if (line.isEmpty()) continue;
                    String k = line.substring(0, Math.max(0, line.indexOf(':'))).trim().toLowerCase(Locale.ROOT);
                    if (k.equals("proxy-connection") || k.equals("proxy-authorization") || k.equals("connection") || k.equals("keep-alive")) continue;
                    fw.append(line).append("\r\n");
                }
                fw.append("Connection: close\r\n\r\n");
                up.getOutputStream().write(fw.toString().getBytes(StandardCharsets.ISO_8859_1));
                c.setSoTimeout(0);
                pump(c, up);
            } catch (Exception ignored) {
            } finally {
                try { c.close(); } catch (IOException ignored) { }
                if (up != null) try { up.close(); } catch (IOException ignored) { }
            }
        }

        static String[] hostPort(String a, int def) {
            if (a.startsWith("[")) { int e = a.indexOf(']'); String h = a.substring(1, e); String p = a.length() > e + 2 ? a.substring(e + 2) : String.valueOf(def); return new String[] { h, p }; }
            int k = a.lastIndexOf(':');
            return k < 0 ? new String[] { a, String.valueOf(def) } : new String[] { a.substring(0, k), a.substring(k + 1) };
        }

        Socket dial(String host, int port) {
            try {
                int n = 0;
                for (InetAddress a : doh.lookup(host)) {
                    if (n++ >= 4) break;
                    Socket s = new Socket();
                    try { s.connect(new InetSocketAddress(a, port), 10000); s.setTcpNoDelay(true); return s; }
                    catch (IOException e) { try { s.close(); } catch (IOException ignored) { } }
                }
            } catch (IOException ignored) { }
            return null;
        }

        /** copies both ways until both sides are done */
        void pump(Socket a, Socket b) throws InterruptedException {
            Thread t = new Thread(() -> copy(b, a), "mkc-dns-down");
            t.setDaemon(true); t.start();
            copy(a, b);
            t.join();
        }

        static void copy(Socket from, Socket to) {
            byte[] buf = new byte[32768];
            try { InputStream in = from.getInputStream(); OutputStream out = to.getOutputStream(); for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n); }
            catch (IOException ignored) { }
            try { to.shutdownOutput(); } catch (IOException ignored) { }
        }
    }
}
