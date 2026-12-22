#!/bin/bash
# Runs a JavaScript test of the sky engine under JavaScriptCore (osascript), since this Mac has no Node.
# Usage: tests/js/run.sh tests/js/test_sky.js
# The test sees NATEAY_GLYPHS, every src/js file but runtime.js, and the helpers in helpers.js. Times are New York's, whatever the Mac's
# own time zone, because the expected sunrises and greetings are New York's.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
{
  printf 'const NATEAY_GLYPHS = %s;\n' "$(cat "$root/src/led-glyphs.json")"
  for f in "$root"/src/js/*.js; do [ "$(basename "$f")" = runtime.js ] || cat "$f"; done
  cat "$here/helpers.js" "$1"
  printf '\nfinish();\n'
} > "$tmp/run.js"
TZ=America/New_York osascript -l JavaScript "$tmp/run.js"
