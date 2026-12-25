# Contributing

Thanks for your interest! Issues and pull requests are welcome.

## Before opening a pull request

Make sure all checks pass locally before opening a PR:

```sh
npm ci
npm run lint
npm test
npm run build
```

CI runs the same checks on every push and pull request, plus an Android debug APK build via Capacitor and Gradle (see [`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

If you have an Android device or emulator connected, you can also run the end-to-end acceptance suite (note: this wipes the app's local database on the target device):

```sh
VITE_E2E=1 scripts/android-debug.sh
node scripts/e2e/acceptance.mjs
```

## Guidelines

- **Offline-first and private by design.** No network requests, telemetry, analytics, or external accounts. Never commit keystores, `keystore.properties`, tokens, or personal backups.
- **Protect SRS invariants.**
  - At most one SRS grade per word, skill, and day.
  - Each grade writes the review event and the updated SRS state inside a single idempotent SQLite transaction.
  - Free training, guided stroke tracing, and post-*Again* retries never mutate `skill_state`.
- **Keep English and French in sync.** Any UI copy added to `src/i18n/en.ts` must also be added to `src/i18n/fr.ts` (enforced by the i18n unit tests).
- **Exact dependencies and verifiable data.** Keep dependencies pinned (`save-exact`) and update `data/sources/SHA256SUMS` whenever dictionary snapshots change.
- **Keep `README.md` and `docs/` accurate** when commands, scripts, or project layout change.

## Reporting bugs

Please include the app version (`package.json` / `versionName`), your Android version and device (or emulator), steps to reproduce, and any relevant logcat output without personal data.

By contributing, you agree that your contributions are licensed under the project's terms (MIT OR Apache-2.0).
