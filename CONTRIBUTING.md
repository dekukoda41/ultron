# Contributing to ULTRON

Thanks for helping improve ULTRON. We aim for small, well-tested changes that keep the desktop and command-line clients thin adapters over `ultron-core`.

## Before you start

- Read [`AGENTS.md`](AGENTS.md) for the repository rules and architecture boundaries.
- Search existing issues and pull requests before opening a new one.
- For security vulnerabilities, follow [`SECURITY.md`](SECURITY.md) instead of opening a public issue.

## Development setup

Prerequisites:

- Rust **1.97+** with `rustfmt` and `clippy` (`rustup component add rustfmt clippy`)
- Node.js **24+** and npm (Vitest 5 and Astro 7 require a current Node 22.12+ or 24 release; CI uses Node 24)
- Tauri v2 [system prerequisites](https://v2.tauri.app/start/prerequisites/) for desktop backend builds
- PDFium for local tests: `./scripts/fetch-pdfium.sh`

Install and verify:

```bash
./scripts/fetch-pdfium.sh

# Rust
cargo fmt --all -- --check
cargo clippy --workspace --all-targets --all-features --locked -- -D warnings
cargo test --locked -p ultron-core -p ultron-cli

# Desktop frontend (own lockfile)
cd apps/desktop
npm ci
npm run lint
npm run build
npm test

# Website and documentation (own lockfile)
cd ../website
npm ci
npm run lint
npm run build
npm run validate
```

`apps/website` is an Astro 7 + Starlight site. Its `npm run build` runs `astro check` and writes `dist/`; `npm run validate` checks generated links, fragments, metadata, required routes, icon parity and bundle budgets. See [`apps/website/README.md`](apps/website/README.md) before changing docs, components or styles.

The desktop backend (`ultron-desktop`) requires the Tauri system libraries and is built with:

```bash
cd apps/desktop
npm run tauri build -- --debug --no-bundle
```

Live provider tests are opt-in; see `.env.example` and the `providers_live` test.

## Architecture rules

- Domain logic belongs in `crates/core`; `crates/cli` and `apps/desktop/src-tauri` are adapters.
- UI strings live in `apps/desktop/src/i18n/{en,fr,ar}.ts`; `npm test` checks dictionary parity.
- Filesystem mutations must go through `crates/core/src/fsx.rs`; never overwrite existing files.
- API keys are written only to a private `.env` through `config_edit::write_env` and are never logged.
- Product documentation is canonical in `apps/website/src/content/docs/`; do not reintroduce a separate `docs/` folder. Run the website build and validation when editing docs.
- Internal website links and assets must go through the `href()` helper so they stay under the `/ultron/` base path. Examples must use real commands and fictional data.
- Keep version numbers synchronized across `Cargo.toml`, `apps/desktop/package.json`, `apps/desktop/package-lock.json`, `apps/desktop/src-tauri/tauri.conf.json`, `apps/desktop/src-tauri/tauri.windows.conf.json` (WiX base version), `apps/website/package.json`, `apps/website/package-lock.json` and `apps/website/src/lib/urls.ts` (version and release/checksum links). Run `node scripts/verify-version.mjs` (or `--tag v<version>`) after version bumps.
- `assets/icon.svg` is the master brand mark; copies in `apps/website/public` / `src/assets` and generated app icons must be updated together.

## Pull requests

- Keep changes focused and include tests for behaviour changes.
- Run the relevant checks above before opening the PR. CI runs Rust/CLI tests and desktop/website checks on Ubuntu plus desktop builds on Linux, Windows and macOS as required checks. `main` is protected, so changes land through a passing pull request.
- Use conventional, descriptive commit subjects where practical (for example `feat: ...`, `fix: ...`, `ci: ...`, `docs: ...`). Release notes are grouped from pull-request labels; see `.github/release.yml`.
- Update documentation in `apps/website/src/content/docs/` and `CHANGELOG.md` when behaviour, configuration or release tooling changes. Add a line under `[Unreleased]`.
- Do not commit generated artifacts, local caches, API keys or real customer documents. Use fictional data in tests and examples. `apps/website/dist`, `apps/website/.astro` and `node_modules` are ignored.
- Website content with external assets is not accepted: fonts and scripts are self-hosted, and release data is rendered at build time.

## Releasing

Releases are driven by version tags (`v<version>`, for example `v0.0.1-beta`). The release workflow verifies that all manifests agree with the tag, calls the shared `desktop-build.yml` matrix for Linux x64, Windows x64 and macOS arm64, packages native installers plus portable desktop/CLI archives with PDFium, verifies the complete asset set, generates checksums and build provenance attestations, and creates a draft GitHub release for review (pre-release tags are marked as GitHub pre-releases). Windows MSI keeps a numeric `bundle.windows.wix.version` override in `tauri.windows.conf.json` because WiX rejects non-numeric pre-release identifiers. CI calls the same reusable workflow, so build logic is defined once.

The website deploys independently from tag releases whenever `apps/website/**` or `assets/icon.svg` changes on `main`, through `.github/workflows/pages.yml`. Releases should link to the current docs site rather than pinning frozen docs; versioned docs can be added later with Starlight tooling.

Beta builds are not code-signed or notarized yet. Release notes and the download page should say so.
