#!/usr/bin/env bash
# Downloads the pinned PDFium shared library into vendor/pdfium/<target-triple>/
# so the CLI, tests and desktop app can find it without system packages.
set -euo pipefail

VERSION="8125"
BASE_URL="https://github.com/bblanchon/pdfium-binaries/releases/download/chromium/${VERSION}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

case "$(uname -s)-$(uname -m)" in
  Linux-x86_64)   ASSET="pdfium-linux-x64.tgz";   TRIPLE="x86_64-unknown-linux-gnu";  MEMBER="lib/libpdfium.so" ;;
  Linux-aarch64)  ASSET="pdfium-linux-arm64.tgz"; TRIPLE="aarch64-unknown-linux-gnu";  MEMBER="lib/libpdfium.so" ;;
  Darwin-arm64)   ASSET="pdfium-mac-arm64.tgz";   TRIPLE="aarch64-apple-darwin";       MEMBER="lib/libpdfium.dylib" ;;
  Darwin-x86_64)  ASSET="pdfium-mac-x64.tgz";     TRIPLE="x86_64-apple-darwin";        MEMBER="lib/libpdfium.dylib" ;;
  MINGW*|MSYS*|CYGWIN*)
    ASSET="pdfium-win-x64.tgz"; TRIPLE="x86_64-pc-windows-msvc"; MEMBER="bin/pdfium.dll" ;;
  *)
    echo "Unsupported platform: $(uname -s) $(uname -m)" >&2
    exit 1
    ;;
esac

if [ -n "${PDFIUM_TRIPLE:-}" ]; then
  TRIPLE="${PDFIUM_TRIPLE}"
fi

DEST="${ROOT}/vendor/pdfium/${TRIPLE}"
if [ -f "${DEST}/$(basename "${MEMBER}")" ]; then
  echo "PDFium is already present in ${DEST}"
  exit 0
fi

TMP="$(mktemp -d)"
trap 'rm -rf "${TMP}"' EXIT

echo "Downloading ${ASSET} (PDFium ${VERSION})..."
curl -fSL --retry 3 -o "${TMP}/${ASSET}" "${BASE_URL}/${ASSET}"

# SHA-256 of the Linux x64 archive for this pinned version.
if [ "${ASSET}" = "pdfium-linux-x64.tgz" ]; then
  EXPECTED="e1c3ce6e270cb5e0c20816b379ad9f2c1309972697c505f508de92bf5e7d6659"
  ACTUAL="$(sha256sum "${TMP}/${ASSET}" | cut -d' ' -f1)"
  if [ "${ACTUAL}" != "${EXPECTED}" ]; then
    echo "Checksum mismatch: expected ${EXPECTED}, got ${ACTUAL}" >&2
    exit 1
  fi
fi

mkdir -p "${DEST}"
tar -xzf "${TMP}/${ASSET}" -C "${TMP}" "${MEMBER}"
cp "${TMP}/${MEMBER}" "${DEST}/"
echo "Installed $(basename "${MEMBER}") into ${DEST}"
