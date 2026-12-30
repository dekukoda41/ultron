#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Structural smoke test used by release CI: proves the binary loads its
    // runtime dependencies and reaches main without starting a webview.
    if std::env::args().skip(1).any(|arg| arg == "--smoke-test") {
        println!("ultron-desktop smoke test ok");
        return;
    }
    ultron_desktop_lib::run();
}
