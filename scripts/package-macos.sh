#!/usr/bin/env bash
set -euo pipefail

OUTPUT_DIR="${1:?Usage: package-macos.sh <output-dir> [python] [arch-label]}"
PYTHON="${2:-python3}"
ARCH_LABEL="${3:-arm64}"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ ! -f "frontend/dist/index.html" ]]; then
  echo "Run npm ci and npm run build in frontend before packaging." >&2
  exit 1
fi

mkdir -p "$OUTPUT_DIR"
OUTPUT="$(cd "$OUTPUT_DIR" && pwd)"
CACHE="$OUTPUT/build"
STAGE="$OUTPUT/stage"
DMG_STAGE="$OUTPUT/dmg-root"
rm -rf "$CACHE" "$STAGE" "$DMG_STAGE"
mkdir -p "$CACHE" "$STAGE" "$DMG_STAGE"

# Generate a crisp 1024x1024 indigo flask app icon and convert to Apple .icns.
BASE_PNG="$CACHE/icon_1024.png"
ICONSET="$CACHE/AppIcon.iconset"
ICNS="$CACHE/IELTS-Writing-Lab.icns"
mkdir -p "$ICONSET"

"$PYTHON" - "$BASE_PNG" <<'PY'
import struct
import sys
import zlib

size = 1024
rows = []
for y in range(size):
    row = bytearray([0])
    ny = (y - 512.0) / 512.0
    for x in range(size):
        nx = (x - 512.0) / 512.0
        # Rounded macOS squircle bounds: [96, 928] with corner radius 185
        dx = max(abs(x - 512) - 231, 0)
        dy = max(abs(y - 512) - 231, 0)
        dist = (dx * dx + dy * dy) ** 0.5
        if dist > 186.0:
            row.extend((0, 0, 0, 0))
            continue
        alpha = 255 if dist <= 184.5 else int(255 * (186.0 - dist) / 1.5)

        t = (x + y) / (2.0 * size)
        r = int(42 + 44 * t)
        g = int(48 + 44 * t)
        b = int(168 + 56 * t)

        # White laboratory Erlenmeyer flask silhouette in center
        in_rim = 278 <= y <= 314 and abs(x - 512) <= 88
        in_neck = 314 < y <= 450 and abs(x - 512) <= 52
        cone_half = 52 + (y - 450) * 0.66
        in_cone = 450 < y <= 716 and abs(x - 512) <= cone_half
        in_base = 716 < y <= 744 and abs(x - 512) <= 214 and ((x - 512) ** 2 / 214.0 ** 2 + (y - 716) ** 2 / 28.0 ** 2 <= 1.0)
        if in_rim or in_neck or in_cone or in_base:
            # Liquid accent inside lower half of flask
            if y >= 595 and abs(x - 512) <= max(0.0, cone_half - 24):
                r, g, b = 212, 220, 255
            else:
                r, g, b = 255, 255, 255

        row.extend((r, g, b, alpha))
    rows.append(bytes(row))

raw = b"".join(rows)
def chunk(tag: bytes, payload: bytes) -> bytes:
    return struct.pack(">I", len(payload)) + tag + payload + struct.pack(">I", zlib.crc32(tag + payload) & 0xFFFFFFFF)

png = (
    b"\x89PNG\r\n\x1a\n"
    + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
    + chunk(b"IDAT", zlib.compress(raw, 6))
    + chunk(b"IEND", b"")
)
with open(sys.argv[1], "wb") as fh:
    fh.write(png)
PY

for pt in 16 32 128 256 512; do
  sips -z "$pt" "$pt" "$BASE_PNG" --out "$ICONSET/icon_${pt}x${pt}.png" >/dev/null
  dbl=$((pt * 2))
  sips -z "$dbl" "$dbl" "$BASE_PNG" --out "$ICONSET/icon_${pt}x${pt}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$ICNS"

APP_NAME="IELTS Writing Lab"
"$PYTHON" -m PyInstaller --noconfirm --onedir --windowed \
  --name "$APP_NAME" \
  --osx-bundle-identifier "io.github.wujiaqi2005love-byte.ielts-writing-lab" \
  --icon "$ICNS" \
  --paths "$ROOT" \
  --workpath "$CACHE/work" \
  --specpath "$CACHE" \
  --distpath "$STAGE" \
  --add-data "$ROOT/frontend/dist:frontend/dist" \
  --add-data "$ROOT/prompts:prompts" \
  scripts/launch_macos.py

APP_BUNDLE="$STAGE/$APP_NAME.app"
PLIST="$APP_BUNDLE/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString 0.1.0" "$PLIST" 2>/dev/null || \
  /usr/libexec/PlistBuddy -c "Add :CFBundleShortVersionString string 0.1.0" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleVersion 0.1.0" "$PLIST" 2>/dev/null || \
  /usr/libexec/PlistBuddy -c "Add :CFBundleVersion string 0.1.0" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :NSHighResolutionCapable true" "$PLIST" 2>/dev/null || \
  /usr/libexec/PlistBuddy -c "Add :NSHighResolutionCapable bool true" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :LSMinimumSystemVersion 12.0" "$PLIST" 2>/dev/null || \
  /usr/libexec/PlistBuddy -c "Add :LSMinimumSystemVersion string 12.0" "$PLIST"

codesign --force --deep --sign - "$APP_BUNDLE"
codesign --verify --deep --strict "$APP_BUNDLE"

ditto "$APP_BUNDLE" "$DMG_STAGE/$APP_NAME.app"
ln -s /Applications "$DMG_STAGE/Applications"
cp "scripts/macos-quick-start.txt" "$DMG_STAGE/README.txt"
cp "LICENSE" "$DMG_STAGE/LICENSE"
cp "frontend/src/brands/LICENSE" "$DMG_STAGE/LICENSE-LobeHub.txt"

DMG_NAME="IELTS-Writing-Lab-macOS-${ARCH_LABEL}.dmg"
DMG_PATH="$OUTPUT/$DMG_NAME"
rm -f "$DMG_PATH"

for attempt in 1 2 3; do
  if hdiutil create -volname "IELTS Writing Lab" -srcfolder "$DMG_STAGE" -fs HFS+ -ov -format UDZO "$DMG_PATH"; then
    break
  fi
  if [[ "$attempt" -eq 3 ]]; then
    echo "Failed to create DMG after 3 attempts." >&2
    exit 1
  fi
  sleep 3
done

HASH="$(shasum -a 256 "$DMG_PATH" | awk '{print tolower($1)}')"
printf "%s  %s\n" "$HASH" "$DMG_NAME" > "$OUTPUT/SHA256SUMS-macos.txt"
echo "macOS release ready: $DMG_PATH"
