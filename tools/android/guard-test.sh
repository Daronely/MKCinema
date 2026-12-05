#!/usr/bin/env bash
# Android request filter + pop-up guard (1.19.6) on the emulator: opens MKCinema's privacy page in the app and runs
# guard-test.py through WebView debugging. Needs a debuggable build installed. Used by .github/workflows/android-player.yml.
set -uo pipefail
OUT=${OUT:-out}; P=9334; D=$(dirname "$0"); mkdir -p "$OUT"
A() { timeout 60 adb "$@"; }
timeout 120 pip install -q websocket-client > /dev/null 2>&1 || true
A shell am force-stop com.mkcinema.app; A logcat -c
A shell am start -a android.intent.action.VIEW -d https://mkcinema.pages.dev/privacy.html -n com.mkcinema.app/.MainActivity > /dev/null; sleep 15
pid=$(A shell pidof com.mkcinema.app | tr -d '\r'); A forward --remove-all; A forward tcp:$P localabstract:webview_devtools_remote_$pid > /dev/null
timeout 180 python3 "$D/guard-test.py" $P | tee "$OUT/guard-test.txt"; rc=${PIPESTATUS[0]}
A logcat -d -s MKCFilter:* > "$OUT/guard-logcat.txt" || true; cat "$OUT/guard-logcat.txt" | tail -20
A exec-out screencap -p > "$OUT/guard-test.png" || true
# 2 = no network on the emulator: reported, not a failure of the app
[ "$rc" = 2 ] && exit 0; exit "$rc"
