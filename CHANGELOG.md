# Changelog

All notable changes to ULTRON are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- Split the core pipeline into planning, apply and inspection modules while preserving the public `ultron_core::pipeline` API.
- Moved the starter configuration template into `ultron-core` so the CLI and desktop backend share one source of truth.
- Shared environment-variable validation and atomic config writes through `ultron-core`.
- Added Biome formatting/linting to the desktop frontend and fixed accessibility and hook-dependency findings.
- Modernized CI with pinned actions, Rust formatting/Clippy, frontend lint/build/tests, Windows/macOS/Linux builds, dependency audits and Dependabot grouping.
- Modernized release automation with version preflight checks, three desktop targets (Linux x64, Windows x64, macOS arm64), checksums and draft GitHub releases.

- Consolidated CI and release build logic into a single reusable `desktop-build.yml` workflow.
- Added portable mode (`ultron.portable` marker) keeping config/data self-contained, plus portable desktop/CLI archives and PDFium bundled in native Tauri bundles via platform resource configs.
- Expanded in-app Settings with temperature, retries, invoice labels, prompt extension and decider API key support, with validate-before-write persistence.
- Improved Settings/Onboarding validation feedback, draft diffing and interface/document language independence.

### Security

- PDFium downloads now verify pinned SHA-256 checksums for every supported platform.
- Config saves no longer swallow `.env` read errors or persist invalid settings.

## [0.0.1] - 2026-11-19

### Added

- Initial ULTRON release: Rust core engine, `ultron` CLI and Tauri v2 desktop application.
- PDF, image, Word and Excel extraction with local OCR and vision fallback.
- OpenAI, Anthropic, Gemini, xAI and Ollama providers, offline mode, safe renames, PDF enrichment, undo history and name harmonization.
