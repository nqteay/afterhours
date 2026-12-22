#!/bin/bash
# Runs the page tests in headless Chrome on a fake Spotify page with the freshly built theme, in three variants:
# normal, without theme.js (the no-script fallback), and with reduced motion. New York time, like the sky tests.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
python3 "$root/tools/build.py" > /dev/null
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
# The three variants don't depend on each other, so they run side by side, each with its own Chrome profile.
check() {
  local variant=$1 out=$2 flags=()
  [ "$variant" = "?reduced=1" ] && flags=(--force-prefers-reduced-motion)
  TZ=America/New_York "$chrome" --headless=new --disable-gpu --allow-file-access-from-files --user-data-dir="$out.profile" \
    ${flags[@]+"${flags[@]}"} --virtual-time-budget=20000 --dump-dom "file://$here/index.html$variant" 2>/dev/null > "$out.html"
  python3 -c 'import html, re, sys
m = re.search(r"<pre id=\"results\">(.*?)</pre>", sys.stdin.read(), re.S)
print(html.unescape(m.group(1).strip()) if m and m.group(1).strip() else "FAIL the page never reported")' < "$out.html" > "$out.txt"
}
check "" "$tmp/1" &
check "?nojs=1" "$tmp/2" &
check "?reduced=1" "$tmp/3" &
wait
sed "s/^/[normal] /" "$tmp/1.txt"
sed "s/^/[?nojs=1] /" "$tmp/2.txt"
sed "s/^/[?reduced=1] /" "$tmp/3.txt"
total=$(cat "$tmp"/*.txt | grep -c '^\(PASS\|FAIL\)')
failed=$(cat "$tmp"/*.txt | grep -c '^FAIL' || true)
echo "harness: $((total - failed)) of $total passed"
[ "$failed" -eq 0 ]
