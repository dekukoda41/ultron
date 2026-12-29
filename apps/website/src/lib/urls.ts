const rawBase = import.meta.env.BASE_URL || "/";
const base = `/${rawBase.replace(/^\/+|\/+$/g, "")}/`.replace(/^\/\/$/, "/");

/** Resolve a site-relative path under the configured Astro base. */
export function href(path = ""): string {
  const clean = path.replace(/^\/+/, "");
  if (!clean) return base;
  if (/^(https?:|mailto:|#)/.test(clean)) return clean;
  return `${base}${clean}`;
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
