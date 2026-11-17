<div align="center">

# 汉 HanziNote

**A personal Mandarin review notebook for Android: reading, listening and writing from memory.**
_Offline, no account, no server. Each skill has its own spaced-repetition schedule (FSRS-7)._

[![Android](https://img.shields.io/badge/Android-7%2B%20·%20target%2016-3DDC84?style=for-the-badge&logo=android&logoColor=white)](#-quick-start)
[![Capacitor](https://img.shields.io/badge/Capacitor-8-119EFF?style=for-the-badge&logo=capacitor&logoColor=white)](https://capacitorjs.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![CI](https://img.shields.io/badge/CI-GitHub%20Actions-success?style=for-the-badge&logo=githubactions&logoColor=white)](#-continuous-integration)
[![License](https://img.shields.io/badge/License-MIT%20%7C%20Apache--2.0-blue?style=for-the-badge)](#-license)

<p align="center">
  <a href="#-features">Features</a> •
  <a href="#-principles">Principles</a> •
  <a href="#-quick-start">Quick Start</a> •
  <a href="#-updates">Updates</a> •
  <a href="#-importing-words">JSON Import</a> •
  <a href="#%EF%B8%8F-commands">Commands</a> •
  <a href="#-continuous-integration">CI</a> •
  <a href="#-license">License</a>
</p>

</div>

---

## ✨ Features

| Skill | Exercise | Grading |
| :--- | :--- | :--- |
| **Reading** | character → meaning + pinyin | Again · Hard · Good · Easy |
| **Listening** | audio (offline text-to-speech) → word + meaning | Again · Hard · Good · Easy |
| **Writing** | pinyin + meaning → free-hand drawing, then comparison | self-assessment |

- **FSRS-7 spaced repetition** ([ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs)): one state per word and skill, one grade per word per day.
- **Unlimited retry** after *Again*, without skewing the schedule.
- **Free training**: unlimited and off-schedule, with a chosen mode (8 character / pinyin / meaning / audio combinations) or random, filterable by theme.
- **Stroke order**: animation, guided tracing or free tracing ([Hanzi Writer](https://hanziwriter.org/), 9,574 characters).
- **Bundled dictionaries**: CFDICT (French) and CC-CEDICT (English), searchable by character, pinyin or translation.
- **Word list import** (plain text or themed JSON): one field is enough, the dictionary fills in the rest.
- **Dashboard**: notebook progress, last 7 days, per-skill coverage, 12-week activity heatmap.
- **Backup / restore** to a single JSON file, validated before any change.
- **Optional daily reminder** (inexact notification, no exact-alarm permission).
- **Material 3 Expressive / Material You**: wallpaper-based colors, light and dark themes.

> The app interface is in French.

---

## 🧭 Principles

- **Your data stays on the phone**: local SQLite, no network requests, no account, no telemetry.
- **Atomic writes**: each grade stores the event and the new SRS state in one idempotent transaction.
- **Practice never touches the schedule**: guided tracing, free training and retries are logged separately.
- **Pinned versions**: exact dependencies (`save-exact`), dictionary sources versioned with their SHA-256.

---

## 📁 Project Structure

```text
.
├── .github/workflows/ci.yml    # lint, tests, web build, debug APK
├── android/                    # Capacitor project + local Java plugins
│   └── app/src/main/java/com/jonathan/hanzinote/
│       ├── DocumentPickerPlugin.java   # export / import through the Android picker (SAF)
│       ├── SystemThemePlugin.java      # Material You system color
│       └── TtsInfoPlugin.java          # text-to-speech engine info
├── data/sources/               # CFDICT / CC-CEDICT snapshots + SHA256SUMS
├── docs/                       # decisions, acceptance, design, import format, backup (French)
├── public/                     # data generated at build time (dictionaries, strokes)
├── scripts/
│   ├── build-data.mjs          # prebuild: dictionary shards, reverse indexes, strokes, licenses
│   ├── android-debug.sh        # debug APK → adb
│   ├── android-release.sh      # signed APK → release/
│   ├── publish-release.sh      # GitHub release (Obtainium)
│   ├── ci/npm-ci.sh            # npm ci with native binding check
│   └── e2e/                    # acceptance tests on Android (CDP + adb)
└── src/
    ├── domain/                 # pure, tested logic: FSRS, review queue, lexicon, pinyin, backup…
    ├── adapters/               # SQLite (migrations), dictionary, strokes, TTS, notifications, documents
    ├── app/                    # services (snapshot, transactional grading, reminder), clock
    └── ui/                     # React screens, M3 components, theme
```

---

## 🚀 Quick Start

### 1. Prerequisites

- Node.js ≥ 24 (tested with 26.12)
- JDK 21
- Android SDK (platform 36), via `ANDROID_HOME` or `~/Android/Sdk`

### 2. Install and verify

```sh
npm ci          # exact dependencies from the lockfile
npm test        # domain unit tests (Vitest)
npm run build   # data + type check + web bundle
```

### 3. Run on Android

Connect a phone with USB debugging enabled, or start an emulator, then:

```sh
scripts/android-debug.sh
```

### 4. Build the signed APK

```sh
scripts/android-release.sh   # → release/HanziNote-<version>.apk + SHA-256
```

The signing key lives **outside the repository** in `~/.hanzinote/`; see [`docs/RELEASE.md`](docs/RELEASE.md). An update only installs over the previous version when signed with the same key.

---

## 🔄 Updates

HanziNote never contacts a server, so it does not update itself. Signed APKs are published as **Releases** of this repository, which [Obtainium](https://github.com/ImranR98/Obtainium) can track from the phone:

```sh
# 1. bump package.json and versionCode / versionName (android/app/build.gradle)
scripts/android-release.sh     # 2. build and sign
git push                       # 3. push the version commit
scripts/publish-release.sh     # 4. tag v<version> + GitHub release with the APK and its SHA-256
```

In Obtainium: *Add app* → repository URL. Since the repository is private, add a read-only GitHub token (*fine-grained*, *Contents: read*).

> Export your notebook before every update (**Paramètres → Sauvegarde**).

---

## 📥 Importing Words

From **Carnet → Importer une liste**, paste a plain-text list (one word per line) or a themed JSON document:

```json
{
  "format": "hanzinote-words",
  "version": 1,
  "theme": "Leçon 3 · La famille",
  "words": [
    { "hanzi": "爸爸", "pinyin": "bàba", "translation": "papa" },
    { "hanzi": "妈妈" },
    { "pinyin": "gēge" },
    { "translation": "sœur cadette" }
  ]
}
```

The character, the pinyin or the translation alone is enough: the dictionary completes the rest. Full specification: [`docs/FORMAT_IMPORT.md`](docs/FORMAT_IMPORT.md).

---

## ⌨️ Commands

| Command | Description |
| :--- | :--- |
| `npm ci` | Install exact dependencies |
| `npm test` | Unit tests (Vitest) |
| `npm run lint` | Static analysis (oxlint) |
| `npm run build` | Generate data, type check, build the web bundle |
| `scripts/android-debug.sh` | Build and install the debug APK via adb |
| `VITE_E2E=1 scripts/android-debug.sh && node scripts/e2e/acceptance.mjs` | Acceptance tests on Android (⚠ wipes app data) |
| `node scripts/e2e/screenshots.mjs <dir>` | Light / dark screenshots of the main screens |
| `scripts/android-release.sh` | Signed APK in `release/` |
| `scripts/publish-release.sh` | Publish the current version as a GitHub release |

---

## 🤖 Continuous Integration

The [`.github/workflows/ci.yml`](.github/workflows/ci.yml) workflow runs on every push to `main` and on every pull request:

1. **Web**: install, lint, unit tests, build (data, types, bundle).
2. **Android**: `cap sync`, then `assembleDebug` with JDK 21; the debug APK is downloadable from the run.

The **signed** APK is never built in CI: the key never leaves the development machine.

---

## 🧪 Validation

- 105 unit tests covering the domain (FSRS, review policy, lexicon, pinyin, backup, import, training).
- 18 acceptance tests run inside the real app on an Android 17 (API 37) **emulator**, injecting real touch events. Results: [`docs/ACCEPTANCE.md`](docs/ACCEPTANCE.md).

---

## 📚 Documentation

Project documents are written in French.

| Document | Content |
| :--- | :--- |
| [`docs/REGISTER.md`](docs/REGISTER.md) | Versions, licenses, design decisions, fixed defects |
| [`docs/ACCEPTANCE.md`](docs/ACCEPTANCE.md) | Acceptance matrix and results |
| [`docs/UI_DESIGN.md`](docs/UI_DESIGN.md) | Material 3 Expressive design system |
| [`docs/FORMAT_IMPORT.md`](docs/FORMAT_IMPORT.md) | JSON import format |
| [`docs/GUIDE_SAUVEGARDE.md`](docs/GUIDE_SAUVEGARDE.md) | Backup, restore, moving to a new phone |
| [`docs/RELEASE.md`](docs/RELEASE.md) | Signing key, building and installing the APK |
| [`docs/M0_REPORT.md`](docs/M0_REPORT.md) | Initial technical validation (SQLite, FSRS, strokes, TTS, backup, dictionaries) |

---

## 📜 License

The code is dual-licensed under [MIT](LICENSE-MIT) or [Apache 2.0](LICENSE-APACHE), at your option.

Third-party data keeps its original license, with attributions shown in the app (**Paramètres → Sources et licences**):

| Data | License |
| :--- | :--- |
| [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict) | CC BY-SA 4.0 |
| [CFDICT](https://chine.in) | CC BY-SA 3.0 |
| [hanzi-writer-data](https://github.com/chanind/hanzi-writer-data) (strokes) | Arphic Public License |
| [Google Sans Flex](https://fonts.google.com/specimen/Google+Sans+Flex) | SIL OFL 1.1 |
| [Material Symbols](https://github.com/google/material-design-icons) | Apache 2.0 |

<div align="center">
  <sub>Built to learn Mandarin, one character at a time. 加油！</sub>
</div>
