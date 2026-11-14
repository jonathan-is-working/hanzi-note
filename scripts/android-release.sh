#!/bin/bash
# APK release signé pour installation privée (build NORMALE : aucun crochet e2e).
set -euo pipefail
cd "$(dirname "$0")/.."
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
[ -f "$HOME/.hanzinote/keystore.properties" ] || { echo "Clé absente : voir docs/RELEASE.md"; exit 1; }
unset VITE_E2E
npm test --silent
npm run build --silent
npx cap sync android >/dev/null
(cd android && ./gradlew assembleRelease -q)
APK=android/app/build/outputs/apk/release/app-release.apk
"$ANDROID_HOME/build-tools/36.1.0/apksigner" verify --print-certs "$APK" | head -3
mkdir -p release && cp "$APK" "release/HanziNote-$(node -p 'require("./package.json").version').apk"
sha256sum release/*.apk
