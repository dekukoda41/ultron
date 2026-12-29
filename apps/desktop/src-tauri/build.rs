include!("../../../build-support/macos-compiler-rt.rs");

fn main() {
    link_macos_compiler_rt();
    tauri_build::build()
}
