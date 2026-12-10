#!/usr/bin/env bash
set -euo pipefail

PACKAGE_DIR="${1:?Usage: test-macos-package.sh <package-dir> [arch-label]}"
ARCH_LABEL="${2:-arm64}"
DMG_NAME="IELTS-Writing-Lab-macOS-${ARCH_LABEL}.dmg"
DMG_PATH="$PACKAGE_DIR/$DMG_NAME"
CHECKSUM_FILE="$PACKAGE_DIR/SHA256SUMS-macos.txt"

EXPECTED="$(awk '{print tolower($1)}' "$CHECKSUM_FILE")"
ACTUAL="$(shasum -a 256 "$DMG_PATH" | awk '{print tolower($1)}')"
if [[ "$ACTUAL" != "$EXPECTED" ]]; then
  echo "DMG checksum does not match." >&2
  exit 1
fi

WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/ielts-macos-smoke.XXXXXX")"
MOUNT_DIR="$WORK_DIR/mnt"
APP_COPY="$WORK_DIR/IELTS Writing Lab.app"
mkdir -p "$MOUNT_DIR"

SERVER_PID=""
MOUNTED=0
cleanup() {
  if [[ -n "$SERVER_PID" ]] && kill -0 "$SERVER_PID" 2>/dev/null; then
    kill "$SERVER_PID" 2>/dev/null || true
    wait "$SERVER_PID" 2>/dev/null || true
  fi
  if [[ "$MOUNTED" -eq 1 ]]; then
    hdiutil detach "$MOUNT_DIR" -force >/dev/null 2>&1 || true
  fi
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

hdiutil attach "$DMG_PATH" -nobrowse -readonly -mountpoint "$MOUNT_DIR" >/dev/null
MOUNTED=1

for item in "IELTS Writing Lab.app" "Applications" "README.txt" "LICENSE" "LICENSE-LobeHub.txt"; do
  if [[ ! -e "$MOUNT_DIR/$item" && ! -L "$MOUNT_DIR/$item" ]]; then
    echo "Missing $item in mounted DMG." >&2
    exit 1
  fi
done

ditto "$MOUNT_DIR/IELTS Writing Lab.app" "$APP_COPY"
hdiutil detach "$MOUNT_DIR" >/dev/null
MOUNTED=0

codesign --verify --deep --strict "$APP_COPY"

BIN="$APP_COPY/Contents/MacOS/IELTS Writing Lab"
PORT=18765
BASE="http://127.0.0.1:$PORT"
export IELTS_DB="$WORK_DIR/test.sqlite3"

"$BIN" --no-browser --port "$PORT" >"$WORK_DIR/stdout.txt" 2>"$WORK_DIR/stderr.txt" &
SERVER_PID=$!

READY=0
for _ in $(seq 1 50); do
  if ! kill -0 "$SERVER_PID" 2>/dev/null; then
    break
  fi
  if curl -fsS "$BASE/api/health" 2>/dev/null | grep -q '"ielts-writing-lab"'; then
    READY=1
    break
  fi
  sleep 0.2
done

if [[ "$READY" -ne 1 ]]; then
  cat "$WORK_DIR/stdout.txt" "$WORK_DIR/stderr.txt" >&2 || true
  echo "The packaged macOS app did not start." >&2
  exit 1
fi

HTML="$(curl -fsS "$BASE/")"
ASSET="$(printf "%s" "$HTML" | grep -oE '/assets/[^"]+\.js' | head -n 1)"
if [[ -z "$ASSET" ]]; then
  echo "The packaged frontend index is missing JS asset links." >&2
  exit 1
fi
curl -fsS "$BASE$ASSET" >/dev/null

python3 - "$BASE" "$IELTS_DB" "$APP_COPY" <<'PY'
import json
from pathlib import Path
import sys
import urllib.request

base, db_path, app_copy = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])
with urllib.request.urlopen(f"{base}/api/demo", timeout=5) as r:
    sample = json.loads(r.read().decode("utf-8"))

req = urllib.request.Request(
    f"{base}/api/lesson",
    data=json.dumps({"question": sample["question"], "reference": sample["reference"]}).encode("utf-8"),
    headers={"Content-Type": "application/json"},
    method="POST",
)
with urllib.request.urlopen(req, timeout=5) as r:
    lesson = json.loads(r.read().decode("utf-8"))

assert len(lesson["report"]["sentences"]) == 12, "Expected 12 demo lesson sentences"
assert db_path.is_file(), "Expected SQLite database file to be created"

with urllib.request.urlopen(f"{base}/openapi.json", timeout=5) as r:
    schema = json.loads(r.read().decode("utf-8"))
assert "/api/guided/hints" in schema.get("paths", {}), "Guided writing route missing"
assert "/api/practice/passage" in schema["paths"], "Listening practice route missing"
assert "/api/vocabulary" in schema["paths"], "Vocabulary route missing"

prompts = list(app_copy.rglob("guided_writing.txt"))
assert prompts, "Bundled prompts/guided_writing.txt missing inside .app"
PY

echo "Verified macOS DMG mount, code signature, .app executable, frontend, guided writing, demo lesson, SQLite and SHA256 checksum."
