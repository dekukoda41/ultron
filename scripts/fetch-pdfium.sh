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

# SHA-256 of every pinned archive (chromium/8125). Verification is mandatory:
# never unpack or reuse an unauthenticated binary in the build tree.
case "${ASSET}" in
  pdfium-linux-x64.tgz)  EXPECTED="e1c3ce6e270cb5e0c20816b379ad9f2c1309972697c505f508de92bf5e7d6659" ;;
  pdfium-linux-arm64.tgz) EXPECTED="8b8818f2ec57d1b213d952ca6d7f0ffeca9d0110487d0e20ad83ba918bc92efa" ;;
  pdfium-mac-arm64.tgz)  EXPECTED="4939bd935ac83ddc09a3a4f038bc43a19cea1660316a3667f26cb07a070e139d" ;;
  pdfium-mac-x64.tgz)    EXPECTED="8a5193535b80c7215d8932f6647ae5097465b6dba2811602c21e120c2af112b0" ;;
  pdfium-win-x64.tgz)    EXPECTED="9a964261760cff52570aabf038ab346d3a5034dd8b30d0d5fe8861235d356b8b" ;;
  *) echo "No pinned checksum for ${ASSET}" >&2; exit 1 ;;
esac

sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | cut -d' ' -f1
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | cut -d' ' -f1
  else
    echo "Need sha256sum or shasum to verify $1" >&2
    exit 1
  fi
}

DEST="${ROOT}/vendor/pdfium/${TRIPLE}"
LIB_NAME="$(basename "${MEMBER}")"
STAMP="${DEST}/.pdfium-${VERSION}.sha256"

# Reuse a cached library only when its recorded archive checksum matches the
# pinned one and the library bytes still match the hash captured at install.
if [ -f "${DEST}/${LIB_NAME}" ] && [ -f "${STAMP}" ]; then
  read -r STAMP_ARCHIVE STAMP_LIBRARY < "${STAMP}" || true
  if [ "${STAMP_ARCHIVE:-}" = "${EXPECTED}" ] && [ -n "${STAMP_LIBRARY:-}" ] \
     && [ "$(sha256_of "${DEST}/${LIB_NAME}")" = "${STAMP_LIBRARY}" ]; then
    echo "PDFium ${VERSION} is already present and verified in ${DEST}"
    exit 0
  fi
  echo "Cached PDFium in ${DEST} failed verification; reinstalling." >&2
fi

TMP="$(mktemp -d)"
trap 'rm -rf "${TMP}"' EXIT

echo "Downloading ${ASSET} (PDFium ${VERSION})..."
curl -fSL --retry 3 --retry-delay 2 --proto '=https' --tlsv1.2 \
  -o "${TMP}/${ASSET}" "${BASE_URL}/${ASSET}"

ACTUAL="$(sha256_of "${TMP}/${ASSET}")"
if [ "${ACTUAL}" != "${EXPECTED}" ]; then
  echo "Checksum mismatch for ${ASSET}: expected ${EXPECTED}, got ${ACTUAL}" >&2
  exit 1
fi

mkdir -p "${DEST}"
tar -xzf "${TMP}/${ASSET}" -C "${TMP}" "${MEMBER}"
cp "${TMP}/${MEMBER}" "${DEST}/"
LIB_SHA="$(sha256_of "${DEST}/${LIB_NAME}")"
printf '%s %s\n' "${EXPECTED}" "${LIB_SHA}" > "${STAMP}"
echo "Installed verified $(basename "${MEMBER}") into ${DEST}"
