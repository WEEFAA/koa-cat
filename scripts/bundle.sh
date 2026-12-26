#!/bin/bash
# Build the release binary and assemble a launchable macOS app bundle.
# Requires only Cargo/Rust and the Xcode command line tools (for icns + ad-hoc signing).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

BIN_NAME="koa-cursor"
APP_NAME="Koa cursor"
APP="$ROOT/dist/$APP_NAME.app"
WEB="$ROOT/dist/web"
ICON_SRC="$ROOT/assets/img/koa-cursor-logo-mark.png"

cargo build --release

rm -rf "$APP" "$WEB"
mkdir -p "$WEB/engine" "$APP/Contents/MacOS" "$APP/Contents/Resources"

# Web resources: the overlay page + engine + embedded sound bank, all local.
cp web/overlay.html web/overlay.css web/overlay.js web/sounds.js "$WEB/"
cp src/engine/*.js "$WEB/engine/"
cp -R "$WEB" "$APP/Contents/Resources/web"

cp "target/release/$BIN_NAME" "$APP/Contents/MacOS/$BIN_NAME"
cp macos/Info.plist "$APP/Contents/Info.plist"

# App icon (optional: missing iconutil/sips only skips the icon).
if [ -f "$ICON_SRC" ] && command -v sips >/dev/null && command -v iconutil >/dev/null; then
  ICONSET="$ROOT/dist/AppIcon.iconset"
  rm -rf "$ICONSET"
  mkdir -p "$ICONSET"
  for spec in "16 16x16" "32 16x16@2x" "32 32x32" "64 32x32@2x" "128 128x128" "256 128x128@2x" "256 256x256" "512 256x256@2x" "512 512x512" "1024 512x512@2x"; do
    size="${spec%% *}"
    name="${spec#* }"
    sips -z "$size" "$size" "$ICON_SRC" --out "$ICONSET/icon_$name.png" >/dev/null
  done
  iconutil -c icns "$ICONSET" -o "$APP/Contents/Resources/AppIcon.icns"
  rm -rf "$ICONSET"
fi

# Ad-hoc sign so the local bundle has a stable identity for macOS launch services.
if command -v codesign >/dev/null; then
  codesign --force --deep --sign - "$APP" >/dev/null
fi

echo "Built $APP"
