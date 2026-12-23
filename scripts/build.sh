#!/usr/bin/env bash
# Builds the PDF and the link preview image from index.html with headless Chrome.
set -euo pipefail
cd "$(dirname "$0")/.."

CHROME="${CHROME:-google-chrome}"
URL="file://$PWD/index.html"

mkdir -p downloads
"$CHROME" --headless=new --disable-gpu --no-pdf-header-footer --virtual-time-budget=15000 \
  --print-to-pdf="downloads/dash-onboarding-ru.pdf" "$URL?pdf"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --window-size=1200,630 --virtual-time-budget=15000 \
  --screenshot="assets/og-cover.png" "$URL?og"
