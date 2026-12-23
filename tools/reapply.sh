#!/bin/bash
# Puts the Afterhours theme back after Spotify updates itself, without ever interrupting music.
# Run by the LaunchAgent com.nateay.spotify-theme: when Spotify's app folder changes, and every 10 minutes.
# tools/install.sh copies it to ~/.config/spicetify/nateay/, because macOS doesn't let background jobs read ~/Downloads.
#
#   1. Spotify still themed?            -> nothing to do. Never themed yet, or somebody is running Spicetify? -> hands off.
#   2. Spotify open?                    -> wait (try again later); never restart it mid-song.
#   3. Already failed on this version?  -> don't keep retrying.
#   4. Otherwise re-apply with Spicetify, without opening Spotify. If that fails, remember the version, log it and post
#      one notification.
#
# Settings for tests: SPOTIFY_APP, SPICETIFY, STATE_DIR (holds reapply.log and .reapply-state), PGREP, NOTIFY.
set -u
SPOTIFY_APP=${SPOTIFY_APP:-/Applications/Spotify.app}
SPICETIFY=${SPICETIFY:-$HOME/.spicetify/spicetify}
STATE_DIR=${STATE_DIR:-$HOME/.config/spicetify/nateay}  # not ~/Downloads: macOS keeps background jobs out of it
PGREP=${PGREP:-pgrep}
NOTIFY=${NOTIFY:-osascript}
APPS="$SPOTIFY_APP/Contents/Resources/Apps"
LOG="$STATE_DIR/reapply.log"
STATE="$STATE_DIR/.reapply-state"

log() { printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" >> "$LOG"; }

[ -d "$APPS" ] || exit 0
if [ -f "$APPS/xpui/user.css" ] && [ ! -e "$APPS/xpui.spa" ]; then
  touch "$STATE_DIR/.was-themed"
  exit 0
fi
[ -e "$STATE_DIR/.was-themed" ] || exit 0  # it was never on here: the first time is the person's own
if "$PGREP" -x spicetify > /dev/null 2>&1; then
  log "Spicetify is already at work; leaving it alone"
  exit 0
fi
if "$PGREP" -x Spotify > /dev/null 2>&1; then
  log "Spotify isn't themed (probably updated); waiting for Spotify to close"
  exit 0
fi
version=$(/usr/libexec/PlistBuddy -c "Print :CFBundleShortVersionString" "$SPOTIFY_APP/Contents/Info.plist" 2>/dev/null || echo unknown)
if [ -f "$STATE" ] && [ "$(cat "$STATE")" = "$version" ]; then
  exit 0
fi
# `yes` answers any question Spicetify asks (for example about an outdated backup after an update).
if yes | "$SPICETIFY" -n backup apply >> "$LOG" 2>&1; then
  log "re-applied the theme to Spotify $version"
  rm -f "$STATE"
  exit 0
fi
printf '%s\n' "$version" > "$STATE"
log "re-applying failed for Spotify $version (see above); won't retry until Spotify changes version"
command=$SPICETIFY
case "$command" in "$HOME"/*) command="~${command#"$HOME"}" ;; esac
"$NOTIFY" -e "display notification \"Spotify updated: the Afterhours theme is off until it's re-applied. Run $command backup apply.\" with title \"Afterhours\"" > /dev/null 2>&1 || true
exit 0
