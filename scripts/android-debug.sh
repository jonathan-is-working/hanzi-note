#!/bin/bash
# Builds web + debug APK, installs it on the current adb device/emulator and launches the app.
set -euo pipefail
cd "$(dirname "$0")/.."
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
npm run build --silent
npx cap sync android >/dev/null
(cd android && ./gradlew assembleDebug -q)
adb install -r android/app/build/outputs/apk/debug/app-debug.apk >/dev/null
adb shell am start -n com.jonathan.hanzinote/.MainActivity >/dev/null
echo "installed and launched"
