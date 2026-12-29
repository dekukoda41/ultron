import { LOCALE_META, LOCALES, type Locale } from "../i18n/landing";

const rawBase = import.meta.env.BASE_URL || "/";
export const BASE = `/${rawBase.replace(/^\/+|\/+$/g, "")}/`.replace(/^\/\/$/, "/");
export const ORIGIN = "https://dekukoda41.github.io";
export const SITE_URL = `${ORIGIN}${BASE}`;

/** Resolve a site-relative path under the configured Astro base. */
export function href(path = ""): string {
  const clean = path.replace(/^\/+/, "");
  if (!clean) return BASE;
  if (/^(https?:|mailto:|#)/.test(clean)) return clean;
  return `${BASE}${clean}`;
}

/** Resolve a path inside a locale, e.g. localizedHref("fr", "guide/") → /ultron/fr/guide/ */
export function localizedHref(locale: Locale, path = ""): string {
  const clean = path.replace(/^\/+/, "");
  const prefix = locale === "en" ? "" : `${locale}/`;
  return href(`${prefix}${clean}`);
}

/** Absolute localized URL for canonical/hreflang tags. */
export function localizedUrl(locale: Locale, path = ""): string {
  return `${ORIGIN}${localizedHref(locale, path)}`;
}

/** Links to the same page in every language, plus x-default. */
export function alternateLinks(path = ""): Array<{ hreflang: string; href: string }> {
  return [
    ...LOCALES.map((locale) => ({
      hreflang: LOCALE_META[locale].htmlLang,
      href: localizedUrl(locale, path),
    })),
    { hreflang: "x-default", href: localizedUrl("en", path) },
  ];
}

export const SITE = {
  name: "ULTRON",
  tagline: "Local-first document intelligence",
  description:
    "ULTRON reads invoices and documents on your machine, asks your AI provider for structured fields, proposes clean filenames, and renames with a reversible journal.",
  repo: "https://github.com/dekukoda41/ultron",
  release: "https://github.com/dekukoda41/ultron/releases/tag/v0.0.1-beta",
  releases: "https://github.com/dekukoda41/ultron/releases",
  checksums: "https://github.com/dekukoda41/ultron/releases/download/v0.0.1-beta/SHA256SUMS.txt",
  version: "0.0.1-beta",
} as const;
