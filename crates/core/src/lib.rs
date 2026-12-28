//! ULTRON core engine: document extraction, naming, enrichment and pipeline
//! logic shared by the command-line and desktop applications.

pub mod amount;
pub mod config;
pub mod config_edit;
pub mod dates;
pub mod enrich;
pub mod error;
pub mod extract;
pub mod format;
pub mod fsx;
pub mod harmonize;
pub mod journal;
pub mod naming;
pub mod ocr;
pub mod pipeline;
pub mod profiles;
pub mod providers;
mod textutil;

pub use error::{Error, ExitCode, Result};
