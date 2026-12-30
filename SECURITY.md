# Security policy

## Supported versions

Security fixes are provided for the latest `0.0.x` release line on the `main` branch.

## Reporting a vulnerability

Please **do not** open a public issue for security vulnerabilities.

Report issues privately through GitHub's [Security Advisories](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing/privately-reporting-a-security-vulnerability) for this repository (Security → Report a vulnerability). Include:

- the affected version or commit;
- the affected component (CLI, core engine or desktop app);
- reproduction steps or a proof of concept;
- the expected impact and any suggested fix.

Please avoid including real API keys or customer documents in reports. We will acknowledge valid reports, investigate, and coordinate a fix and disclosure timeline.

## Scope and security model

ULTRON processes documents locally and sends extracted text (and, when configured, page images) to the AI provider selected by the user.

- API keys are stored only in a private `.env` file beside `config.yaml` (owner-only mode `0600` on Unix; Windows inherits folder ACLs) and are never printed or logged.
- The desktop webview runs with a restrictive Content Security Policy (no remote scripts, styles or fonts; only local/data/blob images and local IPC connections). Capabilities are least-privilege: only the open-file dialog, directory reveal and an explicit allowlist of provider key URLs (HTTPS) may be opened from the webview.
- Remote provider endpoints must use HTTPS; plain `http://` is accepted only for localhost or private-network Ollama-style servers. Provider HTTP clients do not follow redirects, and offline mode rejects cloud providers, proxies and redirects.
- Offline mode only permits loopback or private-range addresses (RFC 1918 / ULA). Link-local ranges (`169.254.0.0/16`, `fe80::/10`) are excluded so cloud metadata endpoints cannot be reached.
- Provider responses are capped at 16 MiB, Office XML members at 64 MiB and Office packages at 256 MiB; OCR model downloads have a finite timeout. Malformed `.env` files fail configuration loading instead of being silently ignored.
- Existing files are never overwritten, and source files are hash-checked before renaming.
- PDF enrichment never rewrites existing document content; undo truncates only the appended incremental update when the file is unchanged.
- Release downloads include SHA-256 checksums and GitHub build provenance attestations (`gh attestation verify <asset> -R dekukoda41/ultron`). Release CI verifies the complete 15-asset set, PDFium archives are checksum-verified by `scripts/fetch-pdfium.sh`, and the Windows portable archive is extracted and smoke-tested before publishing.
- Beta desktop builds are currently not code-signed or notarized. Verify downloads against `SHA256SUMS.txt`; signing is tracked for a later release.
- The documentation website is static output from `apps/website`. Dependency updates are grouped and reviewed before deployment.

Reports about vulnerabilities in third-party dependencies should be raised upstream and, where relevant, through Dependabot or a private advisory here so the lockfiles can be updated.

## Website deployment

The site at <https://dekukoda41.github.io/ultron/> is built from `apps/website` by GitHub Actions on pushes to `main` and deployed to GitHub Pages. It has no server runtime, database or user accounts. Pushes to `main` require passing CI checks through branch protection. If you find a security problem in the site or its build pipeline, use the private advisory process above.
