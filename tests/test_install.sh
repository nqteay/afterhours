#!/bin/bash
# The last steps of tools/install.sh, on a pretend Mac where everything is downloaded already: the theme and the update helper are
# put in place, and a macOS that refuses the helper at first is asked again. A fake home folder; nothing real is touched.
set -u
root=$(cd "$(dirname "$0")/.." && pwd)
if [ "$(uname -sm)" != "Darwin arm64" ] || [ ! -d /Applications/Spotify.app ]; then echo "install: skipped (needs a Mac with Apple silicon and Spotify)"; exit 0; fi
pass=0
fails=0
check() { if eval "$2"; then pass=$((pass + 1)); else echo "FAIL $1"; fails=$((fails + 1)); fi; }
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
H="$T/home"
# On a copy of the project: installing builds the theme, and the page tests may be reading the real one right now.
mkdir "$T/project" && cp -R "$root/src" "$root/tools" "$T/project/" && root="$T/project"
fresh() { # $1: how many times macOS refuses the helper
  rm -rf "$H"
  mkdir -p "$H/.spicetify" "$H/.config/spicetify/CustomApps/marketplace" "$H/.config/spicetify/nateay" "$T/bin"
  touch "$H/.config/spicetify/nateay/installed-by-nateay" "$H/.config/spicetify/CustomApps/marketplace/index.js" "$H/calls"
  echo "custom_apps = marketplace" > "$H/.config/spicetify/config-xpui.ini"
  cat > "$H/.spicetify/spicetify" <<EOF
#!/bin/bash
case "\$1" in --version) echo 2.46.7 ;; -c) echo "$H/.config/spicetify/config-xpui.ini" ;; *) echo "spicetify \$*" >> "$H/calls" ;; esac
EOF
  cat > "$T/bin/launchctl" <<EOF
#!/bin/bash
echo "launchctl \$1" >> "$H/calls"
[ "\$1" = bootstrap ] || exit 0
[ "\$(grep -c "launchctl bootstrap" "$H/calls")" -gt $1 ] || { echo "Bootstrap failed: 5: Input/output error" >&2; exit 5; }
EOF
  chmod +x "$H/.spicetify/spicetify" "$T/bin/launchctl"
}
install() { out=$(HOME="$H" GH=/usr/bin/false LAUNCHCTL="$T/bin/launchctl" RETRY_WAIT=0.01 PATH="$T/bin:$PATH" bash "$root/tools/install.sh" 2>&1 < /dev/null); code=$?; }
tries() { grep -c "launchctl bootstrap" "$H/calls"; }
agent="$H/Library/LaunchAgents/com.nateay.spotify-theme.plist"

fresh 0; install
check "it finishes" '[ "$code" = 0 ]'
check "the built theme is copied" 'cmp -s "$root/theme/user.css" "$H/.config/spicetify/Themes/Afterhours/user.css" && cmp -s "$root/theme/theme.js" "$H/.config/spicetify/Themes/Afterhours/theme.js"'
check "the helper is in place" 'cmp -s "$root/tools/reapply.sh" "$H/.config/spicetify/nateay/reapply.sh" && grep -q "$H/.config/spicetify/nateay" "$agent" && ! grep -q __HELPER__ "$agent"'
check "a willing macOS is asked once" '[ "$(tries)" = 1 ]'
install
check "running it twice is fine" '[ "$code" = 0 ] && [ "$(tries)" = 2 ]'

echo "old" > "$root/theme/user.css"; fresh 0; install
check "after an update it installs a new build, not the old one" '[ "$code" = 0 ] && grep -q "Nateay LED" "$H/.config/spicetify/Themes/Afterhours/user.css"'

fresh 3; install
check "a macOS that refuses at first is asked again" '[ "$code" = 0 ] && [ "$(tries)" = 4 ] && printf "%s" "$out" | grep -q "Installed the update helper"'
check "and its first refusals aren't shown" '! printf "%s" "$out" | grep -q "Bootstrap failed"'

fresh 999; install
check "it gives up after a few tries" '[ "$(tries)" -le 12 ]'
check "and says what happens then, without calling the install a failure" '[ "$code" = 0 ] && printf "%s" "$out" | grep -qi "next time you log in"'

echo "install: $pass passed, $fails failed"
[ "$fails" -eq 0 ]
