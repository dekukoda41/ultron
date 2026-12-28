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
curl -fSL --retry 3 --retry-delay 2 --proto '=https' --tlsv1.2 \
  -o "${TMP}/${ASSET}" "${BASE_URL}/${ASSET}"

# SHA-256 of every pinned archive (chromium/8125). Verification is mandatory:
# never unpack an unauthenticated binary into the build tree.
case "${ASSET}" in
  pdfium-linux-x64.tgz)  EXPECTED="e1c3ce6e270cb5e0c20816b379ad9f2c1309972697c505f508de92bf5e7d6659" ;;
  pdfium-linux-arm64.tgz) EXPECTED="8b8818f2ec57d1b213d952ca6d7f0ffeca9d0110487d0e20ad83ba918bc92efa" ;;
  pdfium-mac-arm64.tgz)  EXPECTED="4939bd935ac83ddc09a3a4f038bc43a19cea1660316a3667f26cb07a070e139d" ;;
  pdfium-mac-x64.tgz)    EXPECTED="8a5193535b80c7215d8932f6647ae5097465b6dba2811602c21e120c2af112b0" ;;
  pdfium-win-x64.tgz)    EXPECTED="9a964261760cff52570aabf038ab346d3a5034dd8b30d0d5fe8861235d356b8b" ;;
  *) echo "No pinned checksum for ${ASSET}" >&2; exit 1 ;;
esac

if command -v sha256sum >/dev/null 2>&1; then
  ACTUAL="$(sha256sum "${TMP}/${ASSET}" | cut -d' ' -f1)"
elif command -v shasum >/dev/null 2>&1; then
  ACTUAL="$(shasum -a 256 "${TMP}/${ASSET}" | cut -d' ' -f1)"
else
  echo "Need sha256sum or shasum to verify ${ASSET}" >&2
  exit 1
fi

if [ "${ACTUAL}" != "${EXPECTED}" ]; then
  echo "Checksum mismatch for ${ASSET}: expected ${EXPECTED}, got ${ACTUAL}" >&2
  exit 1
fi

mkdir -p "${DEST}"
tar -xzf "${TMP}/${ASSET}" -C "${TMP}" "${MEMBER}"
cp "${TMP}/${MEMBER}" "${DEST}/"
echo "Installed $(basename "${MEMBER}") into ${DEST}"
