#!/usr/bin/env bash
# Collect native Tauri bundles and build portable archives for one platform.
#
# Usage:
#   scripts/package-release.sh --platform <linux-x64|windows-x64|macos-arm64> \
#                              --version <semver> --out <directory>
#
# Run after `npm run tauri build -- --ci` and
# `cargo build --release --locked -p ultron-cli`.
#
# Portable archives contain an `ultron.portable` marker next to the executable,
# PDFium beside the executable (and inside ULTRON.app/Contents/Resources on
# macOS), so config, data and OCR models stay inside the extracted folder.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT}"

PLATFORM=""
VERSION=""
OUT=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --platform) PLATFORM="${2:-}"; shift 2 ;;
    --version) VERSION="${2:-}"; shift 2 ;;
    --out) OUT="${2:-}"; shift 2 ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done

if [[ -z "${PLATFORM}" || -z "${VERSION}" || -z "${OUT}" ]]; then
  echo "Usage: $0 --platform <platform> --version <version> --out <dir>" >&2
  exit 2
fi

case "${PLATFORM}" in
  linux-x64)
    PDFIUM="vendor/pdfium/x86_64-unknown-linux-gnu/libpdfium.so"
    PDFIUM_NAME="libpdfium.so"
    ;;
  windows-x64)
    PDFIUM="vendor/pdfium/x86_64-pc-windows-msvc/pdfium.dll"
    PDFIUM_NAME="pdfium.dll"
    ;;
  macos-arm64)
    PDFIUM="vendor/pdfium/aarch64-apple-darwin/libpdfium.dylib"
    PDFIUM_NAME="libpdfium.dylib"
    ;;
  *)
    echo "Unsupported platform: ${PLATFORM}" >&2
    exit 2
    ;;
esac

if [[ ! -f "${PDFIUM}" ]]; then
  echo "Missing PDFium library: ${PDFIUM}. Run scripts/fetch-pdfium.sh first." >&2
  exit 1
fi

rm -rf "${OUT}"
mkdir -p "${OUT}"
OUT="$(cd "${OUT}" && pwd)"
STAGE="$(mktemp -d)"
trap 'rm -rf "${STAGE}"' EXIT

require_file() {
  if [[ ! -f "$1" ]]; then
    echo "Missing build artifact: $1" >&2
    exit 1
  fi
}

first_match() {
  local found
  # shellcheck disable=SC2086
  found="$(compgen -G "$1" | head -n 1 || true)"
  if [[ -z "${found}" ]]; then
    echo "No file matched $1" >&2
    exit 1
  fi
  printf '%s' "${found}"
}

copy_licenses() {
  cp "${ROOT}/LICENSE" "$1/LICENSE"
  cp "${ROOT}/THIRD_PARTY_NOTICES.md" "$1/THIRD_PARTY_NOTICES.md"
  if [[ -f "${ROOT}/AUTHORS" ]]; then
    cp "${ROOT}/AUTHORS" "$1/AUTHORS"
  fi
}

write_readme() {
  local dest="$1" launcher="$2" cli="$3"
  cat > "${dest}" <<EOF
ULTRON ${VERSION} - portable distribution (${PLATFORM})
==============================================================

Everything needed to run ULTRON is in this folder. Keep the folder together
and move it anywhere (including a USB drive); do not separate the PDFium
library from the application.

Start the desktop app: ${launcher}
Optional command line tool: ${cli}
Keep all files together in this folder and use the launcher shown above.
Native installers (MSI/DEB/RPM/AppImage/DMG) are separate downloads.

Portable data
-------------
The presence of the "ultron.portable" marker switches ULTRON to portable mode:
  config/config.yaml       application settings written by the Settings screen
  config/.env              provider API keys (keep this file private)
  config/name-lists/       learned company names and aliases
  data/                    undo journal and OCR model packs

OCR model packs are not bundled. Download one from Settings > Processing
(or run "ultron models fetch") or import a pre-downloaded pack; files are
stored in data/models and then OCR works offline. PDFium is already bundled.

Verify downloads
----------------
Release assets are listed in SHA256SUMS.txt on the GitHub release page.
EOF
}

add_cli_portable() {
  local cli="$1" name="$2" stage="${STAGE}/ULTRON-${VERSION}-${PLATFORM}-cli"
  mkdir -p "${stage}"
  cp "${cli}" "${stage}/${name}"
  cp "${PDFIUM}" "${stage}/${PDFIUM_NAME}"
  printf 'ULTRON portable distribution\n' > "${stage}/ultron.portable"
  copy_licenses "${stage}"
  write_readme "${stage}/README-PORTABLE.txt" "not included - this archive contains the CLI" "./${name}"
  if [[ "${PLATFORM}" == "windows-x64" ]]; then
    package_zip "${stage}" "ULTRON-${VERSION}-${PLATFORM}-cli.zip"
  else
    package_tar "${stage}" "ULTRON-${VERSION}-${PLATFORM}-cli.tar.gz"
  fi
}

package_tar() {
  local dir="$1" filename="$2"
  tar -czf "${OUT}/${filename}" -C "$(dirname "${dir}")" "$(basename "${dir}")"
}

package_zip() {
  local dir="$1" filename="$2"
  SRC_DIR="${dir}" DST_ZIP="${OUT}/${filename}" pwsh -NoProfile -NonInteractive -Command \
    'Compress-Archive -Path $env:SRC_DIR -DestinationPath $env:DST_ZIP -CompressionLevel Optimal -Force'
}

case "${PLATFORM}" in
  linux-x64)
    BIN="target/release/ultron-desktop"
    CLI="target/release/ultron"
    require_file "${BIN}"
    require_file "${CLI}"
    STAGE_DIR="${STAGE}/ULTRON-${VERSION}-${PLATFORM}-portable"
    mkdir -p "${STAGE_DIR}"
    cp "${BIN}" "${STAGE_DIR}/ULTRON"
    cp "${CLI}" "${STAGE_DIR}/ultron"
    cp "${PDFIUM}" "${STAGE_DIR}/${PDFIUM_NAME}"
    chmod +x "${STAGE_DIR}/ULTRON" "${STAGE_DIR}/ultron"
    printf 'ULTRON portable distribution\n' > "${STAGE_DIR}/ultron.portable"
    copy_licenses "${STAGE_DIR}"
    write_readme "${STAGE_DIR}/README-PORTABLE.txt" "./ULTRON" "./ultron"
    package_tar "${STAGE_DIR}" "ULTRON-${VERSION}-${PLATFORM}-portable.tar.gz"

    cp "${CLI}" "${OUT}/ultron-${VERSION}-${PLATFORM}"
    add_cli_portable "${CLI}" "ultron"
    cp "$(first_match 'target/release/bundle/deb/*.deb')" \
      "${OUT}/ULTRON-${VERSION}-${PLATFORM}.deb"
    cp "$(first_match 'target/release/bundle/rpm/*.rpm')" \
      "${OUT}/ULTRON-${VERSION}-${PLATFORM}.rpm"
    cp "$(first_match 'target/release/bundle/appimage/*.AppImage')" \
      "${OUT}/ULTRON-${VERSION}-${PLATFORM}.AppImage"
    ;;

  windows-x64)
    BIN="target/release/ultron-desktop.exe"
    CLI="target/release/ultron.exe"
    require_file "${BIN}"
    require_file "${CLI}"
    STAGE_DIR="${STAGE}/ULTRON-${VERSION}-${PLATFORM}-portable"
    mkdir -p "${STAGE_DIR}"
    cp "${BIN}" "${STAGE_DIR}/ULTRON.exe"
    cp "${CLI}" "${STAGE_DIR}/ultron.exe"
    cp "${PDFIUM}" "${STAGE_DIR}/${PDFIUM_NAME}"
    printf 'ULTRON portable distribution\n' > "${STAGE_DIR}/ultron.portable"
    copy_licenses "${STAGE_DIR}"
    write_readme "${STAGE_DIR}/README-PORTABLE.txt" "ULTRON.exe" "ultron.exe"
    package_zip "${STAGE_DIR}" "ULTRON-${VERSION}-${PLATFORM}-portable.zip"

    cp "${CLI}" "${OUT}/ultron-${VERSION}-${PLATFORM}.exe"
    add_cli_portable "${CLI}" "ultron.exe"
    cp "$(first_match 'target/release/bundle/msi/*.msi')" \
      "${OUT}/ULTRON-${VERSION}-${PLATFORM}.msi"
    cp "$(first_match 'target/release/bundle/nsis/*-setup.exe')" \
      "${OUT}/ULTRON-${VERSION}-${PLATFORM}-setup.exe"
    ;;

  macos-arm64)
    BIN="target/release/ultron-desktop"
    CLI="target/release/ultron"
    require_file "${BIN}"
    require_file "${CLI}"
    APP="$(first_match 'target/release/bundle/macos/*.app')"
    STAGE_DIR="${STAGE}/ULTRON-${VERSION}-${PLATFORM}-portable"
    mkdir -p "${STAGE_DIR}"
    cp -R "${APP}" "${STAGE_DIR}/$(basename "${APP}")"
    APP_STAGED="${STAGE_DIR}/$(basename "${APP}")"
    mkdir -p "${APP_STAGED}/Contents/Resources"
    if [[ ! -f "${APP_STAGED}/Contents/Resources/${PDFIUM_NAME}" ]]; then
      cp "${PDFIUM}" "${APP_STAGED}/Contents/Resources/${PDFIUM_NAME}"
    fi
    # Finder launches read the marker inside the bundle and keep data beside
    # the .app; the CLI reads the marker at the archive root.
    printf 'ULTRON portable distribution\n' > "${APP_STAGED}/Contents/Resources/ultron.portable"
    cp "${CLI}" "${STAGE_DIR}/ultron"
    cp "${PDFIUM}" "${STAGE_DIR}/${PDFIUM_NAME}"
    chmod +x "${STAGE_DIR}/ultron"
    printf 'ULTRON portable distribution\n' > "${STAGE_DIR}/ultron.portable"
    copy_licenses "${STAGE_DIR}"
    write_readme "${STAGE_DIR}/README-PORTABLE.txt" "ULTRON.app" "./ultron"
    ditto -c -k --sequesterRsrc --keepParent "${STAGE_DIR}" \
      "${OUT}/ULTRON-${VERSION}-${PLATFORM}-portable.zip"

    cp "${CLI}" "${OUT}/ultron-${VERSION}-${PLATFORM}"
    add_cli_portable "${CLI}" "ultron"
    cp "$(first_match 'target/release/bundle/dmg/*.dmg')" \
      "${OUT}/ULTRON-${VERSION}-${PLATFORM}.dmg"
    ;;
esac

test -n "$(find "${OUT}" -maxdepth 1 -type f -print -quit)"
echo "Release assets for ${PLATFORM}:"
ls -lh "${OUT}"
