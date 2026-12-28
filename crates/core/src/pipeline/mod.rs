//! Planning and apply orchestration shared by the command line and desktop app.
//!
//! - [`plan_files`] collects supported documents and, for each file on a
//!   bounded thread pool, runs: hash -> extract -> provider call -> harmonize
//!   -> render filename -> enrichment assessment. Collision suffixes are
//!   assigned sequentially in collection order so plans are deterministic and
//!   no source file is modified. The serialized [`Plan`] (`schema_version: 4`)
//!   backs `rename --dry-run`, `rename --plan FILE` and the desktop preview.
//! - [`apply_plan`] performs no AI calls: it verifies each source hash, renames
//!   without overwriting, enriches PDFs, learns name-list aliases and records
//!   the batch in the undo journal.
//!
//! Provider calls are blocking (`reqwest::blocking`) and run on plain threads,
//! never inside a tokio runtime. PDFium access is serialized in `extract`.

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use chrono::{DateTime, SecondsFormat, Utc};
use schemars::JsonSchema;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::amount;
use crate::config::{Decider, Settings};
use crate::extract::{self, ExtractConfig, Tier};
use crate::format::{self, FileFormat};
use crate::harmonize::{self, Choice, NameDb};
use crate::journal::{self, Journal, sha256_hex};
use crate::naming::{self, Target};
use crate::providers::{self, DeciderSettings, ExtractRequest, ProviderSettings};
use crate::{Error, ExitCode, Result, dates, enrich, profiles};

mod apply;
mod inspect;
mod plan;

pub use apply::*;
pub use inspect::*;
pub use plan::*;

/// Version of every machine-readable document (plan, result, error, events).
pub const SCHEMA_VERSION: u32 = 4;
const RENAME_RETRIES: u32 = 3;
const RENAME_DELAY: Duration = Duration::from_secs(1);

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/// Machine-readable error (`{"error": {...}}` and per-file `error`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct ErrorInfo {
    /// Stable code: `config_error`, `usage_error`, `no_files`, `auth_error`,
    /// `provider_error`, `io_error`, `conflict`, `no_content`,
    /// `source_changed`, `ocr_models_missing`, `pdfium_missing`, …
    pub code: String,
    pub message: String,
    pub hint: Option<String>,
    /// Retrying the same command may succeed (rate limits, outages).
    pub retryable: bool,
}

impl ErrorInfo {
    pub fn from_error(e: &Error) -> Self {
        ErrorInfo {
            code: e.code().into(),
            message: e.to_string(),
            hint: e.hint().map(Into::into),
            retryable: e.retryable(),
        }
    }

    pub fn new(code: &str, message: impl Into<String>, hint: Option<&str>) -> Self {
        ErrorInfo {
            code: code.into(),
            message: message.into(),
            hint: hint.map(Into::into),
            retryable: false,
        }
    }
}

/// Whole-command failure document (stdout in json mode).
#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
pub struct ErrorDocument {
    pub schema_version: u32,
    pub error: ErrorInfo,
}

impl ErrorDocument {
    pub fn new(error: ErrorInfo) -> Self {
        ErrorDocument {
            schema_version: SCHEMA_VERSION,
            error,
        }
    }
}

/// Exit code for a batch: 0 none failed, 5 some failed; when all failed:
/// 11 all auth, 10 all provider/auth, 3 all config, else 1.
pub fn batch_exit_code<'a>(
    total: usize,
    errors: impl IntoIterator<Item = &'a ErrorInfo>,
) -> ExitCode {
    let errors: Vec<&ErrorInfo> = errors.into_iter().collect();
    if errors.is_empty() {
        return ExitCode::Success;
    }
    if errors.len() < total {
        return ExitCode::Partial;
    }
    let all = |codes: &[&str]| errors.iter().all(|e| codes.contains(&e.code.as_str()));
    if all(&["auth_error"]) {
        ExitCode::Auth
    } else if all(&["auth_error", "provider_error"]) {
        ExitCode::Provider
    } else if all(&["config_error"]) {
        ExitCode::Config
    } else {
        ExitCode::General
    }
}

// ---------------------------------------------------------------------------
// Progress events
// ---------------------------------------------------------------------------

/// Progress event (`--output ndjson` prints one per line). `index` is 1-based.
#[derive(Debug, Clone, Serialize, JsonSchema)]
#[serde(tag = "event", rename_all = "snake_case")]
pub enum Event {
    PlanStarted {
        total: usize,
    },
    FileStarted {
        index: usize,
        total: usize,
        #[serde(with = "crate::fsx::path_serde")]
        #[schemars(with = "crate::fsx::path_serde::Repr")]
        source: PathBuf,
    },
    /// Extraction + AI done; `proposed_name` is before collision suffixes.
    FileAnalyzed {
        index: usize,
        total: usize,
        #[serde(with = "crate::fsx::path_serde")]
        #[schemars(with = "crate::fsx::path_serde::Repr")]
        source: PathBuf,
        proposed_name: Option<String>,
        error: Option<ErrorInfo>,
    },
    ApplyStarted {
        total: usize,
    },
    FileApplied {
        index: usize,
        total: usize,
        #[serde(with = "crate::fsx::path_serde")]
        #[schemars(with = "crate::fsx::path_serde::Repr")]
        source: PathBuf,
        #[serde(default, with = "crate::fsx::path_serde::opt")]
        #[schemars(with = "Option<crate::fsx::path_serde::Repr>")]
        target: Option<PathBuf>,
        rename_status: RenameStatus,
        enrich_status: String,
        learn_status: LearnStatus,
        error: Option<ErrorInfo>,
    },
}

/// Progress sink; called from worker threads.
pub type Progress<'a> = &'a (dyn Fn(&Event) + Sync);

/// A sink that drops every event.
pub fn no_progress(_: &Event) {}

// ---------------------------------------------------------------------------
// Plan
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum PlanStatus {
    /// Will be renamed to `target`.
    Rename,
    /// Already carries the rendered name.
    Unchanged,
    /// Analysis failed; see `error`. Apply leaves the file alone.
    Failed,
    /// Not analyzed: planning was cancelled. Apply leaves the file alone.
    Cancelled,
}

/// Enrichment intent. `reason`: `disabled`, `failed`, `unreadable`, or an
/// enrichment skip code (`signed`, `certified`, `encrypted`, `pdf_a`,
/// `e_invoice`, `xref_repaired`, `invalid_xmp`, `read_only`, `unparseable`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(tag = "action", rename_all = "snake_case")]
pub enum EnrichPlan {
    Will,
    Skip { reason: String },
}

/// Name-list change apply will make (undoable), in the list of the plan's
/// profile `harmonize_field`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(tag = "action", rename_all = "snake_case")]
pub enum LearnAction {
    AddAlias { canonical: String, alias: String },
    NewEntry { name: String, review: bool },
}

impl LearnAction {
    fn from_choice(c: Choice) -> Self {
        match c {
            Choice::Alias { canonical, alias } => LearnAction::AddAlias { canonical, alias },
            Choice::New { name, review } => LearnAction::NewEntry { name, review },
        }
    }

    fn choice(&self) -> Choice {
        match self {
            LearnAction::AddAlias { canonical, alias } => Choice::Alias {
                canonical: canonical.clone(),
                alias: alias.clone(),
            },
            LearnAction::NewEntry { name, review } => Choice::New {
                name: name.clone(),
                review: *review,
            },
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct PlanItem {
    /// Absolute path of the source file.
    #[serde(with = "crate::fsx::path_serde")]
    #[schemars(with = "crate::fsx::path_serde::Repr")]
    pub source: PathBuf,
    /// Format family of the source (`pdf`, `image`, `docx`, `xlsx`).
    #[serde(default)]
    pub format: Option<FileFormat>,
    /// SHA-256 of the source when planned; apply refuses if it changed.
    pub source_sha256: String,
    pub status: PlanStatus,
    /// Final file name (including a `_(n)` collision suffix). Edit it in a
    /// saved plan to choose another name; apply renames to the source folder
    /// + this name (validated) and ignores `target`.
    pub proposed_name: Option<String>,
    /// Absolute target path (`= source` when unchanged). Informational:
    /// apply always uses the source folder + `proposed_name`.
    #[serde(default, with = "crate::fsx::path_serde::opt")]
    #[schemars(with = "Option<crate::fsx::path_serde::Repr>")]
    pub target: Option<PathBuf>,
    /// Raw validated model output (before harmonization and sanitizing).
    pub fields: Map<String, Value>,
    /// Harmonized value of the profile's `harmonize_field` (the company for
    /// the business profile; named `company` for every field).
    pub company: Option<String>,
    /// How `company` was matched against the field's name list.
    #[serde(default)]
    pub company_match: Option<CompanyMatch>,
    /// Parsed document date, `YYYY-MM-DD`.
    pub date: Option<String>,
    pub tier: Option<Tier>,
    /// Worst page's score 0..1 after local OCR (per page: `page_quality`).
    pub quality: Option<f64>,
    /// Score per page used (text layer, visual flag, local OCR, image sent).
    #[serde(default)]
    pub page_quality: Vec<PageQuality>,
    /// Model id reported by the provider.
    pub model: Option<String>,
    pub warnings: Vec<String>,
    pub enrich: EnrichPlan,
    pub learn: Option<LearnAction>,
    pub error: Option<ErrorInfo>,
    /// Text sent to the AI, one entry per page used (embedded on enrichment).
    pub pages: Vec<String>,
    /// `pdf.max_pages` cut the document.
    pub partial: bool,
}

/// Per-page extraction quality.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct PageQuality {
    /// 1-based page number.
    pub page: usize,
    /// Text-layer score 0..1: readability, capped at 0.75 when `visual`.
    pub text: f64,
    /// The page shows a significant picture or drawing.
    #[serde(default)]
    pub visual: bool,
    /// Readability of this page's full local OCR text, when OCR ran on it.
    pub ocr: Option<f64>,
    /// The page image was sent to the model.
    pub image: bool,
}

impl PageQuality {
    fn of(p: &extract::Page) -> Self {
        PageQuality {
            page: p.number,
            text: p.text_score(),
            visual: p.visual,
            ocr: p.ocr_quality,
            image: p.image,
        }
    }
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct PlanSummary {
    pub total: usize,
    pub rename: usize,
    pub unchanged: usize,
    pub failed: usize,
    #[serde(default)]
    pub cancelled: usize,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct Plan {
    /// Always 4.
    pub schema_version: u32,
    /// RFC 3339 UTC.
    pub created: String,
    pub profile: String,
    pub provider: String,
    pub model: String,
    /// `cloud` | `offline`
    pub privacy: String,
    /// Collection notices (missing paths, non-PDF files).
    pub warnings: Vec<String>,
    pub summary: PlanSummary,
    pub items: Vec<PlanItem>,
}

impl Plan {
    pub fn exit_code(&self) -> ExitCode {
        batch_exit_code(
            self.items.len(),
            self.items.iter().filter_map(|i| i.error.as_ref()),
        )
    }

    /// Parse a plan file, checking `schema_version`.
    pub fn from_json(text: &str) -> Result<Plan> {
        let v: Value = serde_json::from_str(text).map_err(|e| Error::Usage {
            message: format!("plan is not valid JSON: {e}"),
            hint: Some("Create one with `ultron rename --plan plan.json <paths>`.".into()),
        })?;
        let version = v.get("schema_version").and_then(Value::as_u64);
        if version != Some(u64::from(SCHEMA_VERSION)) {
            return Err(Error::Usage {
                message: format!(
                    "unsupported plan schema_version {} (expected {SCHEMA_VERSION})",
                    version.map_or("missing".into(), |n| n.to_string())
                ),
                hint: Some("Re-create the plan with this version of ultron.".into()),
            });
        }
        serde_json::from_value(v).map_err(|e| Error::Usage {
            message: format!("plan does not match the plan schema: {e}"),
            hint: Some("See `ultron schema plan`.".into()),
        })
    }
}

#[derive(Debug, Clone, Default)]
pub struct PlanOptions {
    /// Descend into subfolders of folder arguments.
    pub recursive: bool,
    /// Worker threads (clamped to 1..=files).
    pub jobs: usize,
    /// `name-lists/` folder ([`crate::config::name_lists_dir`]); the
    /// profile's `harmonize_field` picks `<field>.yaml` in it. `None` = no
    /// list (names are kept as extracted).
    pub name_lists_dir: Option<PathBuf>,
    /// OCR models root override.
    pub models_dir: Option<PathBuf>,
    /// Variables from `.env` beside the config (decider keys); the process
    /// environment wins.
    pub env: HashMap<String, String>,
    /// Set to stop scheduling new files; the plan then lists the remaining
    /// files as `cancelled`.
    pub cancel: Option<Arc<AtomicBool>>,
}

/// `min(4, cores)`.
pub fn default_jobs() -> usize {
    std::thread::available_parallelism()
        .map_or(1, |n| n.get())
        .min(4)
}

// ---------------------------------------------------------------------------
// Collection
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Collected {
    pub files: Vec<PathBuf>,
    pub warnings: Vec<String>,
}

fn is_supported(p: &Path) -> bool {
    FileFormat::from_path(p).is_some()
}

fn is_hidden(p: &Path) -> bool {
    p.file_name()
        .is_some_and(|n| n.to_string_lossy().starts_with('.'))
}

fn walk(dir: &Path, recursive: bool, seen_dirs: &mut HashSet<PathBuf>, out: &mut Collected) {
    let canon = std::fs::canonicalize(dir).unwrap_or_else(|_| dir.to_path_buf());
    if !seen_dirs.insert(canon) {
        return;
    }
    let mut entries: Vec<PathBuf> = match std::fs::read_dir(dir) {
        Ok(rd) => rd.flatten().map(|e| e.path()).collect(),
        Err(e) => {
            out.warnings
                .push(format!("Cannot read folder {}: {e}", dir.display()));
            return;
        }
    };
    entries.sort();
    for p in entries {
        if is_hidden(&p) {
            continue;
        }
        if p.is_dir() {
            if recursive {
                walk(&p, recursive, seen_dirs, out);
            }
        } else if p.is_file() && is_supported(&p) {
            out.files.push(p);
        }
    }
}

/// Supported files in argument order; folders sorted by name (recursive on
/// request). Paths are absolute and de-duplicated (first occurrence wins).
pub fn collect_files(paths: &[PathBuf], recursive: bool) -> Collected {
    let mut raw = Collected::default();
    let mut seen_dirs = HashSet::new();
    for p in paths {
        let p = std::path::absolute(p).unwrap_or_else(|_| p.clone());
        if p.is_dir() {
            walk(&p, recursive, &mut seen_dirs, &mut raw);
        } else if p.is_file() {
            if is_supported(&p) {
                raw.files.push(p);
            } else {
                raw.warnings.push(format!(
                    "Unsupported file type, skipped: {} (supported: {})",
                    p.display(),
                    format::supported_summary()
                ));
            }
        } else {
            raw.warnings.push(format!("Not found: {}", p.display()));
        }
    }
    let mut seen = HashSet::new();
    raw.files
        .retain(|f| seen.insert(std::fs::canonicalize(f).unwrap_or_else(|_| f.clone())));
    raw
}

/// Backwards-compatible alias for [`collect_files`].
pub fn collect_pdfs(paths: &[PathBuf], recursive: bool) -> Collected {
    collect_files(paths, recursive)
}

#[cfg(test)]
mod tests {
    use super::apply::{effective_target, report_for};
    use super::plan::is_my_company;
    use super::*;

    #[test]
    fn exit_code_rules() {
        let e = |c: &str| ErrorInfo::new(c, "m", None);
        let auth = e("auth_error");
        let prov = e("provider_error");
        let io = e("io_error");
        let cfg = e("config_error");
        assert_eq!(batch_exit_code(2, []), ExitCode::Success);
        assert_eq!(batch_exit_code(2, [&auth]), ExitCode::Partial);
        assert_eq!(batch_exit_code(2, [&auth, &auth]), ExitCode::Auth);
        assert_eq!(batch_exit_code(2, [&auth, &prov]), ExitCode::Provider);
        assert_eq!(batch_exit_code(2, [&prov, &io]), ExitCode::General);
        assert_eq!(batch_exit_code(1, [&cfg]), ExitCode::Config);
    }

    fn report(error: bool, enrich_failed: bool) -> FileReport {
        let mut item = new_item(Path::new("/x/a.pdf"));
        item.error = None;
        let mut r = report_for(&item);
        if error {
            r.error = Some(ErrorInfo::new("io_error", "m", None));
        }
        if enrich_failed {
            r.enrich_error = Some(ErrorInfo::new("io_error", "m", None));
        }
        r
    }

    #[test]
    fn direction_is_derived_from_issuer_and_recipient() {
        let d = profiles::Direction {
            field: "document_type".into(),
            issuer: "issuer".into(),
            recipient: "recipient".into(),
            incoming: "AP".into(),
            outgoing: "AR".into(),
            counterparty: None,
        };
        let run = |ty: &str, issuer: &str, recipient: &str| {
            let mut f =
                serde_json::json!({"document_type": ty, "issuer": issuer, "recipient": recipient})
                    .as_object()
                    .unwrap()
                    .clone();
            let w = derive_direction(&d, &mut f, &["Spqrk".to_string()]);
            (f["document_type"].as_str().unwrap().to_string(), w)
        };
        // The model said AR, but the bill is addressed to us → AP.
        assert_eq!(
            run("AR", "Springfield Power Co.", "Spqrk GmbH"),
            ("AP".into(), None)
        );
        assert_eq!(
            run("AP", "SPQRK GmbH", "Wayne Enterprises Inc."),
            ("AR".into(), None)
        );
        // Both/neither: keep the guess, warn.
        let (ty, w) = run("AP", "ACME", "Globex");
        assert_eq!(ty, "AP");
        assert!(w.unwrap().starts_with("direction_uncertain"));
        assert!(run("AR", "Spqrk", "Spqrk GmbH").1.is_some());
        // Not an invoice: untouched, no warning.
        assert_eq!(run("Letter", "ACME", "Spqrk"), ("Letter".into(), None));
        // A similar but different company is not mine.
        assert!(run("AP", "Spqrk Holding International", "ACME").1.is_some());
        // A receipt: another issuer, no recipient printed → incoming.
        assert_eq!(run("AR", "Shell Austria GmbH", ""), ("AP".into(), None));
    }

    #[test]
    fn any_of_my_names_matches() {
        let mine = ["Brightwater Design".to_string(), "Jane Doe".into()];
        for printed in [
            "Brightwater Design e.U.",
            "Jane Doe",
            "Doe Jane",
            "Hr. Doe Jane",
            "ACME GmbH, Jane Doe",
            "Brightwater Design; Accounts",
        ] {
            assert!(is_my_company(printed, &mine), "{printed}");
        }
        for printed in [
            "Jane Smith",
            "Doe Bau GmbH",
            "Brightwater Design North",
            "Global Brightwater Design",
            "",
        ] {
            assert!(!is_my_company(printed, &mine), "{printed}");
        }
    }

    #[test]
    fn counterparty_is_never_my_company() {
        let d = profiles::Direction {
            field: "document_type".into(),
            issuer: "issuer".into(),
            recipient: "recipient".into(),
            incoming: "AP".into(),
            outgoing: "AR".into(),
            counterparty: Some("company_name".into()),
        };
        let run = |cp: &str, ty: &str, issuer: &str, recipient: &str| {
            let mut f = serde_json::json!({"company_name": cp, "document_type": ty, "issuer": issuer, "recipient": recipient})
                .as_object().unwrap().clone();
            let w = derive_direction(&d, &mut f, &["Spqrk".to_string()]);
            (
                f["company_name"].as_str().unwrap().to_string(),
                f["document_type"].as_str().unwrap().to_string(),
                w,
            )
        };
        // The model's counterparty is kept (legal form stripped as asked).
        assert_eq!(
            run(
                "ACME Corporation",
                "AP",
                "ACME Corporation GmbH",
                "Spqrk GmbH"
            ),
            ("ACME Corporation".into(), "AP".into(), None)
        );
        // The model put my company as counterparty: the other side, without
        // its printed legal form.
        assert_eq!(
            run("Spqrk GmbH", "AR", "ACME Corp", "Spqrk GmbH"),
            ("ACME".into(), "AP".into(), None)
        );
        assert_eq!(
            run("Spqrk", "AP", "Spqrk", "Wayne Enterprises Inc."),
            ("Wayne Enterprises".into(), "AR".into(), None)
        );
        // No counterparty: the other side, stripped.
        assert_eq!(
            run("", "AP", "Mustermann Consulting GmbH", "Spqrk GmbH"),
            ("Mustermann Consulting".into(), "AP".into(), None)
        );
        assert_eq!(
            run("", "AP", "ACME,Inc.", "Spqrk GmbH"),
            ("ACME".into(), "AP".into(), None)
        );
        assert_eq!(
            run("", "AP", "Initech Solutions (AG)", "Spqrk GmbH"),
            ("Initech Solutions".into(), "AP".into(), None)
        );
        // Unresolvable and the guess is me → kept + warning.
        let (cp, _, w) = run("Spqrk", "Letter", "", "");
        assert_eq!(cp, "Spqrk");
        assert!(w.unwrap().starts_with("direction_uncertain"));
    }

    #[test]
    fn amount_is_formatted_deterministically() {
        let a = profiles::Amount {
            field: "description".into(),
            amount: "total_amount".into(),
            currency: "currency".into(),
        };
        let run = |amount: &str, currency: &str, desc: &str, fmt: &str| {
            let mut f = serde_json::json!({"total_amount": amount, "currency": currency, "description": desc})
                .as_object()
                .unwrap()
                .clone();
            let w = derive_amount(&a, &mut f, fmt, ",");
            (f["description"].as_str().unwrap().to_string(), w)
        };
        let def = "{currency} {amount}";
        // The model's description text never decides the format.
        assert_eq!(
            run("4,258.80", "EUR", "4,258.80", def),
            ("EUR 4258,80".into(), None)
        );
        assert_eq!(
            run("1.320,00", "EUR", "", "{amount} {currency}"),
            ("1320,00 EUR".into(), None)
        );
        let (d, w) = run("4,258.80", "", "", def);
        assert_eq!(d, "4258,80");
        assert!(w.unwrap().starts_with("currency_missing"));
        // No amount (letters, contracts): description untouched.
        assert_eq!(
            run("", "", "Contract renewal", def),
            ("Contract renewal".into(), None)
        );
    }

    #[test]
    fn enrich_or_learn_failures_are_partial() {
        let doc = |files| ApplyReport {
            schema_version: SCHEMA_VERSION,
            batch_id: None,
            profile: String::new(),
            provider: String::new(),
            model: String::new(),
            warnings: vec![],
            summary: ApplySummary::default(),
            files,
        };
        assert_eq!(
            doc(vec![report(false, false)]).exit_code(),
            ExitCode::Success
        );
        assert_eq!(
            doc(vec![report(false, true)]).exit_code(),
            ExitCode::Partial
        );
        assert_eq!(
            doc(vec![report(true, false)]).exit_code(),
            ExitCode::General
        );
    }

    fn unchanged_plan(dir: &Path) -> Plan {
        let src = dir.join("a.pdf");
        std::fs::write(&src, b"%PDF").unwrap();
        let mut item = new_item(&src);
        item.status = PlanStatus::Unchanged;
        item.source_sha256 = sha256_hex(b"%PDF");
        item.proposed_name = Some("a.pdf".into());
        item.target = Some(src);
        Plan {
            schema_version: SCHEMA_VERSION,
            created: String::new(),
            profile: "business".into(),
            provider: "ollama".into(),
            model: "m".into(),
            privacy: "cloud".into(),
            warnings: vec![],
            summary: PlanSummary::default(),
            items: vec![item],
        }
    }

    fn test_settings() -> Settings {
        let tree = crate::config::from_raw(
            serde_json::json!({"ai": {"provider": "ollama"}, "enrich": {"enabled": false}}),
            &|_| None,
        )
        .unwrap()
        .0;
        crate::config::settings(&tree, None).unwrap()
    }

    #[test]
    fn cancelled_apply_touches_nothing_and_is_not_a_failure() {
        let d = tempfile::tempdir().unwrap();
        let plan = unchanged_plan(d.path());
        let journal_path = d.path().join("journal.json");
        let opts = ApplyOptions {
            journal_path: journal_path.clone(),
            cancel: Some(Arc::new(AtomicBool::new(true))),
            ..Default::default()
        };
        let r = apply_plan(&plan, &test_settings(), &opts, &no_progress).unwrap();
        assert_eq!(r.summary.cancelled, 1);
        assert_eq!(r.files[0].rename_status, RenameStatus::Cancelled);
        assert_eq!(r.exit_code(), ExitCode::Success);
        assert!(r.batch_id.is_none());
        assert!(
            journal::read_journal(&journal_path)
                .unwrap()
                .batches
                .is_empty()
        );
        // Not cancelled: the batch is finished (not in progress).
        let opts = ApplyOptions {
            journal_path: journal_path.clone(),
            ..Default::default()
        };
        let r = apply_plan(&plan, &test_settings(), &opts, &no_progress).unwrap();
        // Nothing changed → no batch at all (no empty batches).
        assert!(r.batch_id.is_none());
        assert!(
            journal::read_journal(&journal_path)
                .unwrap()
                .batches
                .is_empty()
        );
    }

    #[test]
    fn summary_failed_counts_failed_sub_operations() {
        let d = tempfile::tempdir().unwrap();
        let mut plan = unchanged_plan(d.path());
        plan.items[0].learn = Some(LearnAction::NewEntry {
            name: "ACME".into(),
            review: false,
        });
        let lists = d.path().join("name-lists");
        let names = crate::config::name_list_in(&lists, "company_name");
        std::fs::create_dir_all(&lists).unwrap();
        std::fs::write(&names, "{ not: [valid").unwrap();
        let opts = ApplyOptions {
            journal_path: d.path().join("journal.json"),
            name_lists_dir: Some(lists),
            ..Default::default()
        };
        let r = apply_plan(&plan, &test_settings(), &opts, &no_progress).unwrap();
        assert!(r.files[0].learn_error.is_some());
        assert_eq!(r.summary.failed, 1);
        assert_eq!(r.exit_code(), ExitCode::Partial);
    }

    #[test]
    fn learning_is_per_field_and_undo_reverts_the_recorded_list() {
        let d = tempfile::tempdir().unwrap();
        let lists = d.path().join("name-lists");
        let journal_path = d.path().join("journal.json");
        let opts = ApplyOptions {
            journal_path: journal_path.clone(),
            name_lists_dir: Some(lists.clone()),
            ..Default::default()
        };
        let venues = {
            let tree = crate::config::from_raw(
                serde_json::json!({"ai": {"provider": "ollama"}, "enrich": {"enabled": false},
                    "profile": "academic", "profiles": {"academic": {"harmonize_field": "journal_name"}}}),
                &|_| None,
            )
            .unwrap()
            .0;
            crate::config::settings(&tree, None).unwrap()
        };
        let mut plan = unchanged_plan(d.path());
        plan.items[0].learn = Some(LearnAction::NewEntry {
            name: "Nature Ltd".into(),
            review: false,
        });
        let learned =
            |s: &Settings| apply_plan(&plan, s, &opts, &no_progress).unwrap().files[0].learn_status;
        // Business run: a company. Venue run: the same text is new in its
        // own list (never "known" from the company list).
        assert_eq!(learned(&test_settings()), LearnStatus::EntryAdded);
        assert_eq!(learned(&venues), LearnStatus::EntryAdded);
        let (companies, journals) = (
            crate::config::name_list_in(&lists, "company_name"),
            crate::config::name_list_in(&lists, "journal_name"),
        );
        let canon = |p: &Path, f: &str| -> Vec<String> {
            harmonize::load_db(p, f)
                .unwrap()
                .entries
                .into_iter()
                .map(|e| e.canonical)
                .collect()
        };
        assert_eq!(canon(&companies, "company_name"), ["Nature Ltd"]);
        assert_eq!(canon(&journals, "journal_name"), ["Nature Ltd"]);
        // Undo needs no profile: each batch reverts the list it recorded.
        let j = journal::read_journal(&journal_path).unwrap();
        let fields: Vec<&str> = j
            .batches
            .iter()
            .map(|b| b.aliases[0].field.as_str())
            .collect();
        assert_eq!(fields, ["company_name", "journal_name"]);
        let r = journal::undo_at(&journal_path, &journal::UndoTarget::Last, Utc::now()).unwrap();
        assert_eq!(r.aliases[0].file, journals);
        assert!(canon(&journals, "journal_name").is_empty());
        assert_eq!(canon(&companies, "company_name"), ["Nature Ltd"]);
        journal::undo_at(&journal_path, &journal::UndoTarget::Last, Utc::now()).unwrap();
        assert!(canon(&companies, "company_name").is_empty());
    }

    #[test]
    fn plan_validation_rejects_escapes() {
        let d = tempfile::tempdir().unwrap();
        let mut plan = unchanged_plan(d.path());
        assert!(validate_plan(&plan).is_ok());
        // Only proposed_name is authoritative; target is informational.
        plan.items[0].proposed_name = Some("b.pdf".into());
        plan.items[0].target = Some(std::env::temp_dir().join("elsewhere.conf"));
        assert!(validate_plan(&plan).is_ok());
        assert_eq!(
            effective_target(&plan.items[0]),
            Some(d.path().join("b.pdf"))
        );
        for name in ["../b.pdf", "b.conf", "sub/b.pdf", "CON.pdf", ""] {
            plan.items[0].proposed_name = Some(name.into());
            assert_eq!(
                validate_plan(&plan).unwrap_err().exit_code(),
                ExitCode::Usage,
                "{name}"
            );
        }
    }

    #[test]
    fn edited_proposed_name_is_applied_without_touching_target() {
        let d = tempfile::tempdir().unwrap();
        let mut plan = unchanged_plan(d.path());
        plan.items[0].proposed_name = Some("Edited name.pdf".into());
        let opts = ApplyOptions {
            journal_path: d.path().join("journal.json"),
            ..Default::default()
        };
        let r = apply_plan(&plan, &test_settings(), &opts, &no_progress).unwrap();
        assert_eq!(r.files[0].rename_status, RenameStatus::Renamed);
        assert!(d.path().join("Edited name.pdf").exists());
    }

    #[test]
    fn collect_sorts_dedups_and_filters() {
        let d = std::env::temp_dir().join(format!("arp-collect-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(d.join("sub")).unwrap();
        for n in ["b.pdf", "a.PDF", "c.txt", ".hidden.pdf", "sub/z.pdf"] {
            std::fs::write(d.join(n), b"x").unwrap();
        }
        let c = collect_pdfs(&[d.clone(), d.join("b.pdf"), d.join("nope.pdf")], false);
        let names: Vec<_> = c
            .files
            .iter()
            .map(|p| p.file_name().unwrap().to_string_lossy().into_owned())
            .collect();
        assert_eq!(names, ["a.PDF", "b.pdf"]);
        assert_eq!(c.warnings.len(), 1);
        let c = collect_pdfs(std::slice::from_ref(&d), true);
        assert_eq!(c.files.len(), 3);
        let c = collect_pdfs(&[d.join("c.txt")], false);
        assert!(
            c.files.is_empty() && c.warnings[0].starts_with("Unsupported file type"),
            "{:?}",
            c.warnings
        );
        let _ = std::fs::remove_dir_all(&d);
    }
}
