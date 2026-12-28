//! DOCX extraction: reads the WordprocessingML body (`word/document.xml`)
//! with `zip` + `quick-xml`, keeping paragraph, table cell and line structure.

use std::path::Path;

use quick_xml::Reader;
use quick_xml::events::Event;

use crate::{Error, Result};

use super::office::{read_entry, resolve_general_ref, text_extraction};
use super::{ExtractConfig, Extraction};

const CODE: &str = "docx_invalid";

/// Extract text from a `.docx` file.
pub(super) fn extract_docx(path: &Path, cfg: &ExtractConfig) -> Result<Extraction> {
    let bytes = std::fs::read(path).map_err(|e| Error::io(path, e))?;
    let Some(xml) = read_entry(&bytes, "word/document.xml", CODE)? else {
        return Err(Error::Extract {
            code: CODE,
            message: format!(
                "{} is not a Word document: word/document.xml is missing",
                path.display()
            ),
            hint: Some("Only .docx files are supported (not legacy .doc).".into()),
        });
    };
    let body = document_text(&xml)?;
    Ok(text_extraction(&body, cfg))
}

/// Flatten WordprocessingML into readable plain text. Paragraphs become
/// lines, table cells are tab-separated and table rows are lines.
fn document_text(xml: &str) -> Result<String> {
    let mut reader = Reader::from_str(xml);
    reader.config_mut().trim_text(false);
    let mut out = String::new();
    let mut in_text = false;
    loop {
        match reader.read_event() {
            Ok(Event::Start(e)) => match e.local_name().as_ref() {
                "t" => in_text = true,
                "tab" => out.push('\t'),
                "br" | "cr" => out.push('\n'),
                _ => {}
            },
            Ok(Event::Empty(e)) => match e.local_name().as_ref() {
                "tab" => out.push('\t'),
                "br" | "cr" => out.push('\n'),
                _ => {}
            },
            Ok(Event::Text(e)) if in_text => {
                out.push_str(&e.xml10_content());
            }
            Ok(Event::CData(e)) if in_text => {
                out.push_str(&e.xml10_content());
            }
            Ok(Event::GeneralRef(e)) if in_text => {
                if let Some(text) = resolve_general_ref(e.as_ref()) {
                    out.push_str(&text);
                }
            }
            Ok(Event::End(e)) => match e.local_name().as_ref() {
                "t" => in_text = false,
                "p" => out.push('\n'),
                "tc" => {
                    while out.ends_with([' ', '\n', '\t']) {
                        out.pop();
                    }
                    out.push('\t');
                }
                "tr" => {
                    while out.ends_with([' ', '\n', '\t']) {
                        out.pop();
                    }
                    out.push('\n');
                }
                _ => {}
            },
            Ok(Event::Eof) => break,
            Err(e) => {
                return Err(Error::Extract {
                    code: CODE,
                    message: format!("Could not parse word/document.xml: {e}"),
                    hint: None,
                });
            }
            _ => {}
        }
    }
    Ok(tidy(&out))
}

/// Normalize whitespace per cell, trim trailing cells, collapse blank runs.
fn tidy(raw: &str) -> String {
    let mut lines: Vec<String> = Vec::new();
    for line in raw.lines() {
        let mut cells: Vec<String> = line
            .split('\t')
            .map(|cell| cell.split_whitespace().collect::<Vec<_>>().join(" "))
            .collect();
        while cells.last().is_some_and(|c| c.is_empty()) {
            cells.pop();
        }
        let text = cells.join("\t").trim().to_string();
        if text.is_empty() {
            if lines.last().is_some_and(|l| !l.is_empty()) {
                lines.push(String::new());
            }
        } else {
            lines.push(text);
        }
    }
    while lines.last().is_some_and(|l| l.is_empty()) {
        lines.pop();
    }
    lines.join("\n")
}
