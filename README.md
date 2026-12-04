<div align="center">

# 汉 HanziNote

**An offline Mandarin review notebook for Android: reading, listening, and writing from memory.**
_No account, no server, no telemetry. Independent FSRS-7 scheduling for every skill._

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
  <a href="#-quick-start">Quick Start</a> •
  <a href="#-importing-words">JSON Import</a> •
  <a href="#%EF%B8%8F-commands">Commands</a> •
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
| **Listening** | offline TTS audio → word + meaning | Again · Hard · Good · Easy |
| **Writing** | pinyin + meaning → free-hand drawing & comparison | self-assessment |

- **FSRS-7 spaced repetition** ([ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs)): one schedule per word and skill, with unlimited retries after *Again* without skewing intervals.
- **Free practice & stroke order**: unlimited off-schedule training (8 modes, filterable by theme) plus animated, guided, and free stroke tracing ([Hanzi Writer](https://hanziwriter.org/), 9,574 characters).
- **Bundled dictionaries & import**: offline CC-CEDICT (EN) and CFDICT (FR) lookup with plain-text or themed JSON list import.
- **Progress dashboard**: mastery breakdown, 7-day activity chart, per-skill coverage, and 12-week heatmap.
- **Private & offline-first**: local SQLite storage, no network calls, single-file JSON backup/restore, and optional daily reminders.
- **Material 3 Expressive · EN & FR**: Material You and Cinnabar themes in light/dark mode; follows system language or switches in **Settings**.

---

## 🚀 Quick Start

**Prerequisites:** Node.js ≥ 24, JDK 21, and Android SDK (platform 36 via `ANDROID_HOME` or `~/Android/Sdk`).

```sh
git clone https://github.com/jonathan-is-working/hanzi-note.git
cd hanzi-note
npm ci
scripts/android-debug.sh   # build and install debug APK on a connected device/emulator
```

For signed releases, keep your keystore outside the repo at `~/.hanzinote/keystore.properties` (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`), run `scripts/android-release.sh`, and publish via `scripts/publish-release.sh`. Published APKs can be tracked on Android with [Obtainium](https://github.com/ImranR98/Obtainium).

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

Any single field (`hanzi`, `pinyin`, or English/French `translation`) is enough—the bundled dictionaries fill in the rest. A bare JSON array of strings or objects is also accepted.

---

## ⌨️ Commands

| Command | Description |
| :--- | :--- |
| `npm ci` | Install exact dependencies |
| `npm run lint` | Run static analysis (`oxlint`) |
| `npm test` | Run unit tests (`vitest`) |
| `npm run build` | Generate dictionary/stroke data, typecheck, and build web bundle |
| `scripts/android-debug.sh` | Build and install debug APK via `adb` |
| `scripts/android-release.sh` | Build signed release APK + SHA-256 in `release/` |
| `scripts/publish-release.sh` | Tag `v<version>` and publish GitHub release (Obtainium) |
| `VITE_E2E=1 scripts/android-debug.sh && node scripts/e2e/acceptance.mjs` | Run Android E2E acceptance suite (wipes app data) |
| `node scripts/e2e/screenshots.mjs <dir>` | Capture light/dark screenshots on Android |

---

## 🤝 Contributing

Issues and pull requests are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for local checks and guidelines.

---

## 📜 License

Dual-licensed under [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option.

Third-party data keeps its original license (attributions are also shown in **Settings → Sources and licenses**):

| Data | License |
| :--- | :--- |
| [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict) | CC BY-SA 4.0 |
| [CFDICT](https://chine.in) | CC BY-SA 3.0 |
| [hanzi-writer-data](https://github.com/chanind/hanzi-writer-data) | Arphic Public License |
| [Google Sans Flex](https://fonts.google.com/specimen/Google+Sans+Flex) | SIL OFL 1.1 |
| [Material Symbols](https://github.com/google/material-design-icons) | Apache 2.0 |

<div align="center">
  <sub>Built to learn Mandarin, one character at a time. 加油！</sub>
</div>
