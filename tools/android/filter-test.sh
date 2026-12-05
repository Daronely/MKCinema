#!/bin/sh
# Tests the Android app's request filter (Filter.java + assets/blocklist.txt) with plain Java, no Android SDK needed.
set -e
cd "$(dirname "$0")/../.."
OUT=$(mktemp -d)
javac -d "$OUT" android/src/com/mkcinema/app/Filter.java tools/android/FilterTest.java
java -cp "$OUT" com.mkcinema.app.FilterTest android/assets/blocklist.txt
rm -rf "$OUT"
