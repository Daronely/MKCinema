#!/bin/sh
# Builds mkcinema_1.1_<arch>.deb and mkcinema-1.1-linux-<x86_64|arm64>.tar.gz for the machine it runs on (x86-64 PCs,
# or 64-bit ARM such as a Raspberry Pi 4 or 5). Build on that kind of machine: the C part links the local WebKitGTK.
# Needs gcc, libwebkit2gtk-4.1-dev (2.40 or newer), python3-pil, dpkg-deb and Go 1.24+ (for the torrent engine, built
# from the Windows app's p2p code).
# The blocked-domain list comes from ../blocklist (tools/blocklist/webkit_rules.py; python3 only, no packages).
set -e
cd "$(dirname "$0")"; SRC=$PWD; OUT=${OUT:-$SRC/build}; V=1.1
ARCH=${ARCH:-$(dpkg --print-architecture)}
case $ARCH in
  amd64) TARCH=x86_64 ;;
  arm64) TARCH=arm64 ;;
  *) echo "package.sh: $ARCH is not supported (amd64 or arm64)"; exit 1 ;;
esac
GOSRC=${GOSRC:-$(cd "$SRC/.." && if [ -d mkcinema-windows ]; then echo "$PWD/mkcinema-windows"; else echo "$PWD/windows"; fi)}
rm -rf "$OUT"; mkdir -p "$OUT"
gcc -O2 -Wall -o "$OUT/mkcinema" mkcinema.c $(pkg-config --cflags --libs webkit2gtk-4.1); strip "$OUT/mkcinema"
# the blocked-domain list as WebKit content rule lists (compiled by the app on its first start; see mkcinema.c)
python3 -I "$SRC/../tools/blocklist/webkit_rules.py" "$OUT/rules"
# the torrent engine (only downloads, never uploads; see mkcinema.c)
(cd "$GOSRC" && GOOS=linux GOARCH=$ARCH CGO_ENABLED=0 go build -trimpath -ldflags "-s -w" -o "$OUT/mkp2p" ./cmd/mkp2p)
D=$OUT/deb; mkdir -p $D/DEBIAN $D/usr/bin $D/usr/lib/mkcinema $D/usr/share/applications
install -m755 "$OUT/mkcinema" $D/usr/bin/mkcinema; install -m755 "$OUT/mkp2p" $D/usr/lib/mkcinema/mkp2p; install -m644 mkcinema.desktop $D/usr/share/applications/
mkdir -p $D/usr/lib/mkcinema/rules; install -m644 "$OUT"/rules/* $D/usr/lib/mkcinema/rules/
for s in 48 64 128 256 512; do mkdir -p $D/usr/share/icons/hicolor/${s}x${s}/apps
  python3 -c "from PIL import Image;Image.open('$SRC/icon-512.png').resize(($s,$s),Image.LANCZOS).save('$D/usr/share/icons/hicolor/${s}x${s}/apps/mkcinema.png')"; done
cat > $D/DEBIAN/control <<C
Package: mkcinema
Version: $V
Section: video
Priority: optional
Architecture: $ARCH
Depends: libwebkit2gtk-4.1-0 (>= 2.40), libgtk-3-0
Maintainer: MKCinema <noreply@mkcinema.pages.dev>
Homepage: https://mkcinema-site.pages.dev
Description: Your Stremio addons in a premium cinema
 MKCinema in its own window, with your library, addons and sign-in kept between sessions.
 Includes an optional torrent engine (off until turned on in Settings) that only downloads.
C
dpkg-deb --root-owner-group --build $D "$OUT/mkcinema_${V}_${ARCH}.deb" >/dev/null
T=$OUT/mkcinema-$V; mkdir -p $T; cp "$OUT/mkcinema" "$OUT/mkp2p" mkcinema.desktop $T/; cp -r "$OUT/rules" $T/; cp $D/usr/share/icons/hicolor/512x512/apps/mkcinema.png $T/
cat > $T/install.sh <<'I'
#!/bin/sh
# Installs MKCinema for this user (no sudo). Needs WebKitGTK 4.1: sudo apt install libwebkit2gtk-4.1-0, or sudo dnf install webkit2gtk4.1
set -e; cd "$(dirname "$0")"
mkdir -p ~/.local/bin ~/.local/lib/mkcinema ~/.local/share/applications ~/.local/share/icons/hicolor/512x512/apps
install -m755 mkcinema ~/.local/bin/mkcinema
install -m755 mkp2p ~/.local/lib/mkcinema/mkp2p
rm -rf ~/.local/lib/mkcinema/rules; cp -r rules ~/.local/lib/mkcinema/rules
install -m644 mkcinema.png ~/.local/share/icons/hicolor/512x512/apps/mkcinema.png
sed "s|^Exec=mkcinema|Exec=$HOME/.local/bin/mkcinema|" mkcinema.desktop > ~/.local/share/applications/mkcinema.desktop
echo "MKCinema installed. Find it in your app menu, or run ~/.local/bin/mkcinema"
I
chmod 755 $T/install.sh $T/mkcinema $T/mkp2p
tar -C "$OUT" -czf "$OUT/mkcinema-$V-linux-$TARCH.tar.gz" mkcinema-$V
ls -la "$OUT"/*.deb "$OUT"/*.tar.gz
