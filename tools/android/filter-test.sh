#!/bin/sh
# Tests the request filter (android/.../Filter.java with blocklist/blocklist.txt and blocklist/keep.txt) with plain
# Java, no Android SDK needed. Also prints how long the list takes to read and how much memory it keeps.
set -e
cd "$(dirname "$0")/../.."
OUT=$(mktemp -d)
javac -d "$OUT" android/src/com/mkcinema/app/Filter.java tools/android/FilterTest.java
java -cp "$OUT" com.mkcinema.app.FilterTest blocklist/blocklist.txt blocklist/keep.txt
rm -rf "$OUT"
