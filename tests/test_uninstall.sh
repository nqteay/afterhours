#!/bin/bash
# tools/uninstall.sh --dry-run in a fake home folder: it must name everything it would remove and delete nothing.
set -u
root=$(cd "$(dirname "$0")/.." && pwd)
T=$(mktemp -d)
mkdir -p "$T/.spicetify" "$T/.config/spicetify/Themes" "$T/.local/state/spicetify/Backup" "$T/Library/LaunchAgents"
mkdir -p "$T/.config/spicetify/nateay"; touch "$T/.config/spicetify/nateay/installed-by-nateay" "$T/.spicetify/spicetify" "$T/Library/LaunchAgents/com.nateay.spotify-theme.plist"
out=$(HOME="$T" bash "$root/tools/uninstall.sh" --dry-run 2>&1)
fails=0
for path in "$T/Library/LaunchAgents/com.nateay.spotify-theme.plist" "$T/.spicetify" "$T/.config/spicetify" "$T/.local/state/spicetify"; do
  printf '%s' "$out" | grep -qF "$path" || { echo "FAIL the dry run doesn't name $path"; fails=$((fails + 1)); }
  [ -e "$path" ] || { echo "FAIL the dry run deleted $path"; fails=$((fails + 1)); }
done
printf '%s' "$out" | grep -q "restore" || { echo "FAIL the dry run doesn't mention putting Spotify back (restore)"; fails=$((fails + 1)); }
rm -rf "$T"
echo "uninstall: $((6 - fails)) of 6 passed"
[ "$fails" = 0 ]
