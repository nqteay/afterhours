#!/bin/bash
# tools/uninstall.sh in a fake home folder with a fake Spotify and a fake spicetify. Nothing real is touched.
# The dry run must name everything it would remove and delete nothing; the real run must never throw away Spicetify's backup
# of stock Spotify while Spotify is still changed, because nothing else can put it back.
set -u
root=$(cd "$(dirname "$0")/.." && pwd)
pass=0
fails=0
check() { if eval "$2"; then pass=$((pass + 1)); else echo "FAIL $1"; fails=$((fails + 1)); fi; }
TMPS=()
trap 'rm -rf "${TMPS[@]}"' EXIT
setup() { # setup RESTORE: what the fake "spicetify restore" does (works, fails, or nothing)
  T=$(mktemp -d)
  TMPS+=("$T")
  APPS="$T/Spotify.app/Contents/Resources/Apps"
  mkdir -p "$T/.spicetify" "$T/.config/spicetify/nateay" "$T/.local/state/spicetify/Backup" "$T/Library/LaunchAgents" "$APPS/xpui"
  touch "$T/.config/spicetify/nateay/installed-by-nateay" "$T/Library/LaunchAgents/com.nateay.spotify-theme.plist" "$APPS/xpui/user.css"
  cat > "$T/.spicetify/spicetify" <<FAKE
#!/bin/bash
echo "\$*" >> "$T/calls"
[ "$1" = works ] && { rm -rf "$APPS/xpui"; touch "$APPS/xpui.spa"; }
[ "$1" != fails ]
FAKE
  chmod +x "$T/.spicetify/spicetify"
}
run() { # run [--dry-run]: answers yes to its question
  out=$(printf 'y\n' | HOME="$T" SPOTIFY_APP="$T/Spotify.app" PGREP=/usr/bin/false OSASCRIPT=/usr/bin/false LAUNCHCTL=/usr/bin/true bash "$root/tools/uninstall.sh" "$@" 2>&1)
  code=$?
}
places() { for p in ".spicetify" ".config/spicetify" ".local/state/spicetify"; do [ -e "$T/$p" ] && printf '%s ' "$p"; done; }

setup works
run --dry-run
for path in "$T/Library/LaunchAgents/com.nateay.spotify-theme.plist" "$T/.spicetify" "$T/.config/spicetify" "$T/.local/state/spicetify"; do
  check "the dry run names $path and leaves it" 'printf "%s" "$out" | grep -qF "$path" && [ -e "$path" ]'
done
check "the dry run mentions putting Spotify back" 'printf "%s" "$out" | grep -q restore && [ ! -e "$T/calls" ]'

run
check "the real run puts Spotify back and removes everything" '[ "$code" = 0 ] && [ -e "$APPS/xpui.spa" ] && [ -z "$(places)" ] && [ ! -e "$T/Library/LaunchAgents/com.nateay.spotify-theme.plist" ]'
check "...and says so" 'printf "%s" "$out" | grep -q "Done"'

for how in fails nothing; do
  setup $how
  run
  check "restore $how: Spicetify and its backup of stock Spotify stay" '[ "$(places)" = ".spicetify .config/spicetify .local/state/spicetify " ]'
  check "restore $how: it stops, doesn't say Done, and tells you what to allow" '[ "$code" != 0 ] && ! printf "%s" "$out" | grep -q "Done" && printf "%s" "$out" | grep -q "App Management"'
done
printf '#!/bin/bash\nrm -rf "%s/xpui"; touch "%s/xpui.spa"\n' "$APPS" "$APPS" > "$T/.spicetify/spicetify"
run
check "running it again once Spicetify is allowed finishes the job" '[ "$code" = 0 ] && [ -z "$(places)" ]'

setup nothing
rm -rf "$T/Spotify.app"
run
check "with Spotify itself gone, there's nothing to put back: everything goes" '[ "$code" = 0 ] && [ -z "$(places)" ]'

echo "uninstall: $pass passed, $fails failed"
[ "$fails" = 0 ]
