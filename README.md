# HanziNote

Carnet personnel de révision du mandarin pour Android : lecture, écoute et écriture de mémoire, chacune avec sa propre répétition espacée (FSRS-7). Hors ligne, sans compte ni serveur.

Spécification : [`docs/specs/HanziNote_URD_v4.0.md`](docs/specs/HanziNote_URD_v4.0.md) · audit : [`docs/specs/HanziNote_Audit_3e_avis_et_URD_v4.0.md`](docs/specs/HanziNote_Audit_3e_avis_et_URD_v4.0.md)

## État

| Jalon | Contenu | Statut |
|---|---|---|
| M0 | Spikes techniques sur Android | GO — [`docs/M0_REPORT.md`](docs/M0_REPORT.md) |
| M1 | Carnet : ajout, import multiligne, édition, recherche, dictionnaires locaux, sauvegarde | fait |
| M2 | Écriture honnête : animation, guidé, rappel libre verrouillé, comparaison, verdict | fait |
| M3 | SRS : FSRS versionné, transactions, séances Reading + Writing | fait |
| M4 | Écoute qualifiée par voix, homophones, repli | fait (qualification = action humaine) |
| M5 | Aujourd'hui, heatmap 12 semaines, rappel opt-in inexact | fait |
| M6 | Acceptation, licences, APK signé, guide de sauvegarde | fait — [`docs/ACCEPTANCE.md`](docs/ACCEPTANCE.md) |

**Toutes les validations Android ont été faites sur émulateur (API 37 / Android 17), pas sur le téléphone réel.** Voir les limites dans `docs/ACCEPTANCE.md`.

## Commandes

```bash
npm ci                          # dépendances exactes (lockfile)
npm test                        # tests unitaires du domaine (Vitest)
npm run build                   # données (dictionnaires, traits) + typecheck + bundle web
scripts/android-debug.sh        # APK debug → appareil/émulateur adb + lancement
VITE_E2E=1 scripts/android-debug.sh && node scripts/e2e/acceptance.mjs   # tests d'acceptation AT-01..15 sur Android
node scripts/m0/spa-touch.mjs 1.0  # banc tactile Hanzi Writer (SP-A)
scripts/android-release.sh      # APK release signé → release/ (clé : docs/RELEASE.md)
node scripts/e2e/screenshots.mjs docs/screenshots/m3   # captures clair/sombre (app e2e avec données)
```

Prérequis : Node ≥ 24 (testé 26.12), JDK 21, Android SDK (platform 36), `ANDROID_HOME` ou `~/Android/Sdk`.

## Architecture

```
src/domain/     logique pure et testée : fsrs (adapter ts-fsrs v6), reviewPolicy (file, notes autorisées),
                lexicon (propositions, import, doublons, recherche), pinyin, backup (format + validation),
                activity (heatmap), audio (qualification), reminder, strokeRecorder
src/adapters/   SQLite (repository + migrations), dictionnaire, traits, TTS, notifications, sélecteur SAF
src/app/        services (instantané, notation transactionnelle, rappel), horloge
src/ui/         écrans React (Aujourd'hui, Carnet, Ajout, Import, Fiche, Révision, Paramètres, Licences, Diagnostic)
android/        projet Capacitor + plugins locaux Java : DocumentPicker (SAF), TtsInfo (moteur TTS), SystemTheme (Material You)
scripts/        build des données, release, e2e, banc SP-A
data/sources/   snapshots CFDICT / CC-CEDICT (+ SHA256SUMS)
```

Interface : Material 3 Expressive / Material You, clair et sombre — [`docs/UI_DESIGN.md`](docs/UI_DESIGN.md), captures dans `docs/screenshots/m3/`.

Reprise de travail : [`docs/HANDOFF.md`](docs/HANDOFF.md). Décisions, versions et licences : [`docs/REGISTER.md`](docs/REGISTER.md). Sauvegarde : [`docs/GUIDE_SAUVEGARDE.md`](docs/GUIDE_SAUVEGARDE.md).
