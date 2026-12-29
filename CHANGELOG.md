# Changelog

All notable changes to ULTRON are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.0.1-beta] - 2026-12-29

### Changed

- Rebuilt the desktop interface around one Obsidian / Signal design system with a warm-paper and graphite palette, dark obsidian navigation, unified typography, spacing, surfaces, dialogs and responsive layouts; lazy-loaded views and split the browser demo backend from the production bundle.
- Added a manga-inspired project site (`site/`) deployed to GitHub Pages with a modernized landing page, original artwork, release asset links and mobile navigation; aligned app chrome and hero surfaces with the same visual language.
- Preserved the Workspace review session across navigation and fixed provider cache invalidation, Anthropic capability parsing and several UI state edge cases.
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

- Added live model discovery for OpenAI, Anthropic, Gemini, xAI and Ollama, with server-side pagination, duplicate removal, capability hints (vision) and actionable error details.
- Added a shared provider manager used by Settings and Onboarding: draft connection tests and model discovery run before saving credentials, with automatic loading, stale-response protection, offline restrictions and manual model-ID fallback.
- Made provider metadata (labels, default models, endpoints, key hints) come from one Rust catalog exposed to the UI.
- Hardened performance and stability: cached pooled HTTP clients with connect timeouts, bounded image rasterization (10k px side / 40 MP), skipped no-op undo journal rewrites, local-date rendering, memoized formatters, and repair of modal focus loss, double-submit, stale progress and navigation-during-operation state bugs.
- Unified the desktop design system: shared spacing/type/radius/control scales, consistent cards/callouts/inputs/buttons, unified provider manager and tag-input styles, responsive 100dvh layouts and touch-visible actions.

### Security

- PDFium downloads now verify pinned SHA-256 checksums for every supported platform.
- Config saves no longer swallow `.env` read errors or persist invalid settings.

## [0.0.1] - 2026-11-19

### Added

- Initial ULTRON release: Rust core engine, `ultron` CLI and Tauri v2 desktop application.
- PDF, image, Word and Excel extraction with local OCR and vision fallback.
- OpenAI, Anthropic, Gemini, xAI and Ollama providers, offline mode, safe renames, PDF enrichment, undo history and name harmonization.
