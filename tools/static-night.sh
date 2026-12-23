#!/bin/bash
# Draws src/static-night.png with the theme's own picture code (src/js/scene.js): Home's still night, shown only when
# theme.js can't run. Run it after changing scene.js. Uses headless Chrome, like the page tests.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
{
  echo '<!DOCTYPE html><canvas id="c" width="570" height="213"></canvas><pre id="out"></pre><script>'
  cat "$root/src/js/scene.js"
  cat <<'JS'
var c = document.getElementById("c"), x = c.getContext("2d"), image = x.createImageData(570, 213);
var grid = skyGrid(570, 213, { sun: null, moon: { x: 0.62, y: 0.28, phase: 0.42 }, stars: 1, lift: 0, warmth: 0 });
for (var i = 0; i < grid.length; i++) { var k = skyColor(grid[i], 0); image.data.set([k[0], k[1], k[2], 255], 4 * i); }
x.putImageData(image, 0, 0);
document.getElementById("out").textContent = c.toDataURL("image/png").split(",")[1];
JS
  echo '</script>'
} > "$tmp/night.html"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --use-mock-keychain --disable-gpu --user-data-dir="$tmp/profile" \
  --dump-dom "file://$tmp/night.html" 2> /dev/null | python3 -c 'import base64, re, sys
open(sys.argv[1], "wb").write(base64.b64decode(re.search(r"<pre id=\"out\">([^<]+)</pre>", sys.stdin.read()).group(1)))' "$root/src/static-night.png"
echo "wrote src/static-night.png ($(stat -f %z "$root/src/static-night.png") bytes)"
