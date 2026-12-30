<div align="center">
  <img src="assets/icon.svg" width="96" height="96" alt="ULTRON icon">
  <h1>ULTRON</h1>
  <p><b>Synthetic document intelligence.</b><br>
  Rename PDFs, images, Word and Excel files from their content using AI and local OCR.</p>
  <p>
    <a href="https://dekukoda41.github.io/ultron/"><img src="https://img.shields.io/badge/website-docs%20%26%20downloads-0b0b0d" alt="ULTRON website"></a>
    <a href="https://github.com/dekukoda41/ultron/releases/tag/v0.0.1-beta"><img src="https://img.shields.io/badge/release-v0.0.1--beta-0b0b0d" alt="First beta release"></a>
    <img src="https://img.shields.io/badge/version-0.0.1--beta-e11d48" alt="Version 0.0.1-beta">
    <img src="https://img.shields.io/badge/platform-Windows%20%7C%20Linux%20%7C%20macOS-0891b2" alt="Platforms">
    <img src="https://img.shields.io/badge/Rust-2024-000000?logo=rust" alt="Rust 2024">
    <img src="https://img.shields.io/badge/Tauri-v2-24c8db?logo=tauri" alt="Tauri v2">
    <img src="https://img.shields.io/badge/license-MIT-16a34a" alt="MIT License">
    <a href="https://github.com/dekukoda41/ultron/actions/workflows/ci.yml"><img src="https://github.com/dekukoda41/ultron/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
    <a href="SECURITY.md"><img src="https://img.shields.io/badge/security-policy-16a34a" alt="Security policy"></a>
  </p>
</div>

`scan_0042.pdf` becomes `20240315 ACME AP EUR 4258.80.pdf`. ULTRON reads the document on your computer, asks the AI provider you choose for the date, company, document type and total, proposes a consistent filename, and renames the file only after you confirm. Every run is recorded and can be undone.

## Highlights

- **Four document families**: PDF, raster images (PNG, JPG, WebP, TIFF, BMP, GIF), Word documents (`.docx`) and Excel workbooks (`.xlsx`).
- **Native desktop app** built with Rust, Tauri v2 and React: drag and drop, side-by-side preview, editable proposed names, a "why this name" panel, history, company name management and a first-run setup wizard.
- **Complete localization**: English, French and Arabic (with full right-to-left layout), switchable at any time from the header or Settings. Light and dark themes follow the system by default.
- **AI providers**: OpenAI, Anthropic, Google Gemini, xAI or a local Ollama model. The Settings and Onboarding provider manager tests unsaved connections and discovers available models live; offline mode restricts every request to local or LAN Ollama.
- **Local-first reading**: PDF text layers, DOCX/XLSX content and local OCR run on your computer. Vision models are only used for pages that remain unreadable.
- **Safe by design**: existing files are never overwritten, source files are hash-checked before renaming, and all changes (renames, PDF metadata, learned company names) are reversible from the History screen or `ultron undo`.
- **Powerful CLI**: the same engine is available as `ultron` for scripts and agents, with JSON/NDJSON output, plans, and JSON Schemas.

## Project structure

| Path | Purpose |
|---|---|
| `crates/core` | Platform-independent engine: format detection, text extraction (PDF, images, DOCX, XLSX), OCR, provider adapters, naming, enrichment, name harmonization, undo journal and pipeline orchestration (`pipeline/{plan,apply,inspect}.rs`). |
| `crates/core/templates/starter-config.yaml` | Shared starter configuration used by CLI `setup`/`config init` and desktop Settings. |
| `crates/cli` | Command-line application (`ultron` binary) with setup, rename, apply, undo, inspect, names, config, models and schema commands. |
| `apps/desktop` | Tauri v2 desktop application: Rust backend in `src-tauri/` and React + TypeScript + Vite frontend in `src/`, linted/formatted with Biome. |
| `apps/website` | Project website and documentation: Astro 7 + Starlight static site with self-hosted fonts, built validation and its own lockfile. |
| `config.yaml.example` | Commented reference for every configuration key. |
| `examples/` | Demo documents and ready-made configuration recipes. |
| `scripts/` | Maintenance helpers (`fetch-pdfium.sh`, `package-release.sh`, `verify-version.mjs`). |
| `tests/fixtures` | Shared PDF fixtures for extraction and CLI tests. |
| `assets/` | Master brand icon (`assets/icon.svg`), generated app icons and third-party license texts. |
| `build-support/` | Shared Rust build-script helper (macOS compiler-rt link fix for ONNX Runtime release builds). |
| `.github/workflows` | CI, Pages deployment, dependency review and release automation; `desktop-build.yml` is the shared reusable matrix workflow used by both CI and Release. |

### Architecture

```
apps/desktop/src (React + TypeScript)
        │  Tauri IPC (commands + progress events)
        ▼
apps/desktop/src-tauri (Rust backend)
        │
        ▼
crates/core (ULTRON engine) ◄── crates/cli (ultron binary)
        │
        ├── extract (PDF/PDFium, images/OCR, DOCX, XLSX)
        ├── providers (OpenAI, Anthropic, Gemini, xAI, Ollama)
        ├── naming + harmonize + enrich + journal
        └── pipeline (plan_files, apply_plan, inspect)
```

Provider calls are blocking and run on worker threads in both clients. Long-running desktop operations are dispatched through `spawn_blocking` so the UI stays responsive.

## Getting started

### Prerequisites

- **Rust** 1.97 or newer with Cargo (edition 2024).
- **Node.js** 24+ and npm for the desktop frontend and website (CI uses Node 24; Vitest 5 and Astro 7 require a current Node 22.12+ or 24 release).
- **PDFium** shared library (pinned version `chromium/8125`) for PDF reading, preview and enrichment verification. Run `./scripts/fetch-pdfium.sh` once to install it into `vendor/pdfium/<target-triple>/`.
- **Tauri system dependencies** for your platform; see the [Tauri v2 prerequisites](https://v2.tauri.app/start/prerequisites/). On Debian/Ubuntu this is typically `libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `librsvg2-dev` and `libayatana-appindicator3-dev` (or `libappindicator3-dev`).
- **macOS**: Apple Silicon (arm64) is the supported target; the pinned ONNX Runtime used by local OCR has no prebuilt x86_64 macOS binaries.
- Optional: **Ollama** for offline AI processing, and the OCR model pack downloaded or imported from Settings, or fetched with `ultron models fetch`.

### Fetch PDFium

```bash
./scripts/fetch-pdfium.sh
```

Set `ULTRON_PDFIUM_DIR` to use a library stored elsewhere.

### Clone and build

```bash
git clone https://github.com/dekukoda41/ultron.git
cd ultron
```

### Build and run the desktop app

```bash
cd apps/desktop
npm ci
npm run tauri dev      # development
npm run tauri build    # production bundles
```

Frontend checks:

```bash
cd apps/desktop
npm run lint           # Biome
npm run build          # TypeScript check + production bundle
npm test               # localization tests (en / fr / ar)
```

### Build and preview the website

The docs and landing page are a separate Astro + Starlight project in `apps/website` (Node 24, own lockfile):

```bash
cd apps/website
npm ci
npm run dev            # local dev server
npm run lint
npm run build          # type-check + static build into dist/
npm run validate       # metadata, link, fragment and asset checks on dist/
npm run preview        # serve dist/ under /ultron/
```

The site deploys to GitHub Pages at <https://dekukoda41.github.io/ultron/> on pushes to `main`; see [`apps/website/README.md`](apps/website/README.md) for structure and content rules.

### Build and run the CLI

```bash
cargo build --release -p ultron-cli
./target/release/ultron --help
```

### Linting, tests and version checks

```bash
cargo fmt --all -- --check
cargo clippy --workspace --all-targets --all-features --locked -- -D warnings
cargo test --locked --no-fail-fast -p ultron-core -p ultron-cli
cd apps/desktop && npm run lint && npm run build && npm test
cd apps/website && npm run lint && npm run build && npm run validate
node scripts/verify-version.mjs

# Full workspace tests require the Tauri system libraries for ultron-desktop
cargo test --workspace
```

CI runs formatting, Clippy, core/CLI tests on Ubuntu, desktop frontend checks and website checks on Ubuntu, plus desktop builds on native runners. Pull requests compile the Linux desktop shell only so feedback stays fast; pushes to `main` build Linux x64, Windows x64 and macOS arm64. Dependency audits cover Cargo, the desktop lockfile and the website lockfile. See [CONTRIBUTING.md](CONTRIBUTING.md) for the contributor workflow and the [architecture docs](https://dekukoda41.github.io/ultron/architecture/) for module boundaries.

## Command line in a minute

```bash
# Configure provider, API key and your company names (idempotent)
ultron setup --provider openai --api-key-env OPENAI_API_KEY --company "Northwind Trading"

# Preview proposed names without changing files
ultron rename --dry-run ~/Documents/Inbox

# Rename, embed metadata in PDFs and learn company spellings
ultron rename ~/Documents/Inbox

# Save a plan, review it, then apply it without another AI call
ultron rename --plan plan.json ~/Documents/Inbox
ultron apply plan.json

# Revert the last run
ultron undo
```

Add `-o json` to any command for machine-readable output. `ultron --help` and `ultron <command> --help` document every option, side effect and exit code.

## Supported formats

| Format | Extensions | Reading | PDF metadata enrichment |
|---|---|---|---|
| PDF | `.pdf` | Text layer, local OCR, vision fallback | Yes, when the file is eligible (not signed, certified, encrypted, PDF/A or an e-invoice) |
| Images | `.png`, `.jpg`, `.jpeg`, `.webp`, `.tif`, `.tiff`, `.bmp`, `.gif` | Local OCR, vision fallback | No |
| Word | `.docx` | Paragraphs, line breaks and tables from `word/document.xml` | No |
| Excel | `.xlsx` | Sheet rows and cells, shared strings, booleans, inline strings and date-formatted numbers | No |

Renamed files always keep their original extension. Unsupported or unreadable files are reported individually and never block the rest of a batch.

## Privacy

- Document text, PDF layers and OCR run locally.
- Only the extracted text and, when local reading is insufficient, page images are sent to the configured AI provider.
- `privacy: offline` (or `--offline`) blocks cloud requests entirely and only permits a local or LAN Ollama server.
- API keys live in a private `.env` file beside `config.yaml` (owner-only mode `0600` on Unix; Windows relies on folder ACLs), never in the main configuration or logs.
- PDF enrichment adds metadata; it never rewrites existing document content. Signed, encrypted and archival PDFs are left byte-identical.

## Localization

The desktop interface ships with complete English, French and Arabic dictionaries. Language switching is instant and persisted; Arabic switches the document direction to RTL and uses Noto Sans Arabic for text and Noto Kufi Arabic for headings. Document *field* language (used by the AI for labels in filenames) can be configured independently in Settings.

## Configuration and data locations

- Configuration: `$ULTRON_CONFIG`, else `<OS config dir>/ultron/config.yaml` (on Linux: `~/.config/ultron/config.yaml`).
- API keys: `.env` next to `config.yaml`.
- Data (undo journal, OCR models): `$ULTRON_DATA_DIR`, else `<OS local data dir>/ultron`.
- PDFium: bundled with installers and portable archives (found in the installed resource directory or next to the executable), `vendor/pdfium/<triple>/` in a source checkout, `$ULTRON_PDFIUM_DIR`, or the system library path.
- Portable archives contain an `ultron.portable` marker; when present, configuration (`.env` included), name lists, OCR models and the undo journal stay inside the extracted folder (`config/` and `data/`). Set `ULTRON_PORTABLE=1` to force portable mode, or `ULTRON_PORTABLE=0` to disable marker detection.
- OCR models: `$ULTRON_MODELS_DIR`, else `<data dir>/models`.

See [config.yaml.example](config.yaml.example) for every option and the [detailed guide](https://dekukoda41.github.io/ultron/guide/) for behaviour.

## Documentation

The documentation site is built from [`apps/website`](apps/website/README.md) and deployed to GitHub Pages:

- [Website](https://dekukoda41.github.io/ultron/) — overview and downloads.
- [Detailed guide](https://dekukoda41.github.io/ultron/guide/) — setup, reading pipeline, offline mode, embedded data, name matching and formats.
- [Providers & models](https://dekukoda41.github.io/ultron/providers/) — API roots, credentials, model discovery, connection tests and troubleshooting.
- [CLI & automation](https://dekukoda41.github.io/ultron/cli/) — commands, saved plans, JSON output, exit codes and agent guidance.
- [Architecture](https://dekukoda41.github.io/ultron/architecture/) — workspace boundaries, modules and runtime responsibilities.
- [Engineering notes](https://dekukoda41.github.io/ultron/research/) — sources and trade-offs behind the architecture, CI, packaging and website choices.

Project policies and contributor references:

- [Contributing](CONTRIBUTING.md) — development setup, checks and pull-request expectations.
- [Support](SUPPORT.md) — where to ask questions, report bugs and find docs.
- [Governance](GOVERNANCE.md) — maintainer roles and decision making.
- [Accessibility](ACCESSIBILITY.md) — current practices, known gaps and manual checks.
- [Security policy](SECURITY.md) — private vulnerability reporting and security model.
- [Changelog](CHANGELOG.md) — notable changes and release history.
- [AGENTS.md](AGENTS.md) — repository rules and runbooks for automated contributors.
- `ultron --help` and `ultron schema` — CLI reference and JSON Schemas.

## Releases

Version tags (`v<version>`) trigger the release workflow: it verifies that `Cargo.toml`, `apps/desktop/package.json`, `tauri.conf.json` and `apps/website/package.json` agree, then calls the shared `desktop-build.yml` matrix for Linux x64, Windows x64 and macOS arm64. Each platform produces:

- native installers: `.deb`/`.rpm`/AppImage (Linux), `.msi`/NSIS setup (Windows), `.dmg` (macOS);
- portable desktop archives `ULTRON-<version>-<platform>-portable.tar.gz` (Linux) and `.zip` (Windows with `ULTRON.exe` and `ultron-cli.exe`; macOS with `ULTRON.app`), each containing the pinned PDFium library, `ultron.portable` marker, CLI and licenses. The Windows desktop archive names the CLI `ultron-cli.exe` so it cannot collide with `ULTRON.exe` on case-insensitive filesystems;
- portable CLI archives `ULTRON-<version>-<platform>-cli.*` with the pinned PDFium library, plus standalone `ultron-<version>-<platform>` binaries (for package managers or existing PDFium installations; point `ULTRON_PDFIUM_DIR` at a library or install PDFium system-wide).

Tauri bundles include PDFium through the platform-specific `tauri.<platform>.conf.json` resource maps, and the core loader finds it next to the executable or in the installed resource directory. The publish job verifies the complete 15-file asset set, generates `SHA256SUMS.txt`, attaches GitHub build provenance attestations and creates a draft GitHub release; tags with a pre-release suffix such as `v0.0.1-beta` are marked as GitHub pre-releases. Windows MSI uses a numeric `bundle.windows.wix.version` override because WiX does not accept non-numeric pre-release identifiers. All supported platforms verify pinned PDFium checksums during the build, and Windows release CI extracts the portable archive and runs `ULTRON.exe --smoke-test` to catch packaging regressions before publishing.

Beta installers are **not code-signed or notarized yet**, so operating systems may show a warning. Download only from the [GitHub releases page](https://github.com/dekukoda41/ultron/releases), compare files with `SHA256SUMS.txt`, and keep a backup of important archives before a large batch.

## License

ULTRON is released under the [MIT License](LICENSE). It bundles or links [PDFium](https://pdfium.googlesource.com/pdfium/) (BSD-3-Clause), and with the OCR feature ONNX Runtime (MIT); OCR models are PaddleOCR (Apache-2.0). Self-hosted subset fonts (Space Grotesk, JetBrains Mono, Noto Sans Arabic and Noto Kufi Arabic, shared by the desktop app and website) are distributed under the SIL Open Font License 1.1. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and [`assets/licenses/`](assets/licenses). The icon and Scan Channel artwork are original abstract project artwork; ULTRON is not affiliated with Marvel or any AI provider named in the app or docs.
