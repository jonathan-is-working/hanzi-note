#!/bin/bash
# Publie release/HanziNote-<version>.apk comme release GitHub v<version> (suivie par Obtainium).
# Prérequis : scripts/android-release.sh exécuté, arbre git propre, commit poussé, `gh` authentifié.
set -euo pipefail
cd "$(dirname "$0")/.."
V=$(node -p 'require("./package.json").version')
APK="release/HanziNote-$V.apk"
[ -f "$APK" ] || { echo "APK absent : lancer scripts/android-release.sh"; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "Arbre git non propre"; exit 1; }
git fetch -q origin
[ "$(git rev-parse HEAD)" = "$(git rev-parse '@{u}')" ] || { echo "HEAD n'est pas poussé"; exit 1; }
(cd release && sha256sum "HanziNote-$V.apk" > "HanziNote-$V.apk.sha256")
git tag -a "v$V" -m "HanziNote $V"
git push -q origin "v$V"
gh release create "v$V" "$APK" "$APK.sha256" --title "HanziNote $V" --generate-notes
