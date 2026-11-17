<div align="center">

# 汉 HanziNote

**Carnet personnel de révision du mandarin pour Android : lecture, écoute et écriture de mémoire.**
_Hors ligne, sans compte ni serveur. Chaque compétence a sa propre répétition espacée (FSRS-7)._

[![Android](https://img.shields.io/badge/Android-7%2B%20·%20cible%2016-3DDC84?style=for-the-badge&logo=android&logoColor=white)](#-démarrage-rapide)
[![Capacitor](https://img.shields.io/badge/Capacitor-8-119EFF?style=for-the-badge&logo=capacitor&logoColor=white)](https://capacitorjs.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![CI](https://img.shields.io/badge/CI-GitHub%20Actions-success?style=for-the-badge&logo=githubactions&logoColor=white)](#-intégration-continue)
[![Licence](https://img.shields.io/badge/Licence-MIT%20%7C%20Apache--2.0-blue?style=for-the-badge)](#-licence)

<p align="center">
  <a href="#-fonctionnalités">Fonctionnalités</a> •
  <a href="#-principes">Principes</a> •
  <a href="#-démarrage-rapide">Démarrage rapide</a> •
  <a href="#-mises-à-jour">Mises à jour</a> •
  <a href="#-importer-des-mots">Import JSON</a> •
  <a href="#%EF%B8%8F-commandes">Commandes</a> •
  <a href="#-intégration-continue">CI</a> •
  <a href="#-licence">Licence</a>
</p>

</div>

---

## ✨ Fonctionnalités

| Compétence | Exercice | Évaluation |
| :--- | :--- | :--- |
| **Lecture** | caractère → sens + pinyin | Again · Hard · Good · Easy |
| **Écoute** | audio (synthèse vocale hors ligne) → mot + sens | Again · Hard · Good · Easy |
| **Écriture** | pinyin + sens → dessin libre, puis comparaison | autoévaluation |

- **Répétition espacée FSRS-7** ([ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs)) : un état par mot et par compétence, une seule note par mot et par jour.
- **Réentraînement illimité** après « Again », sans fausser le calendrier.
- **Entraînement libre** : illimité, hors calendrier, avec une dominante (8 combinaisons caractère / pinyin / sens / audio) ou en aléatoire, filtrable par thème.
- **Ordre des traits** : animation, tracé guidé ou tracé libre ([Hanzi Writer](https://hanziwriter.org/), 9 574 caractères).
- **Dictionnaires embarqués** : CFDICT (français) et CC-CEDICT (anglais), recherche par caractère, pinyin ou traduction.
- **Import** d'une liste de mots (texte ou JSON à thème) : un seul champ suffit, le dictionnaire complète le reste.
- **Tableau de bord** : progression du carnet, 7 derniers jours, compétences, activité sur 12 semaines.
- **Sauvegarde / restauration** en un fichier JSON vérifié avant toute modification.
- **Rappel quotidien** facultatif (notification inexacte, sans permission d'alarme exacte).
- **Material 3 Expressive / Material You** : couleurs du fond d'écran, thème clair et sombre.

---

## 🧭 Principes

- **Vos données restent sur le téléphone** : SQLite local, aucune requête réseau, aucun compte, aucune télémétrie.
- **Transactions atomiques** : chaque note enregistre l'événement et le nouvel état SRS ensemble, de façon idempotente.
- **L'entraînement ne touche jamais au calendrier** : tracé guidé, entraînement libre et réentraînement sont journalisés à part.
- **Versions figées** : dépendances exactes (`save-exact`), sources des dictionnaires versionnées avec leur empreinte SHA-256.

---

## 📁 Structure du projet

```text
.
├── .github/workflows/ci.yml    # lint, tests, build web, APK debug
├── android/                    # projet Capacitor + plugins Java locaux
│   └── app/src/main/java/com/jonathan/hanzinote/
│       ├── DocumentPickerPlugin.java   # export / import via le sélecteur Android (SAF)
│       ├── SystemThemePlugin.java      # couleur Material You du système
│       └── TtsInfoPlugin.java          # moteur de synthèse vocale
├── data/sources/               # snapshots CFDICT / CC-CEDICT + SHA256SUMS
├── docs/                       # décisions, acceptation, design, format d'import, sauvegarde
├── public/                     # données générées au build (dictionnaires, traits)
├── scripts/
│   ├── build-data.mjs          # prébuild : fragments de dictionnaires, index inverses, traits, licences
│   ├── android-debug.sh        # APK debug → adb
│   ├── android-release.sh      # APK signé → release/
│   ├── publish-release.sh      # release GitHub (Obtainium)
│   └── e2e/                    # tests d'acceptation sur Android (CDP + adb)
└── src/
    ├── domain/                 # logique pure testée : FSRS, file de révision, lexique, pinyin, sauvegarde…
    ├── adapters/               # SQLite (migrations), dictionnaire, traits, TTS, notifications, documents
    ├── app/                    # services (instantané, notation transactionnelle, rappel), horloge
    └── ui/                     # écrans React, composants M3, thème
```

---

## 🚀 Démarrage rapide

### 1. Prérequis

- Node.js ≥ 24 (testé avec 26.12)
- JDK 21
- Android SDK (plateforme 36), via `ANDROID_HOME` ou `~/Android/Sdk`

### 2. Installer et vérifier

```sh
npm ci          # dépendances exactes du lockfile
npm test        # tests unitaires du domaine (Vitest)
npm run build   # données + vérification des types + bundle web
```

### 3. Lancer sur Android

Branchez un téléphone en débogage USB, ou démarrez un émulateur, puis :

```sh
scripts/android-debug.sh
```

### 4. Construire l'APK signé

```sh
scripts/android-release.sh   # → release/HanziNote-<version>.apk + SHA-256
```

La clé de signature vit **hors du dépôt** dans `~/.hanzinote/` ; voir [`docs/RELEASE.md`](docs/RELEASE.md). Une mise à jour ne s'installe par-dessus l'ancienne version que si elle est signée avec la même clé.

---

## 🔄 Mises à jour

HanziNote ne contacte aucun serveur et ne se met donc pas à jour seul. Les APK signés sont publiés dans les **Releases** de ce dépôt, que [Obtainium](https://github.com/ImranR98/Obtainium) peut suivre depuis le téléphone :

```sh
# 1. incrémenter package.json et versionCode / versionName (android/app/build.gradle)
scripts/android-release.sh     # 2. construire et signer
git push                       # 3. pousser le commit de version
scripts/publish-release.sh     # 4. tag v<version> + release GitHub avec l'APK et son SHA-256
```

Dans Obtainium : *Ajouter une app* → URL du dépôt. Comme le dépôt est privé, il faut un jeton GitHub en lecture seule (*fine-grained*, permission *Contents: read*).

> Exportez votre carnet avant chaque mise à jour (**Paramètres → Sauvegarde**).

---

## 📥 Importer des mots

Depuis **Carnet → Importer une liste**, collez une liste en texte (un mot par ligne) ou un JSON à thème :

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

Le caractère, le pinyin ou la traduction suffit : le dictionnaire complète le reste. Spécification complète : [`docs/FORMAT_IMPORT.md`](docs/FORMAT_IMPORT.md).

---

## ⌨️ Commandes

| Commande | Description |
| :--- | :--- |
| `npm ci` | Installe les dépendances exactes |
| `npm test` | Tests unitaires (Vitest) |
| `npm run lint` | Analyse statique (oxlint) |
| `npm run build` | Génère les données, vérifie les types, construit le bundle web |
| `scripts/android-debug.sh` | Construit et installe l'APK debug via adb |
| `VITE_E2E=1 scripts/android-debug.sh && node scripts/e2e/acceptance.mjs` | Tests d'acceptation sur Android (⚠ efface les données de l'app) |
| `node scripts/e2e/screenshots.mjs <dossier>` | Captures clair / sombre des écrans principaux |
| `scripts/android-release.sh` | APK signé dans `release/` |
| `scripts/publish-release.sh` | Publie la version courante en release GitHub |

---

## 🤖 Intégration continue

Le workflow [`.github/workflows/ci.yml`](.github/workflows/ci.yml) s'exécute à chaque push sur `main` et sur chaque pull request :

1. **Web** : `npm ci`, lint, tests unitaires, build (données, types, bundle).
2. **Android** : `cap sync`, puis `assembleDebug` avec JDK 21 ; l'APK debug est téléchargeable depuis l'exécution.

L'APK **signé** n'est jamais construit en CI : la clé ne quitte pas la machine de développement.

---

## 🧪 Validation

- 105 tests unitaires sur le domaine (FSRS, politique de révision, lexique, pinyin, sauvegarde, import, entraînement).
- 18 tests d'acceptation exécutés dans l'application réelle sur **émulateur** Android 17 (API 37), en injectant de vrais événements tactiles. Résultats : [`docs/ACCEPTANCE.md`](docs/ACCEPTANCE.md).

---

## 📚 Documentation

| Document | Contenu |
| :--- | :--- |
| [`docs/REGISTER.md`](docs/REGISTER.md) | Versions, licences, décisions de conception, défauts corrigés |
| [`docs/ACCEPTANCE.md`](docs/ACCEPTANCE.md) | Matrice d'acceptation et résultats |
| [`docs/UI_DESIGN.md`](docs/UI_DESIGN.md) | Design system Material 3 Expressive |
| [`docs/FORMAT_IMPORT.md`](docs/FORMAT_IMPORT.md) | Format JSON d'import |
| [`docs/GUIDE_SAUVEGARDE.md`](docs/GUIDE_SAUVEGARDE.md) | Sauvegarder, restaurer, changer de téléphone |
| [`docs/RELEASE.md`](docs/RELEASE.md) | Clé de signature, construction et installation de l'APK |
| [`docs/M0_REPORT.md`](docs/M0_REPORT.md) | Validation technique initiale (SQLite, FSRS, traits, TTS, sauvegarde, dictionnaires) |

---

## 📜 Licence

Le code est distribué au choix sous licence [MIT](LICENSE-MIT) ou [Apache 2.0](LICENSE-APACHE).

Les données tierces gardent leur licence d'origine. Leurs mentions sont affichées dans l'application (**Paramètres → Sources et licences**) :

| Données | Licence |
| :--- | :--- |
| [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict) | CC BY-SA 4.0 |
| [CFDICT](https://chine.in) | CC BY-SA 3.0 |
| [hanzi-writer-data](https://github.com/chanind/hanzi-writer-data) (traits) | Arphic Public License |
| [Google Sans Flex](https://fonts.google.com/specimen/Google+Sans+Flex) | SIL OFL 1.1 |
| [Material Symbols](https://github.com/google/material-design-icons) | Apache 2.0 |

<div align="center">
  <sub>Fait pour apprendre le mandarin, un caractère à la fois. 加油！</sub>
</div>
