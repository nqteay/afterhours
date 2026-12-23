#!/bin/bash
# Runs the page tests in headless Chrome on a fake Spotify page with the freshly built theme, in four variants: normal,
# without theme.js (the no-script fallback), with reduced motion (and long enough to see the sky redraw by itself), and at
# Spotify's 70% zoom on a Retina screen, where nothing is a whole pixel by itself. New York time, like the sky tests.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
# Only the build: tools/build.py run by itself would also copy it over the theme that's installed on this Mac.
python3 -c 'import sys; sys.path.insert(0, sys.argv[1] + "/tools"); import build; build.build(sys.argv[1])' "$root"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
# The variants don't depend on each other, so they run side by side, each with its own Chrome profile.
check() {
  local variant=$1 out=$2 budget=150000 flags=()
  [ "$variant" = "?reduced=1" ] && flags=(--force-prefers-reduced-motion) && budget=220000
  [ "$variant" = "?zoom=1" ] && flags=(--force-device-scale-factor=1.38889)
  TZ=America/New_York "$chrome" --headless=new --use-mock-keychain --disable-gpu --allow-file-access-from-files --user-data-dir="$out.profile" \
    ${flags[@]+"${flags[@]}"} --virtual-time-budget=$budget --dump-dom "file://$here/index.html$variant" 2>/dev/null > "$out.html"
  python3 -c 'import html, re, sys
m = re.search(r"<pre id=\"results\">(.*?)</pre>", sys.stdin.read(), re.S)
print(html.unescape(m.group(1).strip()) if m and m.group(1).strip() else "FAIL the page never reported")' < "$out.html" > "$out.txt"
}
check "" "$tmp/1" &
check "?nojs=1" "$tmp/2" &
check "?reduced=1" "$tmp/3" &
check "?zoom=1" "$tmp/4" &
wait
sed "s/^/[normal] /" "$tmp/1.txt"
sed "s/^/[?nojs=1] /" "$tmp/2.txt"
sed "s/^/[?reduced=1] /" "$tmp/3.txt"
sed "s/^/[?zoom=1] /" "$tmp/4.txt"
total=$(cat "$tmp"/*.txt | grep -c '^\(PASS\|FAIL\)')
failed=$(cat "$tmp"/*.txt | grep -c '^FAIL' || true)
echo "harness: $((total - failed)) of $total passed"
[ "$failed" -eq 0 ]
