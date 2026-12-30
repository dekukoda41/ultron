//! Undo history commands backed by the core journal.

use chrono::Utc;
use tauri::State;
use ultron_core::Result as CoreResult;
use ultron_core::journal::{self, BatchSummary, UndoReport, UndoTarget};

use crate::error::ApiError;
use crate::state::AppState;

fn journal_path() -> std::result::Result<std::path::PathBuf, ApiError> {
    journal::default_journal_path()
        .ok_or_else(|| ApiError::new("no_data_dir", "No application data directory is available."))
}

#[tauri::command]
pub async fn list_history() -> std::result::Result<Vec<BatchSummary>, ApiError> {
    tauri::async_runtime::spawn_blocking(list_history_sync)
        .await
        .map_err(|e| ApiError::new("task_error", e.to_string()))?
}

fn list_history_sync() -> std::result::Result<Vec<BatchSummary>, ApiError> {
    let path = journal_path()?;
    if !path.is_file() {
        return Ok(Vec::new());
    }
    let journal = journal::read_journal(&path).map_err(ApiError::from)?;
    let mut batches = journal::list_batches(&journal);
    // Newest first for the history screen.
    batches.reverse();
    Ok(batches)
}

#[tauri::command]
pub async fn undo_operation(
    state: State<'_, AppState>,
    batch_id: Option<String>,
    #[allow(non_snake_case)] all: Option<bool>,
) -> std::result::Result<UndoReport, ApiError> {
    let _busy = state
        .try_busy()
        .ok_or_else(|| ApiError::new("busy", "Another operation is still running."))?;
    let all = all.unwrap_or(false);
    tauri::async_runtime::spawn_blocking(move || -> CoreResult<UndoReport> {
        let path = journal::default_journal_path()
            .ok_or_else(|| ultron_core::Error::General("No application data directory".into()))?;
        if !path.is_file() {
            return Err(ultron_core::Error::General(
                "There is nothing to undo yet.".into(),
            ));
        }
        let target = if all {
            UndoTarget::All
        } else if let Some(id) = batch_id {
            UndoTarget::Batch(id)
        } else {
            UndoTarget::Last
        };
        journal::undo_at(&path, &target, Utc::now())
    })
    .await
    .map_err(|e| ApiError::new("task_error", e.to_string()))?
    .map_err(ApiError::from)
}
