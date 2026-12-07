package com.mkcinema.app;

import android.content.Context;
import android.media.MediaCodecInfo.CodecProfileLevel;
import android.os.Build;
import android.util.Pair;
import android.view.Display;
import android.hardware.display.DisplayManager;
import androidx.media3.common.Format;
import androidx.media3.common.MimeTypes;
import androidx.media3.decoder.DecoderInputBuffer;
import androidx.media3.exoplayer.DecoderReuseEvaluation;
import androidx.media3.exoplayer.ExoPlaybackException;
import androidx.media3.exoplayer.FormatHolder;
import androidx.media3.exoplayer.mediacodec.MediaCodecInfo;
import androidx.media3.exoplayer.mediacodec.MediaCodecSelector;
import androidx.media3.exoplayer.mediacodec.MediaCodecUtil;
import androidx.media3.exoplayer.video.MediaCodecVideoRenderer;
import java.util.List;

/** 1.9.0: Dolby Vision profile 7 (the UHD Blu-ray kind) on TVs without it. Its base layer is ordinary HDR10 HEVC, but
    Media3 won't hand profile 7 to a plain HEVC decoder, so those files failed on most TVs. This video renderer
    relabels a profile 7 track as HEVC when no Dolby Vision decoder here can play it, or the screen can't show
    Dolby Vision: the TV then plays the HDR10 picture and skips the Dolby Vision layer. TVs that do support
    profile 7 (Shield, for example) keep real Dolby Vision.
    1.20.0: TVs whose Dolby Vision decoder takes profile 8 but not 7 (most of them) now show Dolby Vision too: the track
    is labelled profile 8.1 and every picture is rewritten on its way to the decoder (DvRpu: the enhancement layer is
    left out and the Dolby Vision metadata becomes profile 8.1 metadata). The picture is the HDR10 base layer with the
    film's Dolby Vision metadata, which is what a profile 8.1 copy of the same film gives. Off with allow81 = false
    (PlayerActivity: the page's switch, or after the TV's decoder failed on a converted film). */
final class DvFallback extends MediaCodecVideoRenderer {
    static final String TAG = "MKCinema";
    final Context ctx;
    /** the last decision, so the decoder list is read once per file and not on every format check */
    Format lastIn, lastOut;
    /** true once a file played this way, so the player can say so */
    static volatile boolean used;
    /** 1.20.0: profile 7 to 8.1 allowed on this film / the current film is being converted / pictures rewritten */
    final boolean allow81;
    static volatile boolean converted;
    boolean converting;
    final DvRpu.Rewriter rw = new DvRpu.Rewriter();

    DvFallback(Context ctx, boolean allow81, Builder b) { super(b); this.ctx = ctx; this.allow81 = allow81; }

    @Override protected int supportsFormat(MediaCodecSelector sel, Format f) throws MediaCodecUtil.DecoderQueryException {
        return super.supportsFormat(sel, map(f));
    }

    @Override protected List<MediaCodecInfo> getDecoderInfos(MediaCodecSelector sel, Format f, boolean secure) throws MediaCodecUtil.DecoderQueryException {
        return super.getDecoderInfos(sel, map(f), secure);
    }

    @Override protected DecoderReuseEvaluation onInputFormatChanged(FormatHolder fh) throws ExoPlaybackException {
        Format f = fh.format, m = map(f);
        boolean conv = m != f && MimeTypes.VIDEO_DOLBY_VISION.equals(m.sampleMimeType);
        if (conv && !converting) { converted = true; android.util.Log.i(TAG, "Dolby Vision profile 7: shown as profile 8.1 (" + m.codecs + ")"); }
        else if (m != f && !conv) { used = true; android.util.Log.i(TAG, "Dolby Vision profile 7: playing the HDR10 base layer"); }
        converting = conv;
        if (m != f) fh.format = m;
        return super.onInputFormatChanged(fh);
    }

    /** 1.20.0: each picture of a converted film, just before it goes to the decoder (Annex B, position 0 to limit) */
    @Override protected void onQueueInputBuffer(DecoderInputBuffer buffer) throws ExoPlaybackException {
        if (converting && buffer.data != null && !buffer.isEncrypted()) {
            try { rw.rewrite(buffer.data); }
            catch (Throwable t) { converting = false; android.util.Log.w(TAG, "Dolby Vision 8.1 rewrite stopped: " + t); }
        }
        super.onQueueInputBuffer(buffer);
    }

    @Override protected void onDisabled() {
        if (rw.converted + rw.kept > 0) android.util.Log.i(TAG, "Dolby Vision 8.1: " + rw.converted + " pictures converted, " + rw.kept + " kept, " + rw.elDropped + " enhancement layer parts left out");
        super.onDisabled();
    }

    Format map(Format f) {
        if (f == null || !MimeTypes.VIDEO_DOLBY_VISION.equals(f.sampleMimeType)) return f;
        if (f == lastIn) return lastOut;
        Format out = f;
        try {
            Pair<Integer, Integer> pl = MediaCodecUtil.getCodecProfileAndLevel(f);
            if (pl != null && pl.first == CodecProfileLevel.DolbyVisionProfileDvheDtb && !realDv(f)) {
                Format p8 = allow81 ? as81(f) : null;
                if (p8 != null && dvScreen(ctx) && dvDecoder(p8)) out = p8;
                // codecs left empty: Media3 then treats the profile as supported and lets the HEVC decoder try,
                // and the decoder still reads the HDR10 colour details from the stream itself
                else out = f.buildUpon().setSampleMimeType(MimeTypes.VIDEO_H265).setCodecs(null).build();
            }
        } catch (Throwable ignored) { }
        lastIn = f; lastOut = out;
        return out;
    }

    /** a Dolby Vision decoder that takes this profile, on a screen that shows Dolby Vision */
    boolean realDv(Format f) { return dvScreen(ctx) && dvDecoder(f); }

    /** the screen shows Dolby Vision (true where Android can't say, as before) */
    static boolean dvScreen(Context ctx) {
        if (Build.VERSION.SDK_INT >= 24) {
            try {
                DisplayManager dm = (DisplayManager) ctx.getSystemService(Context.DISPLAY_SERVICE);
                Display d = dm == null ? null : dm.getDisplay(Display.DEFAULT_DISPLAY);
                Display.HdrCapabilities caps = d == null ? null : d.getHdrCapabilities();
                boolean dv = false;
                if (caps != null) for (int t : caps.getSupportedHdrTypes()) if (t == Display.HdrCapabilities.HDR_TYPE_DOLBY_VISION) dv = true;
                if (!dv) return false;
            } catch (Throwable ignored) { }
        }
        return true;
    }

    /** a Dolby Vision decoder here takes this format */
    static boolean dvDecoder(Format f) {
        try {
            for (MediaCodecInfo i : MediaCodecUtil.getDecoderInfos(MimeTypes.VIDEO_DOLBY_VISION, false, false))
                if (i.isFormatFunctionallySupported(f)) return true;
        } catch (Throwable ignored) { }
        return false;
    }

    /** 1.20.0: the same track labelled profile 8 (dvhe.07.LL -> dvhe.08.LL, same level); null when the label isn't that */
    static Format as81(Format f) {
        String c = f.codecs;
        if (c == null || !c.matches("(dvhe|dvh1)\\.07\\.\\d\\d")) return null;
        return f.buildUpon().setCodecs(c.substring(0, 5) + "08" + c.substring(7)).build();
    }

    /** 1.20.0 (for the page): {"screen":..,"p5":..,"p7":..,"p8":..} = this TV shows Dolby Vision and has a decoder for
        profile 5, 7 and 8 (level 06, 4K at 24 fps). Profile 7 films convert to 8.1 when "p8" is true and "p7" false. */
    static String caps(Context c) {
        StringBuilder sb = new StringBuilder("{\"screen\":").append(dvScreen(c));
        for (String p : new String[] { "05", "07", "08" }) {
            Format f = new Format.Builder().setSampleMimeType(MimeTypes.VIDEO_DOLBY_VISION).setCodecs("dvhe." + p + ".06").setWidth(3840).setHeight(2160).setFrameRate(24).build();
            sb.append(",\"p").append(p.charAt(1)).append("\":").append(dvDecoder(f));
        }
        return sb.append('}').toString();
    }

}
