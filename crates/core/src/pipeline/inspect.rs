//! Inspection: read PDF metadata and extraction quality without side effects.

use super::*;

// ---------------------------------------------------------------------------
// Inspect (no AI call, no writes)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, PartialEq, Serialize, JsonSchema)]
pub struct TextReport {
    pub page_count: usize,
    pub pages_used: usize,
    pub chars: usize,
    /// Worst page's text-layer score 0..1 (readability, 0.75 cap on visual pages).
    pub quality: f64,
    /// Worst page's score after local OCR (per page: the OCR text's
    /// readability where OCR ran, else the text-layer score), when OCR ran here.
    pub ocr_quality: Option<f64>,
    pub threshold: f64,
    /// With the current settings, would OCR / vision run on any page? (OCR
    /// needs its models; vision only for pages still below the threshold.)
    pub would_ocr: bool,
    pub would_vision: bool,
    /// Per page used.
    pub pages: Vec<PageReport>,
}

#[derive(Debug, Clone, PartialEq, Serialize, JsonSchema)]
pub struct PageReport {
    /// 1-based page number.
    pub page: usize,
    /// Non-whitespace chars of the text layer.
    pub chars: usize,
    /// Text-layer score 0..1: readability, capped at 0.75 when `visual`.
    pub quality: f64,
    /// The page shows a significant picture or drawing.
    pub visual: bool,
    /// Readability of this page's full local OCR text, when OCR ran here.
    pub ocr_quality: Option<f64>,
    pub would_ocr: bool,
    pub would_vision: bool,
    pub errors: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, JsonSchema)]
pub struct Inspection {
    #[serde(with = "crate::fsx::path_serde")]
    #[schemars(with = "crate::fsx::path_serde::Repr")]
    pub path: PathBuf,
    pub size: Option<u64>,
    pub sha256: Option<String>,
    /// `eligible` or `skipped:<reason>` (signed, certified, encrypted, pdf_a, …).
    pub enrich: String,
    pub encrypted: bool,
    pub signed: bool,
    pub text: Option<TextReport>,
    /// Embedded ULTRON data (attachment + XMP `arp:` properties), if any.
    pub embedded: Option<Value>,
    /// From the embedded data: were page images sent to the model when this
    /// file was renamed? `null` when not enriched.
    pub images_sent: Option<bool>,
    pub warnings: Vec<String>,
    pub error: Option<ErrorInfo>,
}

/// Output of `inspect`.
#[derive(Debug, Clone, PartialEq, Serialize, JsonSchema)]
pub struct InspectReport {
    /// Always 4.
    pub schema_version: u32,
    pub files: Vec<Inspection>,
}

/// Inspect one PDF: embedded data, signature/encryption, text-layer quality.
pub fn inspect(path: &Path, cfg: &ExtractConfig) -> Inspection {
    let mut out = Inspection {
        path: std::path::absolute(path).unwrap_or_else(|_| path.to_path_buf()),
        size: None,
        sha256: None,
        enrich: "not_run".into(),
        encrypted: false,
        signed: false,
        text: None,
        embedded: None,
        images_sent: None,
        warnings: Vec::new(),
        error: None,
    };
    match std::fs::read(path) {
        Ok(b) => {
            out.size = Some(b.len() as u64);
            out.sha256 = Some(sha256_hex(&b));
        }
        Err(e) => {
            out.error = Some(ErrorInfo::from_error(&Error::io(path, e)));
            return out;
        }
    }
    match enrich::plan(path) {
        Ok(enrich::Assessment::Eligible) => out.enrich = "eligible".into(),
        Ok(enrich::Assessment::Skip(r)) => {
            out.enrich = format!("skipped:{}", r.code());
            out.encrypted = r == enrich::SkipReason::Encrypted;
            out.signed = matches!(
                r,
                enrich::SkipReason::Signed | enrich::SkipReason::Certified
            );
        }
        Err(e) => out.warnings.push(e.to_string()),
    }
    match enrich::read(path) {
        Ok(Some(data)) => {
            out.images_sent = Some(data.attachment.content.extraction.tier == "vision");
            out.embedded = serde_json::to_value(data).ok();
        }
        Ok(None) => {}
        Err(e) => out.warnings.push(e.to_string()),
    }
    // Local OCR runs here when it would in a real run (never an error:
    // missing models are a warning); vision never (no AI calls).
    let local_cfg = ExtractConfig {
        ocr: match cfg.ocr {
            crate::config::Toggle::Off => crate::config::Toggle::Off,
            _ => crate::config::Toggle::Auto,
        },
        vision: crate::config::Toggle::Off,
        ..cfg.clone()
    };
    match extract::extract_with(path, &local_cfg) {
        Ok(ex) => {
            out.warnings.extend(ex.warnings.iter().cloned());
            let thr = cfg.text_quality_threshold;
            let pages: Vec<PageReport> = ex
                .pages
                .iter()
                .map(|p| PageReport {
                    page: p.number,
                    chars: p.text.chars().filter(|c| !c.is_whitespace()).count(),
                    quality: p.text_score(),
                    visual: p.visual,
                    ocr_quality: p.ocr_quality,
                    would_ocr: p.ocr_quality.is_some() || cfg.ocr == crate::config::Toggle::On,
                    would_vision: extract::should_run(cfg.vision, p.quality, thr),
                    errors: p.errors.clone(),
                })
                .collect();
            let ocr_ran = ex.pages.iter().any(|p| p.ocr_quality.is_some());
            out.text = Some(TextReport {
                page_count: ex.page_count,
                pages_used: ex.pages_used,
                chars: ex.text.chars().count(),
                quality: extract::quality::document_quality(pages.iter().map(|p| p.quality)),
                ocr_quality: ocr_ran.then_some(ex.quality),
                threshold: thr,
                would_ocr: pages.iter().any(|p| p.would_ocr),
                would_vision: pages.iter().any(|p| p.would_vision),
                pages,
            });
        }
        Err(e) => out.error = Some(ErrorInfo::from_error(&e)),
    }
    out
}
