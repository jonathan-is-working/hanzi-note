#!/bin/bash
# Publishes release/HanziNote-<version>.apk as GitHub release v<version> (tracked by Obtainium).
# Requires: scripts/android-release.sh run, clean git tree, commit pushed, `gh` authenticated.
set -euo pipefail
cd "$(dirname "$0")/.."
V=$(node -p 'require("./package.json").version')
APK="release/HanziNote-$V.apk"
[ -f "$APK" ] || { echo "APK not found: run scripts/android-release.sh"; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "Git working tree is not clean"; exit 1; }
git fetch -q origin
[ "$(git rev-parse HEAD)" = "$(git rev-parse '@{u}')" ] || { echo "HEAD is not pushed"; exit 1; }
(cd release && sha256sum "HanziNote-$V.apk" > "HanziNote-$V.apk.sha256")
git tag -a "v$V" -m "HanziNote $V"
git push -q origin "v$V"
gh release create "v$V" "$APK" "$APK.sha256" --title "HanziNote $V" --generate-notes
