---
title: Guide
description: How ULTRON reads documents, handles offline mode, enriches PDFs, matches company names and supports the desktop app creation workflow.
---

Detailed behaviour for the desktop application and the `ultron` command-line tool. Command options and side effects are documented in `ultron <command> --help` and every configuration key in [`config.yaml.example`](https://github.com/dekukoda41/ultron/blob/main/config.yaml.example). For provider setup see [Providers & models](../providers/); for scripting see [CLI & automation](../cli/).

## How documents are read

Reading is local first. For PDFs, each page in the first `pdf.max_pages` pages (default 3) is scored independently against `pdf.text_quality_threshold` (default 0.8):

| Step | What happens | Cost | Setting |
|---|---|---|---|
| 1. Text layer | PDFium extracts text with reading-order and broken-character repair, then readability is scored. | Free, local | Always |
| 2. Local OCR | The rendered page is read on the CPU with the PP-OCRv6 model pack. | Free, offline, ~0.5 s per page | `pdf.ocr`: `auto`, `true`, `false` (`on`/`off` accepted aliases) |
| 3. AI vision | Page images are sent to the configured multimodal model. | Provider price per image | `pdf.vision`: `auto`, `true`, `false` (`on`/`off` accepted aliases) |

`auto` runs OCR when the text score is below the threshold, and runs vision when the page is still below the threshold after OCR. Pages containing large pictures or drawings are capped at 0.75 so a logo or stamp is re-read by local OCR first; a clean text layer with a logo never goes to a paid vision model.

Images follow the same OCR and vision routing without a text layer. DOCX files are read from `word/document.xml` (paragraphs, line breaks and tables). XLSX workbooks are read sheet by sheet from `xl/workbook.xml`, shared strings, styles and worksheet cells; date-formatted serial numbers are converted to ISO dates.

After reading, one structured AI call returns the profile fields. ULTRON validates the response, derives AP/AR direction from issuer and recipient compared with your company names, harmonizes the company spelling, renders the filename and resolves collisions with `_(1)`, `_(2)` suffixes. Existing files are never overwritten.

`ultron inspect file.pdf` shows per-page scores and which steps would run.

## Supported formats

| Format | Extensions | Enrichment |
|---|---|---|
| PDF | `.pdf` | Optional metadata update (see below) |
| Images | `.png`, `.jpg`, `.jpeg`, `.webp`, `.tif`, `.tiff`, `.bmp`, `.gif` | None |
| Word | `.docx` | None |
| Excel | `.xlsx` | None |

Renamed files keep the source extension. Extension mismatches or path separators in edited plans are rejected before anything is renamed.

## Offline mode

`privacy: offline` in the configuration (or `--offline` for one CLI run) keeps documents on your computer or local network:

- The provider must be a local or LAN Ollama server. Cloud providers, remote deciders, proxies and redirects are rejected with exit code 3 instead of silently falling back.
- OCR runs locally. When a page still needs vision, the local Ollama model handles it.
- No network request is made except to the configured local/LAN Ollama endpoint.

Checklist:

1. Install [Ollama](https://ollama.com) and pull a model (`ollama pull gemma4` for GPU/Apple silicon, or a smaller variant for CPU-only systems).
2. Download OCR models once while online: `ultron setup --ocr-models` (about 40 MB), or use Settings → Processing → OCR model pack → Download. For air-gapped machines, copy the `models` folder and run `ultron models import <dir>` or use Import in Settings.
3. Switch to offline mode: `ultron setup --offline --ollama-model gemma4 --company "Your Company"`, or choose **Offline on this computer** during desktop onboarding.
4. Return to a cloud provider with `ultron setup --cloud --provider openai --api-key-env OPENAI_API_KEY`.

Offline recipes are in [`examples/`](https://github.com/dekukoda41/ultron/tree/main/examples).

## Embedded PDF data

PDF enrichment is enabled by default (`enrich.enabled`; disable with `--no-enrich` or in Settings). After renaming a PDF, ULTRON appends a single incremental update; the original bytes remain an exact prefix of the file.

| Written | Content |
|---|---|
| Info dictionary | `Title` (new name without `.pdf` and without a collision suffix), `Subject` (document type + company), `Keywords`. `Author` and `CreationDate` are untouched. |
| XMP | Extracted fields, profile, reading tier, provider/model and timestamp under the `arp:` namespace. Existing XMP properties are preserved. |
| Attachment `ultron.json` | Fields, per-page text sent to the model, reading tier, model, original SHA-256 and length. No prompts, keys or absolute paths. |

- **Skipped** (the file is still renamed and stays byte-identical): signed or certified PDFs, encrypted PDFs, PDF/A, e-invoices with embedded XML, complex/corrupt files. Non-PDF formats are never enriched.
- **Undo** truncates the file back to its original bytes, but only if the file has not changed since enrichment; otherwise that file is reported as a conflict and left untouched.
- **Reading it back**: `ultron inspect file.pdf` or `ultron inspect -o json file.pdf`. Any PDF tool can read the attachment, for example `qpdf --show-attachment=ultron.json file.pdf` or `pdfdetach -save 1 -o data.json file.pdf`.

## Name matching

Each harmonized field has its own list in `name-lists/<field>.yaml` beside the configuration (business profile: `name-lists/company_name.yaml`). In the desktop app this list is managed from the **Companies** screen.

```yaml
"ACME":
  aliases: ["ACME Corporation", "Acme Holding"]   # hand-written, never changed automatically
  learned: ["ACME Coporation"]                     # added by auto-learning
  source: user
```

- Company names are compared ignoring case, punctuation and legal forms (GmbH, AG, Inc, Ltd, LLC, SA, BV, ...). Other fields ignore case, spacing and surrounding punctuation.
- Auto-learning is on by default (`harmonization.auto_learn`, `--no-learn` for one run). A similarity of 0.92 or more adds a learned alias; 0.75–0.92 asks the configured decider; lower scores create a new entry. Without a decider verdict, an ambiguous name becomes a new entry flagged for review instead of being merged silently.
- Learned names belong to the run's undo batch. `undo` removes them unless you accepted, renamed or merged the entry.
- CLI management: `ultron names list | review | merge | rename | add` (`--field journal_name` selects another list).
- Desktop management: accept reviewed names, add names with aliases, rename or merge entries. New documents use the kept spelling; existing filenames are untouched.

## Desktop application

The desktop client is a Tauri v2 application with a React frontend.

- **Workspace**: drop files or folders, optionally include subfolders, and analyze them. The review table shows the source file, proposed name and status; names can be edited inline (double-click or the pencil button). Filters show all, ready, needs-review and failed files.
- **Details**: the information button opens a panel explaining the proposed name: extracted fields, company match evidence, enrichment decision, reading quality, model and the text sent to the model.
- **Preview**: renders PDF pages and images, or shows extracted text for DOCX/XLSX files.
- **Result**: after renaming, shows a summary and a one-click undo for the batch, with links to reveal files in the folder manager.
- **History**: every batch from the CLI or the desktop app can be undone individually or all at once.
- **Companies**: manage harmonized names, aliases and review items.
- **Settings**: interface language (English, French, Arabic with RTL), document field language, theme, naming profile, date/amount formats, provider, model, API key, temperature, retries, privacy mode, decider and its optional API key, OCR/vision toggles, page limit, threshold, OCR model download/import, invoice labels, extra prompt instructions, enrichment/learning switches and company names. Changes are validated before writing; the About tab lists paths and configuration checks.
- **First-run setup**: choose cloud or offline mode, configure and test the provider, then add company names and select a naming profile.

All pipeline settings are saved to the same `config.yaml` used by the CLI and are validated in memory before anything is written. The desktop interface language and theme are webview preferences stored in local browser storage for this device. API keys and decider keys are written only to `.env` (owner-only permissions). Portable archives switch to self-contained mode via the `ultron.portable` marker: configuration and data live in `config/` and `data/` beside the extracted application instead of the OS profile. `ULTRON_PORTABLE=1` forces portable mode; `ULTRON_PORTABLE=0` disables marker detection.

## Scripts and automation

`ultron --help` documents the machine-readable output (JSON, NDJSON events, error documents, exit codes and isolated runs). `ultron schema` prints the JSON Schemas of every machine document.

Two-step workflow for scripts and agents:

```bash
ultron rename --plan plan.json <paths> -o json   # analyze, write plan, change nothing
ultron apply plan.json -o json                   # rename from the plan, no AI calls
ultron undo                                      # revert the batch
```

`ultron setup --check -o json` reports what is missing for a working configuration. `apply` refuses plans whose source files changed since planning and validates every target name before touching a file.
