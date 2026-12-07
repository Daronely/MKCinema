package com.mkcinema.app;

import java.nio.ByteBuffer;

/** 1.20.0: Dolby Vision profile 7 to profile 8.1, on the device, while the film plays. Profile 7 (UHD Blu-ray remuxes)
    carries an HDR10 base layer, an enhancement layer and the Dolby Vision metadata (the RPU) in one HEVC stream. Most
    TVs and streaming boxes with Dolby Vision only decode profile 8.1: the same HDR10 base layer with an RPU and no
    enhancement layer. So each picture is rewritten before it reaches the decoder: the enhancement layer is dropped
    (HEVC NAL type 63) and the RPU (NAL type 62) is rewritten as a profile 8.1 RPU. The video itself is never decoded or
    re-encoded here; only a few hundred bytes of metadata per picture change.

    The RPU rewrite follows the "mode 2" conversion of dovi_tool (github.com/quietvoid/dovi_tool, MIT License,
    Copyright (c) quietvoid): the header says "no residual", the NLQ (enhancement layer) parameters are removed, the
    colour matrices become the profile 8.1 ones, and with a full enhancement layer (FEL) the reshaping curves become
    no-ops, since they were made for the base layer plus the enhancement layer together. A minimal enhancement layer
    (MEL) keeps its curves. The display metadata (L1, L2, L5, L6, CM v4.0 levels...) is copied bit for bit.

    Anything this code does not recognise is left exactly as it was. */
final class DvRpu {
    private DvRpu() { }

    // ---- per picture (Annex B: 00 00 01 / 00 00 00 01 start codes, which Media3's MKV and MP4 readers write) ----

    /** reusable buffers for one decoder thread */
    static final class Rewriter {
        byte[] in = new byte[0], out = new byte[0];
        int[] at = new int[256];
        /** pictures whose RPU was rewritten / left as it was / layers dropped (for the play log) */
        long converted, kept, elDropped;

        /** rewrites one sample in place (position 0 to limit). Returns false when nothing had to change or the result
            would not fit, and then the buffer is untouched. */
        boolean rewrite(ByteBuffer b) {
            if (b == null) return false;
            int n = b.limit() - b.position(), p0 = b.position();
            if (n < 6) return false;
            if (in.length < n) in = new byte[Math.max(n, in.length * 3 / 2)];
            b.duplicate().get(in, 0, n);
            int len = rewrite(in, n);
            if (len < 0 || len > b.capacity() - p0) return false;
            ByteBuffer d = b.duplicate(); d.clear(); d.position(p0); d.put(out, 0, len);
            b.limit(p0 + len);
            return true;
        }

        /** rewrites in[0..n) into out; returns the new length, or -1 when there is nothing to change */
        int rewrite(byte[] in, int n) {
            // find the NAL units: at[2k] = first byte of the NAL header, at[2k+1] = end (exclusive, before the next start code)
            int cnt = 0; boolean touch = false;
            int i = 0, start = -1;
            while (i + 2 < n) {
                if (in[i + 2] > 1) { i += 3; continue; }
                if (in[i] == 0 && in[i + 1] == 0 && in[i + 2] == 1) {
                    if (start >= 0) cnt = add(cnt, start, i > 0 && in[i - 1] == 0 ? i - 1 : i);
                    start = i + 3; i += 3;
                    if (start < n) { int t = (in[start] >> 1) & 0x3F; if (t == 62 || t == 63) touch = true; }
                } else i++;
            }
            if (start < 0) return -1; // not Annex B: leave it
            cnt = add(cnt, start, n);
            if (!touch) return -1;
            if (out.length < n + 1024) out = new byte[n + 1024];
            int o = 0;
            for (int k = 0; k < cnt; k++) {
                int s = at[2 * k], e = at[2 * k + 1];
                if (e <= s) continue;
                int t = (in[s] >> 1) & 0x3F;
                if (t == 63) { elDropped++; continue; }           // enhancement layer: not sent to the decoder
                byte[] nal = null;
                if (t == 62) { nal = to81(in, s, e); if (nal == null) kept++; else converted++; }
                int len = nal != null ? nal.length : e - s;
                if (o + 4 + len > out.length) { byte[] x = new byte[(o + 4 + len) * 3 / 2]; System.arraycopy(out, 0, x, 0, o); out = x; }
                out[o++] = 0; out[o++] = 0; out[o++] = 0; out[o++] = 1;
                if (nal != null) System.arraycopy(nal, 0, out, o, len); else System.arraycopy(in, s, out, o, len);
                o += len;
            }
            return o;
        }

        int add(int cnt, int s, int e) {
            if (2 * cnt + 2 > at.length) { int[] x = new int[at.length * 2]; System.arraycopy(at, 0, x, 0, at.length); at = x; }
            at[2 * cnt] = s; at[2 * cnt + 1] = e; return cnt + 1;
        }
    }

    // ---- one RPU ----

    /** nal[s..e) is a whole UNSPEC62 NAL unit starting with its 2-byte header (7C 01). Returns the profile 8.1 NAL unit
        (header included, emulation prevention added), or null to keep the original (not profile 7, or not understood). */
    static byte[] to81(byte[] nal, int s, int e) {
        try {
            if (e - s < 9 || (nal[s] & 0xFF) != 0x7C || (nal[s + 1] & 0xFF) != 0x01) return null;
            byte[] rbsp = unescape(nal, s + 2, e);
            int end = rbsp.length;
            while (end > 0 && rbsp[end - 1] == 0) end--;       // trailing_zero_8bits
            if (end < 7 || (rbsp[end - 1] & 0xFF) != 0x80 || (rbsp[0] & 0xFF) != 25) return null;
            int crcAt = end - 5;
            if (crc32(rbsp, 1, crcAt) != (int) readU32(rbsp, crcAt)) return null;
            byte[] body = convert(rbsp, crcAt);
            if (body == null) return null;
            byte[] esc = escape(body, 0, body.length);
            byte[] r = new byte[esc.length + 2];
            r[0] = 0x7C; r[1] = 0x01;
            System.arraycopy(esc, 0, r, 2, esc.length);
            return r;
        } catch (RuntimeException x) { return null; }
    }

    /** rbsp[0..crcAt) is the RPU from the 0x19 prefix up to the CRC. Returns prefix..CRC..0x80 for profile 8.1. */
    static byte[] convert(byte[] rbsp, int crcAt) {
        Bits r = new Bits(rbsp, crcAt + 5); W w = new W();
        if (r.u(8) != 25) return null;
        w.u(25, 8);

        // ---- rpu_data_header ----
        int rpuType = r.u(6); if (rpuType != 2) return null;
        int rpuFormat = r.u(11);
        int vdrRpuProfile = r.u(4), vdrRpuLevel = r.u(4);
        boolean seqInfo = r.bit();
        if (!seqInfo || (rpuFormat & 0x700) != 0 || vdrRpuProfile != 1 || vdrRpuLevel != 0) return null; // only profile 7 is converted
        boolean chromaExplicit = r.bit();
        int coefType = r.u(2);
        long log2Denom = 0;
        if (coefType == 0) log2Denom = r.ue();
        if (coefType != 0 || log2Denom > 23) return null;   // fixed-point coefficients only (what every disc uses)
        int denomLen = (int) log2Denom;
        int normIdc = r.u(2);
        boolean blFull = r.bit();
        long blDepthM8 = r.ue(), elDepthRaw = r.ue(), vdrDepthM8 = r.ue();
        boolean spatial = r.bit();
        int reserved3 = r.u(3);
        boolean elSpatial = r.bit(), disableResidual = r.bit();
        boolean dmPresent = r.bit(), usePrev = r.bit();
        long prevId = usePrev ? r.ue() : 0;
        // profile 7 = enhancement layer with residual and a 12-bit VDR (dovi_tool get_dovi_profile)
        if (!(elSpatial && !disableResidual && vdrDepthM8 == 4)) return null;
        if (blDepthM8 != 2 || (elDepthRaw & 0xFF) != 2) return null;
        int blDepth = (int) blDepthM8 + 8, elDepth = (int) (elDepthRaw & 0xFF) + 8;

        w.u(rpuType, 6); w.u(rpuFormat, 11); w.u(vdrRpuProfile, 4); w.u(vdrRpuLevel, 4); w.bit(true);
        w.bit(chromaExplicit); w.u(coefType, 2); w.ue(log2Denom); w.u(normIdc, 2); w.bit(blFull);
        w.ue(blDepthM8); w.ue(elDepthRaw); w.ue(vdrDepthM8); w.bit(spatial); w.u(reserved3, 3);
        w.bit(false); w.bit(true);                       // el_spatial_resampling_filter_flag = 0, disable_residual_flag = 1: profile 8.1
        w.bit(dmPresent); w.bit(usePrev);
        if (usePrev) w.ue(prevId);

        // ---- rpu_data_mapping ----
        if (!usePrev) {
            long rpuId = r.ue(), mapCs = r.ue(), mapChroma = r.ue();
            int pivStart = r.pos;
            int[] pieces = new int[3];
            for (int c = 0; c < 3; c++) {
                long np = r.ue(); if (np >= 8) return null;
                pieces[c] = (int) np + 1;
                r.skip((int) (np + 2) * blDepth);
            }
            int pivEnd = r.pos;
            r.u(3); r.skip(2 * blDepth);                  // nlq_method_idc + nlq_pred_pivot_value: dropped
            r.ue(); r.ue();                               // num_x/y_partitions_minus1: written as 0
            int parStart = r.pos;
            for (int c = 0; c < 3; c++) for (int p = 0; p < pieces[c]; p++) {
                long idc = r.ue();
                if (idc == 0) {                           // polynomial
                    long ord = r.ue(); if (ord > 1) return null;
                    if (ord == 0 && r.bit()) return null; // linear interpolation: no known file uses it
                    for (int j = 0; j < ord + 2; j++) { r.se(); r.skip(denomLen); }
                } else if (idc == 1) {                    // MMR
                    int ord = r.u(2); if (ord > 2) return null;
                    r.se(); r.skip(denomLen);
                    for (int j = 0; j < (ord + 1) * 7; j++) { r.se(); r.skip(denomLen); }
                } else return null;
            }
            int parEnd = r.pos;
            // rpu_data_nlq: MEL (all neutral) keeps the curves, FEL gets no-op curves
            boolean mel = true;
            for (int c = 0; c < 3; c++) {
                if (r.u(elDepth) != 0) mel = false;
                if (r.ue() != 1) mel = false;
                if (r.var(denomLen) != 0) mel = false;
                if (r.ue() != 0) mel = false; if (r.var(denomLen) != 0) mel = false;
                if (r.ue() != 0) mel = false; if (r.var(denomLen) != 0) mel = false;
            }
            w.ue(rpuId); w.ue(mapCs); w.ue(mapChroma);
            if (mel) w.copy(r, pivStart, pivEnd);
            else for (int c = 0; c < 3; c++) { w.ue(0); w.u(0, blDepth); w.u((1 << blDepth) - 1, blDepth); }
            w.ue(0); w.ue(0);
            if (mel) w.copy(r, parStart, parEnd);
            else for (int c = 0; c < 3; c++) {          // y = 0 + 1 * x
                w.ue(0); w.ue(0); w.bit(false);
                w.se(0); w.u(0, denomLen); w.se(1); w.u(0, denomLen);
            }
        }

        // ---- vdr_dm_data ----
        if (dmPresent) {
            boolean compressed = reserved3 == 1;
            w.ue(r.ue()); w.ue(r.ue()); w.ue(r.ue());   // affected / current dm metadata id, scene_refresh_flag
            if (!compressed) {
                r.skip(9 * 16 + 3 * 32 + 9 * 16);
                for (int v : YCC_TO_RGB) w.u(v & 0xFFFF, 16);
                for (long v : YCC_OFFSETS) w.u(v, 32);
                for (int v : RGB_TO_LMS) w.u(v & 0xFFFF, 16);
                int a = r.pos; r.skip(16 + 16 + 16 + 32 + 5); w.copy(r, a, r.pos);  // signal_eotf..signal_bit_depth
                r.u(2); w.u(0, 2);                                                  // signal_color_space = 0
                a = r.pos; r.skip(2 + 2 + 12 + 12 + 10); w.copy(r, a, r.pos);       // chroma format .. source_diagonal
            }
            dmBlocks(r, w);                                   // CM v2.9 levels
            if (r.left() >= 56) dmBlocks(r, w);               // CM v4.0 levels
        }
        // rpu_alignment_zero_bit, then anything between the metadata and the CRC is kept as it was
        r.align(); w.align();
        int a = r.pos, b = crcAt * 8;
        if (b < a) return null;
        w.copy(r, a, b);
        w.align();
        byte[] body = w.bytes();
        int crc = crc32(body, 1, body.length);
        byte[] outB = new byte[body.length + 5];
        System.arraycopy(body, 0, outB, 0, body.length);
        outB[body.length] = (byte) (crc >>> 24); outB[body.length + 1] = (byte) (crc >>> 16);
        outB[body.length + 2] = (byte) (crc >>> 8); outB[body.length + 3] = (byte) crc; outB[body.length + 4] = (byte) 0x80;
        return outB;
    }

    /** one DM data block list (num_ext_blocks, alignment, then each block: length, level, length bytes), copied */
    static void dmBlocks(Bits r, W w) {
        long nb = r.ue(); if (nb > 64) throw new IllegalStateException("blocks");
        w.ue(nb);
        r.align(); w.align();   // dm_alignment_zero_bit, also when there are no blocks
        for (long k = 0; k < nb; k++) {
            long len = r.ue(); if (len > 4096) throw new IllegalStateException("block");
            int lvl = r.u(8);
            w.ue(len); w.u(lvl, 8);
            int a = r.pos; r.skip((int) len * 8); w.copy(r, a, r.pos);
        }
    }

    static final int[] YCC_TO_RGB = { 9574, 0, 13802, 9574, -1540, -5348, 9574, 17610, 0 };
    static final long[] YCC_OFFSETS = { 16777216L, 134217728L, 134217728L };
    static final int[] RGB_TO_LMS = { 7222, 8771, 390, 2654, 12430, 1300, 0, 422, 15962 };

    // ---- bits ----

    static final class Bits {
        final byte[] d; final int lim; int pos;
        Bits(byte[] d, int bytes) { this.d = d; this.lim = bytes * 8; }
        boolean bit() { if (pos >= lim) throw new IllegalStateException("eof"); boolean b = ((d[pos >> 3] >> (7 - (pos & 7))) & 1) != 0; pos++; return b; }
        int u(int n) { int v = 0; for (int i = 0; i < n; i++) v = (v << 1) | (bit() ? 1 : 0); return v; }
        long var(int n) { long v = 0; for (int i = 0; i < n; i++) v = (v << 1) | (bit() ? 1 : 0); return v; }
        long ue() { int z = 0; while (!bit()) { if (++z > 31) throw new IllegalStateException("ue"); } return ((1L << z) - 1) + var(z); }
        long se() { long k = ue(); return (k & 1) != 0 ? (k + 1) / 2 : -(k / 2); }
        void skip(int n) { if (n < 0 || pos + n > lim) throw new IllegalStateException("eof"); pos += n; }
        void align() { while ((pos & 7) != 0) { if (bit()) throw new IllegalStateException("align"); } }
        int left() { return lim - pos; }
    }

    static final class W {
        byte[] d = new byte[512]; int pos;
        void bit(boolean b) {
            if ((pos >> 3) >= d.length) { byte[] x = new byte[d.length * 2]; System.arraycopy(d, 0, x, 0, d.length); d = x; }
            if (b) d[pos >> 3] |= (byte) (1 << (7 - (pos & 7)));
            pos++;
        }
        void u(long v, int n) { for (int i = n - 1; i >= 0; i--) bit(((v >>> i) & 1) != 0); }
        void ue(long v) { long x = v + 1; int len = 63 - Long.numberOfLeadingZeros(x); for (int i = 0; i < len; i++) bit(false); u(x, len + 1); }
        void se(long v) { ue(v > 0 ? 2 * v - 1 : -2 * v); }
        void align() { while ((pos & 7) != 0) bit(false); }
        void copy(Bits r, int from, int to) { for (int p = from; p < to; p++) bit(((r.d[p >> 3] >> (7 - (p & 7))) & 1) != 0); }
        byte[] bytes() { byte[] x = new byte[pos >> 3]; System.arraycopy(d, 0, x, 0, x.length); return x; }
    }

    // ---- helpers ----

    static byte[] unescape(byte[] d, int s, int e) {
        byte[] o = new byte[e - s]; int n = 0, zeros = 0;
        for (int i = s; i < e; i++) {
            int b = d[i] & 0xFF;
            if (zeros >= 2 && b == 3) { zeros = 0; continue; }
            o[n++] = (byte) b; zeros = b == 0 ? zeros + 1 : 0;
        }
        byte[] r = new byte[n]; System.arraycopy(o, 0, r, 0, n); return r;
    }

    static byte[] escape(byte[] d, int s, int e) {
        byte[] o = new byte[(e - s) * 3 / 2 + 4]; int n = 0, zeros = 0;
        for (int i = s; i < e; i++) {
            int b = d[i] & 0xFF;
            if (zeros >= 2 && b <= 3) { o[n++] = 3; zeros = 0; }
            o[n++] = (byte) b; zeros = b == 0 ? zeros + 1 : 0;
        }
        byte[] r = new byte[n]; System.arraycopy(o, 0, r, 0, n); return r;
    }

    static long readU32(byte[] d, int i) { return ((d[i] & 0xFFL) << 24) | ((d[i + 1] & 0xFFL) << 16) | ((d[i + 2] & 0xFFL) << 8) | (d[i + 3] & 0xFFL); }

    /** CRC-32/MPEG-2 (poly 0x04C11DB7, init all ones, no reflection, no final xor) */
    static final int[] CRC = new int[256];
    static {
        for (int i = 0; i < 256; i++) { int c = i << 24; for (int k = 0; k < 8; k++) c = (c & 0x80000000) != 0 ? (c << 1) ^ 0x04C11DB7 : c << 1; CRC[i] = c; }
    }
    static int crc32(byte[] d, int s, int e) { int c = 0xFFFFFFFF; for (int i = s; i < e; i++) c = (c << 8) ^ CRC[((c >>> 24) ^ d[i]) & 0xFF]; return c; }
}
