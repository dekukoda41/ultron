#!/usr/bin/env node
// Checks that every versioned manifest announces the same ULTRON version.
//
// Usage:
//   node scripts/verify-version.mjs
//   node scripts/verify-version.mjs --tag v0.0.1-beta
//
// Release tags must be `v<version>`; the tag check catches a forgotten
// version bump before any release artifacts are built.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function read(path) {
  return readFileSync(resolve(root, path), "utf8");
}

function readVersion(path, pattern) {
  const match = read(path).match(pattern);
  if (!match) {
    throw new Error(`could not find a version in ${path}`);
  }
  return match[1];
}

const urls = read("apps/website/src/lib/urls.ts");
const urlsMatch = urls.match(/version:\s*"([^"]+)"/);
if (!urlsMatch) throw new Error("could not find a version in apps/website/src/lib/urls.ts");

const versions = {
  "Cargo.toml": readVersion(
    "Cargo.toml",
    /\[workspace\.package\][\s\S]*?^version\s*=\s*"([^"]+)"/m,
  ),
  "apps/desktop/package.json": JSON.parse(read("apps/desktop/package.json")).version,
  "apps/desktop/package-lock.json": JSON.parse(read("apps/desktop/package-lock.json")).packages[
    ""
  ].version,
  "apps/desktop/src-tauri/tauri.conf.json": JSON.parse(
    read("apps/desktop/src-tauri/tauri.conf.json"),
  ).version,
  "apps/website/package.json": JSON.parse(read("apps/website/package.json")).version,
  "apps/website/package-lock.json": JSON.parse(read("apps/website/package-lock.json")).packages[
    ""
  ].version,
  "apps/website/src/lib/urls.ts": urlsMatch[1],
};

const values = new Set(Object.values(versions));
if (values.size !== 1) {
  console.error("Version mismatch:");
  for (const [file, version] of Object.entries(versions)) {
    console.error(`  ${file}: ${version}`);
  }
  process.exit(1);
}

const [version] = values;
const errors = [];

if (!urls.includes(`release: "https://github.com/dekukoda41/ultron/releases/tag/v${version}"`)) {
  errors.push("apps/website/src/lib/urls.ts release link does not match the version");
}
if (
  !urls.includes(
    `checksums: "https://github.com/dekukoda41/ultron/releases/download/v${version}/SHA256SUMS.txt"`,
  )
) {
  errors.push("apps/website/src/lib/urls.ts checksums link does not match the version");
}

const wix = JSON.parse(read("apps/desktop/src-tauri/tauri.windows.conf.json")).bundle?.windows?.wix
  ?.version;
const baseVersion = version.split("-")[0];
if (wix !== baseVersion) {
  errors.push(`tauri.windows.conf.json WiX version ${wix ?? "(missing)"} should be ${baseVersion}`);
}

const tagIndex = process.argv.indexOf("--tag");
let tag;
if (tagIndex !== -1) {
  tag = process.argv[tagIndex + 1];
  if (!tag || tag.startsWith("--")) {
    console.error("--tag requires a value, for example --tag v0.0.1-beta");
    process.exit(1);
  }
}

if (errors.length > 0) {
  for (const error of errors) console.error(error);
  process.exit(1);
}

if (tag !== undefined) {
  if (!tag.startsWith("v") || tag.slice(1) !== version) {
    console.error(`Tag ${tag} does not match the workspace version v${version}.`);
    console.error(
      "Bump Cargo.toml, desktop/website manifests and lockfiles, tauri.conf.json, tauri.windows.conf.json and urls.ts together first.",
    );
    process.exit(1);
  }
}

console.log(
  `ULTRON version ${version} is consistent across all manifests${tag ? ` (tag ${tag})` : ""}.`,
);
