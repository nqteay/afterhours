#!/bin/bash
# tools/reapply.sh against a fake Spotify app, a fake spicetify (it records how it was called), a fake pgrep and a fake
# notifier. Nothing real is touched.
set -u
root=$(cd "$(dirname "$0")/.." && pwd)
pass=0
fails=0
check() { if eval "$2"; then pass=$((pass + 1)); else echo "FAIL $1"; fails=$((fails + 1)); fi; }

TMPS=()
trap 'rm -rf "${TMPS[@]}"' EXIT
setup() {
  T=$(mktemp -d)
  TMPS+=("$T")
  mkdir -p "$T/Spotify.app/Contents/Resources/Apps" "$T/state" "$T/bin"
  version "1.3.13.2972"
  printf '#!/bin/bash\necho "$*" >> "%s/calls"\nexit "${FAKE_RESULT:-0}"\n' "$T" > "$T/bin/spicetify"
  printf '#!/bin/bash\nexit "${FAKE_RUNNING:-1}"\n' > "$T/bin/pgrep"
  printf '#!/bin/bash\necho "$*" >> "%s/notes"\n' "$T" > "$T/bin/notify"
  chmod +x "$T/bin/"*
}
version() {
  cat > "$T/Spotify.app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>CFBundleShortVersionString</key><string>$1</string></dict></plist>
PLIST
}
themed() { mkdir -p "$T/Spotify.app/Contents/Resources/Apps/xpui"; touch "$T/Spotify.app/Contents/Resources/Apps/xpui/user.css"; }
stock() { touch "$T/Spotify.app/Contents/Resources/Apps/xpui.spa"; }
run() {
  SPOTIFY_APP="$T/Spotify.app" SPICETIFY="$T/bin/spicetify" STATE_DIR="$T/state" PGREP="$T/bin/pgrep" \
    NOTIFY="$T/bin/notify" FAKE_RUNNING="${FAKE_RUNNING:-1}" FAKE_RESULT="${FAKE_RESULT:-0}" bash "$root/tools/reapply.sh"
}
calls() { [ -f "$T/calls" ] && grep -c . "$T/calls" || echo 0; }

setup; themed; run
check "themed: no call" '[ "$(calls)" = 0 ]'

setup; stock; FAKE_RUNNING=0 run
check "stock + Spotify running: no call" '[ "$(calls)" = 0 ]'
check "stock + Spotify running: 'waiting' logged" 'grep -q "waiting for Spotify to close" "$T/state/reapply.log"'

setup; stock; run
check "stock + Spotify closed: one 'backup apply' without restarting Spotify" \
  '[ "$(calls)" = 1 ] && grep -q "backup apply" "$T/calls" && grep -q -- "-n" "$T/calls"'

setup; stock; FAKE_RESULT=1 run
check "apply fails: the state file holds the Spotify version" '[ "$(cat "$T/state/.reapply-state")" = "1.3.13.2972" ]'
check "apply fails: one notification" '[ "$(grep -c . "$T/notes")" = 1 ]'
FAKE_RESULT=1 run
check "apply fails: a second run makes no call and no second notification" '[ "$(calls)" = 1 ] && [ "$(grep -c . "$T/notes")" = 1 ]'
version "1.3.14.100"; run
check "a newer Spotify after a failure: tries again" '[ "$(calls)" = 2 ]'

echo "reapply: $pass passed, $fails failed"
[ "$fails" = 0 ]
