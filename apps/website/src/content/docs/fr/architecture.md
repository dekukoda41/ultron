---
title: Architecture
description: Frontières de l'espace de travail ULTRON, responsabilités du moteur Rust, adaptateurs de bureau et CLI, et site web.
---

ULTRON est un espace de travail Cargo avec un moteur indépendant de la plateforme et deux clients légers, plus un site web statique séparé. Les dépendances pointent vers l'intérieur : seul `ultron-core` possède le comportement métier.

```
apps/desktop/src             React + TypeScript + Vite UI
        │ Tauri IPC commands and progress events
        ▼
apps/desktop/src-tauri       ultron-desktop: Tauri commands over ultron-core
        │
        ▼
crates/core                  ultron-core: engine, persistence and pipeline
        ▲
        │
crates/cli                   ultron-cli / ultron binary

apps/website                 Astro + Starlight landing page and documentation
        │
        └── static HTML output deployed to GitHub Pages
```

## Crates et responsabilités

| Chemin | Responsabilité |
|---|---|
| `crates/core/src/config.rs` | Valeurs par défaut de la configuration, découverte, chargement YAML, validation, masquage des données sensibles et `Settings` typé. |
| `crates/core/src/config_edit.rs` | Modifications YAML préservant les commentaires et assistants pour le fichier `.env` privé, partagés par la configuration CLI et les Paramètres de bureau. |
| `crates/core/src/extract/` | Rendu de texte PDFium, routage OCR local, préparation de la vision, lecteurs DOCX/XLSX et évaluation de la qualité. |
| `crates/core/src/providers/` | Adaptateurs de fournisseurs bloquants (OpenAI, Anthropic, Gemini, xAI, Ollama), découverte de modèles avec pagination, nouvelles tentatives, validation de schéma et requêtes au décideur. |
| `crates/core/src/naming.rs`, `harmonize.rs`, `enrich/` | Génération de noms de fichiers et gestion des collisions, correspondance/apprentissage des listes de noms et enrichissement des métadonnées PDF. |
| `crates/core/src/journal.rs`, `fsx.rs` | Journal d'annulation réversible, primitives sécurisées de système de fichiers et verrouillage. |
| `crates/core/src/pipeline/` | `plan` (collecte + analyse déterministe), `apply` (validation, renommages, enrichissement, apprentissage) et `inspect` (diagnostics en lecture seule). |
| `crates/cli/src/` | Définitions Clap, gestionnaires de commandes, sortie JSON/NDJSON et `setup`. |
| `build-support/macos-compiler-rt.rs` | Assistant de script de compilation partagé qui lie le runtime de clang pour les objets ONNX Runtime CoreML lors des compilations de publication macOS. |
| `apps/desktop/src-tauri/src/` | Commandes Tauri regroupées par domaine : espace de travail, paramètres, noms, historique, état et mappage des erreurs API. |
| `apps/desktop/src/` | Vues, composants, dictionnaires i18n et pont IPC typé unique dans `lib/api.ts`. |
| `apps/website/` | Site de projet Astro + Starlight : page d'accueil éditoriale dans `src/pages/index.astro`, sections réutilisables dans `src/components/`, documentation dans `src/content/docs/` et contrôles de compilation dans `scripts/validate-build.mjs`. |
| `assets/` | Marque canonique (`icon.svg`), icônes de plateforme générées et textes de licence tiers. |

## Frontières d'exécution

- Les appels aux fournisseurs utilisent `reqwest::blocking` et s'exécutent sur des threads de travail. Les commandes Tauri les enveloppent dans `tauri::async_runtime::spawn_blocking` ; `ultron-core` ne les appelle jamais depuis un runtime Tokio.
- L'accès à PDFium est sérialisé via `ultron_core::extract::pdfium::with_pdfium`.
- Les modifications du système de fichiers passent par les assistants de `crates/core/src/fsx.rs`. Les renommages n'écrasent jamais d'entrées existantes et les éléments du plan sont vérifiés par hachage avant `apply`.
- Les modifications des paramètres valident la configuration candidate en mémoire avant l'écriture ; `.env` est lu strictement (jamais écrasé en silence) et les clés API restent dans le fichier privé.
- Les modèles de configuration, les métadonnées de version et les règles de validation résident dans le cœur ou sont vérifiés par `scripts/verify-version.mjs` afin d'éviter toute dérive entre les clients.

## Vérification et publication

- La CI exécute `cargo fmt`, Clippy, les tests du cœur et de la CLI, les contrôles Biome du frontend, la vérification des types/compilation/tests, le lint/la compilation/la validation du site web et le workflow partagé `desktop-build.yml`. Les demandes de fusion compilent uniquement le shell de bureau Linux x64 ; les poussées sur `main` couvrent la matrice complète Linux x64, Windows x64 et macOS arm64.
- Les contrôles de sécurité exécutent `cargo-audit` via `rustsec/audit-check`, `npm audit` pour les deux projets npm, et une revue des dépendances sur les demandes de fusion.
- GitHub Pages compile `apps/website` depuis les sources et déploie uniquement l'artefact `dist/` généré lorsque `apps/website/**`, `assets/icon.svg` ou le workflow Pages changent.
- Les étiquettes de version `v<version>` passent un contrôle préalable des métadonnées et appellent le même workflow réutilisable `desktop-build.yml` en mode publication. `scripts/package-release.sh` collecte les paquets natifs, les archives de bureau portables et les archives CLI portables ; PDFium est intégré via `apps/desktop/src-tauri/tauri.<platform>.conf.json` et localisé par `ultron_core::extract::pdfium::search_dirs`. La tâche de publication génère `SHA256SUMS.txt` et crée une version préliminaire. Consultez [le répertoire des workflows](https://github.com/dekukoda41/ultron/tree/main/.github/workflows).
