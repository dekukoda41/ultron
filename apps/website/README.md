# ULTRON website

Source for <https://dekukoda41.github.io/ultron/>: the project landing page and the documentation. It is a static
[Astro](https://astro.build/) 7 site with [Starlight](https://starlight.astro.build/) for docs, search and the docs
shell. The desktop app in `apps/desktop` is a separate project with its own lockfile.

## Commands

Run from `apps/website` with Node.js 24:

```bash
npm ci
npm run dev        # local dev server
npm run lint       # Biome (scripts, TS, CSS, JSON)
npm run build      # astro check + static build into dist/
npm run preview    # serve the built site under /ultron/
npm run validate   # check links, metadata, assets, fonts and copy in dist/
```

`npm run build` must be run before `npm run validate`. The site is deployed to the `/ultron/` sub-path; use the
`href()` helper from `src/lib/urls.ts` for internal links and assets in Astro components.

## Where things live

| Path | Purpose |
|---|---|
| `src/pages/index.astro` | Landing page (standalone layout, no Starlight chrome). |
| `src/pages/releases.astro` | Platform matrix and download links for the current beta. |
| `src/pages/{fr,ar}/` | Localized landing and release page wrappers. |
| `src/components/home/` | Landing sections: hero, content sections, release call to action. |
| `src/components/site/` | Shared brand mark, abstract Scan Channel artwork, landing header/footer, Starlight header/footer overrides. |
| `src/content/docs/` | Markdown documentation (`guide`, `providers`, `cli`, `architecture`, `research`, `404`) and French/Arabic translations. |
| `src/i18n/landing.ts` | Typed English, French and Arabic dictionaries for landing and site chrome. |
| `src/styles/tokens.css` | Shared obsidian palette, type and shape tokens for landing and docs. |
| `src/styles/fonts.css` + `src/assets/fonts/` | Self-hosted, subset WOFF2 fonts (Space Grotesk, JetBrains Mono, Noto Sans/Kufi Arabic). |
| `src/styles/landing.css` | Landing page styles and responsive/RTL rules. |
| `src/styles/starlight.css` | Maps brand tokens onto Starlight variables for dark (default) and light docs. |
| `src/lib/urls.ts` | Base-path helper and project/release links. |
| `public/` | Static files copied as-is: icons, favicon, social image, robots.txt. |
| `scripts/validate-build.mjs` | Post-build validation with no third-party dependencies. |
| `astro.config.mjs` | Site URL, `/ultron/` base, Starlight config, sidebar, head metadata. |

## Design notes

- Docs content is canonical here. `README.md`, issue templates and the app link to the deployed docs; edit the Markdown
  in `src/content/docs` rather than a separate `docs/` folder.
- The identity is **Obsidian Instrument**: dark-first obsidian surfaces, hairline rules, signal red reserved for actions
  and status, cyan telemetry accents, and the abstract Scan Channel mark (steel U-channel + signal slit). Both landing
  pages and docs share the tokens and fonts. No humanoid illustrations are used.
- Fonts are self-hosted subset WOFF2 files, not loaded from a CDN. The site makes no third-party network requests at
  runtime. The desktop app bundles the same fonts from its own copy under `apps/desktop/src/assets/fonts`.
- Release links are static; the site does not call the GitHub API from the browser.
- `assets/icon.svg` is the master brand mark. `public/icon.svg` and `src/assets/icon.svg` must stay byte-identical;
  `public/favicon.svg` is the simplified flat variant. `npm run validate` enforces icon parity, localized pages,
  one `h1` per page, internal links/fragments, self-hosted-only assets and HTML/font budgets.
- The landing page uses `/ultron/` URLs for production parity. For a custom domain, update `astro.config.mjs` (`site`
  and `base`), `public/robots.txt`, canonical/OG URLs, `src/lib/urls.ts` and `scripts/validate-build.mjs` together.

## Deployment and checks

- `.github/workflows/ci.yml` job **Website checks** runs on every pull request and push to `main`: `npm ci`, lint,
  build and build validation.
- `.github/workflows/pages.yml` builds the same way on pushes to `main` that touch `apps/website`, `assets/icon.svg` or
  the workflow, then uploads the Pages artifact and deploys. Concurrency is serialized for Pages; the deploy job only
  holds `pages: write` and `id-token: write`, and is skipped for manual dispatches from other refs.
- Dependabot updates the npm dependencies in `/apps/website`; `npm audit --audit-level=high` runs in the audit job.
  `package.json` carries `overrides` for `domutils` (4.1.2+) and `css-what` (8.1.0+) because the `svgo` copy pulled in
  by Astro still resolves vulnerable older releases. Remove those overrides once Astro updates its dependency range,
  and re-run build/validate.
- Documentation ships in English, French and Arabic (RTL), with localized 404 pages.

## Content guidelines

- Keep commands copy-pasteable and real: `ultron rename --dry-run`, `ultron rename --plan plan.json`, `ultron apply`,
  `ultron undo`. There is no `--apply` flag.
- Use fictional companies and amounts in examples (for example `ACME`, `EUR 4258.80`).
- Describe privacy honestly: local reading and OCR run locally; extracted text and optional page images go to the
  configured provider; `offline` restricts requests to loopback/private-network Ollama (link-local ranges excluded).
- Beta installers are not code-signed yet. Say so where downloads are offered.
