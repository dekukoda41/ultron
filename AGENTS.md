# ULTRON — contributor and agent guide

This file is the source of truth for how the repository is structured and how to change it safely.

## Repository map

| Path | Contents |
|---|---|
| `crates/core` | Library (`ultron-core`): format detection, extraction, OCR, providers, profiles, naming, harmonization, enrichment, journal, and `pipeline/{plan,apply,inspect}`. |
| `crates/core/templates/starter-config.yaml` | Starter configuration template shared by the CLI and desktop backend. |
| `crates/cli` | Binary (`ultron`): `setup`, `rename`, `apply`, `undo`, `inspect`, `names`, `config`, `models`, `schema`. |
| `apps/desktop/src-tauri` | Desktop backend (`ultron-desktop`, Tauri v2 commands and state) plus capabilities and bundle configuration, including platform `tauri.<platform>.conf.json` resource maps for PDFium. |
| `apps/desktop/src` | React + TypeScript + Vite frontend: views, components, i18n (`en`, `fr`, `ar`), typed API bridge. |
| `apps/desktop/src/lib/api.ts` | Single IPC boundary; the browser demo backend lives in `lib/demo-backend.ts` and is lazy-loaded only outside Tauri. |
| `apps/website` | Project website and documentation: Astro 7 + Starlight (own lockfile). Landing page, releases page, docs in `src/content/docs/`, build validation in `scripts/validate-build.mjs`. See `apps/website/README.md`. |
| `tests/fixtures`, `examples/demo` | PDF fixtures and demo documents used by tests and documentation. |
| `scripts/fetch-pdfium.sh` | Installs the pinned, checksum-verified PDFium library into `vendor/`. |
| `scripts/package-release.sh` | Builds native bundle collection plus portable desktop/CLI release archives. |
| `build-support/` | Shared Rust build-script snippets (macOS compiler-rt link fix for ONNX Runtime). |
| `scripts/verify-version.mjs` | Verifies version agreement across Cargo, npm and Tauri manifests (and optionally a release tag). |
| `assets` | Master brand mark `assets/icon.svg`, generated icon sizes and third-party license texts (`assets/licenses/`). |
| `.github/workflows` | `ci.yml` (Rust, frontend, website, desktop matrix, audit), `pages.yml` (website deploy), `release.yml` + `desktop-build.yml` (tag releases), `dependency-review.yml`. |

## Architectural rules

- All domain logic lives in `crates/core`; the CLI and desktop backend are thin adapters.
- Provider calls use `reqwest::blocking` and must run on blocking worker threads. Never call them directly inside a tokio runtime; Tauri commands use `tauri::async_runtime::spawn_blocking`.
- PDFium access must go through `ultron_core::extract::pdfium::with_pdfium`, which serializes access.
- New input formats require: a `FileFormat` variant, an extractor under `crates/core/src/extract/`, extension-preserving naming tests, collection tests and a preview path in `apps/desktop/src-tauri/src/workspace.rs`.
- User-facing strings in the desktop UI belong in `apps/desktop/src/i18n/{en,fr,ar}.ts`. All three dictionaries must contain every key; `npm test` verifies parity. Use logical CSS properties so Arabic RTL mirrors automatically.
- Filesystem mutations go through `crates/core/src/fsx.rs` helpers; renames must never overwrite existing files.
- API keys are stored only in `.env` via `config_edit::write_env`; never print or log them.
- Product docs are canonical in `apps/website/src/content/docs/` (Markdown with Starlight frontmatter). The old root `docs/` and `site/` folders are gone; do not recreate them. Use the `href()` helper from `apps/website/src/lib/urls.ts` for internal links and assets so they stay under `/ultron/`.
- Website examples must match real CLI flags (`ultron rename --dry-run`, `ultron rename --plan plan.json`, `ultron apply plan.json`, `ultron undo`) and fictional data. Release links are static, rendered at build time.
- Do not run local Cargo builds or tests on constrained machines unless asked; push to a branch/PR and let GitHub CI validate Rust changes. Lightweight frontend and website checks are fine.

## Commands

| Task | Command |
|---|---|
| Fetch PDFium (once) | `./scripts/fetch-pdfium.sh` |
| Run CLI from source | `cargo run -p ultron-cli -- --help` |
| Core tests | `cargo test -p ultron-core` |
| CLI tests | `cargo test -p ultron-cli` |
| Desktop backend check | `cargo check -p ultron-desktop` (needs Tauri system libraries) |
| Frontend install | `cd apps/desktop && npm ci` |
| Frontend lint/format | `cd apps/desktop && npm run lint` (`npm run format` to fix) |
| Frontend build | `cd apps/desktop && npm run build` |
| Frontend tests | `cd apps/desktop && npm test` |
| Website install | `cd apps/website && npm ci` |
| Website lint | `cd apps/website && npm run lint` (`npx biome check --write .` to fix) |
| Website build | `cd apps/website && npm run build` (`astro check` + static build to `dist/`) |
| Website validation | `cd apps/website && npm run validate` (requires a prior build) |
| Website dev server | `cd apps/website && npm run dev` |
| Version consistency | `node scripts/verify-version.mjs` |
| Desktop dev app | `cd apps/desktop && npm run tauri dev` |
| Desktop production build | `cd apps/desktop && npm run tauri build` |
| Formatting | `cargo fmt --all` |
| Linting | `cargo clippy --workspace --all-targets --all-features --locked -- -D warnings` |
| Live provider tests | `ULTRON_LIVE=1 cargo test -p ultron-core --test providers_live -- --ignored --nocapture` |

## Environment variables

| Variable | Meaning |
|---|---|
| `ULTRON_CONFIG` | Path to `config.yaml` (overrides the OS config directory). |
| `ULTRON_DATA_DIR` | Data directory for the undo journal and OCR models. |
| `ULTRON_PDFIUM_DIR` | Directory containing `libpdfium.so` / `pdfium.dll` / `libpdfium.dylib`. |
| `ULTRON_MODELS_DIR` | OCR model root directory. |
| `ULTRON_LIVE` | Set to `1` to run ignored live provider tests. |
| `ULTRON_PORTABLE` | Force (`1` or a directory path) or disable (`0`) portable mode; portable archives also use an `ultron.portable` marker. |

## Versioning and identity

- Product name: **ULTRON** (uppercase in UI, documentation and bundle metadata).
- Version: `0.0.1-beta` in the workspace manifest, `apps/desktop/package.json`, `apps/desktop/src-tauri/tauri.conf.json` and `apps/website/package.json`. Keep them in sync; `node scripts/verify-version.mjs` and the release preflight enforce this. Update the displayed release links in `apps/website/src/lib/urls.ts` with each release as well.
- Technical identifiers stay lowercase: crates `ultron-core`, `ultron-cli`, `ultron-desktop`; CLI binary `ultron`; bundle identifier `ai.ultron.desktop`; env vars prefixed `ULTRON_`; website package `ultron-website`.
- The brand mark is `assets/icon.svg` (abstract Scan Channel: steel U-channel + signal slit; no humanoid artwork). Regenerate PNG/ICO/ICNS files in `assets/icons/` and copy the canonical sizes to `apps/desktop/src-tauri/icons/` after changes. Keep `apps/website/public/icon.svg` and `apps/website/src/assets/icon.svg` byte-identical to the master; `apps/desktop/public/favicon.svg` and `apps/website/public/favicon.svg` are the simplified flat favicon variant. The React mark lives in `components/Icons.tsx` (`BrandMark`).
- Fonts are self-hosted subset WOFF2 files: website copies under `apps/website/src/assets/fonts/` and desktop copies under `apps/desktop/src/assets/fonts/` (Space Grotesk, JetBrains Mono, Noto Sans Arabic, Noto Kufi Arabic). No runtime font CDN or Fontsource CSS imports.
- Keep Tauri security tight: restrictive CSP/`devCsp` in `tauri.conf.json`, least-privilege permissions in `capabilities/default.json`, validate user paths on the backend, never accept plain `http://` for remote provider endpoints, and never re-enable link-local addresses in offline mode.
- Windows portable archives must stage the desktop app as `ULTRON.exe` and the CLI as `ultron-cli.exe` (case-insensitive filesystem collision); never ship `ultron.exe` beside `ULTRON.exe`. Release CI verifies archive contents, checksums, GUI/CLI distinctness and runs `ULTRON.exe --smoke-test`.
- Open-source project files: `SUPPORT.md`, `GOVERNANCE.md`, `ACCESSIBILITY.md`, `.github/CODEOWNERS`, `.github/release.yml`, `.github/ISSUE_TEMPLATE/*`, `.github/pull_request_template.md`. Keep docs links in them pointing at the deployed site or current repo paths.

## Setup runbook (automated agents)

1. Run `ultron setup --check -o json` and read `steps[]` for `missing` entries and hints.
2. Ask the user for the provider and API key (or offline Ollama details) and their company name.
3. Run `ultron setup ... -o json`. Exit 0 means ready; 3 means the configuration is still invalid.
4. Preview with `ultron rename --plan plan.json <paths> -o json`, show the proposed names to the user, then apply with `ultron apply plan.json -o json`. `ultron undo` reverts the run.

Never put API keys on the command line in agent workflows: use `--api-key-stdin` or `--api-key-env`.

## Testing expectations

- Run the relevant core, CLI and frontend tests before reporting completion.
- Keep the golden extraction fixtures passing; do not update snapshots or fixtures just to silence a failure unless the behaviour change is intentional.
- Use fictional data in tests and documentation.
