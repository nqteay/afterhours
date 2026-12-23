#!/bin/bash
# Takes the Afterhours theme and the Spicetify that tools/install.sh installed off this Mac, and puts Spotify back to normal.
# Keeps this project folder.
#
#   tools/uninstall.sh            lists what it will do, asks, then does it
#   tools/uninstall.sh --dry-run  only lists what it would do
#
# It only runs if tools/install.sh installed Spicetify (it leaves a marker). If Spicetify was already yours, it stops:
# see "Already use Spicetify?" in the README.
#
# Removes: the update helper (LaunchAgent), Spicetify's changes to Spotify (spicetify restore), ~/.spicetify,
# ~/.config/spicetify (its settings, the theme's copy, the Marketplace) and ~/.local/state/spicetify (its backup of
# stock Spotify, which restore needs, so it goes last).
#
# Settings for tests: PGREP, OSASCRIPT, LAUNCHCTL, SPOTIFY_APP.
set -u
DRY=0
[ "${1:-}" = "--dry-run" ] && DRY=1
case "${HOME:-}" in ""|"/") echo "HOME isn't set to a home folder; stopping." >&2; exit 1 ;; esac
PGREP=${PGREP:-pgrep}
OSASCRIPT=${OSASCRIPT:-osascript}
LAUNCHCTL=${LAUNCHCTL:-launchctl}
APPS="${SPOTIFY_APP:-/Applications/Spotify.app}/Contents/Resources/Apps"
PLIST="$HOME/Library/LaunchAgents/com.nateay.spotify-theme.plist"
SPICETIFY="$HOME/.spicetify/spicetify"
MARKER="$HOME/.config/spicetify/nateay/installed-by-nateay"

if [ ! -f "$MARKER" ]; then
  echo "tools/install.sh didn't install Spicetify on this Mac, so this script won't remove it." >&2
  echo "To take only the theme off: spicetify config current_theme '' && spicetify apply, then delete the Afterhours folder in Spicetify's Themes folder." >&2
  exit 1
fi

run() {
  if [ "$DRY" = 1 ]; then echo "  would run: $*"; else "$@"; fi
}
steps() {
  echo "1. The update helper: $PLIST"
  if [ "$DRY" = 1 ] || { [ "$1" = do ] && [ -e "$PLIST" ]; }; then
    run "$LAUNCHCTL" bootout "gui/$(id -u)/com.nateay.spotify-theme"
    run rm -f "$PLIST"
  fi
  echo "2. Spotify back to normal: spicetify restore"
  if [ "$DRY" = 1 ] || { [ "$1" = do ] && [ -x "$SPICETIFY" ]; }; then run "$SPICETIFY" restore; fi
  # Only that backup can put Spotify back, so nothing more goes until it has: stock Spotify has an xpui.spa.
  if [ "$DRY" = 0 ] && [ "$1" = do ] && [ -d "$APPS" ] && [ ! -e "$APPS/xpui.spa" ]; then
    echo "Spicetify couldn't put Spotify back, most likely because macOS stopped it, so the rest stays for now." >&2
    echo "Allow your terminal app under System Settings > Privacy & Security > App Management, then run this again." >&2
    exit 1
  fi
  echo "3. Spicetify's folders: $HOME/.spicetify, $HOME/.config/spicetify and $HOME/.local/state/spicetify"
  if [ "$DRY" = 1 ] || [ "$1" = do ]; then
    run rm -rf "$HOME/.spicetify" "$HOME/.config/spicetify" "$HOME/.local/state/spicetify"
  fi
}

if [ "$DRY" = 0 ]; then
  echo "This will remove:"
  steps list
  "$PGREP" -x Spotify > /dev/null 2>&1 && echo "Spotify is open and will be closed."
  printf 'Go ahead? [y/N] '
  read -r answer || answer=""
  case "$answer" in y|Y|yes) ;; *) echo; echo "Stopped; nothing changed."; exit 1 ;; esac
  if "$PGREP" -x Spotify > /dev/null 2>&1; then "$OSASCRIPT" -e 'quit app "Spotify"'; sleep 3; fi
fi
steps do

echo "Kept: this project folder ($(cd "$(dirname "$0")/.." && pwd))."
[ "$DRY" = 1 ] || echo "Done. You can also turn off spicetify under System Settings > Privacy & Security > App Management."
