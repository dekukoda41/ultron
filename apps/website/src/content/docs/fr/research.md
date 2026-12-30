---
title: Notes d'ingénierie
description: Sources, comparaisons et compromis qui sous-tendent l'architecture, la CI/CD, le packaging et les choix de site web d'ULTRON.
---

Ce document consigne les pratiques externes et les observations du projet qui ont guidé les décisions d'ULTRON en matière d'architecture, de CI/CD, de packaging et de site web (décembre 2026).

## Recommandations officielles

- [Tauri v2 — pipeline GitHub Actions](https://v2.tauri.app/distribute/pipelines/github/) : les compilations matricielles par système d'exploitation sont obligatoires car les paquets natifs ne peuvent pas être compilés en croisé ; la page recommande `tauri-action`, la mise en cache de Node/npm, la mise en cache de Rust et les dépendances système Linux. ULTRON utilise la CLI Tauri officielle et une matrice GitHub Actions réutilisable afin que la même compilation de plateforme serve à la fois la CI et la publication.
- [Tauri v2 — ressources](https://v2.tauri.app/develop/resources/) et [fichiers de configuration](https://v2.tauri.app/develop/configuration-files/) : le `bundle.resources` sous forme de table conserve les chemins de destination dans le répertoire de ressources de la plateforme, et les fichiers de configuration de plateforme sont fusionnés dans `tauri.conf.json`. ULTRON utilise `tauri.<platform>.conf.json` pour placer la bibliothèque PDFium épinglée dans le répertoire de ressources Linux, le répertoire de l'exécutable Windows et `Contents/Resources` sur macOS.
- [Référence d'utilisation sécurisée de GitHub Actions](https://docs.github.com/en/actions/reference/security/secure-use) : permissions `GITHUB_TOKEN` au moindre privilège, épinglage des actions tierces sur le SHA complet du commit, contrôles de concurrence et aucune extraction de code non fiable via `pull_request_target`. Tous les workflows épinglent les actions sur des SHA complets, n'accordent `contents: write` qu'à la tâche de publication et conservent des groupes de concurrence sur la CI et les publications.
- [Cargo Book — intégration continue](https://doc.rust-lang.org/cargo/guide/continuous-integration.html) : vérifier le formatage, exécuter Clippy avec les avertissements en erreur, tester le fichier de verrouillage (`--locked`) et garder une compilation sans avertissements.
- [Tauri v2 — signature de code macOS](https://v2.tauri.app/distribute/sign/macos/) : la signature ad hoc ou de développeur et la version minimale du système doivent correspondre aux dépendances natives. ULTRON fixe macOS 13.4 comme minimum et lie le compiler-rt de clang pour les objets ONNX Runtime CoreML lors des compilations de publication avec LTO (en amont `pykeio/ort#681`, `rust-lang/rust#164915`).

## Comparaison avec des projets matures

| Projet | Pratique observée | Appliquée à ULTRON |
|---|---|---|
| Spacedrive | Actions de configuration composites, `Swatinem/rust-cache`, permissions d'écriture réservées à la publication, vérification des sommes de contrôle dans les tâches de test de fumée. | `Swatinem/rust-cache` épinglé par mode/plateforme, workflow réutilisable, portée d'écriture limitée à la publication, `SHA256SUMS.txt`. |
| GitButler | Workflows réutilisables et tâches de compilation par cible ; paquets natifs Linux/macOS/Windows plus CLI. | Un seul `.github/workflows/desktop-build.yml` appelé par la CI et la publication ; la CLI est compilée et empaquetée avec l'application de bureau. |
| Clash Verge Rev / CC-Switch | Tâches de publication matricielles, archive zip portable Windows, AppImage/deb/rpm Linux, dmg et archive `.app` macOS, nommage fixe des artefacts. | Archives de bureau et CLI portables avec marqueur de mode portable, `.deb`/`.rpm`/AppImage natifs, programme d'installation `.msi`/NSIS, `.dmg`/zip `.app` macOS. |
| Yaak | Runtime natif intégré dans `bundle.resources`, SHA-256 épinglé lors du téléchargement, artefacts de provenance/sommes de contrôle. | PDFium vérifié pour chaque plateforme et intégré via les tables de ressources Tauri ; sommes de contrôle de publication générées une fois toutes les tâches terminées. |
| Exemples officiels Tauri / linXiv | `pdfium` récupéré depuis une version épinglée de `bblanchon/pdfium-binaries` et mappé dans les ressources. | `scripts/fetch-pdfium.sh` vérifie les cinq valeurs SHA-256 des archives prises en charge ; les configurations de plateforme mappent la bibliothèque dans les paquets. |
| Analyse Graphify d'ULTRON | Le cœur, la CLI et le backend Tauri étaient déjà en couches, mais le modèle de départ franchissait les frontières des crates et `pipeline.rs` mélangeait les responsabilités de planification/application/inspection. | Le modèle partagé, la validation d'environnement et les assistants atomiques ont été déplacés dans `ultron-core` ; le pipeline a été scindé en modules `plan`, `apply` et `inspect` avec l'API publique préservée. |

## Compromis assumés

- **macOS arm64 uniquement** : la pile épinglée ONNX Runtime / `oar-ocr` n'a pas de binaire `x86_64-apple-darwin` précompilé, la CI et la publication ciblent donc Apple Silicon plutôt que d'annoncer un paquet Intel impossible à compiler.
- **Workflows CI et publication séparés** : les déclencheurs et les permissions diffèrent (validation des PR contre publication étiquetée). La logique de compilation partagée est factorisée dans un workflow `workflow_call` unique plutôt que dans un workflow unique aux conditions fragiles.
- **Mode portable par marqueur** : les binaires de bureau et CLI vérifient la présence de `ultron.portable` (ou de `ULTRON_PORTABLE`) afin que les archives extraites conservent la configuration, les secrets, les listes de noms, les modèles d'OCR et l'historique dans le dossier ; les paquets installés continuent d'utiliser les répertoires de profil du système d'exploitation.
- **Validation avant persistance** : les modifications de paramètres sont appliquées à une candidate en mémoire et validées avec `ultron_core::config::validate_base` avant le remplacement de `.env` ou `config.yaml`. Les problèmes de préparation du fournisseur restent visibles sans bloquer l'enregistrement des paramètres sans rapport.

## Fondations du site web (décembre 2026)

Le site du projet et la documentation sont passés d'une page statique écrite à la main plus un dossier `docs/` à la racine à une application unique Astro + Starlight sous `apps/website`.

| Option | Pourquoi elle a été ou non retenue |
|---|---|
| **Astro 7 + Starlight 0.43** (retenue) | HTML statique par défaut, sans runtime de framework sur la page d'accueil ; recherche Pagefind, barre latérale, plan de site et coque de documentation thématisable intégrés ; composants Astro personnalisés pour la page d'accueil. Le projet Tauri lui-même fait tourner son site et sa documentation sur Astro + Starlight. |
| Docusaurus 4 | Mature, mais livre une application monopage React et reste le plus lourd pour une page d'accueil et cinq pages de documentation. Son versionnement intégré n'est pas nécessaire pendant la bêta. |
| VitePress | Rapide et sobre, mais la ligne stable 1.6 n'a pas été mise à jour depuis 2025 tandis que la 2.0 reste en alpha ; personnaliser une page d'accueil impose d'écrire un thème Vue. |
| Next.js + Nextra / Fumadocs | Runtime React et instabilité du framework pour un site essentiellement statique ; Nextra n'avait publié ni version ni commit sur la branche principale depuis plusieurs mois. |
| MkDocs Material | Chaîne d'outils Python dans un dépôt Rust + Node, et fin de vie annoncée en amont pour mai 2027. |
| Docsify | Affiche le Markdown dans le navigateur, ce qui dégrade le premier rendu, l'accès sans JavaScript et le SEO. |

### Ce qui a changé

- **Une seule source pour la documentation** : `guide`, `providers`, `cli`, `architecture` et `research` résident dans `apps/website/src/content/docs/` et alimentent les routes de documentation déployées. L'ancien dossier `site/` a été supprimé.
- **Astro + Starlight** : `astro check` vérifie les types du contenu et des composants ; la compilation émet `dist/`, le plan de site, la recherche Pagefind et les routes statiques sous le chemin de base `/ultron/`. La page d'accueil est un fichier autonome `src/pages/index.astro` ; la documentation utilise Starlight avec de légers remplacements d'en-tête et de pied de page.
- **Identité d'instrument de précision en obsidienne** : le site et la documentation partagent un système visuel sombre : surfaces en obsidienne, filets fins, rouge signal réservé aux actions et aux états, cyan pour la télémétrie. La typographie est unifiée avec l'application de bureau autour de polices auto-hébergées et sous-ensemblées : Space Grotesk, JetBrains Mono et Noto Sans/Kufi Arabic. Le logo, les favicons, les icônes de l'application et l'illustration d'accueil partagent la marque abstraite « Scan Channel » — un canal en U en acier traversé par une fente signal — sans personnage humanoïde. La page d'accueil associe la proposition de renommage concrète à un schéma des limites de confidentialité, une matrice de plateformes honnête et un héros centré sur la relecture ; la documentation propose un thème clair à partir des mêmes jetons. Aucune requête tierce n'est effectuée au chargement.
- **Jetons accessibles** : les boutons principaux utilisent un rouge signal profond (`#c41632`) avec texte blanc cassé pour dépasser le niveau AA du WCAG sur surfaces sombres et claires ; le rouge signal vif est limité aux accents décoratifs, bordures et indicateurs d'état. Les jetons de texte principal et secondaire sont réglés pour le contraste AA dans les deux thèmes. Les anneaux de focus utilisent le cyan sur obsidienne et un cyan profond sur papier. Les animations respectent `prefers-reduced-motion`, et la navigation mobile est un tiroir piégeant le focus qui se ferme avec Échap, un clic extérieur ou un redimensionnement.
- **Exemples corrects** : les commandes présentées dans la documentation et sur le site sont de vraies commandes CLI (`inspect`, `rename --dry-run`, `rename --plan plan.json`, `apply plan.json`, `undo`). L'ancienne commande `rename … --apply` du site n'existait pas.
- **Contenu de publication au moment de la compilation** : la version, la liste des plateformes, la somme de contrôle et les liens de publication sont de simples liens rendus à la compilation. Le navigateur n'appelle pas l'API GitHub.
- **Validation sans payer un framework** : `apps/website/scripts/validate-build.mjs` vérifie les routes requises (dont les pages 404 localisées en `noindex`), les métadonnées canoniques/OG, le chemin de base, les liens et fragments internes, les ressources sous le chemin de base, la parité des icônes avec `assets/icon.svg`, l'auto-hébergement exclusif des ressources HTML/CSS, un seul `h1` par page, l'absence d'anciennes références de marque, les textes obligatoires et les budgets gzip HTML et polices. Biome analyse TypeScript, configuration, JSON et CSS.
- **CI et déploiement** :
  - `ci.yml` exécute la tâche **Website checks** (installation, lint, compilation, validation) à chaque demande de fusion et poussée sur `main`, et audite le fichier de verrouillage du site dans la tâche d'audit des dépendances.
  - `pages.yml` gère le déploiement lors des poussées sur `main` touchant `apps/website/**` ou `assets/icon.svg`. Il compile, valide, téléverse l'artefact Pages et déploie dans une tâche séparée disposant de `pages: write` et `id-token: write`. Le groupe de concurrence Pages est sérialisé et jamais annulé par le groupe `cancel-in-progress` de la CI.
  - Le workflow de déploiement ne s'exécute pas sur les demandes de fusion, car ce dépôt ne dispose pas de service public d'aperçu de déploiement Pages ; les compilations de PR restent dans **Website checks**. `pages.yml` n'utilise pas de filtres de chemins sur les demandes de fusion, ce qui évite le piège du contrôle requis ignoré.
  - Dependabot surveille `/apps/website` séparément de `/apps/desktop`, car chaque application possède son propre fichier de verrouillage.

### Site multilingue (anglais, français, arabe)

- **Routage** : les `locales` Starlight (`root` anglais, `fr`, `ar` avec `dir: 'rtl'`) génèrent `/guide/`, `/fr/guide/` et `/ar/guide/` depuis `src/content/docs/{,fr/,ar/}`. Les pages d'accueil et de versions reproduisent ces chemins dans `src/pages/{,fr/,ar/}` via les composants partagés `HomePage`/`ReleasesPage` et `SiteLayout`.
- **Un dictionnaire typé** : `src/i18n/landing.ts` contient les chaînes anglaises, françaises et arabes de toutes les surfaces d'accueil, de versions et de chrome du site. Les littéraux français et arabes sont typés sur la forme anglaise, donc une clé manquante fait échouer `astro check`.
- **Métadonnées et découverte** : chaque page localisée définit `<html lang dir>`, une URL canonique auto-référente, des alternates `hreflang` absolus pour `en`, `fr`, `ar` et `x-default`, un titre/une description/une locale OG localisés et `inLanguage` dans le JSON-LD. Les pages 404 localisées envoient `noindex`. Les sélecteurs utilisent les noms natifs et `aria-current="page"` ; le site ne redirige jamais automatiquement selon la langue du navigateur.
- **RTL et typographie arabe** : la mise en page utilise des propriétés logiques et des glyphes directionnels miroir. Les pages arabes chargent des sous-ensembles auto-hébergés de Noto Sans Arabic (corps) et Noto Kufi Arabic (titres) via `unicode-range`, sans interlettrage, avec une interligne plus ample et `dir="ltr"` sur le code, les noms de fichiers, les versions et les exemples de terminal.
- **Recherche** : Pagefind est multilingue et indexe chaque `<html lang>` séparément ; le sélecteur de langue de l'en-tête conserve la page équivalente.
- **Vérification** : `scripts/validate-build.mjs` vérifie les routes localisées et les pages 404, `lang`/`dir`, les balises canoniques/hreflang/OG, les options du sélecteur de langue, les entrées du plan de site, les textes arabes/français et les polices auto-hébergées, en plus des liens et fragments.

### Normes du dépôt

La même passe a ajouté une [politique de support](https://github.com/dekukoda41/ultron/blob/main/SUPPORT.md), un court [document de gouvernance](https://github.com/dekukoda41/ultron/blob/main/GOVERNANCE.md), une [déclaration d'accessibilité](https://github.com/dekukoda41/ultron/blob/main/ACCESSIBILITY.md), CODEOWNERS, des catégories de notes de version, des modèles de ticket/PR actualisés et les textes complets des licences de polices sous `assets/licenses/`. `THIRD_PARTY_NOTICES.md` ne décrit plus un autre projet et ne contient plus les polices egui supprimées.

### Sources et lectures complémentaires

- [Documentation Astro](https://docs.astro.build/) et [Déployer sur GitHub Pages](https://docs.astro.build/en/guides/deploy/github/)
- [Documentation Starlight](https://starlight.astro.build/), [CSS et thèmes](https://starlight.astro.build/guides/css-and-tailwind/) et [remplacement de composants](https://starlight.astro.build/guides/overriding-components/)
- [Dépôt du site Tauri](https://github.com/tauri-apps/tauri-docs) (Astro + Starlight) et [guide GitHub Actions pour Tauri v2](https://v2.tauri.app/distribute/pipelines/github/)
- [GitHub Pages : utilisation de workflows personnalisés](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) et [résolution des problèmes de contrôles de statut requis](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/collaborating-on-repositories-with-code-quality-features/troubleshooting-required-status-checks)
- [Fichiers de santé communautaire GitHub](https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/about-community-profiles-for-public-repositories) et [notes de version générées automatiquement](https://docs.github.com/en/repositories/releasing-projects-on-github/automatically-generated-release-notes)
- [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) et [Semantic Versioning](https://semver.org/)
