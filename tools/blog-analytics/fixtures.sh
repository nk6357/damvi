#!/bin/sh
# Only GET publicly served static files. Run inside a new, empty test directory.
set -eu
kit=$(cd "$(dirname "$0")" && pwd)
for file in home.html geo.html live.js analytics.js styles.css legal-documents.js other-services.js search-content.js seo.js service-search-content.js; do
  test ! -e "$file"
  case "$file" in
    home.html) url="/" ;;
    geo.html) url="/services/geo" ;;
    live.js) url="/app.js?v=6aa2d40f6f92" ;;
    styles.css) url="/styles.css?v=9298f3439516" ;;
    *) url="/$file?v=6aa2d40f6f92" ;;
  esac
  curl -q -fsS --max-time 20 "https://damvi.ru$url" -o "$file"
done
shasum -a 256 -c "$kit/fixtures.sha256"
