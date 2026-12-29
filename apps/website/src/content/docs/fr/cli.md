---
title: CLI et automatisation
description: Utilisez l'outil en ligne de commande ultron pour renommer des documents de manière scriptable, vérifiable et réversible, avec des sorties JSON et JSON Schema.
---

La CLI `ultron` est le même moteur Rust que celui qui propulse l'application de bureau, exposé aux terminaux, aux scripts et aux agents. `ultron --help` et `ultron <command> --help` constituent la référence faisant autorité pour chaque option, effet de bord et code de sortie.

## Flux de travail typique

```bash
# 1. Configure provider, credentials and company names (idempotent)
ultron setup --provider openai --api-key-env OPENAI_API_KEY \
  --company "Northwind Trading"

# 2. Inspect how a document will be read (no changes, no AI call)
ultron inspect scan_0042.pdf

# 3. Preview proposed names without changing files
ultron rename --dry-run ~/Documents/Inbox

# 4. Rename, embed metadata in eligible PDFs and learn company spellings
ultron rename ~/Documents/Inbox

# 5. Revert the last batch
ultron undo
```

`ultron rename <path>` applique les changements. Pour un processus en deux étapes vérifiable, enregistrez d'abord un plan :

```bash
ultron rename --plan plan.json ~/Documents/Inbox
ultron apply plan.json
```

La planification effectue l'extraction et les appels IA et écrit le plan sans toucher à vos documents. `apply` valide les hachages des sources et les noms cibles, puis renomme sans appel IA supplémentaire, de sorte qu'un plan peut être relu par une personne ou un autre programme avant d'être exécuté.

## Commandes

| Commande | Rôle |
|---|---|
| `ultron setup` | Configure le fournisseur, le mode de confidentialité, les noms de société, le profil de nommage et éventuellement les modèles d'OCR. `--check -o json` signale les étapes manquantes. |
| `ultron rename` | Analyse les documents et propose ou applique les noms. Utilisez `--dry-run` pour un aperçu ou `--plan <file>` pour enregistrer un plan. |
| `ultron apply <plan>` | Applique un plan enregistré après validation des fichiers sources et des noms cibles. |
| `ultron undo` | Annule le dernier lot (ou un lot sélectionné). Restaure les renommages, l'enrichissement PDF et les noms appris. |
| `ultron inspect <file>` | Affiche la qualité de lecture par page, la voie OCR/vision choisie et les champs extraits. Ajoutez `-o json` pour une sortie structurée. |
| `ultron names` | Gère les listes de noms harmonisés : `list`, `review`, `merge`, `rename`, `add`. |
| `ultron models` | Télécharge ou importe les packs de modèles OCR locaux (`ultron models fetch`, `ultron models import <dir>`). |
| `ultron config` | Inspecte et modifie les valeurs de configuration, y compris les assistants de configuration qui préservent les commentaires. |
| `ultron schema` | Affiche les schémas JSON des documents lisibles par machine (plans, rapports, erreurs et événements). |

## Sortie lisible par machine

Ajoutez `-o json` à une commande pour afficher un document lisible par machine au lieu d'un texte lisible par un humain. Les opérations longues peuvent émettre des événements NDJSON pour la progression et les résultats. `ultron schema` affiche les schémas afin que les scripts puissent valider les documents qu'ils consomment.

- Le code de sortie `0` signifie un succès.
- Le code de sortie `3` signifie que la configuration est invalide ou n'est pas prête (par exemple, le mode hors ligne avec un fournisseur cloud).
- Les erreurs sont des documents structurés en mode JSON, avec des codes associés à des indications exploitables.
- Les plans enregistrent les hachages des sources ; `apply` refuse un plan si un fichier source a changé depuis la planification.
- Les fichiers existants ne sont jamais écrasés. Les collisions sont résolues avec les suffixes `_(1)`, `_(2)` lors du nommage ; les plans modifiés sont validés avant `apply`.

## Agents et automatisation

Deux règles sécurisent les exécutions automatisées :

1. Fournissez les identifiants via `--api-key-env` ou `--api-key-stdin`. Ne placez pas les clés API directement sur la ligne de commande.
2. Privilégiez la relecture du plan avant `apply` lorsqu'une personne ou un agent superviseur doit approuver les noms.

```bash
# Machine-readable readiness check
ultron setup --check -o json

# Plan, review, then apply as separate steps
ultron rename --plan plan.json -o json ~/Documents/Inbox
ultron apply plan.json -o json
```

Pour les exécutions isolées, pointez `ULTRON_CONFIG`, `ULTRON_DATA_DIR`, `ULTRON_MODELS_DIR` et `ULTRON_PDFIUM_DIR` vers des répertoires dédiés. Les archives portables utilisent `config/` et `data/` à côté de l'exécutable lorsque le marqueur `ultron.portable` est présent. Consultez [Guide → Scripts et automatisation](../guide/#scripts-et-automatisation) pour le comportement complet.
