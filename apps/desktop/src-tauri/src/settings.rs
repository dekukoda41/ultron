//! Configuration, onboarding and provider/OCR management commands.

use std::time::Instant;

use serde::{Deserialize, Serialize};
use serde_json::Value;
use ultron_core::config::{self, ConfigLocation, Level, Overrides};
use ultron_core::config_edit::{self, quoted, quoted_list, set, set_env, write_env};
use ultron_core::ocr;
use ultron_core::pipeline::SCHEMA_VERSION;
use ultron_core::profiles;
use ultron_core::{Error, Result as CoreResult};

use crate::error::ApiError;

pub const APP_VERSION: &str = env!("CARGO_PKG_VERSION");
const STARTER_CONFIG: &str = include_str!("../../../../crates/cli/src/starter-config.yaml");

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub version: String,
    pub config_path: String,
    pub env_path: String,
    pub data_dir: String,
    pub journal_path: String,
    pub name_lists_dir: String,
    pub ocr_engine: bool,
    pub os: String,
    pub arch: String,
}

pub fn config_location() -> ConfigLocation {
    config::discover_config(None)
}

pub fn load_settings(
    profile: Option<&str>,
) -> CoreResult<(ConfigLocation, ultron_core::config::Settings, Value)> {
    let loc = config_location();
    let overrides = Overrides {
        provider: None,
        model: None,
        ocr: None,
        vision: None,
        no_enrich: false,
        no_learn: false,
        offline: false,
    };
    let loaded = config::load_with_overrides(&loc.path, &overrides)?;
    let settings = config::settings(&loaded.tree, profile)?;
    Ok((loc, settings, loaded.tree))
}

#[tauri::command]
pub fn app_info() -> AppInfo {
    let loc = config_location();
    let data_dir = config::app_data_dir().unwrap_or_default();
    AppInfo {
        version: APP_VERSION.to_string(),
        config_path: display_abs(&loc.path),
        env_path: display_abs(&config::env_path(&loc.path)),
        data_dir: data_dir.display().to_string(),
        journal_path: ultron_core::journal::default_journal_path()
            .map(|p| p.display().to_string())
            .unwrap_or_default(),
        name_lists_dir: config::name_lists_dir(&loc.path).display().to_string(),
        ocr_engine: ocr::ENGINE_AVAILABLE,
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
    }
}

fn display_abs(p: &std::path::Path) -> String {
    std::path::absolute(p)
        .unwrap_or_else(|_| p.to_path_buf())
        .display()
        .to_string()
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct IssueView {
    pub field: String,
    pub level: String,
    pub message: String,
    pub hint: Option<String>,
}

impl From<&config::Issue> for IssueView {
    fn from(i: &config::Issue) -> Self {
        Self {
            field: i.field.clone(),
            level: match i.level {
                Level::Error => "error".into(),
                Level::Warning => "warning".into(),
            },
            message: i.message.clone(),
            hint: i.hint.clone(),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileOption {
    pub id: String,
    pub builtin: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConfigView {
    pub version: String,
    pub schema_version: u32,
    pub config_exists: bool,
    pub config_path: String,
    pub env_path: String,
    pub data_dir: String,
    pub name_lists_dir: String,
    pub provider: String,
    pub model: String,
    pub base_url: String,
    pub has_api_key: bool,
    pub api_key_var: Option<String>,
    pub privacy: String,
    pub profile: String,
    pub profiles: Vec<ProfileOption>,
    pub company_names: Vec<String>,
    pub output_language: String,
    pub date_format: String,
    pub amount_format: String,
    pub decimal_separator: String,
    pub enrich_enabled: bool,
    pub auto_learn: bool,
    pub decider: String,
    pub ocr: String,
    pub vision: String,
    pub max_pages: u32,
    pub text_quality_threshold: f64,
    pub ocr_language: String,
    pub ocr_threads: u32,
    pub valid: bool,
    pub ready: bool,
    pub issues: Vec<IssueView>,
    pub provider_issue: Option<IssueView>,
    pub ocr_engine: bool,
}

fn str_at<'a>(v: &'a Value, section: &str, key: &str) -> &'a str {
    v.get(section)
        .and_then(|s| s.get(key))
        .and_then(Value::as_str)
        .unwrap_or("")
}

fn toggle_name(v: &Value, section: &str, key: &str) -> String {
    match v.get(section).and_then(|s| s.get(key)) {
        Some(Value::Bool(true)) => "on".into(),
        Some(Value::Bool(false)) => "off".into(),
        _ => "auto".into(),
    }
}

pub fn load_config_view() -> CoreResult<ConfigView> {
    let loc = config_location();
    let exists = loc.path.is_file();
    let (tree, issues, valid) = if exists {
        match config::load_with_overrides(&loc.path, &Overrides::default()) {
            Ok(loaded) => {
                let v = config::validate_loaded(&loaded, None);
                let issues: Vec<IssueView> = v.issues.iter().map(IssueView::from).collect();
                (loaded.tree, issues, v.valid)
            }
            Err(e) => {
                let issues = vec![IssueView {
                    field: String::new(),
                    level: "error".into(),
                    message: e.to_string(),
                    hint: e.hint().map(str::to_string),
                }];
                (config::defaults(), issues, false)
            }
        }
    } else {
        let issues = vec![IssueView {
            field: String::new(),
            level: "error".into(),
            message: "Configuration has not been created yet.".into(),
            hint: Some("Complete the setup to create it.".into()),
        }];
        (config::defaults(), issues, false)
    };

    let parsed = config::settings(&tree, None).ok();
    let provider = parsed
        .as_ref()
        .map(|s| s.ai.provider.id().to_string())
        .unwrap_or_else(|| str_at(&tree, "ai", "provider").to_string());
    let model = parsed
        .as_ref()
        .map(|s| s.ai.model.clone())
        .unwrap_or_else(|| str_at(&tree, "ai", "model").to_string());
    let base_url = str_at(&tree, "ai", "base_url").to_string();
    let has_api_key = parsed
        .as_ref()
        .map(|s| !s.ai.api_key.trim().is_empty())
        .unwrap_or_else(|| {
            let raw = str_at(&tree, "ai", "api_key");
            !raw.trim().is_empty() && !raw.contains("${")
        });
    let privacy = tree.get("privacy").and_then(Value::as_str).unwrap_or("").to_string();
    let profile = tree.get("profile").and_then(Value::as_str).unwrap_or("").to_string();
    let company_names = config::company_names(&tree);
    let output_language = str_at(&tree, "output", "language").to_string();
    let date_format = str_at(&tree, "output", "date_format").to_string();
    let amount_format = str_at(&tree, "output", "amount_format").to_string();
    let decimal_separator = str_at(&tree, "output", "decimal_separator").to_string();
    let enrich_enabled = tree
        .get("enrich")
        .and_then(|e| e.get("enabled"))
        .and_then(Value::as_bool)
        .unwrap_or(true);
    let auto_learn = tree
        .get("harmonization")
        .and_then(|h| h.get("auto_learn"))
        .and_then(Value::as_bool)
        .unwrap_or(true);
    let decider = str_at(&tree, "harmonization", "decider").to_string();
    let ocr_toggle = toggle_name(&tree, "pdf", "ocr");
    let vision_toggle = toggle_name(&tree, "pdf", "vision");
    let max_pages = tree
        .get("pdf")
        .and_then(|p| p.get("max_pages"))
        .and_then(Value::as_u64)
        .unwrap_or(3) as u32;
    let threshold = tree
        .get("pdf")
        .and_then(|p| p.get("text_quality_threshold"))
        .and_then(Value::as_f64)
        .unwrap_or(0.8);
    let ocr_language = str_at(&tree, "ocr", "language").to_string();
    let ocr_threads = tree
        .get("ocr")
        .and_then(|o| o.get("threads"))
        .and_then(Value::as_u64)
        .unwrap_or(4) as u32;

    let profile_ids: Vec<String> = profiles::resolve_profiles(&tree)
        .map(|m| m.keys().cloned().collect())
        .unwrap_or_else(|_| profiles::BUILTIN_IDS.iter().map(|s| s.to_string()).collect());
    let profiles = profile_ids
        .into_iter()
        .map(|id| ProfileOption {
            builtin: profiles::BUILTIN_IDS.contains(&id.as_str()),
            id,
        })
        .collect();

    let provider_issue = issues
        .iter()
        .find(|i| {
            i.level == "error"
                && (i.field.starts_with("ai.")
                    || i.field == "privacy"
                    || i.field.starts_with("harmonization.decider"))
        })
        .cloned();
    let ready = valid && provider_issue.is_none() && has_api_key_or_offline(&tree, &provider);

    let api_key_var = config::default_key_var(&provider).map(str::to_string);
    Ok(ConfigView {
        version: APP_VERSION.to_string(),
        schema_version: SCHEMA_VERSION,
        config_exists: exists,
        config_path: display_abs(&loc.path),
        env_path: display_abs(&config::env_path(&loc.path)),
        data_dir: config::app_data_dir()
            .map(|p| p.display().to_string())
            .unwrap_or_default(),
        name_lists_dir: config::name_lists_dir(&loc.path).display().to_string(),
        provider,
        model,
        base_url,
        has_api_key,
        api_key_var,
        privacy,
        profile,
        profiles,
        company_names,
        output_language,
        date_format,
        amount_format,
        decimal_separator,
        enrich_enabled,
        auto_learn,
        decider,
        ocr: ocr_toggle,
        vision: vision_toggle,
        max_pages,
        text_quality_threshold: threshold,
        ocr_language,
        ocr_threads,
        valid,
        ready,
        issues,
        provider_issue,
        ocr_engine: ocr::ENGINE_AVAILABLE,
    })
}

fn has_api_key_or_offline(tree: &Value, provider: &str) -> bool {
    if tree.get("privacy").and_then(Value::as_str) == Some("offline") {
        return true;
    }
    if provider == "ollama" {
        return true;
    }
    let raw = str_at(tree, "ai", "api_key");
    // An unexpanded ${VAR} placeholder means the key is missing: the load
    // step expands variables that exist in the environment or .env.
    !raw.trim().is_empty() && !raw.contains("${")
}

#[tauri::command]
pub fn get_config() -> std::result::Result<ConfigView, ApiError> {
    load_config_view().map_err(ApiError::from)
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ConfigUpdate {
    pub provider: Option<String>,
    pub model: Option<String>,
    pub base_url: Option<String>,
    pub api_key: Option<String>,
    pub privacy: Option<String>,
    pub profile: Option<String>,
    pub company_names: Option<Vec<String>>,
    pub output_language: Option<String>,
    pub date_format: Option<String>,
    pub amount_format: Option<String>,
    pub decimal_separator: Option<String>,
    pub enrich_enabled: Option<bool>,
    pub auto_learn: Option<bool>,
    pub decider: Option<String>,
    pub ocr: Option<String>,
    pub vision: Option<String>,
    pub max_pages: Option<u32>,
    pub text_quality_threshold: Option<f64>,
    pub ocr_language: Option<String>,
    pub ocr_threads: Option<u32>,
}

fn toggle_yaml(value: &str) -> std::result::Result<String, ApiError> {
    match value {
        "on" | "true" => Ok("true".into()),
        "off" | "false" => Ok("false".into()),
        "auto" => Ok("\"auto\"".into()),
        other => Err(ApiError::new(
            "invalid_toggle",
            format!("Invalid toggle value: {other}"),
        )),
    }
}

fn valid_env_var(name: &str) -> bool {
    let mut chars = name.chars();
    chars
        .next()
        .is_some_and(|c| c.is_ascii_alphabetic() || c == '_')
        && chars.all(|c| c.is_ascii_alphanumeric() || c == '_')
}

#[tauri::command]
pub fn save_config(update: ConfigUpdate) -> std::result::Result<ConfigView, ApiError> {
    let loc = config_location();
    let path = loc.path.clone();
    if let Some(parent) = path.parent()
        && !parent.as_os_str().is_empty()
    {
        std::fs::create_dir_all(parent).map_err(|e| ApiError::new("io_error", e.to_string()))?;
    }
    let mut text = if path.is_file() {
        std::fs::read_to_string(&path).map_err(|e| ApiError::new("io_error", e.to_string()))?
    } else {
        STARTER_CONFIG.to_string()
    };
    let env_path = config::env_path(&path);
    let mut env_text = if env_path.is_file() {
        std::fs::read_to_string(&env_path).unwrap_or_default()
    } else {
        String::new()
    };

    let current_provider = config::parse_yaml(&text)
        .ok()
        .map(|v| str_at(&v, "ai", "provider").to_string())
        .unwrap_or_default();

    if let Some(provider) = &update.provider {
        if !config::PROVIDERS.contains(&provider.as_str()) {
            return Err(ApiError::new(
                "invalid_provider",
                format!("Unknown provider: {provider}"),
            ));
        }
        if provider != &current_provider {
            text = set(&text, Some("ai"), "provider", &quoted(provider));
            // A new provider brings its own model and endpoint unless given.
            text = set(&text, Some("ai"), "model", "null");
            text = set(&text, Some("ai"), "base_url", &quoted(""));
            text = set(
                &text,
                Some("ai"),
                "api_key",
                &quoted(&config::default_key_ref(provider)),
            );
        }
    }
    if let Some(model) = update.model.as_deref() {
        let trimmed = model.trim();
        if trimmed.is_empty() {
            text = set(&text, Some("ai"), "model", "null");
        } else {
            text = set(&text, Some("ai"), "model", &quoted(trimmed));
        }
    }
    if let Some(url) = update.base_url.as_deref() {
        text = set(&text, Some("ai"), "base_url", &quoted(url.trim()));
    }
    if let Some(privacy) = update.privacy.as_deref() {
        if !config::PRIVACY_MODES.contains(&privacy) {
            return Err(ApiError::new(
                "invalid_privacy",
                format!("Unknown privacy mode: {privacy}"),
            ));
        }
        text = set(&text, None, "privacy", &quoted(privacy));
    }
    if let Some(profile) = update.profile.as_deref() {
        text = set(&text, None, "profile", &quoted(profile.trim()));
    }
    if let Some(names) = &update.company_names {
        let cleaned: Vec<String> = names
            .iter()
            .map(|n| n.trim().to_string())
            .filter(|n| !n.is_empty())
            .collect();
        text = set(&text, Some("company"), "names", &quoted_list(&cleaned));
    }
    if let Some(lang) = update.output_language.as_deref() {
        text = set(&text, Some("output"), "language", &quoted(lang));
    }
    if let Some(fmt) = update.date_format.as_deref() {
        text = set(&text, Some("output"), "date_format", &quoted(fmt));
    }
    if let Some(fmt) = update.amount_format.as_deref() {
        text = set(&text, Some("output"), "amount_format", &quoted(fmt));
    }
    if let Some(sep) = update.decimal_separator.as_deref() {
        if !config::DECIMAL_SEPARATORS.contains(&sep) {
            return Err(ApiError::new(
                "invalid_decimal_separator",
                "The decimal separator must be '.' or ','.",
            ));
        }
        text = set(&text, Some("output"), "decimal_separator", &quoted(sep));
    }
    if let Some(v) = update.enrich_enabled {
        text = set(&text, Some("enrich"), "enabled", if v { "true" } else { "false" });
    }
    if let Some(v) = update.auto_learn {
        text = set(
            &text,
            Some("harmonization"),
            "auto_learn",
            if v { "true" } else { "false" },
        );
    }
    if let Some(decider) = update.decider.as_deref() {
        if !config::DECIDERS.contains(&decider) {
            return Err(ApiError::new(
                "invalid_decider",
                format!("Unknown decider: {decider}"),
            ));
        }
        text = set(&text, Some("harmonization"), "decider", &quoted(decider));
    }
    if let Some(ocr_mode) = update.ocr.as_deref() {
        text = set(&text, Some("pdf"), "ocr", &toggle_yaml(ocr_mode)?);
    }
    if let Some(vision_mode) = update.vision.as_deref() {
        text = set(&text, Some("pdf"), "vision", &toggle_yaml(vision_mode)?);
    }
    if let Some(pages) = update.max_pages {
        if pages == 0 {
            return Err(ApiError::new("invalid_max_pages", "max_pages must be at least 1"));
        }
        text = set(&text, Some("pdf"), "max_pages", &pages.to_string());
    }
    if let Some(thr) = update.text_quality_threshold {
        if !(0.0..=1.0).contains(&thr) || !thr.is_finite() {
            return Err(ApiError::new(
                "invalid_threshold",
                "The text quality threshold must be between 0 and 1.",
            ));
        }
        text = set(
            &text,
            Some("pdf"),
            "text_quality_threshold",
            &format!("{thr:.2}"),
        );
    }
    if let Some(lang) = update.ocr_language.as_deref() {
        text = set(&text, Some("ocr"), "language", &quoted(lang.trim()));
    }
    if let Some(threads) = update.ocr_threads {
        if threads == 0 {
            return Err(ApiError::new("invalid_ocr_threads", "ocr.threads must be at least 1"));
        }
        text = set(&text, Some("ocr"), "threads", &threads.to_string());
    }

    // API keys are stored only in .env (0600), referenced as ${VAR}.
    if let Some(key) = update.api_key.as_deref().map(str::trim)
        && !key.is_empty()
    {
        let provider = update
            .provider
            .as_deref()
            .unwrap_or(if current_provider.is_empty() {
                "openai"
            } else {
                &current_provider
            });
        let var = config::default_key_var(provider).unwrap_or("OLLAMA_API_KEY");
        if !valid_env_var(var) {
            return Err(ApiError::new("invalid_key_var", "Invalid API key variable name"));
        }
        env_text = set_env(&env_text, var, key);
        config_edit::check_env(&env_text)
            .map_err(|e| ApiError::new("invalid_env", format!("Could not store the API key: {e}")))?;
        write_env(&env_path, &env_text)
            .map_err(|e| ApiError::new("io_error", format!("Could not write .env: {e}")))?;
        text = set(&text, Some("ai"), "api_key", &quoted(&format!("${{{var}}}")));
    }

    write_text_atomic(&path, &text)?;
    load_config_view().map_err(ApiError::from)
}

fn write_text_atomic(path: &std::path::Path, text: &str) -> std::result::Result<(), ApiError> {
    let dir = path.parent().unwrap_or_else(|| std::path::Path::new("."));
    let mut tmp = tempfile::NamedTempFile::new_in(dir)
        .map_err(|e| ApiError::new("io_error", format!("Could not write config: {e}")))?;
    use std::io::Write;
    tmp.write_all(text.as_bytes())
        .and_then(|_| tmp.flush())
        .map_err(|e| ApiError::new("io_error", format!("Could not write config: {e}")))?;
    tmp.persist(path)
        .map_err(|e| ApiError::new("io_error", format!("Could not save config: {}", e.error)))?;
    Ok(())
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TestResult {
    pub ok: bool,
    pub model: String,
    pub latency_ms: u64,
}

#[tauri::command]
pub async fn test_connection() -> std::result::Result<TestResult, ApiError> {
    tauri::async_runtime::spawn_blocking(|| -> CoreResult<TestResult> {
        let (_loc, settings, _tree) = load_settings(None)?;
        settings.require_provider()?;
        let req = ultron_core::providers::ExtractRequest::document(
            &settings.profile,
            &settings.prompt_extension,
            "ULTRON connection test. Return empty values for every field.",
            Vec::new(),
        )
        .ok_or_else(|| Error::General("Could not build the test request".into()))?;
        let started = Instant::now();
        let provider_settings = ultron_core::providers::ProviderSettings::from_settings(&settings);
        let resp = ultron_core::providers::extract(&req, &provider_settings)?;
        Ok(TestResult {
            ok: true,
            model: resp.model,
            latency_ms: started.elapsed().as_millis() as u64,
        })
    })
    .await
    .map_err(|e| ApiError::new("task_error", e.to_string()))?
    .map_err(ApiError::from)
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OcrStatus {
    pub engine_available: bool,
    pub root: Option<String>,
    pub packs: Vec<ocr::models::PackStatus>,
}

pub fn ocr_status_value() -> OcrStatus {
    let root = ocr::models::default_root();
    OcrStatus {
        engine_available: ocr::ENGINE_AVAILABLE,
        root: root.as_ref().map(|p| p.display().to_string()),
        packs: root
            .as_ref()
            .map(|r| ocr::models::list(r))
            .unwrap_or_default(),
    }
}

#[tauri::command]
pub fn ocr_status() -> OcrStatus {
    ocr_status_value()
}

#[tauri::command]
pub async fn fetch_ocr_models(pack: Option<String>) -> std::result::Result<OcrStatus, ApiError> {
    tauri::async_runtime::spawn_blocking(move || -> CoreResult<OcrStatus> {
        let root = ocr::models::default_root()
            .ok_or_else(|| Error::General("No data directory for OCR models".into()))?;
        let id = pack.as_deref().unwrap_or("latin");
        let pack = ocr::pack(id).ok_or_else(|| Error::General(format!("Unknown OCR pack: {id}")))?;
        ocr::models::fetch(&root, pack, &mut |_p| {}, None)?;
        Ok(ocr_status_value())
    })
    .await
    .map_err(|e| ApiError::new("task_error", e.to_string()))?
    .map_err(ApiError::from)
}
