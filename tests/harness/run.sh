#!/bin/bash
# Runs the page tests in headless Chrome on a fake Spotify page with the freshly built theme, in four variants: normal,
# without theme.js (the no-script fallback), with reduced motion (and long enough to see the sky redraw by itself), and at
# Spotify's 70% zoom on a Retina screen, where nothing is a whole pixel by itself. The big view's rough edges (rough.js) have pages of
# their own. New York time, like the sky tests.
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
  local variant=$1 out=$2 budget=210000 flags=(--window-size=1600,1000)
  case "$variant" in
    *reduced=1*) flags+=(--force-prefers-reduced-motion); budget=280000 ;;
    *zoom=1*) flags=(--window-size=2240,1400 --force-device-scale-factor=1.38889) ;;
  esac
  TZ=America/New_York "$chrome" --headless=new --use-mock-keychain --disable-gpu --allow-file-access-from-files --user-data-dir="$out.profile" \
    ${flags[@]+"${flags[@]}"} --virtual-time-budget=$budget --dump-dom "file://$here/index.html$variant" 2>/dev/null > "$out.html"
  python3 -c 'import html, re, sys
m = re.search(r"<pre id=\"results\">(.*?)</pre>", sys.stdin.read(), re.S)
print(html.unescape(m.group(1).strip()) if m and m.group(1).strip() else "FAIL the page never reported")' < "$out.html" > "$out.txt"
}
variants=("" "?nojs=1" "?reduced=1" "?zoom=1" "?rough=1" "?rough=1&reduced=1" "?rough=1&zoom=1")
for i in "${!variants[@]}"; do check "${variants[$i]}" "$tmp/$i" & done
wait
for i in "${!variants[@]}"; do variant=${variants[$i]:-normal}; sed "s/^/[${variant//&/\\&}] /" "$tmp/$i.txt"; done
total=$(cat "$tmp"/*.txt | grep -c '^\(PASS\|FAIL\)')
failed=$(cat "$tmp"/*.txt | grep -c '^FAIL' || true)
echo "harness: $((total - failed)) of $total passed"
[ "$failed" -eq 0 ]
