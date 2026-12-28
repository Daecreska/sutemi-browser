#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FONTS_DIR="$REPO_ROOT/browser/assets/fonts"
mkdir -p "$FONTS_DIR"

echo "Downloading Manrope variable WOFF2 (SIL OFL) into $FONTS_DIR ..."
curl -fsSL \
  "https://github.com/sharanda/manrope/raw/master/fonts/web/Manrope%5Bwght%5D.woff2" \
  -o "$FONTS_DIR/Manrope-Variable.woff2" || {
  echo "Warning: could not fetch Manrope-Variable.woff2 (system font fallback will be used)."
}

echo "For Noto Sans (SIL OFL, Cyrillic+Latin), place NotoSans-Variable.woff2 into:"
echo "  $FONTS_DIR/NotoSans-Variable.woff2"
