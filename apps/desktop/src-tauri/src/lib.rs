//! ULTRON desktop backend: Tauri commands over `ultron_core`.
//!
//! Long-running operations (planning, applying, undo, OCR downloads, provider
//! tests) run on blocking worker threads via `spawn_blocking` because the
//! provider HTTP client is `reqwest::blocking` and must never run inside the
//! async runtime.

mod error;
mod history;
mod names;
mod settings;
mod state;
mod workspace;

use state::AppState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            settings::app_info,
            settings::get_config,
            settings::save_config,
            settings::provider_catalog,
            settings::discover_models,
            settings::test_connection,
            settings::ocr_status,
            settings::fetch_ocr_models,
            settings::import_ocr_models,
            workspace::plan_documents,
            workspace::cancel_operation,
            workspace::apply_plan,
            workspace::preview_file,
            workspace::current_config,
            history::list_history,
            history::undo_operation,
            names::list_names,
            names::add_name,
            names::rename_name,
            names::merge_name,
            names::accept_review,
        ])
        .run(tauri::generate_context!())
        .expect("error while running ULTRON");
}
