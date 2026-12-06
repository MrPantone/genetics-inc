#!/usr/bin/env bash
# Genetics Inc. page smoke tests in a headless browser (needs node + playwright;
# not part of check_mod.sh, MrPantone's PC has no playwright). From the repo root:
#   bash geneticsinc/tests/smoke/run_smoke.sh
# Builds the page's js folder as the build does (shared/js + geneticsinc js),
# then: the park page's menu (panel), and the market page with fake offers
# (badges, settings applied, English log lines). Screenshots go to $TMPDIR.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../../.." && pwd)"
W="$(mktemp -d)"
mkdir -p "$W/js"
cp "$ROOT"/shared/js/*.js "$ROOT"/geneticsinc/ui/UIGameface/js/mods/geneticsinc/*.js "$W/js/"
cp "$ROOT"/geneticsinc/ui/UIGameface/GeneticsInc/logo.svg "$W/"
node "$HERE/smoke_panel.js" "$W" park.js
node "$HERE/smoke_panel.js" "$W" geneticsinc.js
node "$HERE/smoke_market.js" "$W"
