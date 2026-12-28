//! `ultron` command-line interface, built on `ultron_core`.

mod cli;
mod cmd;
mod out;
mod setup;

use std::ffi::OsString;
use std::io::IsTerminal;

use clap::error::ErrorKind;
use clap::{ColorChoice, CommandFactory, FromArgMatches};
use ultron_core::ExitCode;
use ultron_core::pipeline::{ErrorDocument, ErrorInfo};

use crate::cli::Cli;

/// Explicit `-o/--output` value: `Some(true)` for json/ndjson.
fn output_flag(args: &[OsString]) -> Option<bool> {
    output_value(args).map(|v| v != "text")
}

/// Explicit `-o/--output` value as written (`text`, `json`, `ndjson`, …).
fn output_value(args: &[OsString]) -> Option<String> {
    let args: Vec<String> = args
        .iter()
        .map(|a| a.to_string_lossy().into_owned())
        .collect();
    for (i, a) in args.iter().enumerate() {
        let value = match a.as_str() {
            "-o" | "--output" => args.get(i + 1).map(String::as_str),
            s => s
                .strip_prefix("--output=")
                .or_else(|| s.strip_prefix("-o=").or_else(|| s.strip_prefix("-o"))),
        };
        if let Some(v) = value.filter(|v| !v.is_empty()) {
            return Some(v.to_string());
        }
    }
    None
}

/// Would this invocation produce JSON? (Used to render usage errors before
/// clap has parsed `--output`.)
fn wants_json(args: &[OsString]) -> bool {
    output_flag(args).unwrap_or_else(|| !std::io::stdout().is_terminal())
}

fn usage_error(e: &clap::Error, args: &[OsString]) -> ExitCode {
    let _ = e.print();
    if wants_json(args) {
        let rendered = e.render().to_string();
        let first = rendered
            .lines()
            .next()
            .unwrap_or("invalid arguments")
            .trim_start_matches("error: ")
            .to_string();
        let doc = ErrorDocument::new(ErrorInfo::new(
            "usage_error",
            first,
            Some("Run `ultron <command> --help`."),
        ));
        // NDJSON consumers read one object per line.
        let line = if output_value(args).as_deref() == Some("ndjson") {
            out::to_json(&doc, false, out::ASCII_JSON)
        } else {
            out::to_json(&doc, true, out::ASCII_JSON)
        };
        if let Ok(s) = line {
            println!("{s}");
        }
    }
    ExitCode::Usage
}

/// Installed layouts keep PDFium outside the executable's folder (core only
/// searches `$ULTRON_PDFIUM_DIR`, the exe dir and the dev vendor dir):
/// deb/pacman/AppImage `<prefix>/lib/ultron/`, macOS
/// `Contents/Resources/`. Point core at it before any thread starts.
fn locate_packaged_pdfium() {
    const ENV: &str = ultron_core::extract::pdfium::PDFIUM_DIR_ENV;
    if std::env::var_os(ENV).is_some_and(|v| !v.is_empty()) {
        return;
    }
    let Some(dir) = std::env::current_exe()
        .ok()
        .and_then(|p| std::fs::canonicalize(p).ok())
        .and_then(|p| p.parent().map(std::path::Path::to_path_buf))
    else {
        return;
    };
    let lib = if cfg!(windows) {
        "pdfium.dll"
    } else if cfg!(target_os = "macos") {
        "libpdfium.dylib"
    } else {
        "libpdfium.so"
    };
    if dir.join(lib).is_file() {
        return;
    }
    for cand in [dir.join("../lib/ultron"), dir.join("../Resources")] {
        if cand.join(lib).is_file() {
            // SAFETY: called first thing in `main`, before any other thread
            // exists, so no concurrent environment access is possible.
            #[allow(unsafe_code)]
            unsafe {
                std::env::set_var(ENV, &cand);
            }
            return;
        }
    }
}

fn real_main() -> ExitCode {
    locate_packaged_pdfium();
    let args: Vec<OsString> = std::env::args_os().collect();
    let no_color = args.iter().any(|a| a == "--no-color") || !out::color_allowed(false);
    let mut command = Cli::command();
    if no_color {
        command = command.color(ColorChoice::Never);
    }
    let matches = match command.try_get_matches_from(&args) {
        Ok(m) => m,
        Err(e) => {
            return match e.kind() {
                ErrorKind::DisplayHelp | ErrorKind::DisplayVersion => {
                    let _ = e.print();
                    ExitCode::Success
                }
                // Machine output asked for: a structured usage error, not help text.
                ErrorKind::DisplayHelpOnMissingArgumentOrSubcommand
                    if output_flag(&args) == Some(true) =>
                {
                    let missing = Cli::command().error(
                        ErrorKind::MissingRequiredArgument,
                        "a required command or argument is missing; see --help",
                    );
                    usage_error(&missing, &args)
                }
                ErrorKind::DisplayHelpOnMissingArgumentOrSubcommand => {
                    let _ = e.print();
                    ExitCode::Usage
                }
                _ => usage_error(&e, &args),
            };
        }
    };
    let cli = match Cli::from_arg_matches(&matches) {
        Ok(c) => c,
        Err(e) => return usage_error(&e, &args),
    };
    let out = out::Out::new(&cli.global);
    let Some(command) = &cli.command else {
        if output_flag(&args) == Some(true) {
            let e = Cli::command().error(
                ErrorKind::MissingSubcommand,
                "a command is required (e.g. `rename`)",
            );
            return usage_error(&e, &args);
        }
        let _ = Cli::command().print_help();
        return ExitCode::Usage;
    };
    let ctx = cmd::Ctx {
        g: &cli.global,
        out: &out,
    };
    match cmd::run(command, &ctx) {
        Ok(_) if out.output_failed() => ExitCode::General,
        Ok(code) => code,
        Err(e) => out.fail(&e),
    }
}

fn main() -> std::process::ExitCode {
    std::process::ExitCode::from(real_main().code() as u8)
}
