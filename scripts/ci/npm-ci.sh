#!/bin/bash
# npm ci with a native binding check: npm silently skips an optional dependency
# whose download fails (npm/cli#4828), which later breaks oxlint/vite.
set -euo pipefail
NATIVE=(@oxlint/binding-linux-x64-gnu @rolldown/binding-linux-x64-gnu lightningcss-linux-x64-gnu)
for attempt in 1 2 3; do
  npm ci --no-audit --no-fund
  missing=()
  for m in "${NATIVE[@]}"; do [ -d "node_modules/$m" ] || missing+=("$m"); done
  [ ${#missing[@]} -eq 0 ] && exit 0
  echo "::warning::attempt $attempt: missing native bindings: ${missing[*]}"
done
exit 1
