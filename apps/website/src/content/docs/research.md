---
title: Engineering notes
description: Sources, comparisons and trade-offs behind ULTRON's architecture, CI/CD, packaging and website decisions.
---

This document records the external practices and project observations that guided ULTRON's architecture, CI/CD, packaging and website decisions (December 2026).

## Official guidance

- [Tauri v2 — GitHub Actions pipeline](https://v2.tauri.app/distribute/pipelines/github/): matrix builds per OS are required because native bundles cannot be cross-compiled; recommends `tauri-action`, Node/npm caching, Rust caching and Linux system dependencies. ULTRON uses the official Tauri CLI and a reusable GitHub Actions matrix so the same platform build serves both CI and release.
- [Tauri v2 — resources](https://v2.tauri.app/develop/resources/) and [configuration files](https://v2.tauri.app/develop/configuration-files/): map-form `bundle.resources` preserves destination paths under the platform resource directory, and platform config files merge into `tauri.conf.json`. ULTRON uses `tauri.<platform>.conf.json` to place the pinned PDFium library in the Linux resource directory, the Windows executable directory and macOS `Contents/Resources`.
- [GitHub Actions secure use reference](https://docs.github.com/en/actions/reference/security/secure-use): least-privilege `GITHUB_TOKEN` permissions, full-length commit SHA pinning for third-party actions, concurrency controls and no `pull_request_target` checkout of untrusted code. All workflows pin actions to full SHAs, grant `contents: write` only to the publish job and keep concurrency groups on CI/releases.
- [Cargo Book — Continuous Integration](https://doc.rust-lang.org/cargo/guide/continuous-integration.html): check formatting, run Clippy with warnings denied, test the lockfile (`--locked`) and keep the build warnings-clean.
- [Tauri v2 — macOS code signing](https://v2.tauri.app/distribute/sign/macos/): ad-hoc or developer signing and minimum system version must match native dependencies. ULTRON sets macOS minimum 13.4 and links clang's compiler-rt for ONNX Runtime CoreML objects on release LTO builds (upstream `pykeio/ort#681`, `rust-lang/rust#164915`).

## Mature project comparisons

| Project | Practice observed | Applied to ULTRON |
|---|---|---|
| Spacedrive | Composite setup actions, `Swatinem/rust-cache`, release-only write permissions, checksum verification in smoke jobs. | Pinned `Swatinem/rust-cache` per mode/platform, reusable workflow, publish-only write scope, `SHA256SUMS.txt`. |
| GitButler | Reusable workflows and per-target build jobs; Linux/macOS/Windows native bundles plus CLI. | Single `.github/workflows/desktop-build.yml` called by CI and Release; CLI built and packaged with the desktop app. |
| Clash Verge Rev / CC-Switch | Matrix release jobs, Windows portable zip, Linux AppImage/deb/rpm, macOS dmg and `.app` archive, fixed artifact naming. | Portable desktop and CLI archives with a portable-mode marker, native `.deb`/`.rpm`/AppImage, `.msi`/NSIS setup, `.dmg`/macOS `.app` zip. |
| Yaak | Vendored native runtime in `bundle.resources`, pinned SHA-256 during fetch, provenance/checksum artifacts. | PDFium verified for every platform and bundled through Tauri resource maps; release checksums generated after all jobs finish. |
| Tauri official examples / linXiv | `pdfium` fetched from pinned `bblanchon/pdfium-binaries` release and mapped into resources. | `scripts/fetch-pdfium.sh` verifies all five supported archive SHA-256 values; platform configs map the library into bundles. |
| Graphify analysis of ULTRON | Core, CLI and Tauri backend were already layered, but the starter template crossed crate boundaries and `pipeline.rs` mixed planning/apply/inspect responsibilities. | Shared template, env validation and atomic helpers moved into `ultron-core`; pipeline split into `plan`, `apply` and `inspect` modules with the public API preserved. |

## Deliberate trade-offs

- **macOS arm64 only**: the pinned ONNX Runtime / `oar-ocr` stack has no prebuilt `x86_64-apple-darwin` binary, so CI and release target Apple Silicon instead of advertising an unbuildable Intel bundle.
- **Separate CI and release workflows**: triggers and permissions differ (PR validation vs tagged publishing). Shared build logic is factored into one `workflow_call` workflow rather than forcing a single workflow with fragile conditions.
- **Portable mode via marker**: desktop and CLI binaries check for `ultron.portable` (or `ULTRON_PORTABLE`) so extracted archives keep config, secrets, name lists, OCR models and history inside the folder; installed packages continue using OS profile directories.
- **Validation before persistence**: settings changes are applied to an in-memory candidate and validated with `ultron_core::config::validate_base` before `.env` or `config.yaml` is replaced. Provider readiness issues remain visible without blocking unrelated settings saves.

## Website foundation (December 2026)

The project site and documentation were moved from a hand-written static page plus a root `docs/` folder into one Astro + Starlight application under `apps/website`.

| Option | Why it was or was not chosen |
|---|---|
| **Astro 7 + Starlight 0.43** (chosen) | Static HTML by default with zero framework runtime on the landing page; built-in Pagefind search, sidebar, sitemap and themeable docs shell; custom Astro components for the landing page. The Tauri project itself runs its site and docs on Astro + Starlight. |
| Docusaurus 4 | Mature, but ships a React single-page app and is heaviest for a landing page plus five docs pages. Its built-in versioning is not needed during the beta. |
| VitePress | Fast and clean, but the stable 1.6 line has not been updated since 2025 while 2.0 remains alpha; customising a landing page means writing a Vue theme. |
| Next.js + Nextra / Fumadocs | React runtime and framework churn for a mostly static site; Nextra had no release or main-branch commit for several months. |
| MkDocs Material | Python toolchain in a Rust + Node repository, and upstream end-of-life was announced for May 2027. |
| Docsify | Renders Markdown in the browser, which weakens first paint, no-JS access and SEO. |

### What changed

- **One source for docs**: `guide`, `providers`, `cli`, `architecture` and `research` live in `apps/website/src/content/docs/` and build to the deployed docs routes. The old `site/` directory was removed.
- **Astro + Starlight**: `astro check` type-checks content and components; the build emits `dist/`, the sitemap, Pagefind search and static routes under the `/ultron/` base path. The landing page is a standalone `src/pages/index.astro`; docs use Starlight with small Header/Footer overrides.
- **Obsidian precision-instrument identity**: the site and docs share one dark-first design system: obsidian surfaces, hairline rules, signal red reserved for actions and status, and cyan for telemetry. Typography is unified with the desktop app on self-hosted, subset Space Grotesk, JetBrains Mono and Arabic Noto Sans/Kufi faces. The logo, favicons, application icons and hero artwork share the abstract "Scan Channel" mark — a steel U-channel crossed by a signal slit — with no humanoid illustration. The landing page pairs the concrete rename proposal with a privacy boundary diagram, an honest platform matrix and a review-first hero; documentation offers a light theme option from the same tokens. No third-party requests are made at runtime.
- **Accessible tokens**: primary buttons use deep signal red (`#c41632`) with off-white text to clear WCAG AA on both dark and light surfaces; bright signal red is limited to decorative accents, borders and status indicators. Body and muted text tokens are tuned for AA contrast in both themes. Focus rings use cyan on obsidian and deep cyan on paper. Animations respect `prefers-reduced-motion`, and the mobile navigation is a focus-trapped drawer that closes on Escape, outside click and resize.
- **Correct examples**: commands shown in docs and on the site are real CLI commands (`inspect`, `rename --dry-run`, `rename --plan plan.json`, `apply plan.json`, `undo`). The previous site's `rename … --apply` did not exist.
- **Build-time release content**: version, platform list, checksum and release links are plain links rendered at build time. The browser does not call the GitHub API.
- **Validation without paying for a framework**: `apps/website/scripts/validate-build.mjs` checks required routes (including localized 404 pages with `noindex`), canonical/OG metadata, the base path, internal links and fragments, base-path assets, icon parity with `assets/icon.svg`, self-hosted-only HTML/CSS assets, one `h1` per page, obsolete brand references, required copy, font and landing HTML gzip budgets. Biome lints TypeScript, config, JSON and CSS.
- **CI and deployment**:
  - `ci.yml` runs the **Website checks** job (install, lint, build, validate) on every pull request and push to `main`, and audits the website lockfile in the dependency audit job.
  - `pages.yml` owns deployment on pushes to `main` affecting `apps/website/**` or `assets/icon.svg`. It builds, validates, uploads the Pages artifact and deploys in a separate job holding `pages: write` and `id-token: write`. The Pages concurrency group is serialized and never cancelled by CI's `cancel-in-progress` group.
  - The deploy workflow does not run on pull requests because this repository has no public Pages deploy-preview service; PR builds stay in **Website checks**. `pages.yml` does not use path filters on pull requests, avoiding the skipped-required-check trap.
  - Dependabot watches `/apps/website` separately from `/apps/desktop` because each app has its own lockfile.

### Multilingual site (English, French, Arabic)

- **Routing**: Starlight `locales` (`root` English, `fr`, `ar` with `dir: 'rtl'`) generates `/guide/`, `/fr/guide/` and `/ar/guide/` from `src/content/docs/{,fr/,ar/}`. The landing and releases pages mirror these paths in `src/pages/{,fr/,ar/}` using shared `HomePage`/`ReleasesPage` components and `SiteLayout`.
- **One typed dictionary**: `src/i18n/landing.ts` holds English, French and Arabic strings for all landing/release/site chrome surfaces. The French and Arabic object literals are typed against the English shape so missing keys fail `astro check`.
- **Metadata and discovery**: every localized page sets `<html lang dir>`, a self-referencing canonical URL, absolute `hreflang` alternates for `en`, `fr`, `ar` and `x-default`, localized title/description/OG locale and `inLanguage` in JSON-LD. Starlight emits matching alternates for docs. UI selects use native language names and `aria-current="page"`; the site never auto-redirects by browser language.
- **RTL and Arabic type**: layout uses logical properties and mirrored directional glyphs. Arabic pages load self-hosted subset Noto Sans Arabic (body) and Noto Kufi Arabic (display) faces through `unicode-range`, use heavier display weight without letter-spacing, looser leading and `dir="ltr"` on code, filenames, versions and terminal samples. Localized 404 pages are shipped for English, French and Arabic.
- **Search**: Pagefind is multilingual and indexes each `<html lang>` separately; the header language picker keeps readers on the equivalent page in another locale.
- **Verification**: `scripts/validate-build.mjs` asserts the localized routes and 404 pages, `lang`/`dir`, canonical/hreflang/OG locale tags, language switcher options, sitemap entries, Arabic/French landing copy and self-hosted Arabic/Latin font assets in addition to link and fragment checks.

### Repo standards

The same pass added a [support policy](https://github.com/dekukoda41/ultron/blob/main/SUPPORT.md), a short [governance document](https://github.com/dekukoda41/ultron/blob/main/GOVERNANCE.md), an [accessibility statement](https://github.com/dekukoda41/ultron/blob/main/ACCESSIBILITY.md), CODEOWNERS, release-note categories, refreshed issue/PR templates and complete font license texts under `assets/licenses/`. `THIRD_PARTY_NOTICES.md` no longer describes a different project or contains the removed egui fonts.

### Sources and further reading

- [Astro documentation](https://docs.astro.build/) and [Deploy to GitHub Pages](https://docs.astro.build/en/guides/deploy/github/)
- [Starlight documentation](https://starlight.astro.build/), [CSS and theming](https://starlight.astro.build/guides/css-and-tailwind/) and [overriding components](https://starlight.astro.build/guides/overriding-components/)
- [Tauri website repository](https://github.com/tauri-apps/tauri-docs) (Astro + Starlight) and [Tauri v2 GitHub Actions guide](https://v2.tauri.app/distribute/pipelines/github/)
- [GitHub Pages: using custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) and [troubleshooting required status checks](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/collaborating-on-repositories-with-code-quality-features/troubleshooting-required-status-checks)
- [GitHub community health files](https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/about-community-profiles-for-public-repositories) and [automatically generated release notes](https://docs.github.com/en/repositories/releasing-projects-on-github/automatically-generated-release-notes)
- [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/)
