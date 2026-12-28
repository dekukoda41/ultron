//! Raster image extraction: local OCR first, vision model as the fallback.
//!
//! An image has no text layer, so its text score is `0`. With the default
//! `auto` settings a locally installed OCR pack reads the image; when OCR is
//! unavailable or leaves poor text, the image is encoded as PNG and handed to
//! a multimodal model.

use std::path::Path;

use crate::config::Toggle;
use crate::{Error, Result};

use super::{
    ExtractConfig, Extraction, Page, Tier, non_blank_lines, ocr_page, quality, render, resolve_ocr,
    should_run,
};

fn decode(path: &Path) -> Result<::image::RgbImage> {
    let reader = ::image::ImageReader::open(path)
        .map_err(|e| Error::io(path, e))?
        .with_guessed_format()
        .map_err(|e| Error::io(path, e))?;
    let img = reader.decode().map_err(|e| Error::Extract {
        code: "image_decode",
        message: format!("Could not decode image {}: {e}", path.display()),
        hint: Some("Convert the image to PNG, JPEG, WebP, TIFF, BMP or GIF and try again.".into()),
    })?;
    Ok(img.to_rgb8())
}

pub(super) fn extract_image(path: &Path, cfg: &ExtractConfig) -> Result<Extraction> {
    let rgb = decode(path)?;
    let thr = cfg.text_quality_threshold;
    let mut warnings = Vec::new();
    let mut page = Page {
        number: 1,
        text: String::new(),
        text_quality: 0.0,
        visual: true,
        ocr_text: None,
        ocr_quality: None,
        ocr_evidence: String::new(),
        quality: 0.0,
        image: false,
        errors: Vec::new(),
    };

    // No text layer: `auto` always tries local OCR on an image.
    let ocr = should_run(cfg.ocr, 0.0, thr);
    let mut vision_candidate = match cfg.vision {
        Toggle::On => true,
        Toggle::Off => false,
        Toggle::Auto => true,
    };
    let mut ocr_ran = false;
    let mut ocr_read = false;
    if ocr {
        match resolve_ocr(cfg) {
            Ok(paths) => match ocr_page(&paths, cfg, rgb.clone()) {
                Ok(text) => {
                    let q = quality::page_quality(&text);
                    page.quality = q;
                    page.ocr_quality = Some(q);
                    page.ocr_evidence = non_blank_lines(&text);
                    ocr_ran = true;
                    ocr_read = !quality::is_blank(&text);
                    page.ocr_text = Some(text);
                }
                Err(e) => {
                    let w = format!("OCR failed on image: {e}");
                    warnings.push(w.clone());
                    page.errors.push(w);
                }
            },
            Err(e) if cfg.ocr == Toggle::On => return Err(e),
            Err(e) => {
                let hint = e
                    .hint()
                    .filter(|_| e.code() != "ocr_models_missing")
                    .map(|h| format!(" {h}"))
                    .unwrap_or_default();
                warnings.push(format!("{}: {e}{hint}", e.code()));
                vision_candidate &= match cfg.vision {
                    Toggle::Auto => true,
                    other => should_run(other, 0.0, thr),
                };
            }
        }
    }
    if ocr_ran && !ocr_read {
        warnings.push("OCR returned no text".into());
    }

    let readable = page.ocr_quality.unwrap_or(page.text_quality);
    let send = vision_candidate && should_run(cfg.vision, readable, thr);
    let mut page_images = Vec::new();
    if send {
        let png = render::encode_png(&rgb)
            .map_err(|e| Error::General(format!("PNG encoding failed: {e}")))?;
        page_images.push(png);
        page.image = true;
    }

    let ocr_text = if quality::is_blank(&page.ocr_evidence) {
        String::new()
    } else {
        format!("Page 1:\n{}", page.ocr_evidence)
    };
    let mut sources = vec!["image"];
    if !ocr_text.is_empty() {
        sources.push("ocr");
    }
    if !page_images.is_empty() {
        sources.push("vision");
    }
    let tier = if !page_images.is_empty() {
        Tier::VisionNeeded
    } else if !ocr_text.is_empty() {
        Tier::Ocr
    } else {
        Tier::Text
    };
    let quality = page.quality;
    Ok(Extraction {
        text: String::new(),
        ocr_text,
        tier,
        quality,
        page_count: 1,
        pages_used: 1,
        pages: vec![page],
        page_images,
        sources,
        warnings,
    })
}
