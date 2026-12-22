#!/bin/bash
# Runs every test: Python (LED font, build, selectors), then the sky engine under JavaScriptCore.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 -m unittest discover -s tests
bash tests/js/run.sh tests/js/test_sky.js
bash tests/harness/run.sh
bash tests/test_reapply.sh
bash tests/test_uninstall.sh
bash tests/test_strangers.sh
