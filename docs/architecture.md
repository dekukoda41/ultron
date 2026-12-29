# Architecture

ULTRON is a Cargo workspace with a platform-independent engine and two thin clients. Dependencies point inward: only `ultron-core` owns domain behaviour.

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
```

## Crates and responsibilities

| Path | Responsibility |
|---|---|
| `crates/core/src/config.rs` | Configuration defaults, discovery, YAML loading, validation, redaction and typed `Settings`. |
| `crates/core/src/config_edit.rs` | Comment-preserving YAML edits and private `.env` helpers shared by CLI setup and desktop Settings. |
| `crates/core/src/extract/` | PDFium text rendering, local OCR routing, vision preparation, DOCX/XLSX readers and quality scoring. |
| `crates/core/src/providers/` | Blocking provider adapters (OpenAI, Anthropic, Gemini, xAI, Ollama), model discovery with pagination, retries, schema validation and decider requests. |
| `crates/core/src/naming.rs`, `harmonize.rs`, `enrich/` | Filename rendering and collision handling, name-list matching/learning and PDF metadata enrichment. |
| `crates/core/src/journal.rs`, `fsx.rs` | Reversible undo journal, safe filesystem primitives and locking. |
| `crates/core/src/pipeline/` | `plan` (collection + deterministic analysis), `apply` (validation, renames, enrichment, learning) and `inspect` (read-only diagnostics). |
| `crates/cli/src/` | Clap definitions, command handlers, JSON/NDJSON output and `setup`. |
| `build-support/macos-compiler-rt.rs` | Shared build-script helper that links clang's runtime for ONNX Runtime CoreML objects on macOS release builds. |
| `apps/desktop/src-tauri/src/` | Tauri commands grouped by concern: workspace, settings, names, history, state and API error mapping. |
| `apps/desktop/src/` | Views, components, i18n dictionaries and the single typed IPC bridge in `lib/api.ts`. |

## Runtime boundaries

- Provider calls use `reqwest::blocking` and run on worker threads. Tauri commands wrap them in `tauri::async_runtime::spawn_blocking`; `ultron-core` never calls them from inside a Tokio runtime.
- PDFium access is serialized through `ultron_core::extract::pdfium::with_pdfium`.
- Filesystem mutations use `crates/core/src/fsx.rs` helpers. Renames never overwrite existing entries and plan items are hash-checked before apply.
- Settings edits validate the candidate config in memory before writing; `.env` is read strictly (never silently overwritten) and API keys stay in the private file.
- Configuration templates, version metadata and validation rules live in core or are checked by `scripts/verify-version.mjs` to prevent drift between clients.

## Verification and release

- CI runs `cargo fmt`, Clippy, core/CLI tests, frontend Biome checks, typecheck/build/tests and the shared `desktop-build.yml` workflow on Linux x64, Windows x64 and macOS arm64.
- Security checks run `cargo-audit` via `rustsec/audit-check`, `npm audit`, and dependency review on pull requests.
- Release tags `v<version>` pass a metadata preflight and call the same reusable `desktop-build.yml` workflow in release mode. `scripts/package-release.sh` collects native bundles, portable desktop archives and portable CLI archives; PDFium is bundled through `apps/desktop/src-tauri/tauri.<platform>.conf.json` and located by `ultron_core::extract::pdfium::search_dirs`. The publish job generates `SHA256SUMS.txt` and creates a draft release. See [`.github/workflows`](../.github/workflows).
