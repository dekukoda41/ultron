//! Workspace commands: analyzing documents, applying a plan, previews.

use std::path::PathBuf;
use std::sync::Arc;
use std::sync::atomic::AtomicBool;

use base64::Engine as _;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, State};
use ultron_core::config::{self, Toggle};
use ultron_core::extract::{self, ExtractConfig};
use ultron_core::pipeline::{self, ApplyOptions, ApplyReport, Event, Plan, PlanOptions};
use ultron_core::{Error, Result as CoreResult};

use crate::error::ApiError;
use crate::settings::{load_config_view, load_settings};
use crate::state::AppState;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanRequest {
    pub paths: Vec<String>,
    #[serde(default)]
    pub recursive: bool,
    pub profile: Option<String>,
}

#[tauri::command]
pub async fn plan_documents(
    app: AppHandle,
    state: State<'_, AppState>,
    request: PlanRequest,
) -> std::result::Result<Plan, ApiError> {
    let _busy = state
        .try_busy()
        .ok_or_else(|| ApiError::new("busy", "Another operation is still running."))?;
    if request.paths.is_empty() {
        return Err(ApiError::new("no_paths", "Choose files or a folder first."));
    }
    let paths: Vec<PathBuf> = request
        .paths
        .iter()
        .map(|p| PathBuf::from(p.trim().trim_matches('"')))
        .filter(|p| !p.as_os_str().is_empty())
        .collect();
    if paths.is_empty() {
        return Err(ApiError::new("no_paths", "Choose files or a folder first."));
    }
    let cancel = Arc::new(AtomicBool::new(false));
    state.set_cancel(Some(cancel.clone()));
    let profile = request.profile.clone();
    let recursive = request.recursive;

    let handle = app.clone();
    let result = tauri::async_runtime::spawn_blocking(move || -> CoreResult<Plan> {
        let (loc, settings, _tree) = load_settings(profile.as_deref())?;
        let env = config::read_dotenv(&loc.path);
        let opts = PlanOptions {
            recursive,
            jobs: pipeline::default_jobs(),
            name_lists_dir: Some(ultron_core::config::name_lists_dir(&loc.path)),
            models_dir: ultron_core::ocr::models::default_root(),
            env,
            cancel: Some(cancel.clone()),
        };
        let progress = |ev: &Event| {
            let _ = handle.emit("plan-progress", ev);
        };
        pipeline::plan_files(&paths, &settings, &opts, &progress)
    })
    .await;
    state.set_cancel(None);
    result
        .map_err(|e| ApiError::new("task_error", e.to_string()))?
        .map_err(ApiError::from)
}

#[tauri::command]
pub fn cancel_operation(state: State<'_, AppState>) {
    state.cancel();
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApplyRequest {
    pub plan: Plan,
    #[serde(default)]
    pub no_enrich: bool,
    #[serde(default)]
    pub no_learn: bool,
}

#[tauri::command]
pub async fn apply_plan(
    app: AppHandle,
    state: State<'_, AppState>,
    request: ApplyRequest,
) -> std::result::Result<ApplyReport, ApiError> {
    let _busy = state
        .try_busy()
        .ok_or_else(|| ApiError::new("busy", "Another operation is still running."))?;
    let cancel = Arc::new(AtomicBool::new(false));
    state.set_cancel(Some(cancel.clone()));
    let handle = app.clone();
    let result = tauri::async_runtime::spawn_blocking(move || -> CoreResult<ApplyReport> {
        // Apply with the same profile the user planned with, even if settings
        // changed while they were reviewing the proposed names.
        let (loc, mut settings, _tree) = load_settings(Some(&request.plan.profile))?;
        if request.no_enrich {
            settings.enrich_enabled = false;
        }
        if request.no_learn {
            settings.auto_learn = false;
        }
        let journal_path = ultron_core::journal::default_journal_path()
            .ok_or_else(|| Error::General("No data directory for the undo journal".into()))?;
        if let Some(parent) = journal_path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| Error::io(parent, e))?;
        }
        let opts = ApplyOptions {
            journal_path,
            name_lists_dir: Some(ultron_core::config::name_lists_dir(&loc.path)),
            source: "gui".into(),
            cancel: Some(cancel.clone()),
        };
        let progress = |ev: &Event| {
            let _ = handle.emit("apply-progress", ev);
        };
        pipeline::apply_plan(&request.plan, &settings, &opts, &progress)
    })
    .await;
    state.set_cancel(None);
    result
        .map_err(|e| ApiError::new("task_error", e.to_string()))?
        .map_err(ApiError::from)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewRequest {
    pub path: String,
    pub max_pages: Option<usize>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewPage {
    /// `image` or `text`.
    pub kind: String,
    pub data_url: Option<String>,
    pub text: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewData {
    pub path: String,
    pub format: String,
    pub name: String,
    pub pages: Vec<PreviewPage>,
    pub truncated: bool,
    pub note: Option<String>,
}

fn mime_for(ext: &str) -> &'static str {
    match ext {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "bmp" => "image/bmp",
        "tif" | "tiff" => "image/tiff",
        _ => "application/octet-stream",
    }
}

fn data_url(mime: &str, bytes: &[u8]) -> String {
    let b64 = base64::engine::general_purpose::STANDARD.encode(bytes);
    format!("data:{mime};base64,{b64}")
}

#[tauri::command]
pub async fn preview_file(request: PreviewRequest) -> std::result::Result<PreviewData, ApiError> {
    tauri::async_runtime::spawn_blocking(move || -> CoreResult<PreviewData> {
        let path = PathBuf::from(&request.path);
        let format =
            ultron_core::format::FileFormat::from_path(&path).ok_or_else(|| Error::Extract {
                code: "unsupported_format",
                message: format!("Unsupported file type: {}", path.display()),
                hint: None,
            })?;
        let name = path
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default();
        let max_pages = request.max_pages.unwrap_or(4).clamp(1, 20);
        let mut pages = Vec::new();
        let mut truncated = false;
        let mut note = None;
        match format {
            ultron_core::format::FileFormat::Pdf => {
                let bytes = std::fs::read(&path).map_err(|e| Error::io(&path, e))?;
                let rendered = extract::pdfium::with_pdfium(
                    |pdf| -> std::result::Result<(Vec<Vec<u8>>, usize), String> {
                        let doc = pdf
                            .load_pdf_from_byte_slice(&bytes, None)
                            .map_err(|e| e.to_string())?;
                        let count = doc.pages().len().max(0) as usize;
                        let mut out = Vec::new();
                        for page in doc.pages().iter().take(max_pages) {
                            let img = extract::render::render_page(&page, 1.6)
                                .map_err(|e| e.to_string())?;
                            let png =
                                extract::render::encode_png(&img).map_err(|e| e.to_string())?;
                            out.push(png);
                        }
                        Ok((out, count))
                    },
                );
                match rendered {
                    Ok(Ok((images, count))) => {
                        truncated = count > images.len();
                        for png in images {
                            pages.push(PreviewPage {
                                kind: "image".into(),
                                data_url: Some(data_url("image/png", &png)),
                                text: None,
                            });
                        }
                    }
                    Ok(Err(e)) => {
                        return Err(Error::Extract {
                            code: "pdf_preview_failed",
                            message: format!("Could not render the PDF: {e}"),
                            hint: None,
                        });
                    }
                    Err(e) => {
                        // PDFium missing: still show the extracted text.
                        note = Some(format!("Preview rendered as text ({e})."));
                        let cfg = ExtractConfig {
                            ocr: Toggle::Off,
                            vision: Toggle::Off,
                            ..ExtractConfig::default()
                        };
                        let ex = extract::extract_with(&path, &cfg).unwrap_or_else(|_| {
                            use ultron_core::extract::{Extraction, Tier};
                            Extraction {
                                text: String::new(),
                                ocr_text: String::new(),
                                tier: Tier::Text,
                                quality: 0.0,
                                page_count: 0,
                                pages_used: 0,
                                pages: Vec::new(),
                                page_images: Vec::new(),
                                sources: Vec::new(),
                                warnings: Vec::new(),
                            }
                        });
                        truncated = ex.page_count > ex.pages_used;
                        for text in ex.page_texts() {
                            pages.push(PreviewPage {
                                kind: "text".into(),
                                data_url: None,
                                text: Some(text),
                            });
                        }
                    }
                }
            }
            ultron_core::format::FileFormat::Image => {
                let bytes = std::fs::read(&path).map_err(|e| Error::io(&path, e))?;
                let ext = ultron_core::format::extension_of(&path).unwrap_or_else(|| "png".into());
                pages.push(PreviewPage {
                    kind: "image".into(),
                    data_url: Some(data_url(mime_for(&ext), &bytes)),
                    text: None,
                });
            }
            ultron_core::format::FileFormat::Docx | ultron_core::format::FileFormat::Xlsx => {
                let cfg = ExtractConfig {
                    ocr: Toggle::Off,
                    vision: Toggle::Off,
                    ..ExtractConfig::default()
                };
                let ex = extract::extract_with(&path, &cfg)?;
                pages.push(PreviewPage {
                    kind: "text".into(),
                    data_url: None,
                    text: Some(ex.text.clone()),
                });
            }
        }
        Ok(PreviewData {
            path: request.path,
            format: format.id().to_string(),
            name,
            pages,
            truncated,
            note,
        })
    })
    .await
    .map_err(|e| ApiError::new("task_error", e.to_string()))?
    .map_err(ApiError::from)
}

/// Re-read the configuration view; exposed so the frontend can refresh after
/// an operation changed learned names or config.
#[tauri::command]
pub fn current_config() -> std::result::Result<crate::settings::ConfigView, ApiError> {
    load_config_view().map_err(ApiError::from)
}
