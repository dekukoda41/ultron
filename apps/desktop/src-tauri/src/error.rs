//! Error type shared by all Tauri commands. Serialized to
//! `{ code, message, hint }` and rendered by the frontend in the active
//! language when the code is known.

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct ApiError {
    pub code: String,
    pub message: String,
    pub hint: Option<String>,
}

impl ApiError {
    pub fn new(code: &str, message: impl Into<String>) -> Self {
        Self {
            code: code.into(),
            message: message.into(),
            hint: None,
        }
    }

}

impl From<ultron_core::Error> for ApiError {
    fn from(e: ultron_core::Error) -> Self {
        Self {
            code: e.code().to_string(),
            message: e.to_string(),
            hint: e.hint().map(str::to_string),
        }
    }
}

impl From<String> for ApiError {
    fn from(message: String) -> Self {
        Self::new("error", message)
    }
}

impl From<&str> for ApiError {
    fn from(message: &str) -> Self {
        Self::new("error", message)
    }
}

impl std::fmt::Display for ApiError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.message)
    }
}

impl std::error::Error for ApiError {}

impl From<std::io::Error> for ApiError {
    fn from(e: std::io::Error) -> Self {
        Self::new("io_error", e.to_string())
    }
}

impl From<serde_json::Error> for ApiError {
    fn from(e: serde_json::Error) -> Self {
        Self::new("json_error", e.to_string())
    }
}
