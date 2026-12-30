#!/usr/bin/env bash
set -euo pipefail

# Builds a signed, aligned offline Android APK for AETHERIA — Twin Worlds
# using the Android SDK command-line tools (no Maven/Gradle downloads required).
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
AND="$ROOT/android"
SDK="${ANDROID_HOME:-/opt/android-sdk}"
BUILD_TOOLS="${BUILD_TOOLS:-$SDK/build-tools/35.0.0}"
PLATFORM="$SDK/platforms/android-35/android.jar"
OUT="$AND/build"
STAGE_ASSETS="$OUT/apk_assets"
KEYSTORE="${AETHERIA_KEYSTORE:-$OUT/aetheria-debug.jks}"
KEY_PASS="${AETHERIA_KEY_PASS:-aetheria123}"
APK_OUT="${APK_OUT:-$OUT/Aetheria-Twin-Worlds-v1.0.0.apk}"

echo "==> Preparing build directories"
rm -rf "$OUT/gen" "$OUT/classes" "$OUT/dex" "$OUT/res.zip" "$STAGE_ASSETS"
mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex" "$STAGE_ASSETS/assets"

echo "==> Staging runtime web game assets (excluding docs/tools/HD sources)"
cp "$ROOT/index.html" "$STAGE_ASSETS/index.html"
cp -r "$ROOT/assets/css" "$STAGE_ASSETS/assets/css"
cp -r "$ROOT/assets/js" "$STAGE_ASSETS/assets/js"
cp -r "$ROOT/assets/maps" "$STAGE_ASSETS/assets/maps"
cp -r "$ROOT/assets/models" "$STAGE_ASSETS/assets/models"
cp -r "$ROOT/assets/textures" "$STAGE_ASSETS/assets/textures"
# Strip markdown docs from staged APK assets
find "$STAGE_ASSETS" -name '*.md' -delete

echo "    Staged asset size: $(du -sh "$STAGE_ASSETS" | cut -f1)"

echo "==> Compiling Android resources with aapt2"
"$BUILD_TOOLS/aapt2" compile --dir "$AND/res" -o "$OUT/res.zip"

echo "==> Linking manifest, resources, and assets (keeping GLB/WEBP/JSON uncompressed for fast streaming & Content-Length)"
"$BUILD_TOOLS/aapt2" link \
  -o "$OUT/unaligned.apk" \
  -I "$PLATFORM" \
  --manifest "$AND/AndroidManifest.xml" \
  --java "$OUT/gen" \
  -A "$STAGE_ASSETS" \
  -0 .glb -0 .webp -0 .png -0 .jpg -0 .json -0 .js -0 .css -0 .html \
  --auto-add-overlay \
  "$OUT/res.zip"

echo "==> Compiling Java sources"
javac --release 11 \
  -classpath "$PLATFORM" \
  -d "$OUT/classes" \
  "$OUT/gen/com/aetheria/twinworlds/R.java" \
  "$AND/src/com/aetheria/twinworlds/MainActivity.java"

echo "==> Converting bytecode to DEX with d8"
"$BUILD_TOOLS/d8" \
  --lib "$PLATFORM" \
  --min-api 26 \
  --output "$OUT/dex" \
  $(find "$OUT/classes" -name '*.class')

echo "==> Packaging classes.dex into APK"
(
  cd "$OUT/dex"
  python3 -c "
import zipfile, sys
with zipfile.ZipFile('$OUT/unaligned.apk', 'a', compression=zipfile.ZIP_DEFLATED) as z:
    z.write('classes.dex', 'classes.dex')
"
)

echo "==> Aligning APK with zipalign"
"$BUILD_TOOLS/zipalign" -f -p 4 "$OUT/unaligned.apk" "$OUT/aligned.apk"

if [ ! -f "$KEYSTORE" ]; then
  echo "==> Generating signing keystore"
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -storepass "$KEY_PASS" \
    -keypass "$KEY_PASS" \
    -alias aetheria \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Aetheria Twin Worlds, O=Madhukumar511, C=IN" >/dev/null 2>&1
fi

echo "==> Signing APK with apksigner (v1 + v2 + v3)"
"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-key-alias aetheria \
  --ks-pass "pass:$KEY_PASS" \
  --key-pass "pass:$KEY_PASS" \
  --out "$APK_OUT" \
  "$OUT/aligned.apk"

echo "==> Verifying APK signature"
"$BUILD_TOOLS/apksigner" verify --print-certs "$APK_OUT"
echo "==> Done: $APK_OUT ($(du -h "$APK_OUT" | cut -f1))"
