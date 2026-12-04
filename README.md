<div align="center">

# 汉 HanziNote

**A personal Mandarin review notebook for Android: reading, listening and writing from memory.**
_Offline, no account, no server. Each skill has its own spaced-repetition schedule (FSRS-7)._

[![CI](https://img.shields.io/github/actions/workflow/status/jonathan-is-working/hanzi-note/ci.yml?branch=main&style=for-the-badge&logo=githubactions&logoColor=white&label=CI)](https://github.com/jonathan-is-working/hanzi-note/actions/workflows/ci.yml)
[![Android](https://img.shields.io/badge/Android-7%2B%20·%20target%2016-3DDC84?style=for-the-badge&logo=android&logoColor=white)](#-quick-start)
[![Capacitor](https://img.shields.io/badge/Capacitor-8-119EFF?style=for-the-badge&logo=capacitor&logoColor=white)](https://capacitorjs.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/License-MIT%20%2F%20Apache--2.0-blue?style=for-the-badge)](#-license)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen?style=for-the-badge)](CONTRIBUTING.md)

<p align="center">
  <a href="#-preview">Preview</a> •
  <a href="#-features">Features</a> •
  <a href="#-principles">Principles</a> •
  <a href="#-quick-start">Quick Start</a> •
  <a href="#-updates">Updates</a> •
  <a href="#-importing-words">JSON Import</a> •
  <a href="#%EF%B8%8F-commands">Commands</a> •
  <a href="#-continuous-integration">CI</a> •
  <a href="#-contributing">Contributing</a> •
  <a href="#-license">License</a>
</p>

</div>

---

## 🖼️ Preview

<div align="center">

| Today (Light) | Notebook (Light) | Stroke Order (Light) |
| :---: | :---: | :---: |
| <img src="assets/screenshots/today-light.png" alt="Today screen in light theme" width="240" /> | <img src="assets/screenshots/notebook-light.png" alt="Notebook screen with theme filters" width="240" /> | <img src="assets/screenshots/strokes-light.png" alt="Stroke order animation with Hanzi Writer" width="240" /> |

| Dashboard & Heatmap (Dark) | Word Entry (Dark) | Writing from Memory (Dark) |
| :---: | :---: | :---: |
| <img src="assets/screenshots/dashboard-dark.png" alt="Dashboard and 12-week heatmap in dark theme" width="240" /> | <img src="assets/screenshots/entry-dark.png" alt="Word entry with per-skill FSRS states" width="240" /> | <img src="assets/screenshots/review-writing-dark.png" alt="Writing from memory canvas in dark theme" width="240" /> |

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
- **Bundled dictionaries**: CC-CEDICT (English) and CFDICT (French), searchable by character, pinyin or translation.
- **Word list import** (plain text or themed JSON): one field is enough, the dictionary fills in the rest.
- **Dashboard**: notebook progress, last 7 days, per-skill coverage, 12-week activity heatmap.
- **Backup / restore** to a single JSON file, validated before any change.
- **Optional daily reminder** (inexact notification, no exact-alarm permission).
- **English and French interface**: follows the phone language, or set it in **Settings → Language**; meanings are shown in the interface language.
- **Material 3 Expressive / Material You**: wallpaper-based colors, light and dark themes.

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
├── assets/screenshots/         # README app previews (light & dark)
├── android/                    # Capacitor project + local Java plugins
│   └── app/src/main/java/com/jonathan/hanzinote/
│       ├── DocumentPickerPlugin.java   # export / import through the Android picker (SAF)
│       ├── SystemThemePlugin.java      # Material You system color
│       └── TtsInfoPlugin.java          # text-to-speech engine info
├── data/sources/               # CFDICT / CC-CEDICT snapshots + SHA256SUMS
├── public/                     # data generated at build time (dictionaries, strokes)
├── scripts/
│   ├── build-data.mjs          # prebuild: dictionary shards, reverse indexes (pinyin, EN, FR), strokes, licenses
│   ├── android-debug.sh        # debug APK → adb
│   ├── android-release.sh      # signed APK → release/
│   ├── publish-release.sh      # GitHub release (Obtainium)
│   ├── ci/npm-ci.sh            # npm ci with native binding check
│   └── e2e/                    # acceptance tests on Android (CDP + adb)
└── src/
    ├── domain/                 # pure, tested logic: FSRS, review queue, lexicon, pinyin, backup…
    ├── adapters/               # SQLite (migrations), dictionary, strokes, TTS, notifications, documents
    ├── app/                    # services (snapshot, transactional grading, reminder), clock
    ├── i18n/                   # English / French catalogs, plural rules, meaning language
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
git clone https://github.com/jonathan-is-working/hanzi-note.git
cd hanzi-note
npm ci          # exact dependencies from the lockfile
npm run lint    # static analysis (oxlint)
npm test        # unit tests (Vitest)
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

The signing key lives **outside the repository**: `~/.hanzinote/keystore.properties` (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`). An update only installs over the previous version when signed with the same key, so back this folder up.

---

## 🔄 Updates

HanziNote never contacts a server, so it does not update itself. Signed APKs are published as **Releases** of this repository, which [Obtainium](https://github.com/ImranR98/Obtainium) can track from the phone:

```sh
# 1. bump package.json and versionCode / versionName (android/app/build.gradle)
scripts/android-release.sh     # 2. build and sign
git push                       # 3. push the version commit
scripts/publish-release.sh     # 4. tag v<version> + GitHub release with the APK and its SHA-256
```

In Obtainium: *Add app* → repository URL (`https://github.com/jonathan-is-working/hanzi-note`).

> Export your notebook before every update (**Settings → Backup**).

---

## 📥 Importing Words

From **Notebook → Import a list**, paste a plain-text list (one word per line) or a themed JSON document:

```json
{
  "format": "hanzinote-words",
  "version": 1,
  "theme": "Lesson 3 · Family",
  "words": [
    { "hanzi": "爸爸", "pinyin": "bàba", "translation": "dad" },
    { "hanzi": "妈妈" },
    { "pinyin": "gēge" },
    { "translation": "younger sister" }
  ]
}
```

Each word needs at least one of `hanzi`, `pinyin` (tone marks or numbers) or `translation` (English or French); the dictionary completes the rest. A bare JSON array is also accepted, where a string stands for the characters.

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

- 127 unit tests covering the domain (FSRS, review policy, lexicon, pinyin, backup, import, training), translation lookup, theme color schemes, and i18n catalogs.
- 18 acceptance tests run inside the real app on an Android 17 (API 37) **emulator**, injecting real touch events.

---

## 🤝 Contributing

Issues and pull requests are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a PR.

---

## 📜 License

Dual-licensed under [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option.

Third-party data keeps its original license, with attributions shown in the app (**Settings → Sources and licenses**):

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
