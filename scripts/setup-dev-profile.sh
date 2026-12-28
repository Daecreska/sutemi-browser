#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROFILE_DIR="${1:-$HOME/.sutemi-dev-profile}"

mkdir -p "$PROFILE_DIR/chrome" "$PROFILE_DIR/sutemi-browser/chrome" "$PROFILE_DIR/sutemi-browser/shared" "$PROFILE_DIR/sutemi-browser/newtab" "$PROFILE_DIR/sutemi-browser/settings" "$PROFILE_DIR/sutemi-browser/updates" "$PROFILE_DIR/sutemi-browser/assets/fonts" "$PROFILE_DIR/configs"

cp -R "$REPO_ROOT/browser/chrome/." "$PROFILE_DIR/chrome/"
cp -R "$REPO_ROOT/browser/chrome/." "$PROFILE_DIR/sutemi-browser/chrome/"
cp -R "$REPO_ROOT/browser/shared/." "$PROFILE_DIR/sutemi-browser/shared/"
cp -R "$REPO_ROOT/browser/newtab/." "$PROFILE_DIR/sutemi-browser/newtab/"
cp -R "$REPO_ROOT/browser/settings/." "$PROFILE_DIR/sutemi-browser/settings/"
cp -R "$REPO_ROOT/browser/updates/." "$PROFILE_DIR/sutemi-browser/updates/"
cp -R "$REPO_ROOT/configs/ublock" "$PROFILE_DIR/configs/"
cp -R "$REPO_ROOT/configs/containers" "$PROFILE_DIR/configs/"
cp -R "$REPO_ROOT/configs/updates" "$PROFILE_DIR/configs/"
cp "$REPO_ROOT/configs/prefs/user.js" "$PROFILE_DIR/user.js"

if [ -d "$REPO_ROOT/browser/assets/fonts" ]; then
  cp -R "$REPO_ROOT/browser/assets/fonts/." "$PROFILE_DIR/sutemi-browser/assets/fonts/"
fi

echo "SUTEMI Stage 4 dev profile ready: $PROFILE_DIR"
echo "New Tab URL:  file://$PROFILE_DIR/sutemi-browser/newtab/index.html"
echo "Settings URL: file://$PROFILE_DIR/sutemi-browser/settings/index.html"
echo "Updates URL:  file://$PROFILE_DIR/sutemi-browser/updates/index.html"
