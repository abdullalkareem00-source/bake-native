use std::{env, fs, path::Path, process::Command};

fn main() {
    // Dependency crates' link arguments do not propagate to this executable.
    println!("cargo:rerun-if-env-changed=BAKE_APP_INTL_DIR");
    if env::var_os("BAKE_APP_INTL_DIR").is_none() {
        println!("cargo:rustc-link-arg=-Wl,-U,_bake_app_install_intl");
    }
    let registry = Path::new("../.bake/native/mac/gpui");
    println!("cargo:rerun-if-changed={}", registry.display());
    let sources = registry.join("swift");
    if !sources.is_dir() {
        return;
    }

    let native = Path::new(r#"__BAKENATIVE__"#).join("native");
    println!(
        "cargo:rustc-env=BAKE_MAC_REGISTRY={}",
        native
            .join("rust/crates/bake-host-gpui/mac/registry.rs")
            .display()
    );
    let out = env::var("OUT_DIR").unwrap();
    let cpu = env::var("CARGO_CFG_TARGET_ARCH").unwrap();
    let arch = if cpu == "aarch64" { "arm64" } else { &cpu };
    println!("cargo:rerun-if-env-changed=MACOSX_DEPLOYMENT_TARGET");
    let min_os = env::var("MACOSX_DEPLOYMENT_TARGET").unwrap_or_else(|_| "14.0".into());
    let mut swift = Command::new("xcrun");
    swift
        .args([
            "swiftc",
            "-target",
            &format!("{arch}-apple-macosx{min_os}"),
            "-emit-library",
            "-static",
            "-O",
            "-whole-module-optimization",
            "-DBAKE_GPUI",
            "-I",
        ])
        .arg(native.join("rust/apple/Sources/CBakeNativeRust/include"))
        .arg("-o")
        .arg(format!("{out}/libBakeRegistry.a"));
    for file in [
        "uikit/Sources/BakeJsiValueCodec.swift",
        "uikit/Sources/ModuleSpec.swift",
        "rust/crates/bake-host-gpui/mac/RegistryBridge.swift",
    ] {
        let path = native.join(file);
        println!("cargo:rerun-if-changed={}", path.display());
        swift.arg(path);
    }
    for file in fs::read_dir(sources).unwrap() {
        swift.arg(file.unwrap().path());
    }
    assert!(
        swift.status().expect("xcrun swiftc").success(),
        "Swift registry compilation failed"
    );

    // Darwin's linker follows the Swift objects' autolink records, including system frameworks.
    let swiftc = Command::new("xcrun")
        .args(["--find", "swiftc"])
        .output()
        .unwrap();
    let path = String::from_utf8(swiftc.stdout).unwrap();
    let toolchain = Path::new(path.trim()).parent().unwrap().parent().unwrap();
    println!(
        "cargo:rustc-link-search=native={}/lib/swift/macosx",
        toolchain.display()
    );
    println!("cargo:rustc-link-search=native={out}");
    println!("cargo:rustc-link-lib=static=BakeRegistry");
    println!("cargo:rustc-link-arg=-Wl,-rpath,/usr/lib/swift");
}
