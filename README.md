<div align="center">

# 汉 HanziNote

**An offline Mandarin review notebook for Android: reading, listening, and writing from memory.**

[![CI](https://github.com/jonathan-is-working/hanzi-note/actions/workflows/ci.yml/badge.svg)](https://github.com/jonathan-is-working/hanzi-note/actions/workflows/ci.yml)
[![Android 7+](https://img.shields.io/badge/Android-7%2B-3ddc84)](#install)
[![License: MIT or Apache-2.0](https://img.shields.io/badge/license-MIT%20%2F%20Apache--2.0-blue)](#license)

Keep the words you are learning on your phone and practise them in English or French.
No account, no server, no telemetry.

<img src="assets/screenshots/today-light.png" alt="Today screen with reviews due and progress, light theme" width="240"> <img src="assets/screenshots/strokes-light.png" alt="Stroke order animation for a character" width="240"> <img src="assets/screenshots/review-writing-dark.png" alt="Writing a word from memory, dark theme" width="240">

</div>

## Features

- **Each skill gets its own schedule.** FSRS-7 tracks reading, listening and writing separately for every word, so a word you can read but not write comes back for writing.
- **Draw it until your hand knows it.** Watch the stroke order animation, trace it with guidance or draw freely, and run free practice by theme.
- **Type one thing, get the rest.** Give hanzi, pinyin or a meaning, and the bundled dictionaries propose the missing English and French.
- **Your notebook works without a connection.** Words stay on the phone, with JSON export and restore, a 12-week activity heatmap, and light and dark themes.

## Install

You need Node.js 24 or later, JDK 21, the Android SDK with platform 36 (in `ANDROID_HOME` or `~/Android/Sdk`), and `adb` on your `PATH`. The app runs on Android 7 or later.

```sh
git clone https://github.com/jonathan-is-working/hanzi-note.git
cd hanzi-note
npm ci
scripts/android-debug.sh
```

The script builds a debug APK, installs it on the connected device or emulator, and launches it.

For a signed release, keep your keystore outside the repository and describe it in `~/.hanzinote/keystore.properties` (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`). Run `scripts/android-release.sh`, then publish with `scripts/publish-release.sh`, which pushes a tag and creates a GitHub release. [Obtainium](https://github.com/ImranR98/Obtainium) can track published APKs on Android.

## Import your word list

In **Notebook**, choose **Import a list**, then paste plain text (one word per line) or a themed JSON document:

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

One field is enough for each word (`hanzi`, `pinyin`, or an English or French `translation`); the bundled dictionaries fill in the rest. A bare JSON array of strings or objects also works.

## More screens

| Notebook | Word entry | Dashboard |
| :---: | :---: | :---: |
| <img src="assets/screenshots/notebook-light.png" alt="Notebook list with theme filters" width="220"> | <img src="assets/screenshots/entry-dark.png" alt="Word entry with a review state per skill" width="220"> | <img src="assets/screenshots/dashboard-dark.png" alt="Skill progress and 12-week activity heatmap" width="220"> |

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

## Contributing

Issues and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) has the local checks and guidelines.

## License

[MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option.

Third-party data keeps its original license. The app shows the attributions in **Settings**, under **Sources and licenses**.

| Data | License |
| :--- | :--- |
| [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict) | CC BY-SA 4.0 |
| [CFDICT](https://chine.in) | CC BY-SA 3.0 |
| [hanzi-writer-data](https://github.com/chanind/hanzi-writer-data) | Arphic Public License |
| [Google Sans Flex](https://fonts.google.com/specimen/Google+Sans+Flex) | SIL OFL 1.1 |
| [Material Symbols](https://github.com/google/material-design-icons) | Apache 2.0 |
