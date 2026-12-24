#!/usr/bin/env bash
# Advance Toolkit — Standalone Android APK Builder (GitHub Actions & Local Linux)
# Builds the Vite web app, bundles android/apk-runtime.js + MainActivity.java,
# compiles, aligns, signs, and verifies the APK without requiring any private API keys.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

SDK_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/opt/android-sdk}}"
if [ ! -d "$SDK_ROOT" ]; then
  echo "ERROR: Android SDK not found at $SDK_ROOT. Set ANDROID_HOME or ANDROID_SDK_ROOT." >&2
  exit 1
fi

BUILD_TOOLS_DIR="$(ls -d "$SDK_ROOT"/build-tools/* 2>/dev/null | sort -V | tail -n 1 || true)"
if [ -z "$BUILD_TOOLS_DIR" ] || [ ! -x "$BUILD_TOOLS_DIR/aapt2" ]; then
  echo "ERROR: Android build-tools (aapt2/d8/zipalign/apksigner) not found under $SDK_ROOT/build-tools." >&2
  exit 1
fi

ANDROID_JAR="$SDK_ROOT/platforms/android-34/android.jar"
if [ ! -f "$ANDROID_JAR" ]; then
  ANDROID_JAR="$(ls "$SDK_ROOT"/platforms/android-*/android.jar 2>/dev/null | sort -V | tail -n 1 || true)"
fi
if [ -z "$ANDROID_JAR" ] || [ ! -f "$ANDROID_JAR" ]; then
  echo "ERROR: android.jar not found under $SDK_ROOT/platforms." >&2
  exit 1
fi

echo "==> Using build-tools: $BUILD_TOOLS_DIR"
echo "==> Using platform:    $ANDROID_JAR"

if [ "${SKIP_WEB_BUILD:-0}" != "1" ]; then
  echo "==> Building web bundle (npm run build)..."
  npm run build
fi

WORK="$ROOT_DIR/android/build-work"
rm -rf "$WORK"
mkdir -p "$WORK/assets/www" "$WORK/compiled" "$WORK/gen" "$WORK/obj" "$WORK/dex" "$ROOT_DIR/android-build"

echo "==> Staging web assets into Android bundle..."
cp -a "$ROOT_DIR/dist/." "$WORK/assets/www/"
rm -f "$WORK/assets/www/sw.js" "$WORK/assets/www/bikash-ultimate-research-toolkit-v1.0.0.zip"
cp "$ROOT_DIR/android/apk-runtime.js" "$WORK/assets/www/apk-runtime.js"

# Ensure apk-runtime.js loads FIRST before the Vite module script
node -e '
const fs = require("fs");
const p = process.argv[1];
let html = fs.readFileSync(p, "utf8");
if (!html.includes("/apk-runtime.js")) {
  html = html.replace("<head>", "<head>\n    <script src=\"/apk-runtime.js\"></script>");
  fs.writeFileSync(p, html, "utf8");
}
' "$WORK/assets/www/index.html"

VERSION_NAME="$(sed -n 's/.*android:versionName="\([^"]*\)".*/\1/p' "$ROOT_DIR/android/AndroidManifest.xml" | head -n 1)"
VERSION_NAME="${VERSION_NAME:-1.3.0}"
VERSION_CODE="$(sed -n 's/.*android:versionCode="\([^"]*\)".*/\1/p' "$ROOT_DIR/android/AndroidManifest.xml" | head -n 1)"
VERSION_CODE="${VERSION_CODE:-4}"

cat > "$WORK/assets/www/version.json" <<JSON
{
  "ok": true,
  "buildId": "apk-${VERSION_NAME}",
  "versionName": "${VERSION_NAME}",
  "versionCode": ${VERSION_CODE},
  "mode": "android-apk"
}
JSON

echo "==> Compiling Android resources (aapt2)..."
"$BUILD_TOOLS_DIR/aapt2" compile --dir "$ROOT_DIR/android/res" -o "$WORK/compiled/res.zip"

echo "==> Linking resources & assets (aapt2)..."
"$BUILD_TOOLS_DIR/aapt2" link \
  -o "$WORK/app-unsigned.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$ROOT_DIR/android/AndroidManifest.xml" \
  -A "$WORK/assets" \
  --java "$WORK/gen" \
  --auto-add-overlay \
  "$WORK/compiled/res.zip"

echo "==> Compiling Java sources (javac)..."
javac --release 11 \
  -cp "$ANDROID_JAR" \
  -d "$WORK/obj" \
  "$WORK/gen/com/bikash/advancetoolkit/R.java" \
  "$ROOT_DIR/android/src/com/bikash/advancetoolkit/MainActivity.java"

echo "==> Converting bytecode to DEX (d8)..."
mapfile -t CLASS_FILES < <(find "$WORK/obj" -name "*.class" | sort)
"$BUILD_TOOLS_DIR/d8" --lib "$ANDROID_JAR" --min-api 24 --output "$WORK/dex" "${CLASS_FILES[@]}"

echo "==> Packaging classes.dex into APK..."
python3 - "$WORK/app-unsigned.apk" "$WORK/dex/classes.dex" <<'PY'
import sys, zipfile
with zipfile.ZipFile(sys.argv[1], "a", compression=zipfile.ZIP_DEFLATED) as z:
    z.write(sys.argv[2], "classes.dex")
PY

echo "==> Aligning APK (zipalign)..."
"$BUILD_TOOLS_DIR/zipalign" -f -p 4 "$WORK/app-unsigned.apk" "$WORK/app-aligned.apk"

# Signing: use GitHub Secrets / env keystore when provided, otherwise generate a temporary signing key
KEYSTORE_PATH="$WORK/ci-signing.jks"
KEY_ALIAS="${KEY_ALIAS:-advancetoolkit}"
KEYSTORE_PASS="${KEYSTORE_PASS:-AdvanceToolkitCI2026!}"
KEY_PASS="${KEY_PASS:-$KEYSTORE_PASS}"

if [ -n "${KEYSTORE_BASE64:-}" ]; then
  echo "==> Using release keystore from KEYSTORE_BASE64..."
  echo "$KEYSTORE_BASE64" | base64 -d > "$KEYSTORE_PATH"
elif [ -n "${RELEASE_KEYSTORE_PATH:-}" ] && [ -f "$RELEASE_KEYSTORE_PATH" ]; then
  echo "==> Using release keystore at $RELEASE_KEYSTORE_PATH..."
  KEYSTORE_PATH="$RELEASE_KEYSTORE_PATH"
else
  echo "==> No release keystore secret found; generating a fresh signing keystore for this build..."
  keytool -genkeypair -v \
    -keystore "$KEYSTORE_PATH" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$KEYSTORE_PASS" -keypass "$KEY_PASS" \
    -dname "CN=Advance Toolkit, OU=Research, O=Bikash Ahammed, C=BD" \
    >/dev/null 2>&1
fi

OUT_APK="$ROOT_DIR/android-build/advance-toolkit-v${VERSION_NAME}.apk"
echo "==> Signing APK (v2 + v3) -> $OUT_APK..."
"$BUILD_TOOLS_DIR/apksigner" sign \
  --ks "$KEYSTORE_PATH" \
  --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$KEYSTORE_PASS" \
  --key-pass "pass:$KEY_PASS" \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --v3-signing-enabled true \
  --out "$OUT_APK" \
  "$WORK/app-aligned.apk"

echo "==> Verifying APK signature..."
"$BUILD_TOOLS_DIR/apksigner" verify --verbose "$OUT_APK" | grep -E "Verifies|v2 scheme|v3 scheme"
"$BUILD_TOOLS_DIR/aapt2" dump badging "$OUT_APK" | head -n 5

# Keep the uploaded artifact limited to the APK from this build.
find "$ROOT_DIR/android-build" -maxdepth 1 -type f \
  -name 'advance-toolkit-v*.apk' \
  ! -name "$(basename "$OUT_APK")" \
  -delete

# Clean up temporary build workspace & any CI-generated keystore
rm -rf "$WORK"

ls -lh "$OUT_APK"
echo "DONE: Signed APK ready at $OUT_APK"
