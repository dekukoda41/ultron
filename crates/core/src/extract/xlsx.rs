//! XLSX extraction: reads workbook sheet names, shared strings, cell styles
//! and worksheet cells from an Excel Open XML package and renders each sheet
//! as compact `A1: value | B2: value` rows for the model.

use std::collections::HashMap;
use std::path::Path;

use chrono::{Duration, NaiveDate};
use quick_xml::Reader;
use quick_xml::events::{BytesStart, Event};

use crate::{Error, Result};

use super::office::{read_entry, resolve_general_ref, text_extraction};
use super::{ExtractConfig, Extraction};

const CODE: &str = "xlsx_invalid";
const MAX_SHEETS: usize = 12;
const MAX_ROWS_PER_SHEET: usize = 2000;
const MAX_CELL_CHARS: usize = 1000;
const MAX_TOTAL_CHARS: usize = 250_000;

/// Extract text from an `.xlsx` workbook.
pub(super) fn extract_xlsx(path: &Path, cfg: &ExtractConfig) -> Result<Extraction> {
    let bytes = std::fs::read(path).map_err(|e| Error::io(path, e))?;
    let Some(workbook) = read_entry(&bytes, "xl/workbook.xml", CODE)? else {
        return Err(Error::Extract {
            code: CODE,
            message: format!(
                "{} is not an Excel workbook: xl/workbook.xml is missing",
                path.display()
            ),
            hint: Some("Only .xlsx files are supported (not legacy .xls or .csv).".into()),
        });
    };
    let sheets = sheet_list(&workbook);
    if sheets.is_empty() {
        return Ok(text_extraction("", cfg));
    }
    let rels = read_entry(&bytes, "xl/_rels/workbook.xml.rels", CODE)?
        .map(|xml| relationships(&xml))
        .unwrap_or_default();
    let shared = read_entry(&bytes, "xl/sharedStrings.xml", CODE)?
        .map(|xml| shared_strings(&xml))
        .unwrap_or_default();
    let date_styles = read_entry(&bytes, "xl/styles.xml", CODE)?
        .map(|xml| date_styles(&xml))
        .unwrap_or_default();

    let mut out = String::new();
    let mut remaining = MAX_TOTAL_CHARS;
    let mut truncated = false;
    for (name, rid) in sheets.iter().take(MAX_SHEETS) {
        let Some(target) = rels.get(rid) else {
            continue;
        };
        let entry = normalize_target(target);
        let Some(xml) = read_entry(&bytes, &entry, CODE)? else {
            continue;
        };
        let mut sheet = sheet_text(&xml, &shared, &date_styles, MAX_ROWS_PER_SHEET);
        if remaining == 0 {
            truncated = true;
            break;
        }
        if sheet.len() > remaining {
            sheet = crate::naming::truncate_units(&sheet, remaining).to_string();
            truncated = true;
        }
        remaining = remaining.saturating_sub(sheet.len() + 32);
        if !sheet.trim().is_empty() {
            out.push_str(&format!("## Sheet: {name}\n{sheet}\n\n"));
        }
        if truncated {
            break;
        }
    }
    if truncated {
        out.push_str("[Workbook truncated: further rows or sheets were omitted.]\n");
    }
    Ok(text_extraction(out.trim(), cfg))
}

fn attr(e: &BytesStart, key: &str) -> Option<String> {
    e.attributes().with_checks(false).flatten().find_map(|a| {
        if a.key.local_name().as_ref() == key {
            Some(
                a.normalized_value(quick_xml::XmlVersion::Implicit1_0)
                    .map(|v| v.into_owned())
                    .unwrap_or_else(|_| a.value.as_ref().to_string()),
            )
        } else {
            None
        }
    })
}

fn decode_text(e: &quick_xml::events::BytesText) -> String {
    e.xml10_content().into_owned()
}

/// `(sheet name, relationship id)` in workbook order.
fn sheet_list(xml: &str) -> Vec<(String, String)> {
    let mut reader = Reader::from_str(xml);
    reader.config_mut().trim_text(false);
    let mut out = Vec::new();
    loop {
        match reader.read_event() {
            Ok(Event::Start(e)) | Ok(Event::Empty(e)) if e.local_name().as_ref() == "sheet" => {
                let name = attr(&e, "name").unwrap_or_default();
                let rid = attr(&e, "id").unwrap_or_default();
                if !name.is_empty() {
                    out.push((name, rid));
                }
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
    }
    out
}

fn relationships(xml: &str) -> HashMap<String, String> {
    let mut reader = Reader::from_str(xml);
    let mut out = HashMap::new();
    loop {
        match reader.read_event() {
            Ok(Event::Start(e)) | Ok(Event::Empty(e))
                if e.local_name().as_ref() == "Relationship" =>
            {
                if let (Some(id), Some(target)) = (attr(&e, "Id"), attr(&e, "Target")) {
                    out.insert(id, target);
                }
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
    }
    out
}

fn normalize_target(target: &str) -> String {
    let t = target.trim_start_matches('/');
    if t.starts_with("xl/") {
        t.to_string()
    } else {
        format!("xl/{}", t.trim_start_matches("./"))
    }
}

fn shared_strings(xml: &str) -> Vec<String> {
    let mut reader = Reader::from_str(xml);
    reader.config_mut().trim_text(false);
    let mut out = Vec::new();
    let mut cur = String::new();
    let (mut in_si, mut in_t) = (false, false);
    loop {
        match reader.read_event() {
            Ok(Event::Start(e)) => match e.local_name().as_ref() {
                "si" => {
                    in_si = true;
                    cur.clear();
                }
                "t" if in_si => in_t = true,
                _ => {}
            },
            Ok(Event::Empty(e)) if e.local_name().as_ref() == "si" => out.push(String::new()),
            Ok(Event::Text(e)) if in_si && in_t => cur.push_str(&decode_text(&e)),
            Ok(Event::CData(e)) if in_si && in_t => {
                cur.push_str(&e.xml10_content());
            }
            Ok(Event::GeneralRef(e)) if in_si && in_t => {
                if let Some(text) = resolve_general_ref(e.as_ref()) {
                    cur.push_str(&text);
                }
            }
            Ok(Event::End(e)) => match e.local_name().as_ref() {
                "t" => in_t = false,
                "si" => {
                    in_si = false;
                    out.push(std::mem::take(&mut cur));
                }
                _ => {}
            },
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
    }
    out
}

/// Whether each `cellXfs` entry is a date/time number format.
fn date_styles(xml: &str) -> Vec<bool> {
    let mut reader = Reader::from_str(xml);
    reader.config_mut().trim_text(false);
    let mut custom: HashMap<u32, String> = HashMap::new();
    let mut xfs: Vec<bool> = Vec::new();
    let mut in_cell_xfs = false;
    loop {
        match reader.read_event() {
            Ok(Event::Start(e)) => match e.local_name().as_ref() {
                "numFmt" => {
                    if let (Some(id), Some(code)) =
                        (attr(&e, "numFmtId"), attr(&e, "formatCode"))
                    {
                        if let Ok(id) = id.parse() {
                            custom.insert(id, code);
                        }
                    }
                }
                "cellXfs" => in_cell_xfs = true,
                "xf" if in_cell_xfs => {
                    let id = attr(&e, "numFmtId")
                        .and_then(|v| v.parse::<u32>().ok())
                        .unwrap_or(0);
                    xfs.push(is_date_format(id, custom.get(&id).map(String::as_str)));
                }
                _ => {}
            },
            Ok(Event::Empty(e)) => match e.local_name().as_ref() {
                "numFmt" => {
                    if let (Some(id), Some(code)) =
                        (attr(&e, "numFmtId"), attr(&e, "formatCode"))
                    {
                        if let Ok(id) = id.parse() {
                            custom.insert(id, code);
                        }
                    }
                }
                "xf" if in_cell_xfs => {
                    let id = attr(&e, "numFmtId")
                        .and_then(|v| v.parse::<u32>().ok())
                        .unwrap_or(0);
                    xfs.push(is_date_format(id, custom.get(&id).map(String::as_str)));
                }
                _ => {}
            },
            Ok(Event::End(e)) if e.local_name().as_ref() == "cellXfs" => {
                in_cell_xfs = false;
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
    }
    xfs
}

fn is_date_format(id: u32, code: Option<&str>) -> bool {
    if matches!(id, 14..=22 | 27..=36 | 45..=47 | 50..=58) {
        return true;
    }
    let Some(code) = code else {
        return false;
    };
    let mut cleaned = String::new();
    let mut chars = code.chars();
    let mut in_quotes = false;
    while let Some(c) = chars.next() {
        match c {
            '"' => in_quotes = !in_quotes,
            '\\' | '_' | '*' if !in_quotes => {
                chars.next();
            }
            '[' if !in_quotes => {
                for n in chars.by_ref() {
                    if n == ']' {
                        break;
                    }
                }
            }
            _ if !in_quotes => cleaned.push(c.to_ascii_lowercase()),
            _ => {}
        }
    }
    cleaned.contains('y') || cleaned.contains('d')
}

/// Format an Excel serial date/time (`1900` date system, with the Lotus
/// leap-year bug accounted for by the `1899-12-30` epoch).
pub(crate) fn format_excel_date(serial: f64) -> Option<String> {
    if !serial.is_finite() || serial < 0.0 || serial > 2_958_465.0 {
        return None;
    }
    let days = serial.trunc() as i64;
    let frac = serial - serial.trunc();
    let base = NaiveDate::from_ymd_opt(1899, 12, 30)?;
    let date = base.checked_add_signed(Duration::days(days))?;
    let total_secs = (frac * 86_400.0).round() as i64;
    let (h, m, s) = (
        (total_secs / 3600) % 24,
        (total_secs / 60) % 60,
        total_secs % 60,
    );
    Some(if days == 0 || total_secs == 0 {
        if days == 0 {
            format!("{h:02}:{m:02}:{s:02}")
        } else {
            date.format("%Y-%m-%d").to_string()
        }
    } else {
        format!("{} {h:02}:{m:02}:{s:02}", date.format("%Y-%m-%d"))
    })
}

struct CellState {
    cell_type: String,
    style: usize,
    reference: String,
    value: String,
    inline: String,
}

fn tidy_value(s: &str) -> String {
    let joined = s.split_whitespace().collect::<Vec<_>>().join(" ");
    if joined.chars().count() > MAX_CELL_CHARS {
        let cut: String = joined.chars().take(MAX_CELL_CHARS).collect();
        format!("{cut}…")
    } else {
        joined
    }
}

fn column_letter(mut index: usize) -> String {
    let mut out = Vec::new();
    loop {
        out.push(b'A' + (index % 26) as u8);
        if index < 26 {
            break;
        }
        index = index / 26 - 1;
    }
    out.reverse();
    String::from_utf8(out).unwrap_or_default()
}

/// Render one worksheet as lines of `A1: value | B2: value`.
fn sheet_text(xml: &str, shared: &[String], date_styles: &[bool], max_rows: usize) -> String {
    let mut reader = Reader::from_str(xml);
    reader.config_mut().trim_text(false);
    let mut lines: Vec<String> = Vec::new();
    let mut row: Vec<String> = Vec::new();
    let mut cell: Option<CellState> = None;
    let (mut in_v, mut in_t) = (false, false);
    let mut row_index = 0usize;
    let mut truncated = false;
    loop {
        match reader.read_event() {
            Ok(Event::Start(e)) => match e.local_name().as_ref() {
                "c" => {
                    cell = Some(CellState {
                        cell_type: attr(&e, "t").unwrap_or_default(),
                        style: attr(&e, "s")
                            .and_then(|v| v.parse().ok())
                            .unwrap_or(0),
                        reference: attr(&e, "r").unwrap_or_default(),
                        value: String::new(),
                        inline: String::new(),
                    });
                }
                "v" if cell.is_some() => in_v = true,
                "t" if cell.is_some() => in_t = true,
                _ => {}
            },
            Ok(Event::Empty(e)) => match e.local_name().as_ref() {
                "c" => {}
                _ => {}
            },
            Ok(Event::Text(e)) if cell.is_some() => {
                if in_v {
                    if let Some(c) = cell.as_mut() {
                        c.value.push_str(&decode_text(&e));
                    }
                } else if in_t {
                    if let Some(c) = cell.as_mut() {
                        c.inline.push_str(&decode_text(&e));
                    }
                }
            }
            Ok(Event::CData(e)) if cell.is_some() => {
                if let Some(c) = cell.as_mut() {
                    if in_v {
                        c.value.push_str(&e.xml10_content());
                    } else if in_t {
                        c.inline.push_str(&e.xml10_content());
                    }
                }
            }
            Ok(Event::GeneralRef(e)) if cell.is_some() => {
                if let Some(text) = resolve_general_ref(e.as_ref()) {
                    if let Some(c) = cell.as_mut() {
                        if in_v {
                            c.value.push_str(&text);
                        } else if in_t {
                            c.inline.push_str(&text);
                        }
                    }
                }
            }
            Ok(Event::End(e)) => match e.local_name().as_ref() {
                "v" => in_v = false,
                "t" => in_t = false,
                "c" => {
                    in_v = false;
                    in_t = false;
                    if let Some(c) = cell.take() {
                        let value = cell_value(&c, shared, date_styles);
                        if !value.is_empty() {
                            let reference = if c.reference.is_empty() {
                                format!("{}{}", column_letter(row.len()), row_index + 1)
                            } else {
                                c.reference.clone()
                            };
                            row.push(format!("{reference}: {value}"));
                        }
                    }
                }
                "row" => {
                    row_index += 1;
                    if !row.is_empty() {
                        lines.push(row.join(" | "));
                        row.clear();
                    }
                    if row_index >= max_rows {
                        truncated = true;
                        break;
                    }
                }
                _ => {}
            },
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
    }
    if !row.is_empty() && !truncated {
        lines.push(row.join(" | "));
    }
    if truncated {
        lines.push("[Sheet truncated: further rows were omitted.]".into());
    }
    lines.join("\n")
}

fn cell_value(c: &CellState, shared: &[String], date_styles: &[bool]) -> String {
    let raw = match c.cell_type.as_str() {
        "s" => c
            .value
            .trim()
            .parse::<usize>()
            .ok()
            .and_then(|i| shared.get(i))
            .cloned()
            .unwrap_or_default(),
        "inlineStr" => c.inline.clone(),
        "str" => c.value.clone(),
        "b" => match c.value.trim() {
            "1" | "true" | "TRUE" => "TRUE".into(),
            "0" | "false" | "FALSE" => "FALSE".into(),
            other => other.into(),
        },
        "e" => String::new(),
        _ => {
            let trimmed = c.value.trim();
            let is_date = date_styles.get(c.style).copied().unwrap_or(false);
            if is_date {
                trimmed
                    .parse::<f64>()
                    .ok()
                    .and_then(format_excel_date)
                    .unwrap_or_else(|| trimmed.to_string())
            } else {
                trimmed.to_string()
            }
        }
    };
    tidy_value(&raw)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_excel_dates() {
        assert_eq!(format_excel_date(45366.0).as_deref(), Some("2024-03-15"));
        assert_eq!(
            format_excel_date(45366.5).as_deref(),
            Some("2024-03-15 12:00:00")
        );
        assert_eq!(format_excel_date(0.5).as_deref(), Some("12:00:00"));
        assert_eq!(format_excel_date(-1.0), None);
    }

    #[test]
    fn detects_date_number_formats() {
        assert!(is_date_format(14, None));
        assert!(is_date_format(164, Some("dd/mm/yyyy")));
        assert!(!is_date_format(164, Some("#,##0.00")));
        assert!(!is_date_format(49, Some("@")));
    }

    #[test]
    fn column_letters() {
        assert_eq!(column_letter(0), "A");
        assert_eq!(column_letter(25), "Z");
        assert_eq!(column_letter(26), "AA");
    }
}
