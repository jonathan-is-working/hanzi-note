<div align="center">

# 汉 HanziNote

**Recognise the character, but can't write it? Practise exactly that.**

[![CI](https://github.com/jonathan-is-working/hanzi-note/actions/workflows/ci.yml/badge.svg)](https://github.com/jonathan-is-working/hanzi-note/actions/workflows/ci.yml)
[![Android 7+](https://img.shields.io/badge/Android-7%2B-3ddc84)](#quick-start)
[![License: MIT or Apache-2.0](https://img.shields.io/badge/license-MIT%20%2F%20Apache--2.0-blue)](#license)

An offline Mandarin review notebook for Android: your words, with English or French meanings.

<img src="assets/screenshots/strokes-light.png" alt="Stroke order animation for a character" width="240"> <img src="assets/screenshots/review-writing-dark.png" alt="Writing a word from memory, dark theme" width="240"> <img src="assets/screenshots/today-light.png" alt="Today screen with reviews due and progress, light theme" width="240">

</div>

## Features

- **Write it from memory** - watch the stroke order, trace it, then draw it alone.
- **Work on your weak side** - reading, listening and writing each come back separately.
- **Type just what you know** - `dad` or its pinyin gets suggestions for the rest.
- **Study on the metro** - works offline, with no account, server or telemetry.

## Quick Start

You need Node.js 24 or later, JDK 21, the Android SDK with platform 36 (in `ANDROID_HOME` or `~/Android/Sdk`), and `adb` on your `PATH`. The app runs on Android 7 or later.

```sh
git clone https://github.com/jonathan-is-working/hanzi-note.git
cd hanzi-note
npm ci
scripts/android-debug.sh
```

The script builds a debug APK, installs it on the connected device or emulator, and launches it.

Already have a word list? In **Notebook**, choose **Import a list** and paste one word per line.

[Import formats](docs/import.md) | [More screens](docs/screens.md) | [Commands and releases](docs/development.md)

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
| [AR PL KaitiM GB and AR PL SungtiL GB](https://ftp.gnu.org/non-gnu/chinese-fonts-truetype/) | Arphic Public License |
| [Google Sans Flex](https://fonts.google.com/specimen/Google+Sans+Flex) | SIL OFL 1.1 |
| [Material Symbols](https://github.com/google/material-design-icons) | Apache 2.0 |
