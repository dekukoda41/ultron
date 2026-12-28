//! Supported document formats and extension helpers.
//!
//! ULTRON reads PDFs, common raster images, Word documents (`.docx`) and
//! Excel workbooks (`.xlsx`). The format decides which extractor runs and
//! whether PDF-only features (metadata enrichment, preview rendering) apply.

use std::path::Path;

use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

/// A supported input format family.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum FileFormat {
    Pdf,
    Image,
    Docx,
    Xlsx,
}

/// Extensions of raster images ULTRON can read, in canonical order.
pub const IMAGE_EXTENSIONS: &[&str] = &["png", "jpg", "jpeg", "webp", "tif", "tiff", "bmp", "gif"];
/// Canonical extension of PDF files.
pub const PDF_EXTENSIONS: &[&str] = &["pdf"];
/// Canonical extension of Word documents.
pub const DOCX_EXTENSIONS: &[&str] = &["docx"];
/// Canonical extension of Excel workbooks.
pub const XLSX_EXTENSIONS: &[&str] = &["xlsx"];

/// Every supported extension, lower-case, in menu order.
pub fn supported_extensions() -> impl Iterator<Item = &'static str> {
    PDF_EXTENSIONS
        .iter()
        .chain(IMAGE_EXTENSIONS)
        .chain(DOCX_EXTENSIONS)
        .chain(XLSX_EXTENSIONS)
        .copied()
}

impl FileFormat {
    /// Format of `path` from its extension (case-insensitive).
    pub fn from_path(path: &Path) -> Option<Self> {
        let ext = path.extension()?.to_str()?;
        Self::from_extension(ext)
    }

    /// Format for a bare extension without leading dot (case-insensitive).
    pub fn from_extension(ext: &str) -> Option<Self> {
        let ext = ext.trim_start_matches('.').to_ascii_lowercase();
        if PDF_EXTENSIONS.contains(&ext.as_str()) {
            Some(Self::Pdf)
        } else if IMAGE_EXTENSIONS.contains(&ext.as_str()) {
            Some(Self::Image)
        } else if DOCX_EXTENSIONS.contains(&ext.as_str()) {
            Some(Self::Docx)
        } else if XLSX_EXTENSIONS.contains(&ext.as_str()) {
            Some(Self::Xlsx)
        } else {
            None
        }
    }

    /// First canonical extension of the format.
    pub fn extension(self) -> &'static str {
        match self {
            Self::Pdf => "pdf",
            Self::Image => "png",
            Self::Docx => "docx",
            Self::Xlsx => "xlsx",
        }
    }

    /// All extensions of the format.
    pub fn extensions(self) -> &'static [&'static str] {
        match self {
            Self::Pdf => PDF_EXTENSIONS,
            Self::Image => IMAGE_EXTENSIONS,
            Self::Docx => DOCX_EXTENSIONS,
            Self::Xlsx => XLSX_EXTENSIONS,
        }
    }

    /// Stable identifier used in JSON output and the UI.
    pub fn id(self) -> &'static str {
        match self {
            Self::Pdf => "pdf",
            Self::Image => "image",
            Self::Docx => "docx",
            Self::Xlsx => "xlsx",
        }
    }

    /// Whether PDF metadata/XMP/attachment enrichment applies.
    pub fn supports_enrichment(self) -> bool {
        matches!(self, Self::Pdf)
    }
}

/// Whether `path` has an extension ULTRON supports.
pub fn is_supported_path(path: &Path) -> bool {
    FileFormat::from_path(path).is_some()
}

/// Whether `ext` (with or without leading dot) is a supported extension.
pub fn is_supported_extension(ext: &str) -> bool {
    FileFormat::from_extension(ext).is_some()
}

/// Lower-case source extension without dot, e.g. `JPG` → `jpg`.
pub fn extension_of(path: &Path) -> Option<String> {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .filter(|e| !e.is_empty())
}

/// Supported extension contained in `name`, lower-case.
pub fn extension_in_name(name: &str) -> Option<String> {
    let (_, ext) = name.rsplit_once('.')?;
    let ext = ext.to_ascii_lowercase();
    is_supported_extension(&ext).then_some(ext)
}

/// Human-readable list for warnings and help texts.
pub fn supported_summary() -> String {
    "PDF, images (PNG, JPG, WebP, TIFF, BMP, GIF), DOCX and XLSX".to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_formats_case_insensitively() {
        assert_eq!(
            FileFormat::from_path(Path::new("a.PDF")),
            Some(FileFormat::Pdf)
        );
        assert_eq!(
            FileFormat::from_path(Path::new("scan.JPEG")),
            Some(FileFormat::Image)
        );
        assert_eq!(
            FileFormat::from_path(Path::new("cv.docx")),
            Some(FileFormat::Docx)
        );
        assert_eq!(
            FileFormat::from_path(Path::new("sheet.XLSX")),
            Some(FileFormat::Xlsx)
        );
        assert_eq!(FileFormat::from_path(Path::new("notes.txt")), None);
        assert_eq!(FileFormat::from_path(Path::new("noext")), None);
    }

    #[test]
    fn names_extensions() {
        assert_eq!(extension_in_name("Report.PDF").as_deref(), Some("pdf"));
        assert_eq!(extension_in_name("photo.jpeg").as_deref(), Some("jpeg"));
        assert_eq!(extension_in_name("photo"), None);
        assert_eq!(extension_in_name("photo.txt"), None);
        assert!(is_supported_extension(".WEBP"));
        assert!(supported_summary().contains("DOCX"));
    }
}
