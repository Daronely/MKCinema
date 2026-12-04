package com.mkcinema.app;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** 1.19.1: reads Android's own crash record of a native crash (the "tombstone", which Android 12 and later hand to the
    app through ApplicationExitInfo.getTraceInputStream as protobuf; layout: AOSP system/core/debuggerd/proto/tombstone.proto)
    and keeps only names: the signal, the crashed thread's name, the library and function at the top of its stack and the
    first one outside Android's own system libraries, and the kind of abort message. No addresses, memory, registers,
    file paths, open files or log lines are kept. */
final class Tombstone {
    // Tombstone fields
    static boolean DEBUG;
    static final int T_TID = 6, T_SIGNAL = 10, T_ABORT = 14, T_CAUSES = 15, T_THREADS = 16;
    // Signal: name 2, code_name 4; Cause: human_readable 1; map entry: key 1, value 2; Thread: id 1, name 2, current_backtrace 4
    // BacktraceFrame: function_name 4, file_name 6

    static final class Frame { String fn = "", file = ""; }
    static final class Th { long id; String name = ""; List<Frame> frames = new ArrayList<>(); }

    static String[] keys(byte[] b) {
        long tid = -1; String sig = "", sigCode = "", abort = "", cause = ""; List<Th> ths = new ArrayList<>();
        try {
            Reader r = new Reader(b, 0, b.length);
            while (r.more()) {
                int tag = (int) r.varint(), f = tag >>> 3, wt = tag & 7;
                if (f == T_TID && wt == 0) tid = r.varint();
                else if (f == T_SIGNAL && wt == 2) { Reader s = r.sub(); while (s.more()) { int t2 = (int) s.varint(); if ((t2 >>> 3) == 2 && (t2 & 7) == 2) sig = s.str(); else if ((t2 >>> 3) == 4 && (t2 & 7) == 2) sigCode = s.str(); else s.skip(t2 & 7); } }
                else if (f == T_ABORT && wt == 2) abort = r.str();
                else if (f == T_CAUSES && wt == 2 && cause.isEmpty()) { Reader s = r.sub(); while (s.more()) { int t2 = (int) s.varint(); if ((t2 >>> 3) == 1 && (t2 & 7) == 2) cause = s.str(); else s.skip(t2 & 7); } }
                else if (f == T_THREADS && wt == 2) { Th t = thread(r.sub()); if (t != null) ths.add(t); }
                else r.skip(wt);
            }
        } catch (Exception e) { if (DEBUG) e.printStackTrace(); /* a cut or newer record: keep what was read */ }
        Th crashed = null; for (Th t : ths) if (t.id == tid) crashed = t;
        List<String> out = new ArrayList<>();
        out.add("sig:" + w(sig.isEmpty() ? "?" : sig, 8) + ":" + w(sigCode, 12) + ":" + w(crashed == null ? "?" : crashed.name, 15) + (cause.isEmpty() ? "" : ":" + causeKind(cause)));
        if (crashed != null && !crashed.frames.isEmpty()) {
            Frame top = crashed.frames.get(0); out.add("at:" + lib(top.file) + ":" + w(demangle(top.fn), 26));
            for (Frame fr : crashed.frames) {
                String l = lib(fr.file);
                if (!system(l)) { if (fr != top) out.add("in:" + l + ":" + w(demangle(fr.fn), 26)); break; }
            }
        }
        if (!abort.isEmpty()) out.add("why:" + abortKind(abort));
        return out.toArray(new String[0]);
    }

    static Th thread(Reader entry) {
        Th t = null;
        while (entry.more()) {
            int tag = (int) entry.varint();
            if ((tag >>> 3) == 2 && (tag & 7) == 2) {
                t = new Th(); Reader s = entry.sub();
                while (s.more()) {
                    int t2 = (int) s.varint(), f = t2 >>> 3, wt = t2 & 7;
                    if (f == 1 && wt == 0) t.id = s.varint();
                    else if (f == 2 && wt == 2) t.name = s.str();
                    else if (f == 4 && wt == 2) {
                        Reader fr = s.sub(); Frame x = new Frame();
                        while (fr.more()) { int t3 = (int) fr.varint(); if ((t3 >>> 3) == 4 && (t3 & 7) == 2) x.fn = fr.str(); else if ((t3 >>> 3) == 6 && (t3 & 7) == 2) x.file = fr.str(); else fr.skip(t3 & 7); }
                        if (t.frames.size() < 64) t.frames.add(x);
                    } else s.skip(wt);
                }
            } else entry.skip(tag & 7);
        }
        return t;
    }

    /** "/data/app/~~x/com.mkcinema.app-y/lib/arm64/libmpv.so" -> "libmpv" (the file's name only) */
    static String lib(String path) {
        String n = path == null ? "" : path; int i = n.lastIndexOf('/'); if (i >= 0) n = n.substring(i + 1);
        if (n.endsWith(".so")) n = n.substring(0, n.length() - 3); int k = n.indexOf(".so."); if (k > 0) n = n.substring(0, k);
        if (n.startsWith("[anon") || n.isEmpty()) n = "anon"; if (n.endsWith(".apk") || n.endsWith(".oat") || n.endsWith(".odex") || n.endsWith(".vdex") || n.endsWith(".art")) n = n.endsWith(".apk") ? "apk" : "java";
        return w(n, 14);
    }
    static boolean system(String l) {
        return l.equals("libc") || l.equals("libart") || l.equals("libbase") || l.equals("liblog") || l.equals("libutils") || l.equals("libandroid_ru")
            || l.equals("libnativehelpe") || l.equals("libdl") || l.equals("linker64") || l.equals("linker") || l.equals("libc++") || l.equals("libbinder") || l.equals("anon")
            || l.equals("libartbase") || l.equals("libunwindstack") || l.equals("libsigchain") || l.equals("java") || l.equals("app_process64") || l.equals("app_process32");
    }
    /** "_ZN3art9JavaVMExt8JniAbortEPKcS2_" -> "JniAbort"; plain C names stay */
    static String demangle(String s) {
        if (s == null || s.isEmpty()) return "?";
        if (!s.startsWith("_Z")) return s;
        try {
            int i = 2; if (s.charAt(i) == 'N') i++;
            while (i < s.length() && "KVLr".indexOf(s.charAt(i)) >= 0) i++;
            String last = null;
            while (i < s.length() && Character.isDigit(s.charAt(i))) {
                int j = i; while (j < s.length() && Character.isDigit(s.charAt(j))) j++;
                int n = Integer.parseInt(s.substring(i, j)); if (j + n > s.length()) break;
                last = s.substring(j, j + n); i = j + n;
                if (i < s.length() && s.charAt(i) == 'I') break; // template arguments follow
            }
            return last == null ? "cpp" : last;
        } catch (Exception e) { return "cpp"; }
    }
    static final Pattern JNI_CALL = Pattern.compile("in call to ([A-Za-z]{3,40})");
    /** the kind of abort message, never its text */
    static String abortKind(String m) {
        String l = m.toLowerCase(Locale.US), k;
        if (l.contains("deleted global") || l.contains("deleted weak global")) k = "jni_deleted_ref";
        else if (l.contains("jni detected error") || l.contains("jni error")) k = "jni";
        else if (l.contains("scudo") || l.contains("corrupted") || l.contains("double free") || l.contains("heap")) k = "heap";
        else if (l.contains("fortify")) k = "fortify";
        else if (l.contains("check failed")) k = "check";
        else if (l.contains("out of memory") || l.contains("oom") || l.contains("failed to allocate")) k = "oom";
        else if (l.contains("pthread")) k = "pthread";
        else if (l.contains("assert")) k = "assert";
        else k = "other";
        if (k.startsWith("jni")) { Matcher mm = JNI_CALL.matcher(m); if (mm.find()) k += ":" + mm.group(1); }
        return k;
    }
    static String causeKind(String c) {
        String l = c.toLowerCase(Locale.US);
        return l.contains("null pointer") ? "null" : l.contains("use-after-free") || l.contains("use after free") ? "uaf" : l.contains("stack") ? "stack" : l.contains("overflow") ? "overflow"
            : l.contains("double free") ? "dfree" : l.contains("unmapped") || l.contains("not mapped") ? "unmapped" : "other";
    }
    static String w(String s, int n) { String x = s == null ? "" : s.replaceAll("[^A-Za-z0-9_+-]", "_"); if (x.isEmpty()) x = "-"; return x.length() > n ? x.substring(0, n) : x; }

    /** the smallest protobuf reader: varints, length-delimited fields and skipping */
    static final class Reader {
        final byte[] b; int p; final int end;
        Reader(byte[] b, int p, int end) { this.b = b; this.p = p; this.end = end; }
        boolean more() { return p < end; }
        long varint() { long v = 0; int s = 0; while (true) { if (p >= end) throw new IllegalStateException("cut"); int x = b[p++] & 0xff; v |= (long) (x & 0x7f) << s; if ((x & 0x80) == 0) return v; s += 7; if (s > 63) throw new IllegalStateException("varint"); } }
        int len() { long n = varint(); if (n < 0 || n > end - p) throw new IllegalStateException("len"); return (int) n; }
        Reader sub() { int n = len(); Reader r = new Reader(b, p, p + n); p += n; return r; }
        String str() { int n = len(); String s = new String(b, p, Math.min(n, 4096), StandardCharsets.UTF_8); p += n; return s; }
        void skip(int wt) {
            switch (wt) { case 0: varint(); break; case 1: p += 8; break; case 2: { int n = len(); p += n; break; } /* not "p += len()": Java reads p before len() moves it */ case 5: p += 4; break; default: throw new IllegalStateException("wt"); }
            if (p > end) throw new IllegalStateException("cut");
        }
    }
}
