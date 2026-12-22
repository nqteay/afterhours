#!/bin/bash
# The install and uninstall scripts on a Mac where Spicetify was already there: neither may touch it. A fake home folder;
# nothing real is touched.
set -u
export PGREP=/usr/bin/false OSASCRIPT=/usr/bin/false LAUNCHCTL=/usr/bin/false  # never the real Spotify or its helper
root=$(cd "$(dirname "$0")/.." && pwd)
pass=0
fails=0
check() { if eval "$2"; then pass=$((pass + 1)); else echo "FAIL $1"; fails=$((fails + 1)); fi; }
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
fresh() {
  rm -rf "$T/home"
  mkdir -p "$T/home/.spicetify" "$T/home/.config/spicetify/Themes/Mine" "$T/home/.local/state/spicetify/Backup" "$T/home/Library/LaunchAgents"
  printf '#!/bin/bash\necho "$*" >> "%s/calls"\n' "$T/home" > "$T/home/.spicetify/spicetify"
  chmod +x "$T/home/.spicetify/spicetify"
  echo "current_theme = Mine" > "$T/home/.config/spicetify/config-xpui.ini"
}
state() { (cd "$T/home" && find . -type f -exec shasum {} + | sort); }

fresh
before=$(state)
out=$(HOME="$T/home" GH=/usr/bin/false bash "$root/tools/install.sh" 2>&1 < /dev/null)
code=$?
check "install.sh stops when Spicetify was already there" '[ "$code" -ne 0 ]'
check "install.sh says what to do instead" 'printf "%s" "$out" | grep -qi "already use Spicetify"'
check "install.sh changed nothing" '[ "$before" = "$(state)" ]'

out=$(printf 'y\n' | HOME="$T/home" bash "$root/tools/uninstall.sh" 2>&1)
code=$?
check "uninstall.sh stops when install.sh didn't install Spicetify" '[ "$code" -ne 0 ]'
check "uninstall.sh changed nothing" '[ "$before" = "$(state)" ]'

mkdir -p "$T/home/.config/spicetify/nateay"
touch "$T/home/.config/spicetify/nateay/installed-by-nateay"
before=$(state)
out=$(printf 'n\n' | HOME="$T/home" bash "$root/tools/uninstall.sh" 2>&1)
check "uninstall.sh asks first, and no means no" '[ "$before" = "$(state)" ]'
out=$(HOME="$T/home" bash "$root/tools/uninstall.sh" 2>&1 < /dev/null)
check "no answer means no too" '[ "$before" = "$(state)" ]'
echo "strangers: $pass passed, $fails failed"
[ "$fails" -eq 0 ]
