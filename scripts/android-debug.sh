#!/bin/bash
# Build web + APK debug, installe sur l'appareil/émulateur adb courant et lance l'app.
set -euo pipefail
cd "$(dirname "$0")/.."
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
npm run build --silent
npx cap sync android >/dev/null
(cd android && ./gradlew assembleDebug -q)
adb install -r android/app/build/outputs/apk/debug/app-debug.apk >/dev/null
adb shell am start -n com.jonathan.hanzinote/.MainActivity >/dev/null
echo "installé et lancé"
