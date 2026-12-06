#!/bin/sh
# Tests the Dolby Vision profile 7 to 8.1 conversion (android/.../DvRpu.java) with plain Java, no Android SDK needed.
set -e
cd "$(dirname "$0")/../.."
OUT=$(mktemp -d)
javac -d "$OUT" android/src/com/mkcinema/app/DvRpu.java tools/android/DvRpuTest.java
java -cp "$OUT" com.mkcinema.app.DvRpuTest
rm -rf "$OUT"
