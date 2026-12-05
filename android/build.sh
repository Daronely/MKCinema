#!/bin/sh
# Builds MKCinema.apk. Needs the Android SDK (build-tools 35, platform 35) at $SDK and the signing key in keystore/.
set -e
cd "$(dirname "$0")"
SDK=${SDK:-$ANDROID_HOME}; BT=$SDK/build-tools/35.0.0; JAR=$SDK/platforms/android-35/android.jar
# 1.17.5: the version the app reports (MainActivity.VER) must match the manifest, or updates loop
MV=$(sed -n 's/.*android:versionName="\([^"]*\)".*/\1/p' AndroidManifest.xml | head -1)
grep -q "static final String VER = \"$MV\";" src/com/mkcinema/app/MainActivity.java || { echo "MainActivity.VER does not match versionName $MV" >&2; exit 1; }
OUT=${OUT:-build}; rm -rf $OUT; mkdir -p $OUT/c $OUT/classes $OUT/dex
# 1.19.6: the request filter's list comes from blocklist/ (tools/blocklist/update.py builds it)
cp ../blocklist/blocklist.txt assets/blocklist.txt
$BT/aapt2 compile --dir res -o $OUT/c/res.zip
# 1.15.0: DEBUG_APK=1 (the emulator test only, never a release) makes a debuggable build so the test can drive the page
$BT/aapt2 link -I $JAR --manifest AndroidManifest.xml -o $OUT/base.apk $OUT/c/res.zip --auto-add-overlay -A assets ${DEBUG_APK:+--debug-mode}
# 1.7.0: ExoPlayer (Media3) and Guava jars in libs/ (libs/fetch.sh downloads them)
# 1.8.1: androidx.webkit (bridge key reaches only MKCinema's own pages, see MainActivity.bridgeJs)
[ -f libs/media3-exoplayer-1.8.0.jar ] && [ -f libs/webrtc-144.7559.15.jar ] && [ -f libs/webkit-1.12.1.jar ] && [ -f libs/ass-media-0.4.0.jar ] && [ -f libs/ass-jni/arm64-v8a/libass.so ] && [ -f libs/mpv-jni/arm64-v8a/libmpv.so ] || sh libs/fetch.sh
LIBS=$(ls libs/*.jar | tr '\n' ':')
javac -source 11 -target 11 -nowarn -cp $JAR:$LIBS -d $OUT/classes $(find src -name '*.java')
$BT/d8 --release --min-api 24 --lib $JAR --output $OUT/dex $(find $OUT/classes -name '*.class') libs/*.jar
cp $OUT/base.apk $OUT/unsigned.apk; (cd $OUT/dex && zip -q ../unsigned.apk classes*.dex)
# 1.3.0: torrent engine binaries (built from windows/cmd/mkp2p, see jniLibs/README.md), stored as lib/<abi>/libmkp2p.so
# 1.9.1: camera permission for party cameras (no new libraries)
# 1.9.0: libass (libs/ass-jni, from libs/fetch.sh) for styled ASS/SSA subtitles in the TV player
mkdir -p $OUT/lib
if [ -d jniLibs ]; then cp -r jniLibs/* $OUT/lib/ && rm -f $OUT/lib/README.md; fi
if [ -d libs/ass-jni ]; then cp -r libs/ass-jni/* $OUT/lib/; fi
# 1.14.0: libmpv for MKCinema Player (libs/mpv-jni, from libs/fetch.sh); MPV_X86=1 adds x86_64 for the emulator test
if [ -d libs/mpv-jni ]; then for abi in arm64-v8a armeabi-v7a; do mkdir -p $OUT/lib/$abi && cp libs/mpv-jni/$abi/*.so $OUT/lib/$abi/; done
  [ -n "$MPV_X86" ] && mkdir -p $OUT/lib/x86_64 && cp libs/mpv-jni/x86_64/*.so $OUT/lib/x86_64/; fi
# 1.16.0: libwebrtc for screen mirroring (libs/webrtc-jni, from libs/fetch.sh)
if [ -d libs/webrtc-jni ]; then for abi in arm64-v8a armeabi-v7a; do mkdir -p $OUT/lib/$abi && cp libs/webrtc-jni/$abi/*.so $OUT/lib/$abi/; done
  [ -n "$MPV_X86" ] && mkdir -p $OUT/lib/x86_64 && cp libs/webrtc-jni/x86_64/*.so $OUT/lib/x86_64/; fi
# 1.18.0: ABIS="arm64-v8a" (or "armeabi-v7a") makes an APK for one kind of device only: about half the download.
# Unset, the APK carries both (the one the website, Downloader and older apps' updates use).
if [ -n "$ABIS" ]; then for d in $OUT/lib/*; do case " $ABIS " in *" $(basename $d) "*) ;; *) rm -rf "$d" ;; esac; done; fi
if [ -n "$(ls $OUT/lib)" ]; then (cd $OUT && zip -q -r unsigned.apk lib); fi
$BT/zipalign -f -p 4 $OUT/unsigned.apk $OUT/aligned.apk
# KS / KS_PASS (apksigner --ks-pass form, e.g. file:/path or env:VAR) can point at a key kept outside the repo
$BT/apksigner sign --ks "${KS:-keystore/mkcinema.jks}" --ks-pass "${KS_PASS:-file:keystore/password.txt}" --out $OUT/MKCinema.apk $OUT/aligned.apk
$BT/apksigner verify --print-certs $OUT/MKCinema.apk | head -3
