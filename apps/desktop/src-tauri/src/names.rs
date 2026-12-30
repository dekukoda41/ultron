//! Name-list ("Companies") commands: list, add, rename, merge and review.

use serde::{Deserialize, Serialize};
use ultron_core::config;
use ultron_core::harmonize::{self, Entry, NameDb};
use ultron_core::{Error, Result as CoreResult};

use crate::error::ApiError;
use crate::settings::config_location;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NamesView {
    pub field: String,
    pub label: String,
    pub file: String,
    pub entries: Vec<Entry>,
}

fn default_field() -> String {
    let loc = config_location();
    config::load(&loc.path)
        .ok()
        .and_then(|loaded| config::settings(&loaded.tree, None).ok())
        .and_then(|settings| settings.profile.harmonize_field)
        .unwrap_or_else(|| "company_name".to_string())
}

fn resolve_field(field: Option<String>) -> CoreResult<String> {
    let field = field
        .filter(|f| !f.trim().is_empty())
        .unwrap_or_else(default_field);
    if !harmonize::is_field_id(&field) {
        return Err(Error::Usage {
            message: format!("Invalid name-list field: {field:?}"),
            hint: Some("Use a lowercase field id such as company_name.".into()),
        });
    }
    Ok(field)
}

fn read_view(field: &str) -> CoreResult<NamesView> {
    let loc = config_location();
    let file = config::name_list_path(&loc.path, field);
    let db = if file.is_file() {
        harmonize::load_db(&file, field)?
    } else {
        NameDb::empty(field)
    };
    Ok(NamesView {
        field: field.to_string(),
        label: harmonize::field_label(field).0,
        file: file.display().to_string(),
        entries: db.entries,
    })
}

#[tauri::command]
pub async fn list_names(field: Option<String>) -> std::result::Result<NamesView, ApiError> {
    tauri::async_runtime::spawn_blocking(move || {
        let field = resolve_field(field).map_err(ApiError::from)?;
        read_view(&field).map_err(ApiError::from)
    })
    .await
    .map_err(|e| ApiError::new("task_error", e.to_string()))?
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddNameRequest {
    pub field: Option<String>,
    pub name: String,
    #[serde(default)]
    pub aliases: Vec<String>,
}

#[tauri::command]
pub fn add_name(request: AddNameRequest) -> std::result::Result<NamesView, ApiError> {
    let field = resolve_field(request.field).map_err(ApiError::from)?;
    let path = config::name_list_path(&config_location().path, &field);
    harmonize::update_db(&path, &field, |db| {
        harmonize::add_user(db, &request.name, &request.aliases)
    })
    .map_err(ApiError::from)?;
    read_view(&field).map_err(ApiError::from)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenameNameRequest {
    pub field: Option<String>,
    pub old: String,
    pub new: String,
}

#[tauri::command]
pub fn rename_name(request: RenameNameRequest) -> std::result::Result<NamesView, ApiError> {
    let field = resolve_field(request.field).map_err(ApiError::from)?;
    let path = config::name_list_path(&config_location().path, &field);
    harmonize::update_db(&path, &field, |db| {
        harmonize::rename(db, &request.old, &request.new)
    })
    .map_err(ApiError::from)?;
    read_view(&field).map_err(ApiError::from)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MergeNameRequest {
    pub field: Option<String>,
    pub from: String,
    pub into: String,
}

#[tauri::command]
pub fn merge_name(request: MergeNameRequest) -> std::result::Result<NamesView, ApiError> {
    let field = resolve_field(request.field).map_err(ApiError::from)?;
    let path = config::name_list_path(&config_location().path, &field);
    harmonize::update_db(&path, &field, |db| {
        harmonize::merge(db, &request.from, &request.into)
    })
    .map_err(ApiError::from)?;
    read_view(&field).map_err(ApiError::from)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReviewRequest {
    pub field: Option<String>,
    #[serde(default)]
    pub names: Vec<String>,
    #[serde(default)]
    pub all: bool,
}

#[tauri::command]
pub fn accept_review(request: ReviewRequest) -> std::result::Result<NamesView, ApiError> {
    let field = resolve_field(request.field).map_err(ApiError::from)?;
    let path = config::name_list_path(&config_location().path, &field);
    harmonize::update_db(&path, &field, |db| {
        let names: Vec<String> = if request.all {
            db.entries
                .iter()
                .filter(|e| e.review)
                .map(|e| e.canonical.clone())
                .collect()
        } else {
            request.names.clone()
        };
        for n in &names {
            harmonize::set_review(db, n, false)?;
        }
        Ok(())
    })
    .map_err(ApiError::from)?;
    read_view(&field).map_err(ApiError::from)
}
