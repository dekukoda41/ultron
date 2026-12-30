---
title: Guide
description: Comment ULTRON lit les documents, gère le mode hors ligne, enrichit les PDF, met en correspondance les noms de société et prend en charge le flux de création dans l'application de bureau.
---

Comportement détaillé de l'application de bureau et de l'outil en ligne de commande `ultron`. Les options des commandes et leurs effets sont documentés dans `ultron <command> --help`, et chaque clé de configuration dans [`config.yaml.example`](https://github.com/dekukoda41/ultron/blob/main/config.yaml.example). Pour la configuration des fournisseurs, consultez [Fournisseurs et modèles](../providers/) ; pour les scripts, consultez [CLI et automatisation](../cli/).

## Comment les documents sont lus

La lecture se fait d'abord localement. Pour les PDF, chaque page parmi les `pdf.max_pages` premières pages (3 par défaut) est évaluée indépendamment par rapport à `pdf.text_quality_threshold` (0,8 par défaut) :

| Étape | Ce qui se passe | Coût | Paramètre |
|---|---|---|---|
| 1. Couche de texte | PDFium extrait le texte avec correction de l'ordre de lecture et des caractères corrompus, puis la lisibilité est évaluée. | Gratuit, local | Toujours |
| 2. OCR local | La page rendue est lue sur le processeur avec le pack de modèles PP-OCRv6. | Gratuit, hors ligne, ~0,5 s par page | `pdf.ocr` : `auto`, `true`, `false` (`on`/`off` acceptés comme alias) |
| 3. Vision IA | Les images des pages sont envoyées au modèle multimodal configuré. | Tarif du fournisseur par image | `pdf.vision` : `auto`, `true`, `false` (`on`/`off` acceptés comme alias) |

`auto` lance l'OCR lorsque le score de texte est inférieur au seuil, puis la vision lorsque la page reste sous le seuil après l'OCR. Les pages contenant de grandes images ou des dessins sont plafonnées à 0,75 afin qu'un logo ou un tampon soit d'abord relu par l'OCR local ; une couche de texte propre comportant un logo n'est jamais envoyée à un modèle de vision payant.

Les images suivent le même routage OCR et vision, sans couche de texte. Les fichiers DOCX sont lus dans `word/document.xml` (paragraphes, sauts de ligne et tableaux). Les classeurs XLSX sont lus feuille par feuille à partir de `xl/workbook.xml`, des chaînes partagées, des styles et des cellules des feuilles ; les numéros de série au format date sont convertis en dates ISO.

Après la lecture, un appel IA structuré renvoie les champs du profil. ULTRON valide la réponse, déduit le sens AP/AR à partir de l'émetteur et du destinataire comparés à vos noms de société, harmonise l'orthographe des sociétés, génère le nom de fichier et résout les collisions avec les suffixes `_(1)`, `_(2)`. Les fichiers existants ne sont jamais écrasés.

`ultron inspect file.pdf` affiche les scores par page et les étapes qui seraient exécutées.

## Formats pris en charge

| Format | Extensions | Enrichissement |
|---|---|---|
| PDF | `.pdf` | Mise à jour facultative des métadonnées (voir ci-dessous) |
| Images | `.png`, `.jpg`, `.jpeg`, `.webp`, `.tif`, `.tiff`, `.bmp`, `.gif` | Aucun |
| Word | `.docx` | Aucun |
| Excel | `.xlsx` | Aucun |

Les fichiers renommés conservent l'extension d'origine. Les incohérences d'extension ou les séparateurs de chemin dans les plans modifiés sont rejetés avant tout renommage.

## Mode hors ligne

`privacy: offline` dans la configuration (ou `--offline` pour une exécution CLI) garde les documents sur votre ordinateur ou votre réseau local :

- Le fournisseur doit être un serveur Ollama local ou sur le réseau local (LAN). Les fournisseurs cloud, les décideurs distants, les proxies et les redirections sont rejetés avec le code de sortie 3, sans repli silencieux.
- L'OCR s'exécute localement. Lorsqu'une page a encore besoin de la vision, le modèle Ollama local s'en charge.
- Aucune requête réseau n'est effectuée, hormis vers le point de terminaison Ollama local/LAN configuré.

Liste de vérification :

1. Installez [Ollama](https://ollama.com) et téléchargez un modèle (`ollama pull gemma4` pour GPU/Apple silicon, ou une variante plus petite pour les systèmes uniquement CPU).
2. Téléchargez une fois les modèles d'OCR tant que vous êtes en ligne : `ultron setup --ocr-models` (environ 40 Mo), ou utilisez Paramètres → Traitement → Pack de modèles OCR → Télécharger. Pour les machines isolées, copiez le dossier `models` et exécutez `ultron models import <dir>`, ou utilisez Importer dans les Paramètres.
3. Passez en mode hors ligne : `ultron setup --offline --ollama-model gemma4 --company "Your Company"`, ou choisissez **Hors ligne sur cet ordinateur** lors du premier paramétrage de l'application de bureau.
4. Revenez à un fournisseur cloud avec `ultron setup --cloud --provider openai --api-key-env OPENAI_API_KEY`.

Des recettes hors ligne sont disponibles dans [`examples/`](https://github.com/dekukoda41/ultron/tree/main/examples).

## Données PDF intégrées

L'enrichissement des PDF est activé par défaut (`enrich.enabled` ; désactivez-le avec `--no-enrich` ou dans les Paramètres). Après le renommage d'un PDF, ULTRON ajoute une seule mise à jour incrémentale ; les octets d'origine restent un préfixe exact du fichier.

| Écrit | Contenu |
|---|---|
| Dictionnaire Info | `Title` (nouveau nom sans `.pdf` ni suffixe de collision), `Subject` (type de document + société), `Keywords`. `Author` et `CreationDate` ne sont pas modifiés. |
| XMP | Champs extraits, profil, niveau de lecture, fournisseur/modèle et horodatage sous l'espace de noms `arp:`. Les propriétés XMP existantes sont conservées. |
| Pièce jointe `ultron.json` | Champs, texte par page envoyé au modèle, niveau de lecture, modèle, SHA-256 et longueur d'origine. Aucune invite, clé ni chemin absolu. |

- **Ignoré** (le fichier est tout de même renommé et reste identique octet pour octet) : PDF signés ou certifiés, PDF chiffrés, PDF/A, factures électroniques avec XML intégré, fichiers complexes ou corrompus. Les formats non PDF ne sont jamais enrichis.
- **Annulation** : tronque le fichier pour revenir à ses octets d'origine, mais uniquement si le fichier n'a pas changé depuis l'enrichissement ; sinon, ce fichier est signalé comme conflit et laissé intact.
- **Relecture** : `ultron inspect file.pdf` ou `ultron inspect -o json file.pdf`. N'importe quel outil PDF peut lire la pièce jointe, par exemple `qpdf --show-attachment=ultron.json file.pdf` ou `pdfdetach -save 1 -o data.json file.pdf`.

## Correspondance des noms

Chaque champ harmonisé possède sa propre liste dans `name-lists/<field>.yaml`, à côté de la configuration (profil professionnel : `name-lists/company_name.yaml`). Dans l'application de bureau, cette liste se gère depuis l'écran **Sociétés**.

```yaml
"ACME":
  aliases: ["ACME Corporation", "Acme Holding"]   # hand-written, never changed automatically
  learned: ["ACME Coporation"]                     # added by auto-learning
  source: user
```

- Les noms de société sont comparés sans tenir compte de la casse, de la ponctuation ni des formes juridiques (GmbH, AG, Inc, Ltd, LLC, SA, BV, ...). Les autres champs ignorent la casse, les espaces et la ponctuation en début et en fin de chaîne.
- L'apprentissage automatique est activé par défaut (`harmonization.auto_learn`, `--no-learn` pour une seule exécution). Une similarité de 0,92 ou plus ajoute un alias appris ; entre 0,75 et 0,92, le décideur configuré est sollicité ; en dessous, une nouvelle entrée est créée. Sans verdict du décideur, un nom ambigu devient une nouvelle entrée signalée pour vérification au lieu d'être fusionné en silence.
- Les noms appris appartiennent au lot d'annulation de l'exécution. `undo` les supprime, sauf si vous avez accepté, renommé ou fusionné l'entrée.
- Gestion en CLI : `ultron names list | review | merge | rename | add` (`--field journal_name` sélectionne une autre liste).
- Gestion dans l'application de bureau : acceptez les noms à vérifier, ajoutez des noms avec leurs alias, renommez ou fusionnez des entrées. Les nouveaux documents utilisent l'orthographe retenue ; les noms de fichiers existants ne sont pas modifiés.

## Application de bureau

Le client de bureau est une application Tauri v2 avec une interface React.

- **Espace de travail** : déposez des fichiers ou des dossiers, incluez éventuellement les sous-dossiers, puis lancez l'analyse. Le tableau de relecture affiche le fichier source, le nom proposé et l'état ; les noms peuvent être modifiés directement (double-clic ou bouton crayon). Les filtres affichent tous les fichiers, ceux prêts, ceux à vérifier et ceux en échec.
- **Détails** : le bouton d'information ouvre un panneau expliquant le nom proposé : champs extraits, éléments de correspondance de société, décision d'enrichissement, qualité de lecture, modèle et texte envoyé au modèle.
- **Aperçu** : affiche les pages PDF et les images, ou le texte extrait pour les fichiers DOCX/XLSX.
- **Résultat** : après le renommage, affiche un récapitulatif et permet d'annuler le lot en un clic, avec des liens pour afficher les fichiers dans le gestionnaire de dossiers.
- **Historique** : chaque lot effectué depuis la CLI ou l'application de bureau peut être annulé individuellement ou tous en même temps.
- **Sociétés** : gérez les noms harmonisés, les alias et les éléments à vérifier.
- **Paramètres** : langue de l'interface (anglais, français, arabe avec RTL), langue des champs du document, thème, profil de nommage, formats de date et de montant, fournisseur, modèle, clé API, température, tentatives, mode de confidentialité, décideur et sa clé API facultative, options OCR/vision, limite de pages, seuil, téléchargement/import des modèles OCR, libellés de facture, instructions supplémentaires pour l'invite, options d'enrichissement et d'apprentissage, et noms de société. Les modifications sont validées avant d'être écrites ; l'onglet À propos répertorie les chemins et les contrôles de configuration.
- **Première configuration** : choisissez le mode cloud ou hors ligne, configurez et testez le fournisseur, puis ajoutez vos noms de société et sélectionnez un profil de nommage.

Tous les paramètres du pipeline sont enregistrés dans le même `config.yaml` que celui utilisé par la CLI et sont validés en mémoire avant toute écriture. La langue de l'interface de bureau et le thème sont des préférences de la webview stockées dans le stockage local du navigateur pour cet appareil. Les clés API et les clés du décideur sont écrites uniquement dans `.env` (permissions réservées au propriétaire). Les archives portables passent en mode autonome grâce au marqueur `ultron.portable` : la configuration et les données résident dans `config/` et `data/` à côté de l'application extraite, plutôt que dans le profil du système d'exploitation. `ULTRON_PORTABLE=1` force le mode portable ; `ULTRON_PORTABLE=0` désactive la détection du marqueur.

## Scripts et automatisation

`ultron --help` documente la sortie lisible par machine (JSON, événements NDJSON, documents d'erreur, codes de sortie et exécutions isolées). `ultron schema` affiche les schémas JSON de tous les documents machine.

Flux de travail en deux étapes pour les scripts et les agents :

```bash
ultron rename --plan plan.json <paths> -o json   # analyze, write plan, change nothing
ultron apply plan.json -o json                   # rename from the plan, no AI calls
ultron undo                                      # revert the batch
```

`ultron setup --check -o json` indique ce qui manque pour obtenir une configuration fonctionnelle. `apply` refuse les plans dont les fichiers sources ont changé depuis la planification et valide chaque nom cible avant de toucher à un fichier.
