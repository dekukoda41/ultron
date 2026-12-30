//! Shared helpers for the Office Open XML extractors (DOCX, XLSX).

use std::io::{Cursor, Read};

use crate::{Error, Result};

use super::{ExtractConfig, Extraction, Page, Tier, quality};

/// Upper bound for a single Office XML member after decompression. Real DOCX
/// and XLSX parts are far smaller; this stops zip bombs before allocation.
const MAX_XML_ENTRY_BYTES: u64 = 64 * 1024 * 1024;
/// Upper bound for the compressed Office package read from disk.
const MAX_OFFICE_FILE_BYTES: u64 = 256 * 1024 * 1024;

/// Read an Office package from disk with a hard size cap.
pub(super) fn read_zip_file(path: &std::path::Path, code: &'static str) -> Result<Vec<u8>> {
    let file = std::fs::File::open(path).map_err(|e| Error::io(path, e))?;
    let meta = file.metadata().map_err(|e| Error::io(path, e))?;
    if meta.len() > MAX_OFFICE_FILE_BYTES {
        return Err(Error::Extract {
            code,
            message: format!(
                "{} is larger than the {} MiB Office document limit",
                path.display(),
                MAX_OFFICE_FILE_BYTES / (1024 * 1024)
            ),
            hint: Some("Split or optimize the document before processing it.".into()),
        });
    }
    let mut bytes = Vec::with_capacity(meta.len() as usize);
    file.take(MAX_OFFICE_FILE_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|e| Error::io(path, e))?;
    if bytes.len() as u64 > MAX_OFFICE_FILE_BYTES {
        return Err(Error::Extract {
            code,
            message: format!("{} exceeds the Office document size limit", path.display()),
            hint: Some("Split or optimize the document before processing it.".into()),
        });
    }
    Ok(bytes)
}

/// Open an OOXML package held in memory and read one entry as UTF-8 text.
/// Returns `Ok(None)` when the entry does not exist.
pub(super) fn read_entry(bytes: &[u8], name: &str, code: &'static str) -> Result<Option<String>> {
    let mut archive = zip::ZipArchive::new(Cursor::new(bytes)).map_err(|e| Error::Extract {
        code,
        message: format!("Could not open the Office document: {e}"),
        hint: Some("The file may be damaged or password protected.".into()),
    })?;
    let mut entry = match archive.by_name(name) {
        Ok(entry) => entry,
        Err(zip::result::ZipError::FileNotFound) => return Ok(None),
        Err(e) => {
            return Err(Error::Extract {
                code,
                message: format!("Could not read {name}: {e}"),
                hint: Some("The file may be damaged or password protected.".into()),
            });
        }
    };
    let declared = entry.size();
    if declared > MAX_XML_ENTRY_BYTES {
        return Err(Error::Extract {
            code,
            message: format!(
                "Could not read {name}: part is larger than the {} MiB limit",
                MAX_XML_ENTRY_BYTES / (1024 * 1024)
            ),
            hint: Some("The file may be damaged or unusually large.".into()),
        });
    }
    let mut out = String::new();
    let mut limited = entry.take(MAX_XML_ENTRY_BYTES + 1);
    limited
        .read_to_string(&mut out)
        .map_err(|e| Error::Extract {
            code,
            message: format!("Could not read {name}: {e}"),
            hint: None,
        })?;
    if out.len() as u64 > MAX_XML_ENTRY_BYTES {
        return Err(Error::Extract {
            code,
            message: format!(
                "Could not read {name}: decompressed content exceeds the {} MiB limit",
                MAX_XML_ENTRY_BYTES / (1024 * 1024)
            ),
            hint: Some("The file may be damaged or a decompression bomb.".into()),
        });
    }
    Ok(Some(out))
}

/// Resolve an XML general entity reference (`&amp;`, `&#38;`, `&#x26;`)
/// produced by quick-xml 0.42 as a separate `Event::GeneralRef`.
pub(super) fn resolve_general_ref(name: &str) -> Option<String> {
    let ch = match name {
        "amp" => return Some("&".into()),
        "lt" => return Some("<".into()),
        "gt" => return Some(">".into()),
        "quot" => return Some("\"".into()),
        "apos" => return Some("'".into()),
        s if s.starts_with("#x") || s.starts_with("#X") => u32::from_str_radix(&s[2..], 16)
            .ok()
            .and_then(char::from_u32)?,
        s if s.starts_with('#') => s[1..].parse::<u32>().ok().and_then(char::from_u32)?,
        _ => return None,
    };
    Some(ch.to_string())
}

/// Build the single-page [`Extraction`] used for text-based office formats.
pub(super) fn text_extraction(body: &str, _cfg: &ExtractConfig) -> Extraction {
    let r = quality::page_quality(body);
    let page = Page {
        number: 1,
        text: body.to_string(),
        text_quality: r,
        visual: false,
        ocr_text: None,
        ocr_quality: None,
        ocr_evidence: String::new(),
        quality: r,
        image: false,
        errors: Vec::new(),
    };
    let text = if quality::is_blank(body) {
        String::new()
    } else {
        format!("Page 1:\n{body}")
    };
    Extraction {
        text,
        ocr_text: String::new(),
        tier: Tier::Text,
        quality: r,
        page_count: 1,
        pages_used: 1,
        pages: vec![page],
        page_images: Vec::new(),
        sources: vec!["text"],
        warnings: Vec::new(),
    }
}
