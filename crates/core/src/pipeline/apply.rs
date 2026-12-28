//! Apply: validate a plan and perform renames, enrichment and name learning.

use super::*;

// ---------------------------------------------------------------------------
// Apply
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum RenameStatus {
    Renamed,
    Unchanged,
    Failed,
    /// Not reached: the run was cancelled before this file.
    Cancelled,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum LearnStatus {
    /// Variant added to an existing entry (`learned`).
    AliasAdded,
    /// New `source: auto` entry.
    EntryAdded,
    /// Already in the name list (e.g. learned earlier in this batch).
    Known,
    /// Nothing to learn for this file.
    None,
    /// `--no-learn` / `harmonization.auto_learn: false`.
    Disabled,
    /// Not reached (the file failed earlier).
    NotRun,
    Failed,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct FileReport {
    #[serde(with = "crate::fsx::path_serde")]
    #[schemars(with = "crate::fsx::path_serde::Repr")]
    pub source: PathBuf,
    /// Where the file is now (`= source` when unchanged; `null` on failure).
    #[serde(default, with = "crate::fsx::path_serde::opt")]
    #[schemars(with = "Option<crate::fsx::path_serde::Repr>")]
    pub target: Option<PathBuf>,
    pub name: Option<String>,
    pub rename_status: RenameStatus,
    /// `enriched` | `unchanged` | `skipped:<reason>` | `failed` | `not_run`
    pub enrich_status: String,
    pub learn_status: LearnStatus,
    pub fields: Map<String, Value>,
    pub company: Option<String>,
    pub date: Option<String>,
    pub tier: Option<Tier>,
    pub model: Option<String>,
    pub warnings: Vec<String>,
    /// Hard failure: the file was not renamed (or not processed).
    pub error: Option<ErrorInfo>,
    /// Enrichment was requested and failed (`enrich_status: failed`); the
    /// rename itself succeeded. Counts as a partial failure.
    #[serde(default)]
    pub enrich_error: Option<ErrorInfo>,
    /// Learning the company name failed (`learn_status: failed`). Partial failure.
    #[serde(default)]
    pub learn_error: Option<ErrorInfo>,
}

impl FileReport {
    /// Some requested sub-operation (enrich/learn) failed.
    pub fn incomplete(&self) -> bool {
        self.enrich_error.is_some() || self.learn_error.is_some()
    }
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
pub struct ApplySummary {
    pub total: usize,
    pub renamed: usize,
    pub unchanged: usize,
    /// Failed operations: renames (hard `error`), enrichments
    /// (`enrich_error`) and learned names (`learn_error`).
    pub failed: usize,
    /// Files without `error` whose enrichment or learning failed.
    #[serde(default)]
    pub incomplete: usize,
    /// Files not reached because the run was cancelled.
    #[serde(default)]
    pub cancelled: usize,
    pub enriched: usize,
    pub learned: usize,
}

/// Result of `rename` / `apply`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct ApplyReport {
    /// Always 4.
    pub schema_version: u32,
    /// Undo batch (`undo --batch ID`); `null` when nothing changed.
    pub batch_id: Option<String>,
    pub profile: String,
    pub provider: String,
    pub model: String,
    pub warnings: Vec<String>,
    pub summary: ApplySummary,
    pub files: Vec<FileReport>,
}

impl ApplyReport {
    /// [`batch_exit_code`] over hard errors; enrich/learn failures alone
    /// make it partial (5). Cancelled files are not failures.
    pub fn exit_code(&self) -> ExitCode {
        match batch_exit_code(
            self.files.len(),
            self.files.iter().filter_map(|f| f.error.as_ref()),
        ) {
            ExitCode::Success if self.files.iter().any(FileReport::incomplete) => ExitCode::Partial,
            code => code,
        }
    }
}

#[derive(Debug, Clone, Default)]
pub struct ApplyOptions {
    pub journal_path: PathBuf,
    /// `name-lists/` folder to learn into (the list of the profile's
    /// `harmonize_field`, resolved per run); `None` disables learning.
    pub name_lists_dir: Option<PathBuf>,
    /// Journal batch source: `cli` | `gui`.
    pub source: String,
    /// Set to stop before the next file (never mid-file).
    pub cancel: Option<Arc<AtomicBool>>,
}

pub(super) fn report_for(item: &PlanItem) -> FileReport {
    FileReport {
        source: item.source.clone(),
        target: None,
        name: None,
        rename_status: RenameStatus::Failed,
        enrich_status: "not_run".into(),
        learn_status: LearnStatus::NotRun,
        fields: item.fields.clone(),
        company: item.company.clone(),
        date: item.date.clone(),
        tier: item.tier,
        model: item.model.clone(),
        warnings: item.warnings.clone(),
        error: item.error.clone(),
        enrich_error: None,
        learn_error: None,
    }
}

/// Identity of `path` if its bytes still hash to `sha256`, else `source_changed`.
fn verify_source(path: &Path, sha256: &str) -> Result<crate::fsx::FileId> {
    let (id, sha) = crate::fsx::identify(path).map_err(|e| Error::io(path, e))?;
    if sha != sha256 {
        return Err(Error::Extract {
            code: "source_changed",
            message: format!("{} changed since the plan was made", path.display()),
            hint: Some("Re-run `ultron rename` to make a fresh plan.".into()),
        });
    }
    Ok(id)
}

fn invalid_plan(i: usize, why: impl std::fmt::Display) -> Error {
    Error::Usage {
        message: format!("plan item {} (items[{i}]): {why}", i + 1),
        hint: Some(format!(
            "Fix items[{i}].proposed_name in the plan file (a single file name keeping the source extension), then run `ultron apply <plan>` again."
        )),
    }
}

/// Whole-plan check before any mutation: every actionable item has an
/// absolute source and a valid single `.pdf` `proposed_name`; apply renames
/// within the source folder to that name (edit `proposed_name`, then apply).
pub fn validate_plan(plan: &Plan) -> Result<()> {
    if plan.schema_version != SCHEMA_VERSION {
        return Err(Error::Usage {
            message: format!(
                "unsupported plan schema_version {} (expected {SCHEMA_VERSION})",
                plan.schema_version
            ),
            hint: None,
        });
    }
    for (i, item) in plan.items.iter().enumerate() {
        if !matches!(item.status, PlanStatus::Rename | PlanStatus::Unchanged)
            || item.error.is_some()
        {
            continue;
        }
        if !item.source.is_absolute() || item.source.file_name().is_none() {
            return Err(Error::Usage {
                message: format!(
                    "plan item {} (items[{i}]): source must be an absolute file path",
                    i + 1
                ),
                hint: Some(format!(
                    "items[{i}].source is not valid: the plan was edited or files moved. Re-create it with `ultron rename --plan <plan> <paths>`."
                )),
            });
        }
        let name = item
            .proposed_name
            .as_deref()
            .ok_or_else(|| invalid_plan(i, "missing proposed_name"))?;
        if effective_target(item).is_some() {
            let source_ext = format::extension_of(&item.source);
            let expected = source_ext
                .as_deref()
                .or_else(|| item.format.map(FileFormat::extension));
            if expected.is_none() {
                return Err(invalid_plan(
                    i,
                    format!("unsupported source file type: {}", item.source.display()),
                ));
            }
            naming::validate_filename_for(name, expected)
                .map_err(|e| invalid_plan(i, format!("{name:?}: {e}")))?;
        }
    }
    Ok(())
}

/// Where apply puts an actionable item: the source folder + `proposed_name`
/// (`target` in the plan is informational and ignored). `None` = the file
/// already has that name (Unicode-normalized comparison).
pub(super) fn effective_target(item: &PlanItem) -> Option<PathBuf> {
    let name = item.proposed_name.as_deref()?;
    let target = item.source.parent().unwrap_or(Path::new("/")).join(name);
    let norm = |p: &Path| crate::textutil::nfc(&p.to_string_lossy());
    (norm(&target) != norm(&item.source)).then_some(target)
}

fn enrich_data(
    item: &PlanItem,
    plan: &Plan,
    settings: &Settings,
    now: DateTime<Utc>,
) -> enrich::EnrichData {
    let name = item.proposed_name.as_deref().unwrap_or("");
    let without_ext = name
        .rsplit_once('.')
        .filter(|(_, ext)| format::is_supported_extension(ext))
        .map(|(stem, _)| stem)
        .unwrap_or(name);
    // The title never encodes a collision suffix: duplicates and re-runs
    // embed identical data (enrichment then reports `unchanged`).
    let title = naming::strip_collision_suffix(without_ext).to_string();
    let company = item.company.clone().unwrap_or_default();
    let field = |k: &str| {
        item.fields
            .get(k)
            .and_then(Value::as_str)
            .unwrap_or("")
            .trim()
    };
    let subject_parts: Vec<&str> = [field("document_type"), company.as_str()]
        .into_iter()
        .filter(|s| !s.is_empty())
        .collect();
    let subject = if subject_parts.is_empty() {
        title.clone()
    } else {
        subject_parts.join(" ")
    };
    let p = &settings.profile;
    let mut keywords: Vec<String> = Vec::new();
    let direction_inputs: Vec<&str> = p
        .direction
        .iter()
        .flat_map(|d| [d.issuer.as_str(), d.recipient.as_str()])
        .chain(
            p.amount
                .iter()
                .flat_map(|a| [a.amount.as_str(), a.currency.as_str()]),
        )
        .collect();
    for k in p.fields.keys() {
        if *k == p.truncate_field || direction_inputs.contains(&k.as_str()) {
            continue;
        }
        let v = if p.harmonize_field.as_deref() == Some(k.as_str()) {
            company.clone()
        } else {
            field(k).to_string()
        };
        if !v.is_empty() && !keywords.contains(&v) {
            keywords.push(v);
        }
    }
    enrich::EnrichData {
        title,
        subject,
        keywords,
        profile: plan.profile.clone(),
        fields: item.fields.clone(),
        tier: item.tier.map_or("text", tier_code).into(),
        provider: plan.provider.clone(),
        model: item.model.clone().unwrap_or_else(|| plan.model.clone()),
        pages: item.pages.clone(),
        partial: item.partial,
        timestamp: now,
    }
}

struct ApplyState<'a> {
    settings: &'a Settings,
    opts: &'a ApplyOptions,
    journal: Journal,
    batch_id: String,
    now: DateTime<Utc>,
}

impl ApplyState<'_> {
    fn batch(&mut self) -> &mut journal::Batch {
        journal::batch_mut(
            &mut self.journal,
            &self.batch_id,
            &self.opts.source,
            self.now,
        )
    }
}

/// Evidence stored with a `review: true` entry (file name only, no path).
fn review_evidence(item: &PlanItem, batch: &str) -> harmonize::ReviewEvidence {
    let m = item.company_match.as_ref();
    harmonize::ReviewEvidence {
        reason: match m.and_then(|m| m.band.as_deref()) {
            Some(band) => format!("ambiguous match ({band}) without a decider verdict"),
            None => "ambiguous match without a decider verdict".into(),
        },
        candidates: m
            .map(|m| {
                m.candidates
                    .iter()
                    .map(|c| harmonize::ReviewCandidate {
                        name: c.name.clone(),
                        score: (f64::from(c.score) * 100.0).round() / 100.0,
                    })
                    .collect()
            })
            .unwrap_or_default(),
        source: item
            .source
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default(),
        batch: batch.to_string(),
    }
}

fn learn_one(
    action: &LearnAction,
    item: &PlanItem,
    st: &mut ApplyState<'_>,
) -> (LearnStatus, Option<Error>) {
    let (Some(dir), Some(field)) = (
        &st.opts.name_lists_dir,
        st.settings.profile.harmonize_field.clone(),
    ) else {
        return (LearnStatus::Disabled, None);
    };
    let path = crate::config::name_list_in(dir, &field);
    let choice = action.choice();
    let today = st.now.date_naive();
    let evidence = review_evidence(item, &st.batch_id);
    // Locked reload-learn-save per name: concurrent runs never lose names.
    let change = match harmonize::update_db(&path, &field, |db| {
        let change = harmonize::learn_checked(db, &choice, today)?;
        if let (
            Some(harmonize::Change::EntryAdded { canonical }),
            harmonize::Choice::New { review: true, .. },
        ) = (&change, &choice)
            && let Some(i) = db.find(canonical)
        {
            db.entries[i].evidence = Some(evidence);
        }
        Ok(change)
    }) {
        Ok(Some(change)) => change,
        Ok(None) => return (LearnStatus::Known, None),
        Err(e) => return (LearnStatus::Failed, Some(e)),
    };
    let status = match change {
        harmonize::Change::AliasAdded { .. } => LearnStatus::AliasAdded,
        harmonize::Change::EntryAdded { .. } => LearnStatus::EntryAdded,
    };
    st.batch();
    let (id, now) = (st.batch_id.clone(), st.now);
    journal::record_alias(&mut st.journal, &id, &path, &field, change, now);
    (status, None)
}

fn apply_item(item: &PlanItem, plan: &Plan, st: &mut ApplyState<'_>) -> FileReport {
    let mut r = report_for(item);
    if r.error.is_some() || !matches!(item.status, PlanStatus::Rename | PlanStatus::Unchanged) {
        return r;
    }
    let failed = |mut r: FileReport, e: &Error| {
        r.error = Some(ErrorInfo::from_error(e));
        r
    };
    // Bound to the verified object: every rename attempt re-verifies the
    // bytes, and a swapped object is moved back (`rename_file_checked`).
    let check = || verify_source(&item.source, &item.source_sha256);
    let final_path = match effective_target(item) {
        Some(target) => {
            let target = &target;
            let done = match naming::rename_file_checked(
                &item.source,
                target,
                RENAME_RETRIES,
                RENAME_DELAY,
                &check,
                Some(&item.source_sha256),
            ) {
                Ok(done) => done,
                Err(e) => return failed(r, &e),
            };
            // Committed even if not flushed: journal it and warn.
            r.warnings.extend(done.warnings);
            st.batch();
            let (id, now) = (st.batch_id.clone(), st.now);
            journal::record_rename(&mut st.journal, &id, &item.source, target, now);
            r.rename_status = RenameStatus::Renamed;
            target.clone()
        }
        None => {
            if let Err(e) = check() {
                return failed(r, &e);
            }
            r.rename_status = RenameStatus::Unchanged;
            item.source.clone()
        }
    };
    r.name = final_path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned());
    r.target = Some(final_path.clone());

    r.enrich_status = match (&item.enrich, st.settings.enrich_enabled) {
        (_, false) => "skipped:disabled".into(),
        (EnrichPlan::Skip { reason }, _) => format!("skipped:{reason}"),
        (EnrichPlan::Will, true) => {
            let data = enrich_data(item, plan, st.settings, st.now);
            match enrich::apply_expect(&final_path, &data, &item.source_sha256) {
                Ok(status) => {
                    if let enrich::EnrichStatus::Enriched(outcome) = &status {
                        r.warnings.extend(outcome.warnings.iter().cloned());
                        st.batch();
                        let (id, now) = (st.batch_id.clone(), st.now);
                        journal::record_enrich(
                            &mut st.journal,
                            &id,
                            outcome.journal_entry(&final_path),
                            now,
                        );
                    }
                    status.code()
                }
                Err(e) => {
                    r.warnings.push(format!("Enrichment failed: {e}"));
                    r.enrich_error = Some(ErrorInfo::from_error(&e));
                    "failed".into()
                }
            }
        }
    };

    r.learn_status = match (&item.learn, st.settings.auto_learn) {
        (_, false) => LearnStatus::Disabled,
        (None, true) => LearnStatus::None,
        (Some(action), true) => {
            let (status, err) = learn_one(action, item, st);
            if let Some(e) = err {
                let field = st.settings.profile.harmonize_field.as_deref();
                let (_, label) = harmonize::field_label(field.unwrap_or(""));
                r.warnings.push(format!("{label} not learned: {e}"));
                r.learn_error = Some(ErrorInfo::from_error(&e));
            }
            status
        }
    };
    r
}

fn cancelled_report(item: &PlanItem) -> FileReport {
    let mut r = report_for(item);
    r.rename_status = RenameStatus::Cancelled;
    r.enrich_status = "not_run".into();
    r.error = None;
    r
}

fn journal_failed(e: &Error, files: &[FileReport], total: usize) -> Error {
    let changed: Vec<String> = files
        .iter()
        .filter(|f| f.rename_status == RenameStatus::Renamed)
        .filter_map(|f| f.target.as_ref().map(|t| t.display().to_string()))
        .collect();
    Error::General(format!(
        "Undo journal could not be written ({e}); stopped after {} of {total} file(s). \
         Changes not recorded for undo: {}",
        files.len(),
        if changed.is_empty() {
            "none".into()
        } else {
            changed.join(", ")
        }
    ))
}

/// Execute a plan without AI calls.
///
/// The whole plan is validated first ([`validate_plan`], usage error, nothing
/// changed) and the journal is written (`in_progress` batch) before any
/// mutation. If the journal cannot be written mid-run, no further file is
/// touched and the run fails (exit 1) naming the unrecorded changes.
/// Per-file problems are in the report.
pub fn apply_plan(
    plan: &Plan,
    settings: &Settings,
    opts: &ApplyOptions,
    progress: Progress<'_>,
) -> Result<ApplyReport> {
    validate_plan(plan)?;
    let now = Utc::now();
    let mut st = ApplyState {
        settings,
        opts,
        journal: journal::read_journal(&opts.journal_path)?,
        batch_id: journal::new_batch_id(now),
        now,
    };
    // Preflight: the journal must be writable before anything changes.
    let _run = journal::begin_run(&opts.journal_path, &st.batch_id)?;
    st.batch().in_progress = true;
    journal::write_journal(&opts.journal_path, &mut st.journal, Utc::now())?;

    let total = plan.items.len();
    let warnings = plan.warnings.clone();
    progress(&Event::ApplyStarted { total });
    let cancelled = || {
        opts.cancel
            .as_ref()
            .is_some_and(|c| c.load(Ordering::SeqCst))
    };
    let mut files = Vec::with_capacity(total);
    for (i, item) in plan.items.iter().enumerate() {
        let report = if cancelled() {
            cancelled_report(item)
        } else {
            let report = apply_item(item, plan, &mut st);
            if let Err(e) = journal::write_journal(&opts.journal_path, &mut st.journal, Utc::now())
            {
                files.push(report);
                return Err(journal_failed(&e, &files, total));
            }
            report
        };
        progress(&Event::FileApplied {
            index: i + 1,
            total,
            source: report.source.clone(),
            target: report.target.clone(),
            rename_status: report.rename_status,
            enrich_status: report.enrich_status.clone(),
            learn_status: report.learn_status,
            error: report.error.clone(),
        });
        files.push(report);
    }
    // Finish the batch: kept only if it recorded a change (never an empty batch).
    let has_batch = !st.batch().is_empty();
    if has_batch {
        st.batch().in_progress = false;
    } else {
        let id = st.batch_id.clone();
        journal::remove_batch(&mut st.journal, &id);
    }
    journal::write_journal(&opts.journal_path, &mut st.journal, Utc::now())
        .map_err(|e| journal_failed(&e, &files, total))?;
    let count = |f: &dyn Fn(&FileReport) -> bool| files.iter().filter(|r| f(r)).count();
    let summary = ApplySummary {
        total,
        renamed: count(&|r| r.rename_status == RenameStatus::Renamed),
        unchanged: count(&|r| r.rename_status == RenameStatus::Unchanged),
        failed: files
            .iter()
            .map(|r| {
                usize::from(r.error.is_some())
                    + usize::from(r.enrich_error.is_some())
                    + usize::from(r.learn_error.is_some())
            })
            .sum(),
        incomplete: count(&|r| r.error.is_none() && r.incomplete()),
        cancelled: count(&|r| r.rename_status == RenameStatus::Cancelled),
        enriched: count(&|r| r.enrich_status == "enriched"),
        learned: count(&|r| {
            matches!(
                r.learn_status,
                LearnStatus::AliasAdded | LearnStatus::EntryAdded
            )
        }),
    };
    Ok(ApplyReport {
        schema_version: SCHEMA_VERSION,
        batch_id: has_batch.then_some(st.batch_id),
        profile: plan.profile.clone(),
        provider: plan.provider.clone(),
        model: plan.model.clone(),
        warnings,
        summary,
        files,
    })
}
