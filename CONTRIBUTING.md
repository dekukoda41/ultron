# Contributing to ULTRON

Thanks for helping improve ULTRON. We aim for small, well-tested changes that keep the desktop and command-line clients thin adapters over `ultron-core`.

## Before you start

- Read [`AGENTS.md`](AGENTS.md) for the repository rules and architecture boundaries.
- Search existing issues and pull requests before opening a new one.
- For security vulnerabilities, follow [`SECURITY.md`](SECURITY.md) instead of opening a public issue.

## Development setup

Prerequisites:

- Rust **1.97+** with `rustfmt` and `clippy` (`rustup component add rustfmt clippy`)
- Node.js **20+** and npm
- Tauri v2 [system prerequisites](https://v2.tauri.app/start/prerequisites/)
- PDFium for local tests: `./scripts/fetch-pdfium.sh`

Install and verify:

```bash
./scripts/fetch-pdfium.sh

# Rust
cargo fmt --all -- --check
cargo clippy --workspace --all-targets --all-features -- -D warnings
cargo test -p ultron-core -p ultron-cli

# Desktop frontend
cd apps/desktop
npm ci
npm run lint
npm run build
npm test
```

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
- Keep version numbers synchronized across `Cargo.toml`, `apps/desktop/package.json` and `apps/desktop/src-tauri/tauri.conf.json`. Run `node scripts/verify-version.mjs` after version bumps.

## Pull requests

- Keep changes focused and include tests for behaviour changes.
- Run the relevant checks above before opening the PR; CI runs them on Linux, Windows and macOS.
- Use conventional, descriptive commit subjects where practical (for example `feat: ...`, `fix: ...`, `ci: ...`, `docs: ...`).
- Update documentation and `CHANGELOG.md` when behaviour, configuration or release tooling changes.
- Do not commit generated artifacts, local caches, API keys or real customer documents. Use fictional data in tests and examples.

## Releasing

Releases are driven by version tags (`v<version>`, for example `v0.0.1-beta`). The release workflow verifies that all manifests agree with the tag, calls the shared `desktop-build.yml` matrix for Linux x64, Windows x64 and macOS arm64, packages native installers plus portable desktop/CLI archives with PDFium, generates checksums and creates a draft GitHub release for review (pre-release tags are marked as GitHub pre-releases). Windows MSI keeps a numeric `bundle.windows.wix.version` override in `tauri.windows.conf.json` because WiX rejects non-numeric pre-release identifiers. CI calls the same reusable workflow in test mode, so build logic is defined once.
