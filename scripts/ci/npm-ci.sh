#!/bin/bash
# npm ci avec contrôle des binaires natifs : npm ignore en silence une dépendance optionnelle
# dont le téléchargement échoue (npm/cli#4828), ce qui casse oxlint/vite plus loin.
set -euo pipefail
NATIVE=(@oxlint/binding-linux-x64-gnu @rolldown/binding-linux-x64-gnu lightningcss-linux-x64-gnu)
for attempt in 1 2 3; do
  npm ci --no-audit --no-fund
  missing=()
  for m in "${NATIVE[@]}"; do [ -d "node_modules/$m" ] || missing+=("$m"); done
  [ ${#missing[@]} -eq 0 ] && exit 0
  echo "::warning::essai $attempt : binaires natifs manquants : ${missing[*]}"
done
exit 1
