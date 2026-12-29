# Engineering references and decisions

This document records the external practices and project observations that guided ULTRON's architecture, CI/CD and packaging modernization (December 2026).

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
