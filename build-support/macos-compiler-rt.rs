// Shared by the binary crates' build scripts (included with `include!`).
//
// ONNX Runtime's prebuilt CoreML objects call `___isPlatformVersionAtLeast`
// from clang's compiler-rt. rustc links macOS binaries with `-nodefaultlibs`
// and LTO drops std's copy, so release links need the archive explicitly.
// Upstream: pykeio/ort#681 and rust-lang/rust#164915.
fn link_macos_compiler_rt() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("macos") {
        return;
    }
    let Ok(output) = std::process::Command::new("cc")
        .arg("--print-resource-dir")
        .output()
    else {
        return;
    };
    if !output.status.success() {
        return;
    }
    let resource_dir = String::from_utf8_lossy(&output.stdout).trim().to_owned();
    let archive = std::path::Path::new(&resource_dir).join("lib/darwin/libclang_rt.osx.a");
    if archive.is_file() {
        // Pass the archive directly to the final link, not into the rlib.
        println!("cargo:rustc-link-arg={}", archive.display());
    }
}
