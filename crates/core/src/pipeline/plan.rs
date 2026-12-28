//! Planning: collect input paths and build a deterministic rename plan.

use super::*;

// ---------------------------------------------------------------------------
// Planning
// ---------------------------------------------------------------------------

struct Ctx<'a> {
    settings: &'a Settings,
    extract: ExtractConfig,
    provider: ProviderSettings,
    decider: DeciderSettings,
    /// Name list of the profile's `harmonize_field`.
    db: &'a NameDb,
}

pub(super) fn tier_code(t: Tier) -> &'static str {
    match t {
        Tier::Text => "text",
        Tier::Ocr => "ocr",
        Tier::VisionNeeded => "vision",
    }
}

pub(super) fn new_item(source: &Path) -> PlanItem {
    PlanItem {
        source: source.to_path_buf(),
        format: FileFormat::from_path(source),
        source_sha256: String::new(),
        status: PlanStatus::Failed,
        proposed_name: None,
        target: None,
        fields: Map::new(),
        company: None,
        company_match: None,
        date: None,
        tier: None,
        quality: None,
        page_quality: Vec::new(),
        model: None,
        warnings: Vec::new(),
        enrich: EnrichPlan::Skip {
            reason: "failed".into(),
        },
        learn: None,
        error: None,
        pages: Vec::new(),
        partial: false,
    }
}

fn fail(mut item: PlanItem, e: ErrorInfo) -> PlanItem {
    item.status = PlanStatus::Failed;
    item.error = Some(e);
    item
}

/// How the company name was resolved.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "snake_case")]
pub enum MatchOutcome {
    /// Exact (normalized) hit of a canonical name or alias.
    Known,
    /// High-confidence variant (≥ 0.92) of an existing company.
    Alias,
    /// The decider picked an existing company.
    Decider,
    /// No plausible match (or the decider said "new").
    New,
    /// Ambiguous without a decider verdict: new entry flagged `review: true`.
    Review,
}

/// Who resolved an ambiguous match.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, JsonSchema)]
#[serde(rename_all = "kebab-case")]
pub enum DecidedBy {
    None,
    Ai,
    OpenaiDecisions,
    Jev,
    /// The `ai` decider on the local model under `privacy: offline`.
    Offline,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct MatchCandidate {
    pub name: String,
    pub score: f32,
}

/// Company-match evidence shown in the desktop details panel.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, JsonSchema)]
pub struct CompanyMatch {
    /// Raw extracted company name.
    pub extracted: String,
    /// Normalized form used for matching.
    pub normalized: String,
    pub outcome: MatchOutcome,
    /// Best candidate score (`1.0` for known).
    pub score: Option<f32>,
    /// `>=0.92` | `0.75-0.92` | `<0.75` (`null` when known or no candidate).
    pub band: Option<String>,
    /// Top 3 candidates.
    pub candidates: Vec<MatchCandidate>,
    pub decided_by: DecidedBy,
}

fn band(score: f64) -> &'static str {
    if score >= harmonize::AUTO_ALIAS_THRESHOLD {
        ">=0.92"
    } else if score >= harmonize::DECIDER_THRESHOLD {
        "0.75-0.92"
    } else {
        "<0.75"
    }
}

struct Harmonized {
    company: String,
    learn: Option<LearnAction>,
    evidence: Option<CompanyMatch>,
    warnings: Vec<String>,
}

/// Harmonized company, learn action, match evidence and warnings for one raw name.
fn harmonize_name(raw: &str, ctx: &Ctx<'_>) -> Harmonized {
    use harmonize::{Decision, Verdict};
    let s = ctx.settings;
    // My own company is never a counterparty to learn.
    if is_my_company(raw, &s.company_names) {
        return Harmonized {
            company: raw.trim().to_string(),
            learn: None,
            evidence: None,
            warnings: Vec::new(),
        };
    }
    let decision = harmonize::decide(ctx.db, raw, None);
    let mut warnings = Vec::new();
    let mut decided_by = DecidedBy::None;
    let verdict = match &decision {
        Decision::AskDecider { name, candidates } if s.auto_learn && s.decider != Decider::Off => {
            let (label, _) = harmonize::field_label(&ctx.db.field);
            let mut answer = providers::decide_name(candidates, name, &ctx.db.field, &ctx.decider)
                .map(|v| (v, s.decider));
            // A failing remote decider falls back to the AI provider rather
            // than learning the name as a new entry.
            if let Err(e) = &answer
                && matches!(s.decider, Decider::OpenaiDecisions | Decider::Jev)
            {
                warnings.push(format!(
                    "{label} decider failed: {e}; asked the AI provider instead"
                ));
                let ai = providers::DeciderSettings {
                    decider: Decider::Ai,
                    ..ctx.decider.clone()
                };
                answer = providers::decide_name(candidates, name, &ctx.db.field, &ai)
                    .map(|v| (v, Decider::Ai));
            }
            match answer {
                Ok((v, by)) => {
                    decided_by = match (by, s.privacy) {
                        (Decider::Ai, crate::config::Privacy::Offline) => DecidedBy::Offline,
                        (Decider::Ai, _) => DecidedBy::Ai,
                        (Decider::OpenaiDecisions, _) => DecidedBy::OpenaiDecisions,
                        (Decider::Jev, _) => DecidedBy::Jev,
                        (Decider::Off, _) => DecidedBy::None,
                    };
                    v
                }
                Err(e) => {
                    warnings.push(format!("{label} decider failed: {e}"));
                    None
                }
            }
        }
        _ => None,
    };
    let r = decision.resolve(raw, verdict.as_ref());
    let outcome = match (&decision, &verdict) {
        (Decision::Skip { .. }, _) => None,
        (Decision::Known { .. }, _) => Some(MatchOutcome::Known),
        (Decision::AddAlias { .. }, _) => Some(MatchOutcome::Alias),
        (Decision::NewEntry { .. }, _) => Some(MatchOutcome::New),
        (Decision::AskDecider { .. }, Some(Verdict::New)) => Some(MatchOutcome::New),
        (Decision::AskDecider { .. }, _) if r.mapped => Some(MatchOutcome::Decider),
        (Decision::AskDecider { .. }, _) => Some(MatchOutcome::Review),
    };
    let evidence = outcome.map(|outcome| {
        let candidates = harmonize::rank(ctx.db, raw, 3);
        let top = match outcome {
            MatchOutcome::Known => Some(1.0),
            _ => candidates.first().map(|c| c.score),
        };
        CompanyMatch {
            extracted: raw.to_string(),
            normalized: harmonize::normalize(ctx.db.kind(), raw),
            outcome,
            score: top.map(|t| t as f32),
            band: (outcome != MatchOutcome::Known)
                .then(|| top.map(|t| band(t).to_string()))
                .flatten(),
            candidates: candidates
                .iter()
                .map(|c| MatchCandidate {
                    name: c.canonical.clone(),
                    score: c.score as f32,
                })
                .collect(),
            decided_by,
        }
    });
    // Learning off: map known/alias hits only, never write.
    let (company, learn) = if s.auto_learn {
        (r.name, r.learn.map(LearnAction::from_choice))
    } else {
        (
            harmonize::lookup(ctx.db, raw).unwrap_or_else(|| raw.trim().to_string()),
            None,
        )
    };
    Harmonized {
        company,
        learn,
        evidence,
        warnings,
    }
}

fn assess_enrich(path: &Path, enabled: bool) -> EnrichPlan {
    if !enabled {
        return EnrichPlan::Skip {
            reason: "disabled".into(),
        };
    }
    if !FileFormat::from_path(path).is_some_and(FileFormat::supports_enrichment) {
        return EnrichPlan::Skip {
            reason: "unsupported_format".into(),
        };
    }
    match enrich::plan(path) {
        Ok(enrich::Assessment::Eligible) => EnrichPlan::Will,
        Ok(enrich::Assessment::Skip(r)) => EnrichPlan::Skip {
            reason: r.code().into(),
        },
        Err(_) => EnrichPlan::Skip {
            reason: "unreadable".into(),
        },
    }
}

/// Titles before a person's name (`Hr. Jane Doe`), ignored when
/// comparing word sets.
const HONORIFICS: [&str; 14] = [
    "mr", "mrs", "ms", "mx", "dr", "prof", "hr", "herr", "frau", "fr", "mag", "ing", "dipl", "m",
];

/// Is `name` one of my company names (`mine`)? Company normalization (legal
/// suffixes, case, punctuation ignored). `name` may list several parties
/// (`Spqrk GmbH, Jane Doe`): the whole text and each part split at
/// `,` `;` `/` or a line break count. A part matches one of my names when
/// it normalizes the same, is a close spelling (similarity ≥
/// [`harmonize::AUTO_ALIAS_THRESHOLD`]), or has the same words in another
/// order, titles aside (`Hr. Doe Jane`). Extra words never match:
/// `Acme Services North` is not `Acme Services`.
pub(super) fn is_my_company(name: &str, mine: &[String]) -> bool {
    fn words(n: &str) -> Vec<String> {
        let mut w: Vec<String> = n
            .split_whitespace()
            .map(|t| t.trim_end_matches('.').to_string())
            .filter(|t| !t.is_empty() && !HONORIFICS.contains(&t.as_str()))
            .collect();
        w.sort();
        w
    }
    let mine: Vec<(String, Vec<String>)> = mine
        .iter()
        .map(|m| harmonize::normalize_company(m))
        .filter(|m| !m.is_empty())
        .map(|m| {
            let w = words(&m);
            (m, w)
        })
        .collect();
    std::iter::once(name)
        .chain(name.split([',', ';', '/', '\n']))
        .map(harmonize::normalize_company)
        .filter(|p| !p.is_empty())
        .any(|part| {
            let pw = words(&part);
            mine.iter().any(|(m, mw)| {
                part == *m
                    || harmonize::similarity(&part, m) >= harmonize::AUTO_ALIAS_THRESHOLD
                    || (!mw.is_empty() && pw == *mw)
            })
        })
}

/// Apply a profile [`profiles::Direction`]: when the model returned the
/// incoming or outgoing value, re-derive it from who issued / received the
/// document (`mine` = `company.names`). A document from another issuer with
/// no recipient printed (a receipt) is incoming. Returns a
/// `direction_uncertain` warning when it stays unclear (the model's value is
/// kept).
pub fn derive_direction(
    d: &profiles::Direction,
    fields: &mut Map<String, Value>,
    mine: &[String],
) -> Option<String> {
    let get = |k: &str| {
        fields
            .get(k)
            .and_then(Value::as_str)
            .unwrap_or("")
            .trim()
            .to_string()
    };
    if mine.is_empty() {
        return None;
    }
    let company = mine.join(", ");
    let current = get(&d.field);
    let (issuer, recipient) = (get(&d.issuer), get(&d.recipient));
    let (me_issuer, me_recipient) = (
        is_my_company(&issuer, mine),
        is_my_company(&recipient, mine),
    );
    // Counterparty: the model's answer unless it is empty or my own company;
    // then the side that is not me, without its legal form (the field asks
    // for none, issuer/recipient are as printed).
    if let Some(cp) = &d.counterparty {
        let answer = get(cp);
        let answer_mine = is_my_company(&answer, mine);
        // Neither side is me: a letter or receipt names its issuer.
        let other = match (me_issuer, me_recipient) {
            (true, false) => Some(&recipient),
            (false, true) => Some(&issuer),
            (false, false) if answer.is_empty() => Some(&issuer),
            _ => None,
        };
        if answer.is_empty() || answer_mine {
            match other.filter(|o| !o.is_empty()) {
                Some(o) => {
                    let name = harmonize::strip_legal_form(o);
                    fields.insert(cp.clone(), Value::String(name));
                }
                None if answer_mine => {
                    return Some(format!(
                        "direction_uncertain: the model named {company:?} (your own company) as the counterparty and issuer/recipient do not resolve it (issuer {issuer:?}, recipient {recipient:?}); please review"
                    ));
                }
                None => {}
            }
        }
    }
    if current != d.incoming && current != d.outgoing {
        return None;
    }
    let receipt = !issuer.is_empty() && recipient.is_empty();
    let derived = match (me_issuer, me_recipient) {
        (false, true) => &d.incoming,
        (true, false) => &d.outgoing,
        (false, false) if receipt => &d.incoming,
        _ => {
            return Some(format!(
                "direction_uncertain: cannot tell whether {company:?} issued or received this document (issuer {issuer:?}, recipient {recipient:?}); kept {current:?}, please review"
            ));
        }
    };
    fields.insert(d.field.clone(), Value::String(derived.clone()));
    None
}

/// Apply a profile [`profiles::Amount`]: a non-empty amount becomes
/// `format` with `{currency}`/`{amount}` filled in (spaces collapsed), in
/// the target field. The amount is written with decimal mark `sep` and no
/// grouping ([`amount::normalize`]; kept as printed when it is not one
/// number); `€`/`£` become ISO codes. Returns `currency_missing` when no
/// currency was found.
pub fn derive_amount(
    a: &profiles::Amount,
    fields: &mut Map<String, Value>,
    format: &str,
    sep: &str,
) -> Option<String> {
    let get = |k: &str| {
        fields
            .get(k)
            .and_then(Value::as_str)
            .unwrap_or("")
            .trim()
            .to_string()
    };
    let (printed, currency) = (get(&a.amount), get(&a.currency));
    if printed.is_empty() {
        return None;
    }
    let amount = amount::normalize(&printed, sep, &currency).unwrap_or_else(|| printed.clone());
    let currency = match currency.as_str() {
        "" => amount::currency_in(&printed).unwrap_or("").to_string(),
        c => amount::currency_code(c),
    };
    let text = format
        .replace("{currency}", &currency)
        .replace("{amount}", &amount);
    let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
    fields.insert(a.field.clone(), Value::String(text));
    currency.is_empty().then(|| {
        format!("currency_missing: no currency found for the amount {amount:?}; please review")
    })
}

/// Validated fields + direction warnings of one model answer.
type Interpreted = (Map<String, Value>, Vec<String>);

/// Validate a model answer and derive the direction (warnings separate).
fn interpret(value: &Value, s: &Settings) -> Result<Interpreted> {
    let mut fields = profiles::validate_metadata(&s.profile, value)?;
    let warnings = match &s.profile.direction {
        Some(d) => derive_direction(d, &mut fields, &s.company_names)
            .into_iter()
            .collect(),
        None => Vec::new(),
    };
    Ok((fields, warnings))
}

/// A profile with direction logic found no counterparty (empty field).
fn counterparty_missing(
    d: &profiles::Direction,
    s: &Settings,
    fields: &Map<String, Value>,
) -> bool {
    d.counterparty
        .as_deref()
        .or(s.profile.harmonize_field.as_deref())
        .is_some_and(|f| {
            fields
                .get(f)
                .and_then(Value::as_str)
                .unwrap_or("")
                .trim()
                .is_empty()
        })
}

/// Everything except the collision-aware target.
fn analyze(path: &Path, ctx: &Ctx<'_>) -> PlanItem {
    let s = ctx.settings;
    let mut item = new_item(path);
    match std::fs::read(path) {
        Ok(bytes) => item.source_sha256 = sha256_hex(&bytes),
        Err(e) => return fail(item, ErrorInfo::from_error(&Error::io(path, e))),
    }
    let ex = match extract::extract_with(path, &ctx.extract) {
        Ok(ex) => ex,
        Err(e) => return fail(item, ErrorInfo::from_error(&e)),
    };
    item.warnings = ex.warnings.clone();
    item.tier = Some(ex.tier);
    item.quality = Some(ex.quality);
    item.page_quality = ex.pages.iter().map(PageQuality::of).collect();
    item.pages = ex.page_texts();
    item.partial = ex.page_count > ex.pages_used;
    let text = ex.combined_text();
    let Some(req) = ExtractRequest::document(
        &s.profile,
        &s.prompt_extension,
        &text,
        ex.page_images.clone(),
    ) else {
        return fail(
            item,
            ErrorInfo::new(
                "no_content",
                "No content extracted",
                Some("The document has no usable text. For PDFs and images try --ocr or --vision."),
            ),
        );
    };
    let resp = match providers::extract(&req, &ctx.provider) {
        Ok(r) => r,
        Err(e) => return fail(item, ErrorInfo::from_error(&e)),
    };
    item.model = Some(resp.model.clone());
    let (mut fields, direction_warnings) = match interpret(&resp.value, s) {
        Ok(r) => r,
        Err(e) => return fail(item, ErrorInfo::from_error(&e)),
    };
    if let Some(d) = &s.profile.direction
        && counterparty_missing(d, s, &fields)
    {
        item.warnings.push(
            "counterparty_missing: no counterparty company found (printed only in a logo or image?); please review"
                .into(),
        );
    }
    item.warnings.extend(direction_warnings);
    if let Some(a) = &s.profile.amount {
        item.warnings.extend(derive_amount(
            a,
            &mut fields,
            &s.amount_format,
            &s.decimal_separator,
        ));
    }
    let mut named = fields.clone();
    if let Some(hf) = &s.profile.harmonize_field {
        let raw = fields.get(hf).and_then(Value::as_str).unwrap_or("");
        // Company names are named without their legal form (the prompt asks
        // for that; models sometimes keep `Limited`/`GmbH`).
        let raw = match ctx.db.kind() {
            harmonize::NameKind::Company => harmonize::strip_legal_form(raw),
            harmonize::NameKind::Generic => raw.to_string(),
        };
        let Harmonized {
            company,
            learn,
            evidence,
            warnings,
        } = harmonize_name(&raw, ctx);
        item.warnings.extend(warnings);
        item.learn = learn;
        item.company_match = evidence;
        named.insert(hf.clone(), Value::String(company.clone()));
        item.company = (!company.is_empty()).then_some(company);
    }
    item.date = fields
        .get("document_date")
        .and_then(Value::as_str)
        .and_then(dates::parse_date)
        .map(|d| d.format("%Y-%m-%d").to_string());
    item.fields = fields;
    let ext = format::extension_of(path)
        .or_else(|| FileFormat::from_path(path).map(|f| f.extension().to_string()))
        .unwrap_or_else(|| "pdf".to_string());
    item.proposed_name = Some(naming::render_filename_with_ext(
        &s.profile,
        &named,
        &s.date_format,
        &ext,
    ));
    item.enrich = assess_enrich(path, s.enrich_enabled);
    item.status = PlanStatus::Rename;
    item
}

/// Any directory entry (incl. a dangling symlink) or an unreadable one.
fn occupied(p: &Path) -> bool {
    !matches!(std::fs::symlink_metadata(p), Err(e) if e.kind() == std::io::ErrorKind::NotFound)
}

/// Reservation key: canonical directory + file name, case-folded where the
/// filesystem is usually case-insensitive (Windows, macOS).
fn reservation_key(p: &Path) -> String {
    let dir = p.parent().unwrap_or(Path::new(""));
    let dir = std::fs::canonicalize(dir).unwrap_or_else(|_| dir.to_path_buf());
    let name = p
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    let name = if cfg!(any(windows, target_vendor = "apple")) {
        harmonize::casefold(&name)
    } else {
        name
    };
    format!("{}\u{0}{name}", dir.display())
}

/// Collision-aware target (sequential, collection order).
fn finalize(mut item: PlanItem, reserved: &mut HashSet<String>) -> PlanItem {
    if item.error.is_some() || item.status == PlanStatus::Cancelled {
        return item;
    }
    let name = item.proposed_name.clone().unwrap_or_default();
    let taken = |p: &Path| occupied(p) || reserved.contains(&reservation_key(p));
    match naming::plan_target(&item.source, &name, &[], taken) {
        Target::Unchanged => {
            item.status = PlanStatus::Unchanged;
            // The kept name (may carry a `_(n)` suffix from an earlier run).
            item.proposed_name = item
                .source
                .file_name()
                .map(|n| n.to_string_lossy().into_owned());
            item.target = Some(item.source.clone());
        }
        Target::Path(p) => {
            item.status = PlanStatus::Rename;
            item.proposed_name = p.file_name().map(|n| n.to_string_lossy().into_owned());
            reserved.insert(reservation_key(&p));
            item.target = Some(p);
        }
    }
    item
}

fn run_parallel<T: Send>(
    files: &[PathBuf],
    jobs: usize,
    f: impl Fn(usize, &Path) -> T + Sync,
) -> Vec<T> {
    let jobs = jobs.clamp(1, files.len().max(1));
    let next = AtomicUsize::new(0);
    let slots: Vec<Mutex<Option<T>>> = files.iter().map(|_| Mutex::new(None)).collect();
    std::thread::scope(|scope| {
        for _ in 0..jobs {
            scope.spawn(|| {
                loop {
                    let i = next.fetch_add(1, Ordering::SeqCst);
                    let Some(path) = files.get(i) else { break };
                    let out = f(i, path);
                    *slots[i].lock().unwrap_or_else(|p| p.into_inner()) = Some(out);
                }
            });
        }
    });
    slots
        .into_iter()
        .map(|m| {
            m.into_inner()
                .unwrap_or_else(|p| p.into_inner())
                .expect("every slot is filled")
        })
        .collect()
}

/// Analyze `paths` and build a plan. Changes no files. Errors only for
/// whole-run problems (no PDFs, unreadable name list).
pub fn plan_files(
    paths: &[PathBuf],
    settings: &Settings,
    opts: &PlanOptions,
    progress: Progress<'_>,
) -> Result<Plan> {
    settings.require_provider()?;
    // A typo is not an empty inbox: name the missing path (no_files/4 is only
    // for existing folders without PDFs).
    if let Some(p) = paths.iter().find(|p| std::fs::symlink_metadata(p).is_err()) {
        return Err(Error::Usage {
            message: format!("not found: {}", p.display()),
            hint: Some("Check the path (quote names with spaces).".into()),
        });
    }
    let collected = collect_files(paths, opts.recursive);
    if collected.files.is_empty() {
        return Err(Error::NoFiles {
            message: "No supported files found in the given paths".into(),
            hint: Some(format!(
                "Pass files or folders with {}; add -r to include subfolders.",
                format::supported_summary()
            )),
        });
    }
    let field = settings.profile.harmonize_field.as_deref().unwrap_or("");
    let db = match (&opts.name_lists_dir, field) {
        (Some(dir), f) if !f.is_empty() => {
            harmonize::load_db(&crate::config::name_list_in(dir, f), f)?
        }
        _ => NameDb::empty(field),
    };
    let env = |name: &str| {
        std::env::var(name)
            .ok()
            .or_else(|| opts.env.get(name).cloned())
    };
    let mut extract_cfg = ExtractConfig::from_settings(settings);
    extract_cfg.models_dir.clone_from(&opts.models_dir);
    let ctx = Ctx {
        settings,
        extract: extract_cfg,
        provider: ProviderSettings::from_settings(settings),
        decider: DeciderSettings::from_settings(settings, &env),
        db: &db,
    };
    let total = collected.files.len();
    progress(&Event::PlanStarted { total });
    let cancelled = || {
        opts.cancel
            .as_ref()
            .is_some_and(|c| c.load(Ordering::SeqCst))
    };
    let analyzed = run_parallel(&collected.files, opts.jobs, |i, path| {
        if cancelled() {
            let mut item = new_item(path);
            item.status = PlanStatus::Cancelled;
            item.enrich = EnrichPlan::Skip {
                reason: "cancelled".into(),
            };
            return item;
        }
        progress(&Event::FileStarted {
            index: i + 1,
            total,
            source: path.to_path_buf(),
        });
        let item = analyze(path, &ctx);
        progress(&Event::FileAnalyzed {
            index: i + 1,
            total,
            source: path.to_path_buf(),
            proposed_name: item.proposed_name.clone(),
            error: item.error.clone(),
        });
        item
    });
    let mut reserved = HashSet::new();
    let items: Vec<PlanItem> = analyzed
        .into_iter()
        .map(|it| finalize(it, &mut reserved))
        .collect();
    let count = |st: PlanStatus| items.iter().filter(|i| i.status == st).count();
    Ok(Plan {
        schema_version: SCHEMA_VERSION,
        created: Utc::now().to_rfc3339_opts(SecondsFormat::Secs, true),
        profile: settings.profile_id.clone(),
        provider: settings.ai.provider.id().into(),
        model: settings.ai.model.clone(),
        privacy: match settings.privacy {
            crate::config::Privacy::Cloud => "cloud".into(),
            crate::config::Privacy::Offline => "offline".into(),
        },
        warnings: collected.warnings,
        summary: PlanSummary {
            total,
            rename: count(PlanStatus::Rename),
            unchanged: count(PlanStatus::Unchanged),
            failed: count(PlanStatus::Failed),
            cancelled: count(PlanStatus::Cancelled),
        },
        items,
    })
}
