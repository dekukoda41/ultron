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

function readVersion(path, pattern) {
  const text = readFileSync(resolve(root, path), "utf8");
  const match = text.match(pattern);
  if (!match) {
    throw new Error(`could not find a version in ${path}`);
  }
  return match[1];
}

const versions = {
  "Cargo.toml": readVersion(
    "Cargo.toml",
    /\[workspace\.package\][\s\S]*?^version\s*=\s*"([^"]+)"/m,
  ),
  "apps/desktop/package.json": JSON.parse(
    readFileSync(resolve(root, "apps/desktop/package.json"), "utf8"),
  ).version,
  "apps/desktop/src-tauri/tauri.conf.json": JSON.parse(
    readFileSync(resolve(root, "apps/desktop/src-tauri/tauri.conf.json"), "utf8"),
  ).version,
  "apps/website/package.json": JSON.parse(
    readFileSync(resolve(root, "apps/website/package.json"), "utf8"),
  ).version,
};

const tagIndex = process.argv.indexOf("--tag");
const tag = tagIndex === -1 ? undefined : process.argv[tagIndex + 1];

const values = new Set(Object.values(versions));
if (values.size !== 1) {
  console.error("Version mismatch:");
  for (const [file, version] of Object.entries(versions)) {
    console.error(`  ${file}: ${version}`);
  }
  process.exit(1);
}

const [version] = values;
if (tag !== undefined) {
  if (!tag.startsWith("v") || tag.slice(1) !== version) {
    console.error(`Tag ${tag} does not match the workspace version v${version}.`);
    console.error("Bump Cargo.toml, apps/desktop/package.json, tauri.conf.json and apps/website/package.json together first.");
    process.exit(1);
  }
}

console.log(`ULTRON version ${version} is consistent across all manifests${tag ? ` (tag ${tag})` : ""}.`);
