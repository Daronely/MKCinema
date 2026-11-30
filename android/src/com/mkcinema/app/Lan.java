package com.mkcinema.app;

import android.content.Context;
import android.os.Build;
import android.os.Environment;
import android.os.StatFs;
import android.os.storage.StorageManager;
import android.os.storage.StorageVolume;
import android.util.Log;
import java.io.BufferedReader;
import java.io.File;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 1.18.0 Your own files: the helper (libmkp2p.so -lan, package windows/lan) that reads the person's SMB and NFS shares
 * and the USB drives plugged into the TV box, and serves them on 127.0.0.1 to MKCinema's own player. It starts the first
 * time the page asks and stops with the app. Local folders are limited to the storage volumes (MKC_LAN_ROOTS).
 */
final class Lan {
    private static Process proc;
    private static OutputStream stdin;
    private static String base = "";

    static boolean available(Context ctx) { return new File(ctx.getApplicationInfo().nativeLibraryDir, "libmkp2p.so").exists(); }

    static synchronized String start(Context ctx) {
        if (proc != null && alive(proc) && !base.isEmpty()) return base;
        stop();
        File bin = new File(ctx.getApplicationInfo().nativeLibraryDir, "libmkp2p.so");
        if (!bin.exists()) return "error: the helper is not part of this app build";
        try {
            ProcessBuilder pb = new ProcessBuilder(bin.getPath(), "-lan");
            pb.environment().put("MKC_LAN_ROOTS", "/storage:/mnt/media_rw:/mnt/usb:/mnt/sdcard");
            proc = pb.start();
            final InputStream err = proc.getErrorStream();
            Thread e2 = new Thread(() -> { byte[] b = new byte[4096]; try { while (err.read(b) >= 0) { /* dropped */ } } catch (Exception ignored) { } }, "mklan-err");
            e2.setDaemon(true); e2.start();
            stdin = proc.getOutputStream();
            final BufferedReader out = new BufferedReader(new InputStreamReader(proc.getInputStream()));
            final ArrayBlockingQueue<String> first = new ArrayBlockingQueue<>(1);
            Thread t = new Thread(() -> {
                try { String l = out.readLine(); first.offer(l == null ? "error: the helper stopped" : l); while (out.readLine() != null) { /* drain */ } }
                catch (Exception e) { first.offer("error: " + e.getMessage()); }
            }, "mklan-out");
            t.setDaemon(true); t.start();
            String line = first.poll(15, TimeUnit.SECONDS);
            if (line == null) { stop(); return "error: the helper did not start in time"; }
            // an engine from before 1.18.0 doesn't know -lan: it prints its usage or "-dir is required"
            if (!line.startsWith("http://127.0.0.1:")) { stop(); return line.startsWith("error: -dir") ? "error: update the app" : line.startsWith("error") ? line : "error: " + line; }
            base = line.trim();
            return base;
        } catch (Exception e) {
            Log.w("MKCinema", "lan start", e);
            stop();
            return "error: " + e.getMessage();
        }
    }

    static synchronized void stop() {
        base = "";
        if (stdin != null) { try { stdin.close(); } catch (Exception ignored) { } stdin = null; }
        if (proc != null) {
            try { long until = System.currentTimeMillis() + 2000; while (alive(proc) && System.currentTimeMillis() < until) Thread.sleep(100); if (alive(proc)) proc.destroy(); } catch (Exception e) { proc.destroy(); }
            proc = null;
        }
    }

    private static boolean alive(Process p) { try { p.exitValue(); return false; } catch (IllegalThreadStateException e) { return true; } }

    /** The drives the person can pick a folder from: [{path, name, removable, free, total}]. The device's own storage
     *  comes first, then USB drives and SD cards. */
    static String volumes(Context c) {
        Map<String, JSONObject> out = new LinkedHashMap<>();
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                StorageManager sm = (StorageManager) c.getSystemService(Context.STORAGE_SERVICE);
                for (StorageVolume v : sm.getStorageVolumes()) {
                    File d = v.getDirectory();
                    if (d == null || !Environment.MEDIA_MOUNTED.equals(v.getState()) && !Environment.MEDIA_MOUNTED_READ_ONLY.equals(v.getState())) continue;
                    put(out, d, v.isRemovable(), v.getDescription(c));
                }
            }
            // older Android: each volume's root is the part of the app's own folder before /Android/
            File[] ds = c.getExternalFilesDirs(null);
            for (int i = 0; i < ds.length; i++) {
                File d = ds[i]; if (d == null) continue;
                String p = d.getPath(); int at = p.indexOf("/Android/");
                if (at <= 0) continue;
                put(out, new File(p.substring(0, at)), i > 0, null);
            }
        } catch (Exception e) { Log.w("MKCinema", "lan volumes", e); }
        JSONArray a = new JSONArray();
        for (JSONObject o : out.values()) a.put(o);
        return a.toString();
    }

    private static void put(Map<String, JSONObject> out, File d, boolean removable, String name) throws Exception {
        String p = d.getPath();
        if (out.containsKey(p)) return;
        long free = -1, total = -1;
        try { StatFs st = new StatFs(p); free = st.getAvailableBytes(); total = st.getTotalBytes(); } catch (Exception ignored) { }
        JSONObject o = new JSONObject().put("path", p).put("removable", removable).put("free", free).put("total", total).put("readable", d.canRead());
        if (name != null) o.put("name", name);
        out.put(p, o);
    }

    /** A NAS typed by name ("diskstation", "nas.local"): Android's own resolver knows the home network's names, the
     *  helper's built-in one doesn't. Returns the address, or the name unchanged. */
    static String resolve(String host) {
        if (host == null) return "";
        String h = host.trim();
        if (h.isEmpty() || h.matches("[0-9.]+") || h.contains(":")) return h;
        final ArrayBlockingQueue<String> q = new ArrayBlockingQueue<>(1);
        Thread t = new Thread(() -> { try { q.offer(InetAddress.getByName(h).getHostAddress()); } catch (Exception e) { q.offer(h); } }, "mklan-dns");
        t.setDaemon(true); t.start();
        try { String r = q.poll(6, TimeUnit.SECONDS); return r == null ? h : r; } catch (InterruptedException e) { return h; }
    }
}
