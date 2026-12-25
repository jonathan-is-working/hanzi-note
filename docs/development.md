# Commands and releases

See the [requirements](../README.md#quick-start) first.

## Commands

| Command | What it does |
| :--- | :--- |
| `npm ci` | Install the exact dependencies |
| `npm run lint` | Run `oxlint` |
| `npm test` | Run the unit tests (`vitest`) |
| `npm run build` | Generate dictionary and stroke data, typecheck, build the web bundle |
| `scripts/android-debug.sh` | Build, install and launch the debug APK |
| `scripts/android-release.sh` | Test, then build a signed APK in `release/` and print its SHA-256 (needs build-tools 36.1.0) |
| `scripts/publish-release.sh` | Tag `v<version>` and publish the GitHub release |
| `VITE_E2E=1 scripts/android-debug.sh && node scripts/e2e/acceptance.mjs` | Run the Android end-to-end suite (wipes app data) |
| `node scripts/e2e/screenshots.mjs <DIR>` | Capture light and dark screenshots from an end-to-end build |

## Signed releases

For a signed release, keep your keystore outside the repository and describe it in `~/.hanzinote/keystore.properties` (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`). Run `scripts/android-release.sh`, then publish with `scripts/publish-release.sh`, which pushes a tag and creates a GitHub release. [Obtainium](https://github.com/ImranR98/Obtainium) can track published APKs on Android.
