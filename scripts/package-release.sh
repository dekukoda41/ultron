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

if [[ -z "${OUT}" || "${OUT}" == "/" || "${OUT}" == "." || "${OUT}" == ".." ]]; then
  echo "Refusing to use unsafe output directory: ${OUT}" >&2
  exit 2
fi
OUT_PARENT="$(mkdir -p "$(dirname "${OUT}")" && cd "$(dirname "${OUT}")" && pwd)"
if [[ "${OUT_PARENT}/$(basename "${OUT}")" == "${ROOT}" ]]; then
  echo "Refusing to replace the repository root" >&2
  exit 2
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
  local matches
  local count
  # shellcheck disable=SC2207
  matches=($(compgen -G "$1" || true))
  count="${#matches[@]}"
  if [[ "${count}" -eq 0 ]]; then
    echo "No file matched $1" >&2
    exit 1
  fi
  if [[ "${count}" -gt 1 ]]; then
    echo "Ambiguous build artifacts for $1: ${matches[*]}" >&2
    exit 1
  fi
  printf '%s' "${matches[0]}"
}

copy_licenses() {
  cp "${ROOT}/LICENSE" "$1/LICENSE"
  cp "${ROOT}/THIRD_PARTY_NOTICES.md" "$1/THIRD_PARTY_NOTICES.md"
  if [[ -f "${ROOT}/AUTHORS" ]]; then
    cp "${ROOT}/AUTHORS" "$1/AUTHORS"
  fi
}

verify_windows_zip() {
  local zip="$1"
  local distinct_pair="$2"
  shift 2
  ZIP_PATH="${zip}" REQUIRED_FILES="$*" DISTINCT_PAIR="${distinct_pair}" pwsh -NoProfile -NonInteractive -Command '
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [System.IO.Compression.ZipFile]::OpenRead($env:ZIP_PATH)
    try {
      $entries = @{}
      foreach ($entry in $archive.Entries) {
        if ($entry.FullName.EndsWith("/")) { continue }
        $name = [System.IO.Path]::GetFileName($entry.FullName)
        $entries[$name] = $entry
        # Reading to end forces CRC validation of the compressed stream.
        $stream = $entry.Open()
        try {
          $buffer = New-Object byte[] 81920
          while ($stream.Read($buffer, 0, $buffer.Length) -gt 0) {}
        } finally {
          $stream.Dispose()
        }
      }
      foreach ($required in ($env:REQUIRED_FILES -split " ")) {
        if (-not $entries.ContainsKey($required)) {
          throw "Archive $($env:ZIP_PATH) is missing required file: $required"
        }
      }
      if ($env:DISTINCT_PAIR) {
        $pair = $env:DISTINCT_PAIR -split ","
        $sha = [System.Security.Cryptography.SHA256]::Create()
        $hashes = @()
        foreach ($name in $pair) {
          $stream = $entries[$name].Open()
          try { $hashes += [Convert]::ToHexString($sha.ComputeHash($stream)) } finally { $stream.Dispose() }
        }
        if ($hashes[0] -eq $hashes[1]) {
          throw "Archive $($env:ZIP_PATH) has identical $($pair[0]) and $($pair[1]) binaries"
        }
      }
    } finally {
      $archive.Dispose()
    }
  '
}

write_readme() {
  local dest="$1" launcher="$2" cli="$3"
  cat > "${dest}" <<EOF
ULTRON ${VERSION} - portable distribution (${PLATFORM})
==============================================================

Everything needed to run ULTRON is in this folder. Extract the archive
completely before launching, keep every file together, and move the folder
anywhere (including a USB drive). Do not separate the PDFium library
from the application.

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
stored in data/models and then OCR works offline. The pinned PDFium library
is already bundled next to the applications.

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
    verify_windows_zip "${OUT}/ULTRON-${VERSION}-${PLATFORM}-cli.zip" "" "${name}" "${PDFIUM_NAME}" "ultron.portable"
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
    # Windows paths are case-insensitive: staging the CLI as "ultron.exe"
    # would overwrite the desktop "ULTRON.exe" and ship the CLI in its place.
    cp "${BIN}" "${STAGE_DIR}/ULTRON.exe"
    cp "${CLI}" "${STAGE_DIR}/ultron-cli.exe"
    cp "${PDFIUM}" "${STAGE_DIR}/${PDFIUM_NAME}"
    printf 'ULTRON portable distribution\n' > "${STAGE_DIR}/ultron.portable"
    copy_licenses "${STAGE_DIR}"
    if cmp -s "${STAGE_DIR}/ULTRON.exe" "${STAGE_DIR}/ultron-cli.exe"; then
      echo "Desktop and CLI binaries are identical after staging" >&2
      exit 1
    fi
    if [[ "$(find "${STAGE_DIR}" -maxdepth 1 -iname '*.exe' | wc -l)" -ne 2 ]]; then
      echo "Expected exactly two Windows executables in the portable archive" >&2
      exit 1
    fi
    write_readme "${STAGE_DIR}/README-PORTABLE.txt" "ULTRON.exe" "ultron-cli.exe"
    package_zip "${STAGE_DIR}" "ULTRON-${VERSION}-${PLATFORM}-portable.zip"
    verify_windows_zip "${OUT}/ULTRON-${VERSION}-${PLATFORM}-portable.zip" \
      "ULTRON.exe,ultron-cli.exe" "ULTRON.exe" "ultron-cli.exe" "${PDFIUM_NAME}" "ultron.portable"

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
