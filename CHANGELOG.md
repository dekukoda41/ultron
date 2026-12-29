# Changelog

All notable changes to ULTRON are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html) from `0.0.1-beta` onward. While the project is in `0.0.x`, minor versions may still include breaking changes.

## [Unreleased]

### Added

- French and Arabic versions of the landing page, releases page and all documentation pages, with Arabic RTL layout, Noto Sans Arabic and Noto Kufi Arabic fonts, self-referencing hreflang alternates, localized headers/footers/sidebars and a header language switcher (Starlight `LanguageSelect` on docs).
- FAQ section on the landing page, localized skip links, language-aware metadata and Open Graph alternates.
- Website rebuilt with Astro 7 + Starlight under `apps/website`: a standalone landing page, documentation with Pagefind search, a releases/platform page, 404 page, sitemap, Open Graph image and build validation (`npm run validate`).
- New documentation pages for providers/models and the CLI; existing guide, architecture and engineering notes moved into the website content collection.
- Support policy, governance, accessibility statement, CODEOWNERS, release-note categories and grouped Dependabot updates for the website.
- Complete font license texts (`assets/licenses/`) for Inter, JetBrains Mono, Noto Sans Arabic and Anton; Lucide notice completed.
- **Website checks** CI job (lint, type-check, build, link/metadata validation) and audited website npm dependencies in the dependency audit job.

### Changed

- GitHub Pages deployment builds `apps/website` and deploys the artifact from a dedicated job with minimal permissions; the legacy `site/` directory was removed.
- Root docs links, issue templates, PR checklist and contributor guides now point to the built documentation site.
- `THIRD_PARTY_NOTICES.md` header, dependency versions and outdated non-ULTRON content corrected; portable archives now include `AUTHORS`.

### Fixed

- Website and docs use only valid CLI examples (`rename --dry-run`, `rename --plan`, `apply`, `undo`) and current filename examples.

## [0.0.1-beta] - 2026-12-29

First public beta.

### Added

- Portable mode (`ultron.portable` marker) keeping config, secrets and data self-contained, plus portable desktop and CLI archives with PDFium bundled through platform resource maps.
- Live model discovery for OpenAI, Anthropic, Gemini, xAI and Ollama, with pagination, duplicate removal, capability hints (vision) and actionable errors.
- Shared provider manager used by Settings and Onboarding: draft connection tests and discovery before saving credentials, automatic loading, stale-response protection, offline restrictions and manual model-ID fallback.
- Provider metadata (labels, default models, endpoints, key hints) now comes from one Rust catalog exposed to the UI.
- In-app Settings for temperature, retries, invoice labels, prompt extensions and decider credentials, with validate-before-write persistence.
- GitHub Actions CI and release automation: pinned actions, Rust formatting/Clippy/tests, frontend lint/build/tests, native Linux/Windows/macOS builds, dependency audits, Dependabot groups, release preflight, checksums and draft releases.
- Biome formatting/linting for the desktop frontend.
- Lazy-loaded desktop views, an error boundary and a prepaint theme/language bootstrap on the page.
- Original project artwork and first manga-inspired website on GitHub Pages.

### Changed

- Desktop interface rebuilt around one Obsidian / Signal design system with a warm-paper and graphite palette, dark obsidian navigation, unified typography, spacing, surfaces, dialogs and responsive layouts.
- Workspace review sessions persist across navigation; provider cache invalidation, connection-test state and Anthropic capability parsing were corrected.
- Core pipeline split into planning, apply and inspection modules while preserving the `ultron_core::pipeline` API.
- Starter configuration moved into `ultron-core`; environment validation and atomic config writes shared through the core crate.
- CI and release build logic consolidated into one reusable `desktop-build.yml` matrix workflow, with release builds on native runners and shared quality checks on Ubuntu.

### Security

- PDFium downloads verify pinned SHA-256 checksums for every supported platform.
- Config saves no longer swallow `.env` read errors or persist invalid settings.
- API keys remain in the local `.env`, are rejected when whitespace-only and are never logged.

## [0.0.1] - 2026-11-19

### Added

- Initial codebase: Rust core engine, `ultron` CLI and Tauri v2 desktop application.
- PDF, image, Word and Excel extraction with local OCR and vision fallback.
- OpenAI, Anthropic, Gemini, xAI and Ollama providers, offline mode, safe renames, PDF enrichment, undo history and name harmonization.

[Unreleased]: https://github.com/dekukoda41/ultron/compare/v0.0.1-beta...HEAD
[0.0.1-beta]: https://github.com/dekukoda41/ultron/releases/tag/v0.0.1-beta
[0.0.1]: https://github.com/dekukoda41/ultron/commits/main
