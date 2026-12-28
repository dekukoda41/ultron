//! End-to-end extraction tests for the formats added in the modernization:
//! images, DOCX and XLSX, plus extension-aware naming. Fixtures are built at
//! runtime so no binary test assets are checked in.

use std::io::Write;
use std::path::Path;

use ultron_core::config::Toggle;
use ultron_core::extract::{self, ExtractConfig, Tier};
use ultron_core::format::FileFormat;
use ultron_core::naming::{self, Target};
use ultron_core::pipeline;

fn quiet_config(ocr: Toggle, vision: Toggle) -> ExtractConfig {
    ExtractConfig {
        ocr,
        vision,
        ..ExtractConfig::default()
    }
}

fn write_zip(path: &Path, entries: &[(&str, &str)]) {
    let file = std::fs::File::create(path).unwrap();
    let mut zip = zip::ZipWriter::new(file);
    let options = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated);
    for (name, content) in entries {
        zip.start_file(*name, options).unwrap();
        zip.write_all(content.as_bytes()).unwrap();
    }
    zip.finish().unwrap();
}

fn make_docx(path: &Path) {
    let document = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>INVOICE</w:t></w:r></w:p>
    <w:p><w:r><w:t>ACME Corporation</w:t></w:r></w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Item</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Amount</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Consulting</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>1,250.00 EUR</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p><w:r><w:t xml:space="preserve">Date: 15 March 2024 &amp; thanks</w:t></w:r></w:p>
  </w:body>
</w:document>"#;
    write_zip(
        path,
        &[
            (
                "[Content_Types].xml",
                r#"<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>"#,
            ),
            ("word/document.xml", document),
        ],
    );
}

fn make_xlsx(path: &Path) {
    let workbook = r#"<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="Invoice" sheetId="1" r:id="rId1"/></sheets>
</workbook>"#;
    let rels = r#"<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>"#;
    let shared = r#"<?xml version="1.0" encoding="UTF-8"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <si><t>ACME Corporation</t></si>
  <si><r><t>Total</t></r><r><t xml:space="preserve"> due</t></r></si>
</sst>"#;
    let styles = r#"<?xml version="1.0" encoding="UTF-8"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts>
  <cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="164"/></cellXfs>
</styleSheet>"#;
    let sheet = r#"<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1"><c r="A1" t="s"><v>0</v></c></row>
    <row r="2"><c r="A2" t="inlineStr"><is><t>Invoice date</t></is></c><c r="B2" s="1"><v>45366</v></c></row>
    <row r="3"><c r="A3" t="s"><v>1</v></c><c r="B3"><v>4258.8</v></c></row>
    <row r="4"><c r="A4" t="b"><v>1</v></c><c r="B4"><v>-12.5</v></c></row>
  </sheetData>
</worksheet>"#;
    write_zip(
        path,
        &[
            ("xl/workbook.xml", workbook),
            ("xl/_rels/workbook.xml.rels", rels),
            ("xl/sharedStrings.xml", shared),
            ("xl/styles.xml", styles),
            ("xl/worksheets/sheet1.xml", sheet),
        ],
    );
}

#[test]
fn docx_text_paragraphs_and_tables() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("letter.docx");
    make_docx(&path);
    let ex = extract::extract_with(&path, &quiet_config(Toggle::Off, Toggle::Off)).unwrap();
    assert_eq!(ex.tier, Tier::Text);
    assert!(ex.text.starts_with("Page 1:\n"), "{}", ex.text);
    assert!(ex.text.contains("INVOICE"));
    assert!(ex.text.contains("ACME Corporation"));
    assert!(ex.text.contains("Item\tAmount"), "{}", ex.text);
    assert!(ex.text.contains("Consulting\t1,250.00 EUR"), "{}", ex.text);
    // XML entities are decoded.
    assert!(
        ex.text.contains("Date: 15 March 2024 & thanks"),
        "{}",
        ex.text
    );
    assert!(ex.quality > 0.9);
    assert!(!ex.pages[0].visual);
}

#[test]
fn docx_invalid_package_is_a_clear_error() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("broken.docx");
    std::fs::write(&path, b"not a zip").unwrap();
    let err = extract::extract_with(&path, &quiet_config(Toggle::Off, Toggle::Off)).unwrap_err();
    assert_eq!(err.code(), "docx_invalid");
    let zip_without_document = dir.path().join("empty.docx");
    write_zip(&zip_without_document, &[("foo.xml", "<x/>")]);
    let err = extract::extract_with(
        &zip_without_document,
        &quiet_config(Toggle::Off, Toggle::Off),
    )
    .unwrap_err();
    assert_eq!(err.code(), "docx_invalid");
}

#[test]
fn xlsx_sheets_shared_strings_dates_and_booleans() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("invoice.xlsx");
    make_xlsx(&path);
    let ex = extract::extract_with(&path, &quiet_config(Toggle::Off, Toggle::Off)).unwrap();
    assert_eq!(ex.tier, Tier::Text);
    assert!(ex.text.contains("## Sheet: Invoice"), "{}", ex.text);
    assert!(ex.text.contains("A1: ACME Corporation"), "{}", ex.text);
    assert!(
        ex.text.contains("A2: Invoice date | B2: 2024-03-15"),
        "{}",
        ex.text
    );
    assert!(
        ex.text.contains("A3: Total due | B3: 4258.8"),
        "{}",
        ex.text
    );
    assert!(ex.text.contains("A4: TRUE | B4: -12.5"), "{}", ex.text);
}

#[test]
fn xlsx_invalid_package_is_a_clear_error() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("broken.xlsx");
    std::fs::write(&path, b"nope").unwrap();
    let err = extract::extract_with(&path, &quiet_config(Toggle::Off, Toggle::Off)).unwrap_err();
    assert_eq!(err.code(), "xlsx_invalid");
}

#[test]
fn common_image_formats_decode_and_route_to_vision() {
    let dir = tempfile::tempdir().unwrap();
    let img = image::RgbImage::from_fn(48, 32, |x, y| {
        image::Rgb([(x * 5) as u8, (y * 7) as u8, 128])
    });
    for ext in ["png", "jpg", "bmp", "gif", "tiff", "webp"] {
        let path = dir.path().join(format!("scan.{ext}"));
        img.save(&path)
            .unwrap_or_else(|e| panic!("save {ext}: {e}"));
        assert_eq!(
            FileFormat::from_path(&path),
            Some(FileFormat::Image),
            "detect {ext}"
        );

        // Vision off: the image decodes, contributes no text, no error.
        let off = extract::extract_with(&path, &quiet_config(Toggle::Off, Toggle::Off)).unwrap();
        assert_eq!(off.page_count, 1);
        assert_eq!(off.tier, Tier::Text);
        assert!(off.page_images.is_empty());
        assert!(!off.has_content());
        assert!(off.pages[0].visual, "an image is flagged as visual content");

        // Vision auto: no local OCR text, so the PNG is prepared for the model.
        let vision =
            extract::extract_with(&path, &quiet_config(Toggle::Off, Toggle::Auto)).unwrap();
        assert_eq!(vision.tier, Tier::VisionNeeded);
        assert_eq!(vision.page_images.len(), 1);
        assert!(vision.page_images[0].starts_with(b"\x89PNG"));
        assert!(vision.pages[0].image);
        assert!(vision.sources.contains(&"image"));
        assert!(vision.sources.contains(&"vision"));
    }
}

#[test]
fn image_without_vision_reports_no_content() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("scan.png");
    image::RgbImage::new(16, 16).save(&path).unwrap();
    let ex = extract::extract_with(&path, &quiet_config(Toggle::Off, Toggle::Off)).unwrap();
    let (_id, profile) =
        ultron_core::profiles::select_profile(&serde_json::json!({}), None).unwrap();
    let req = ultron_core::providers::ExtractRequest::document(
        &profile,
        "",
        &ex.combined_text(),
        ex.page_images.clone(),
    );
    assert!(req.is_none());
}

#[test]
fn corrupt_image_reports_decode_error() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("broken.jpg");
    std::fs::write(&path, b"definitely not a jpeg").unwrap();
    let err = extract::extract_with(&path, &quiet_config(Toggle::Off, Toggle::Off)).unwrap_err();
    assert_eq!(err.code(), "image_decode");
}

#[test]
fn unsupported_extension_is_rejected() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("notes.txt");
    std::fs::write(&path, b"hello").unwrap();
    let err = extract::extract_with(&path, &quiet_config(Toggle::Off, Toggle::Off)).unwrap_err();
    assert_eq!(err.code(), "unsupported_format");
}

#[test]
fn naming_keeps_source_extension_and_collisions() {
    let config = serde_json::json!({});
    let (_id, profile) = ultron_core::profiles::select_profile(&config, None).unwrap();
    let fields = serde_json::json!({
        "document_date": "2024-03-15",
        "company_name": "ACME",
        "document_type": "AP",
        "currency": "EUR",
        "total_amount": "4258.80",
        "description": ""
    });
    let fields = fields.as_object().unwrap().clone();
    let pdf = naming::render_filename(&profile, &fields, "%Y%m%d");
    assert_eq!(pdf, "20240315 ACME AP.pdf");
    let docx = naming::render_filename_with_ext(&profile, &fields, "%Y%m%d", "DOCX");
    assert_eq!(docx, "20240315 ACME AP.docx");
    assert!(naming::validate_filename(&docx).is_ok());
    assert!(naming::validate_filename_for(&docx, Some("docx")).is_ok());
    assert!(naming::validate_filename_for(&docx, Some("pdf")).is_err());
    assert!(naming::validate_filename("report.txt").is_err());

    // plan_target uses the source extension and keeps it for collisions.
    let dir = tempfile::tempdir().unwrap();
    let src = dir.path().join("scan.png");
    std::fs::write(&src, b"x").unwrap();
    let target = naming::plan_target(&src, "20240315 ACME.png", &[], |p| p.exists());
    assert_eq!(target, Target::Path(dir.path().join("20240315 ACME.png")));
    std::fs::write(dir.path().join("20240315 ACME.png"), b"taken").unwrap();
    let target = naming::plan_target(&src, "20240315 ACME.png", &[], |p| p.exists());
    assert_eq!(
        target,
        Target::Path(dir.path().join("20240315 ACME_(1).png"))
    );
    // A bare basename picks up the source extension, never `.pdf`.
    let target = naming::plan_target(&src, "20240315 ACME", &[], |_| false);
    assert_eq!(target, Target::Path(dir.path().join("20240315 ACME.png")));
}

#[test]
fn collect_files_accepts_all_supported_formats() {
    let dir = tempfile::tempdir().unwrap();
    for name in [
        "a.pdf", "b.png", "c.JPG", "d.docx", "e.xlsx", "skip.txt", "skip.doc",
    ] {
        std::fs::write(dir.path().join(name), b"x").unwrap();
    }
    let collected = pipeline::collect_files(&[dir.path().to_path_buf()], false);
    let names: Vec<_> = collected
        .files
        .iter()
        .map(|p| p.file_name().unwrap().to_string_lossy().into_owned())
        .collect();
    assert_eq!(names, ["a.pdf", "b.png", "c.JPG", "d.docx", "e.xlsx"]);
    let explicit = pipeline::collect_files(&[dir.path().join("skip.txt")], false);
    assert!(explicit.files.is_empty());
    assert!(explicit.warnings[0].contains("Unsupported file type"));
}
