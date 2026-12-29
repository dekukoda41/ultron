//! Portable mode keeps configuration, secrets, journal and models inside the
//! extracted folder instead of the OS profile.

use std::path::Path;

use assert_cmd::Command;
use serde_json::{Value, json};

/// CLI without `--config`, with isolated OS dirs and an explicit portable root.
fn cmd(base: &Path, root: &Path, extra: &[(&str, &str)]) -> Command {
    let mut c = Command::cargo_bin("ultron").unwrap();
    c.env_remove("ULTRON_CONFIG")
        .env_remove("ULTRON_DATA_DIR")
        .env_remove("ULTRON_MODELS_DIR")
        .env_remove("ULTRON_PDFIUM_DIR")
        .env("HOME", base.join("home"))
        .env("XDG_CONFIG_HOME", base.join("os-config"))
        .env("XDG_DATA_HOME", base.join("os-data"))
        .env("ULTRON_PORTABLE", root)
        .env("NO_COLOR", "1");
    for (k, v) in extra {
        c.env(k, v);
    }
    c
}

fn json(c: &mut Command, args: &[&str], label: &str) -> (i32, Value) {
    let out = c.args(args).output().unwrap();
    let text = format!(
        "{}{}",
        String::from_utf8_lossy(&out.stdout),
        String::from_utf8_lossy(&out.stderr)
    );
    let v = serde_json::from_slice(&out.stdout)
        .unwrap_or_else(|e| panic!("{label}: no JSON ({e}): {text}"));
    (out.status.code().unwrap_or(-1), v)
}

#[test]
fn portable_root_owns_paths_and_config_init() {
    let tmp = tempfile::tempdir().unwrap();
    let base = tmp.path();
    let root = base.join("ultron-portable");
    std::fs::create_dir_all(&root).unwrap();

    let (code, v) = json(
        &mut cmd(base, &root, &[]),
        &["config", "path", "-o", "json"],
        "config path",
    );
    assert_eq!(code, 0, "{v:#}");
    let path = |key: &str| v[key]["path"].as_str().unwrap().to_string();
    let root_s = root.to_str().unwrap();
    assert_eq!(path("config"), format!("{root_s}/config/config.yaml"));
    assert_eq!(path("env_file"), format!("{root_s}/config/.env"));
    assert_eq!(path("name_lists"), format!("{root_s}/config/name-lists"));
    assert_eq!(path("data"), format!("{root_s}/data"));
    assert!(path("journal").starts_with(&format!("{root_s}/data/")));
    assert_eq!(path("models"), format!("{root_s}/data/models"));

    let (code, v) = json(
        &mut cmd(base, &root, &[]),
        &["config", "init", "-o", "json"],
        "config init",
    );
    assert_eq!(code, 0, "{v:#}");
    assert!(root.join("config/config.yaml").is_file());
    assert!(!base.join("os-config/ultron/config.yaml").exists());

    // Explicit ULTRON_CONFIG wins for the config file, while app data stays
    // portable unless ULTRON_DATA_DIR overrides it.
    let explicit = base.join("custom/config.yaml");
    let explicit_s = explicit.to_str().unwrap();
    let (code, v) = json(
        &mut cmd(base, &root, &[("ULTRON_CONFIG", explicit_s)]),
        &["config", "path", "-o", "json"],
        "config path env",
    );
    assert_eq!(code, 0, "{v:#}");
    let path = |key: &str| v[key]["path"].as_str().unwrap().to_string();
    assert_eq!(path("config"), explicit_s);
    assert_eq!(path("data"), format!("{root_s}/data"));
    assert_eq!(v["config_source"], json!("env"));
}
