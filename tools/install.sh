#!/bin/bash
# Installs Spicetify 2.46.7 for the Afterhours theme, tidily, points it at this project's theme/ folder, and adds the
# Spicetify Marketplace app.
#
#   tools/install.sh
#
# - Downloads the official release from github.com/spicetify/cli into a temporary folder, checks its SHA-256 and
#   GitHub's signed build record (attestation), and stops on any mismatch. The download is deleted afterwards.
# - Unpacks into ~/.spicetify/ and keeps settings in ~/.config/spicetify/ (Spicetify's own places), where it also puts
#   a copy of the theme, the update helper and the Marketplace (CustomApps/marketplace). Plus one LaunchAgent file.
#   Nothing else.
# - Stops without changing anything if Spicetify is already on this Mac and this script didn't put it there.
# - Never edits shell profiles: run Spicetify as ~/.spicetify/spicetify.
# - Safe to run twice. Doesn't apply the theme: run `python3 tools/build.py` and `~/.spicetify/spicetify backup apply`.
set -euo pipefail

VERSION=2.46.7
ASSET="spicetify-${VERSION}-darwin-arm64.tar.gz"
SHA256=02a1ed41a18d4c858b82edf005ef478610274c9d356be728d6c9ee4a3b6f3838
PROJECT=$(cd "$(dirname "$0")/.." && pwd)
DEST="$HOME/.spicetify"
CONFIG="$HOME/.config/spicetify"
MARKER="$CONFIG/nateay/installed-by-nateay"
if [ ! -f "$MARKER" ] && { [ -e "$DEST" ] || [ -e "$CONFIG/config-xpui.ini" ] || [ -n "$(PATH="$PATH:/opt/homebrew/bin:/usr/local/bin" command -v spicetify)" ]; }; then
  echo "Spicetify is already on this Mac, so this script won't touch it." >&2
  echo "See \"Already use Spicetify?\" in the README: it takes three commands." >&2
  exit 1
fi
[ "$(uname -sm)" = "Darwin arm64" ] || { echo "This script is for Macs with Apple silicon. On other computers, install Spicetify yourself (spicetify.app), then see \"Already use Spicetify?\" in the README." >&2; exit 1; }
[ -d /Applications/Spotify.app ] || { echo "Spotify isn't in the Applications folder." >&2; exit 1; }
GH=${GH:-$HOME/.local/bin/gh}
[ -x "$GH" ] || GH=$(command -v gh || true)
[ -n "$GH" ] || { echo "This needs GitHub's command-line tool, to check the downloads: cli.github.com. Then run: gh auth login" >&2; exit 1; }
MARKETPLACE=v1.0.12
MARKETPLACE_SHA256=43c8ccff189636cf2a8e8b5ca77e87487d22599ff8dc53b692170f92cbbb4e16
tmp=""
mtmp=""
trap 'rm -rf ${tmp:+"$tmp"} ${mtmp:+"$mtmp"}' EXIT

if [ -x "$DEST/spicetify" ] && [ "$("$DEST/spicetify" --version 2>/dev/null)" = "$VERSION" ]; then
  echo "Spicetify $VERSION is already in $DEST"
else
  tmp=$(mktemp -d)
  "$GH" release download "v$VERSION" --repo spicetify/cli --pattern "$ASSET" --dir "$tmp"
  got=$(shasum -a 256 "$tmp/$ASSET" | cut -d' ' -f1)
  if [ "$got" != "$SHA256" ]; then
    echo "SHA-256 mismatch for $ASSET: got $got, want $SHA256. Stopping." >&2
    exit 1
  fi
  # Spicetify's build records (attestations) are for the program inside the download, so unpack first.
  mkdir -p "$tmp/unpacked"
  tar -xzf "$tmp/$ASSET" -C "$tmp/unpacked"
  "$GH" attestation verify "$tmp/unpacked/spicetify" --repo spicetify/cli > "$tmp/attestation.txt" 2>&1 || {
    cat "$tmp/attestation.txt" >&2
    echo "GitHub's build record doesn't match the spicetify program. Stopping." >&2
    exit 1
  }
  mkdir -p "$DEST"
  cp -R "$tmp/unpacked/." "$DEST/"
  mkdir -p "$(dirname "$MARKER")"
  touch "$MARKER"  # tools/uninstall.sh only removes what this script installed
  echo "Installed Spicetify $("$DEST/spicetify" --version) in $DEST (checksum and attestation verified)"
fi

# Settings: the Afterhours theme with its night colours, styles and script; no update checks (like Tab: no updates).
"$DEST/spicetify" config current_theme Afterhours color_scheme night inject_css 1 replace_colors 1 \
  overwrite_assets 0 inject_theme_js 1 check_spicetify_update 0 experimental_features 0 home_config 0 \
  sidebar_config 0 > /dev/null

# The theme folder Spicetify reads is a copy of this project's built theme/ (python3 tools/build.py keeps it in sync).
# Not a link: macOS doesn't let background jobs (the update helper) read ~/Downloads, where this project lives.
themes="$(dirname "$("$DEST/spicetify" -c)")/Themes"
mkdir -p "$themes"
[ -L "$themes/Afterhours" ] && rm "$themes/Afterhours"
mkdir -p "$themes/Afterhours"
[ -f "$PROJECT/theme/user.css" ] || python3 "$PROJECT/tools/build.py" > /dev/null
cp "$PROJECT/theme/color.ini" "$PROJECT/theme/user.css" "$PROJECT/theme/theme.js" "$themes/Afterhours/"
echo "Copied the theme into $themes/Afterhours"

# The Spicetify Marketplace: the official app from github.com/spicetify/marketplace,
# checked against its SHA-256 and unpacked into Spicetify's CustomApps folder. Only the app is added; the theme stays
# Afterhours. (The Marketplace's own install script isn't used: it would also set up a theme of its own.)
apps="$(dirname "$("$DEST/spicetify" -c)")/CustomApps"
if [ -f "$apps/marketplace/index.js" ]; then
  echo "The Marketplace is already in $apps/marketplace"
else
  mtmp=$(mktemp -d)
  "$GH" release download "$MARKETPLACE" --repo spicetify/marketplace --pattern marketplace.zip --dir "$mtmp"
  got=$(shasum -a 256 "$mtmp/marketplace.zip" | cut -d' ' -f1)
  if [ "$got" != "$MARKETPLACE_SHA256" ]; then
    echo "SHA-256 mismatch for marketplace.zip: got $got, want $MARKETPLACE_SHA256. Stopping." >&2
    exit 1
  fi
  mkdir -p "$mtmp/unpacked" "$apps"
  ditto -x -k "$mtmp/marketplace.zip" "$mtmp/unpacked"
  cp -R "$mtmp/unpacked/marketplace-dist" "$apps/marketplace"
  echo "Installed the Marketplace $MARKETPLACE in $apps/marketplace (checksum verified)"
fi
grep -Eq '^custom_apps[[:space:]]*=.*marketplace' "$("$DEST/spicetify" -c)" ||
  "$DEST/spicetify" config custom_apps marketplace > /dev/null

# The update helper: a LaunchAgent that puts the theme back after Spotify updates (tools/reapply.sh). One file.
# The helper and its log live in Spicetify's folder too (~/.config/spicetify/nateay), for the same macOS reason.
helper="$(dirname "$("$DEST/spicetify" -c)")/nateay"
mkdir -p "$helper"
cp "$PROJECT/tools/reapply.sh" "$helper/reapply.sh"
agent="$HOME/Library/LaunchAgents/com.nateay.spotify-theme.plist"
mkdir -p "$HOME/Library/LaunchAgents"
sed "s|__HELPER__|$helper|g" "$PROJECT/tools/com.nateay.spotify-theme.plist" > "$agent"
LAUNCHCTL=${LAUNCHCTL:-/bin/launchctl}
"$LAUNCHCTL" bootout "gui/$(id -u)/com.nateay.spotify-theme" 2> /dev/null || true
# Just after an old helper has been let go, macOS can refuse the new one for a moment, so ask a few times.
for try in 1 2 3 4 5 6 7 8 9 10; do
  if "$LAUNCHCTL" bootstrap "gui/$(id -u)" "$agent" 2> /dev/null; then
    echo "Installed the update helper: $agent"
    exit 0
  fi
  sleep "${RETRY_WAIT:-0.5}"
done
echo "The update helper is in place ($agent), but macOS wouldn't start it just now. It starts by itself the next time you log in."
