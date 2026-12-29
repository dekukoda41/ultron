---
title: CLI & automation
description: Use the ultron command-line tool for scripted, reviewable and reversible document renaming with JSON and JSON Schema output.
---

The `ultron` CLI is the same Rust engine that powers the desktop app, exposed for terminals, scripts and agents. `ultron --help` and `ultron <command> --help` are the authoritative reference for every option, side effect and exit code.

## Typical workflow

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

`ultron rename <path>` applies changes. For a reviewable two-step process, save a plan first:

```bash
ultron rename --plan plan.json ~/Documents/Inbox
ultron apply plan.json
```

Planning performs extraction and AI calls and writes the plan without touching your documents. `apply` validates source hashes and target names, then renames with no additional AI calls, so a plan can be reviewed by a person or another program before it runs.

## Commands

| Command | Purpose |
|---|---|
| `ultron setup` | Configure provider, privacy mode, company names, naming profile and optionally OCR models. `--check -o json` reports missing steps. |
| `ultron rename` | Analyze documents and propose or apply names. Use `--dry-run` for preview or `--plan <file>` to save a plan. |
| `ultron apply <plan>` | Apply a saved plan after validating source files and target names. |
| `ultron undo` | Revert the last batch (or a selected batch). Restores renames, PDF enrichment and learned names. |
| `ultron inspect <file>` | Show per-page reading quality, chosen OCR/vision route and extracted fields. Add `-o json` for structured output. |
| `ultron names` | Manage harmonized name lists: `list`, `review`, `merge`, `rename`, `add`. |
| `ultron models` | Fetch or import local OCR model packs (`ultron models fetch`, `ultron models import <dir>`). |
| `ultron config` | Inspect and edit configuration values, including comment-preserving setup helpers. |
| `ultron schema` | Print JSON Schemas for machine-readable documents (plans, reports, errors and events). |

## Machine-readable output

Add `-o json` to a command to print a machine-readable document instead of human text. Long-running operations can emit NDJSON events for progress and results. `ultron schema` prints the schemas so scripts can validate the documents they consume.

- Exit code `0` means success.
- Exit code `3` means the configuration is invalid or not ready (for example offline mode with a cloud provider).
- Errors are structured documents in JSON mode, with codes that map to actionable hints.
- Plans record source hashes; `apply` refuses a plan if a source file changed after planning.
- Existing files are never overwritten. Collisions are resolved with `_(1)`, `_(2)` suffixes during naming; edited plans are validated before apply.

## Agents and automation

Two rules keep automated runs safe:

1. Supply credentials through `--api-key-env` or `--api-key-stdin`. Do not put API keys directly on the command line.
2. Prefer plan review before apply when a human or supervising agent needs to approve names.

```bash
# Machine-readable readiness check
ultron setup --check -o json

# Plan, review, then apply as separate steps
ultron rename --plan plan.json -o json ~/Documents/Inbox
ultron apply plan.json -o json
```

For isolated runs, point `ULTRON_CONFIG`, `ULTRON_DATA_DIR`, `ULTRON_MODELS_DIR` and `ULTRON_PDFIUM_DIR` at dedicated directories. Portable archives use `config/` and `data/` beside the executable when the `ultron.portable` marker is present. See [Guide → Scripts and automation](../guide/#scripts-and-automation) for the full behaviour.
