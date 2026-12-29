#!/usr/bin/env node
/**
 * Validate the built ULTRON website before it is uploaded to GitHub Pages.
 * No third-party dependencies: parses attributes with small, predictable regexes.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const siteRoot = resolve(root, "..", "..");
const base = "/ultron/";
const errors = [];
const warnings = [];

const fail = (message) => errors.push(message);

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function decodeEntities(value) {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'");
}

// ---------------------------------------------------------------------------
// 1. Required routes and assets
// ---------------------------------------------------------------------------
const required = [
  "index.html",
  "404.html",
  "guide/index.html",
  "providers/index.html",
  "cli/index.html",
  "architecture/index.html",
  "research/index.html",
  "releases/index.html",
  "fr/index.html",
  "fr/guide/index.html",
  "fr/providers/index.html",
  "fr/cli/index.html",
  "fr/architecture/index.html",
  "fr/research/index.html",
  "fr/releases/index.html",
  "ar/index.html",
  "ar/guide/index.html",
  "ar/providers/index.html",
  "ar/cli/index.html",
  "ar/architecture/index.html",
  "ar/research/index.html",
  "ar/releases/index.html",
  "sitemap-index.xml",
  "sitemap-0.xml",
  "robots.txt",
  "og.png",
  "icon.svg",
  "pagefind/pagefind.js",
];
for (const file of required) {
  if (!existsSync(join(dist, file))) fail(`missing required output: ${file}`);
}

// The icon is a single master asset copied from the repository root.
const masterIcon = readFileSync(join(siteRoot, "assets", "icon.svg"), "utf8");
for (const duplicate of [
  "icon.svg",
  join("..", "public", "icon.svg"),
  join("..", "src", "assets", "icon.svg"),
]) {
  const path = join(dist, duplicate);
  if (existsSync(path) && readFileSync(path, "utf8") !== masterIcon) {
    fail(`icon drift: ${duplicate} differs from assets/icon.svg`);
  }
}

if (!existsSync(dist)) {
  console.error("dist/ is missing — run `npm run build` first.");
  process.exit(1);
}

// ---------------------------------------------------------------------------
// 2. Landing page metadata, assets and copy checks
// ---------------------------------------------------------------------------
const home = readFileSync(join(dist, "index.html"), "utf8");
const localePages = [
  { file: "index.html", lang: "en", dir: "ltr", path: "", ogLocale: "en_US" },
  { file: "fr/index.html", lang: "fr", dir: "ltr", path: "fr/", ogLocale: "fr_FR" },
  { file: "ar/index.html", lang: "ar", dir: "rtl", path: "ar/", ogLocale: "ar_AR" },
  { file: "releases/index.html", lang: "en", dir: "ltr", path: "releases/", ogLocale: "en_US" },
  {
    file: "fr/releases/index.html",
    lang: "fr",
    dir: "ltr",
    path: "fr/releases/",
    ogLocale: "fr_FR",
  },
  {
    file: "ar/releases/index.html",
    lang: "ar",
    dir: "rtl",
    path: "ar/releases/",
    ogLocale: "ar_AR",
  },
];
for (const page of localePages) {
  const file = join(dist, page.file);
  if (!existsSync(file)) continue;
  const html = readFileSync(file, "utf8");
  const label = page.file;
  if (!html.includes(`<html lang="${page.lang}" dir="${page.dir}">`)) {
    fail(`${label}: expected <html lang="${page.lang}" dir="${page.dir}">`);
  }
  const canonical = `https://dekukoda41.github.io/ultron/${page.path}`;
  if (!html.includes(`<link rel="canonical" href="${canonical}">`)) {
    fail(`${label}: missing canonical ${canonical}`);
  }
  if (!html.includes(`<meta property="og:locale" content="${page.ogLocale}">`)) {
    fail(`${label}: missing og:locale ${page.ogLocale}`);
  }
  if (!html.includes('name="description" content="')) fail(`${label}: missing meta description`);
  for (const [lang, url] of [
    ["en", `https://dekukoda41.github.io/ultron/${page.path.replace(/^(fr|ar)\//, "")}`],
    ["fr", `https://dekukoda41.github.io/ultron/fr/${page.path.replace(/^(fr|ar)\//, "")}`],
    ["ar", `https://dekukoda41.github.io/ultron/ar/${page.path.replace(/^(fr|ar)\//, "")}`],
    ["x-default", `https://dekukoda41.github.io/ultron/${page.path.replace(/^(fr|ar)\//, "")}`],
  ]) {
    if (!html.includes(`hreflang="${lang}" href="${url}"`)) {
      fail(`${label}: missing hreflang ${lang} alternate ${url}`);
    }
  }
}

for (const [file, lang, dir] of [
  ["fr/guide/index.html", "fr", "ltr"],
  ["ar/guide/index.html", "ar", "rtl"],
  ["fr/providers/index.html", "fr", "ltr"],
  ["ar/providers/index.html", "ar", "rtl"],
  ["ar/cli/index.html", "ar", "rtl"],
]) {
  const path = join(dist, file);
  if (!existsSync(path)) continue;
  const html = readFileSync(path, "utf8");
  if (!new RegExp(`<html[^>]*lang="${lang}"[^>]*dir="${dir}"`).test(html)) {
    fail(`${file}: expected html lang=${lang} dir=${dir}`);
  }
  if (!html.includes('hreflang="x-default"')) fail(`${file}: missing hreflang alternates`);
  if (!/<link rel="canonical" href="https:\/\/dekukoda41\.github\.io\/ultron\//.test(html)) {
    fail(`${file}: missing canonical`);
  }
}

const frGuide = existsSync(join(dist, "fr/guide/index.html"))
  ? readFileSync(join(dist, "fr/guide/index.html"), "utf8")
  : "";
for (const optionUrl of ["/ultron/guide/", "/ultron/fr/guide/", "/ultron/ar/guide/"]) {
  if (!frGuide.includes(`value="${optionUrl}"`))
    fail(`fr/guide: language switcher missing ${optionUrl}`);
}

const sitemapEntries = existsSync(join(dist, "sitemap-0.xml"))
  ? readFileSync(join(dist, "sitemap-0.xml"), "utf8")
  : "";
for (const url of [
  "https://dekukoda41.github.io/ultron/fr/",
  "https://dekukoda41.github.io/ultron/ar/guide/",
  "https://dekukoda41.github.io/ultron/fr/releases/",
]) {
  if (!sitemapEntries.includes(`<loc>${url}</loc>`)) fail(`sitemap missing ${url}`);
}

const pageChecks = [
  ['<meta name="viewport"', "viewport meta"],
  ["<title>ULTRON — Local-first document intelligence</title>", "page title"],
  ['<link rel="canonical" href="https://dekukoda41.github.io/ultron/"', "canonical url"],
  ['<meta property="og:image" content="https://dekukoda41.github.io/ultron/og.png"', "og:image"],
  ['<meta name="twitter:card" content="summary_large_image"', "twitter card"],
  ["application/ld+json", "structured data"],
  ['id="main-content"', "skip-link target"],
  ['href="/ultron/guide/"', "docs link under base path"],
];
for (const [needle, label] of pageChecks) {
  if (!home.includes(needle)) fail(`landing page missing ${label} (${needle})`);
}
if (home.includes("rename scan_0042.pdf --apply")) {
  fail("landing page contains the invalid `rename --apply` command");
}
if (!home.includes("ultron rename --plan plan.json")) {
  fail("landing page is missing valid saved-plan CLI example");
}
if (home.length > 0 && gzipSync(Buffer.from(home)).length > 45 * 1024) {
  fail("landing page HTML exceeds 45 KB gzip budget");
}

const robots = readFileSync(join(dist, "robots.txt"), "utf8");
if (!robots.includes("Sitemap: https://dekukoda41.github.io/ultron/sitemap-index.xml")) {
  fail("robots.txt missing project sitemap URL");
}

// ---------------------------------------------------------------------------
// 3. Internal links, assets and fragments across every generated page
// ---------------------------------------------------------------------------
const htmlFiles = walk(dist).filter((file) => extname(file) === ".html");
if (htmlFiles.length < 8) fail(`expected at least 8 HTML pages, found ${htmlFiles.length}`);

const idCache = new Map();
function idsFor(file) {
  if (!idCache.has(file)) {
    const html = readFileSync(file, "utf8");
    const ids = new Set();
    for (const match of html.matchAll(/\s(?:id|name)="([^"]+)"/g))
      ids.add(decodeEntities(match[1]));
    idCache.set(file, ids);
  }
  return idCache.get(file);
}

function resolveTarget(fromFile, pathname) {
  const clean = decodeURIComponent(pathname.split("?")[0]);
  let target;
  if (clean.startsWith(base)) {
    target = join(dist, clean.slice(base.length));
  } else if (clean.startsWith("/")) {
    return { error: `root-absolute link outside ${base}: ${pathname}` };
  } else {
    target = resolve(dirname(fromFile), clean);
  }
  if (!target.startsWith(dist)) return { error: `link escapes dist/: ${pathname}` };
  if (clean.endsWith("/") || (existsSync(target) && statSync(target).isDirectory())) {
    target = join(target, "index.html");
  }
  if (!existsSync(target)) return { error: `missing target: ${pathname}` };
  return { target };
}

let checkedLinks = 0;
let checkedFragments = 0;
for (const file of htmlFiles) {
  const html = readFileSync(file, "utf8");
  // Strip inline scripts/styles/templates so example URLs in code samples are ignored.
  const stripped = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[\s\S]*?<\/style>/gi, "")
    .replace(/<pre\b[\s\S]*?<\/pre>/gi, "")
    .replace(/<code\b[\s\S]*?<\/code>/gi, "");

  for (const match of stripped.matchAll(/\s(href|src)="([^"]+)"/g)) {
    const attr = match[1];
    const raw = decodeEntities(match[2]).trim();
    if (!raw || raw.startsWith("#") || /^(https?:|mailto:|tel:|data:|javascript:)/i.test(raw)) {
      if (attr === "href" && raw.startsWith("#") && raw.length > 1) {
        const frag = raw.slice(1);
        if (!idsFor(file).has(frag))
          fail(`${relative(dist, file)}: missing same-page fragment #${frag}`);
        checkedFragments++;
      }
      continue;
    }
    // Third-party assets are forbidden; only links may leave the origin.
    if (raw.startsWith("//")) {
      fail(`${relative(dist, file)}: protocol-relative URL not allowed: ${raw}`);
      continue;
    }
    const hashIndex = raw.indexOf("#");
    const pathname = hashIndex >= 0 ? raw.slice(0, hashIndex) : raw;
    const fragment = hashIndex >= 0 ? raw.slice(hashIndex + 1) : "";
    if (!pathname) continue;
    const result = resolveTarget(file, pathname);
    if (result.error) {
      fail(`${relative(dist, file)}: ${result.error}`);
      continue;
    }
    checkedLinks++;
    if (fragment && result.target.endsWith(".html")) {
      if (!idsFor(result.target).has(fragment)) {
        fail(
          `${relative(dist, file)}: missing fragment #${fragment} in ${relative(dist, result.target)}`,
        );
      }
      checkedFragments++;
    }
  }

  // No runtime dependency on third-party hosts for scripts, styles, fonts or images.
  for (const match of html.matchAll(/<(?:script|img|iframe)\b[^>]*\ssrc="([^"]+)"/gi)) {
    if (/^(https?:)?\/\//i.test(match[1]))
      fail(`${relative(dist, file)}: third-party asset ${match[1]}`);
  }
  for (const match of html.matchAll(/<link\b[^>]*\shref="([^"]+)"[^>]*>/gi)) {
    const tag = match[0];
    if (
      /rel="(?:stylesheet|preload|icon|apple-touch-icon|manifest)"/.test(tag) &&
      /^(https?:)?\/\//i.test(match[1])
    ) {
      fail(`${relative(dist, file)}: third-party asset ${match[1]}`);
    }
  }
}

// ---------------------------------------------------------------------------
// 4. Bundle report
// ---------------------------------------------------------------------------
const assetsDir = join(dist, "_astro");
if (existsSync(assetsDir)) {
  const assets = readdirSync(assetsDir);
  if (!assets.some((file) => file.startsWith("noto-sans-arabic") && file.endsWith(".woff2"))) {
    fail("missing self-hosted Noto Sans Arabic font asset");
  }
  if (!assets.some((file) => file.startsWith("anton-") && file.endsWith(".woff2"))) {
    fail("missing self-hosted Anton display font asset");
  }
  const arHome = existsSync(join(dist, "ar/index.html"))
    ? readFileSync(join(dist, "ar/index.html"), "utf8")
    : "";
  if (!arHome.includes("فوضى الملفات")) fail("Arabic landing page copy is missing");
  const frHome = existsSync(join(dist, "fr/index.html"))
    ? readFileSync(join(dist, "fr/index.html"), "utf8")
    : "";
  if (!frHome.includes("Le chaos des fichiers")) fail("French landing page copy is missing");
  const bytes = assets.reduce((sum, file) => sum + statSync(join(assetsDir, file)).size, 0);
  console.log(`Assets: ${assets.length} files, ${(bytes / 1024).toFixed(1)} KB total`);
  const landingCss = assets.filter((file) => file.endsWith(".css"));
  console.log(`CSS bundles: ${landingCss.join(", ") || "none"}`);
}
console.log(
  `Landing HTML: ${(home.length / 1024).toFixed(1)} KB (${(gzipSync(Buffer.from(home)).length / 1024).toFixed(1)} KB gzip)`,
);
console.log(
  `Checked ${htmlFiles.length} HTML pages, ${checkedLinks} internal links/assets, ${checkedFragments} fragments.`,
);

for (const warning of warnings) console.warn(`warning: ${warning}`);
if (errors.length > 0) {
  for (const error of errors) console.error(`error: ${error}`);
  console.error(`\nWebsite validation failed with ${errors.length} error(s).`);
  process.exit(1);
}
console.log("Website validation passed.");
